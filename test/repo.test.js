import * as repo from '../src/data/repo';
import { carregarExemplo } from '../src/data/exemplo';
import { montarLinha } from '../src/domain/cardapio';
import { pedidoVazio } from '../src/domain/pedido';
import { resumoDia } from '../src/domain/fechamento';

const { abrirBanco } = require('./sqlite');

let n = 0;
const uuid = () => `id${(n += 1)}`;
const AGORA = '2026-11-28T23:00:00.000Z'; // 20:00 em Brasília
const MADRUGADA = '2026-11-29T04:30:00.000Z'; // 01:30 do dia 29: ainda conta no dia 28

async function novoBanco() {
  const db = await abrirBanco();
  await repo.migrar(db);
  return db;
}

describe('repo', () => {
  it('kv guarda JSON e devolve o padrão', async () => {
    const db = await novoBanco();
    expect(await repo.ler(db, 'x', 5)).toBe(5);
    expect(await repo.ler(db, 'x')).toBeNull();
    await repo.gravar(db, 'x', { a: 1 });
    expect(await repo.ler(db, 'x')).toEqual({ a: 1 });
  });

  it('cardápio de exemplo: categorias, sabores com preço por tamanho e grupos', async () => {
    const db = await novoBanco();
    await carregarExemplo(db, uuid);
    const c = await repo.carregarCardapio(db);
    expect(c.categorias.map((x) => x.nome)).toEqual(['Lanches', 'Pizzas', 'Bebidas']);
    const pizzas = c.categorias[1];
    expect(pizzas.tamanhos.map((t) => t.nome)).toEqual(['Broto', 'Média', 'Grande']);
    expect(c.itens.filter((i) => i.categoria_id === pizzas.id)).toHaveLength(5);
    expect(c.grupos.find((g) => g.nome === 'Ponto da carne')).toMatchObject({ tipo: 'selecionavel', minimo: 1, maximo: 1 });
    expect(c.itens[0].ativo).toBe(true);
    expect(await repo.listarBairros(db)).toHaveLength(3);
  });

  it('categoria: validações, tamanho removido sai dos preços, exclusão só vazia', async () => {
    const db = await novoBanco();
    await expect(repo.salvarCategoria(db, { nome: '  ' }, uuid)).rejects.toThrow('nome');
    await expect(repo.salvarCategoria(db, { nome: 'Pizzas', tipo: 'pizza' }, uuid)).rejects.toThrow('tamanho');
    const cat = await repo.salvarCategoria(db, { nome: 'Pizzas', tipo: 'pizza', tamanhos: [{ id: 'P', nome: 'P', max_sabores: 0 }, { nome: 'G', max_sabores: 2 }] }, uuid);
    expect(cat.tamanhos[0]).toMatchObject({ max_sabores: 1, volumes: 1 });
    const G = cat.tamanhos[1].id;
    const item = await repo.salvarItem(db, { categoria_id: cat.id, nome: 'Calabresa', precos: { P: 3000, [G]: 5000 } }, uuid);
    await repo.salvarItem(db, { categoria_id: cat.id, nome: 'Mussarela', precos: { [G]: 4800 } }, uuid);
    await repo.salvarCategoria(db, { ...cat, tamanhos: [cat.tamanhos[1]] }, uuid);
    const c = await repo.carregarCardapio(db);
    expect(c.itens.find((i) => i.id === item.id).precos).toEqual({ [G]: 5000 });
    expect(c.itens.find((i) => i.nome === 'Mussarela').precos).toEqual({ [G]: 4800 });
    await expect(repo.excluirCategoria(db, cat.id)).rejects.toThrow('itens');
    await expect(repo.salvarItem(db, { categoria_id: cat.id, nome: '' }, uuid)).rejects.toThrow('nome');
    for (const i of c.itens) await repo.excluirItem(db, i.id);
    await repo.excluirCategoria(db, cat.id);
    expect((await repo.carregarCardapio(db)).categorias).toEqual([]);
  });

  it('item e categoria: ordem de criação, edição mantém a ordem e mover troca posições', async () => {
    const db = await novoBanco();
    const a = await repo.salvarCategoria(db, { nome: 'A' }, uuid);
    const b = await repo.salvarCategoria(db, { nome: 'B' }, uuid);
    expect([a.ordem, b.ordem]).toEqual([0, 1]);
    await repo.salvarCategoria(db, { ...a, nome: 'A2', ativo: false }, uuid);
    const i1 = await repo.salvarItem(db, { categoria_id: a.id, nome: 'i1', volumes: -3 }, uuid);
    const i2 = await repo.salvarItem(db, { categoria_id: a.id, nome: 'i2' }, uuid);
    expect([i1.ordem, i2.ordem, i1.volumes]).toEqual([0, 1, 0]);
    await repo.salvarItem(db, { ...i1, nome: 'i1b', ordem: undefined }, uuid);
    let c = await repo.carregarCardapio(db);
    expect(c.categorias.map((x) => [x.nome, x.ativo])).toEqual([['A2', false], ['B', true]]);
    await repo.mover(db, 'categorias', c.categorias, b.id, -1);
    await repo.mover(db, 'categorias', c.categorias, b.id, -5); // fora da lista: nada
    await repo.mover(db, 'categorias', c.categorias, 'nao', 1);
    c = await repo.carregarCardapio(db);
    expect(c.categorias.map((x) => x.nome)).toEqual(['B', 'A2']);
    await repo.salvarCategoria(db, { ...c.categorias[0], ordem: undefined }, uuid);
  });

  it('grupo: validações e exclusão tira o grupo de quem usa', async () => {
    const db = await novoBanco();
    await expect(repo.salvarGrupo(db, { nome: '', tipo: 'adicional', opcoes: [{ nome: 'x' }] }, uuid)).rejects.toThrow('nome');
    await expect(repo.salvarGrupo(db, { nome: 'G', tipo: 'adicional', opcoes: [{ nome: ' ' }] }, uuid)).rejects.toThrow('opção');
    await expect(repo.salvarGrupo(db, { nome: 'G', tipo: 'adicional', minimo: 3, maximo: 2, opcoes: [{ nome: 'x' }] }, uuid)).rejects.toThrow('mínimo não pode');
    await expect(repo.salvarGrupo(db, { nome: 'G', tipo: 'selecionavel', minimo: 2, maximo: 2, opcoes: [{ nome: 'x' }] }, uuid)).rejects.toThrow('número de opções');
    const g = await repo.salvarGrupo(db, { nome: 'Molho', tipo: 'selecionavel', maximo: 0, opcoes: [{ nome: 'Alho', preco_centavos: 100 }, { nome: 'Barbecue', ativo: false }] }, uuid);
    expect(g).toMatchObject({ minimo: 0, maximo: 1, ordem: 0 });
    expect(g.opcoes[1]).toMatchObject({ preco_centavos: 0, ativo: false, precos: {} });
    const g2 = await repo.salvarGrupo(db, { ...g, nome: 'Molhos', ordem: undefined, minimo: undefined, maximo: undefined, opcoes: g.opcoes }, uuid);
    expect(g2.ordem).toBe(0);
    await repo.salvarGrupo(db, { nome: 'Extra', tipo: 'adicional', opcoes: [{ nome: 'Bacon' }] }, uuid);
    const cat = await repo.salvarCategoria(db, { nome: 'Lanches', grupo_ids: [g.id, 'outro'] }, uuid);
    await repo.salvarItem(db, { categoria_id: cat.id, nome: 'X', grupo_ids: [g.id] }, uuid);
    await repo.salvarItem(db, { categoria_id: cat.id, nome: 'Y', grupo_ids: [] }, uuid);
    await repo.excluirGrupo(db, g.id);
    const c = await repo.carregarCardapio(db);
    expect(c.grupos.map((x) => x.nome)).toEqual(['Extra']);
    expect(c.categorias[0].grupo_ids).toEqual(['outro']);
    expect(c.itens.map((i) => i.grupo_ids)).toEqual([[], []]);
  });

  it('bairros e entregadores', async () => {
    const db = await novoBanco();
    await expect(repo.salvarBairro(db, { nome: ' ' }, uuid)).rejects.toThrow('nome');
    const b = await repo.salvarBairro(db, { nome: 'Centro', taxa_centavos: -10 }, uuid);
    expect(b.taxa_centavos).toBe(0);
    await expect(repo.salvarBairro(db, { nome: 'centro' }, uuid)).rejects.toThrow('Já existe');
    await repo.salvarBairro(db, { ...b, taxa_centavos: 500, ativo: false }, uuid);
    expect(await repo.listarBairros(db)).toEqual([{ ...b, taxa_centavos: 500, ativo: false }]);
    await repo.excluirBairro(db, b.id);
    expect(await repo.listarBairros(db)).toEqual([]);
    await expect(repo.salvarEntregador(db, { nome: '' }, uuid)).rejects.toThrow('nome');
    const e = await repo.salvarEntregador(db, { nome: 'Zé' }, uuid);
    expect(await repo.listarEntregadores(db)).toEqual([{ ...e, ativo: true }]);
    await repo.excluirEntregador(db, e.id);
    expect(await repo.listarEntregadores(db)).toEqual([]);
  });

  it('pedido: número por dia de trabalho, madrugada no dia anterior, edição mantém o número', async () => {
    const db = await novoBanco();
    const linhas = [{ uid: 'l', tipo: 'comum', nome: 'X', preco_unitario_centavos: 2000, quantidade: 2, volumes: 1, escolhas: [] }];
    const p1 = await repo.salvarPedido(db, { ...pedidoVazio('retirada'), linhas, cliente_nome: ' Ana ' }, { uuid, agora: AGORA });
    const p2 = await repo.salvarPedido(db, { ...pedidoVazio('local'), linhas }, { uuid, agora: MADRUGADA });
    const p3 = await repo.salvarPedido(db, { ...pedidoVazio('local'), linhas }, { uuid, agora: '2026-11-29T15:00:00.000Z' });
    expect([p1.numero, p1.dia, p2.numero, p2.dia, p3.numero, p3.dia]).toEqual([1, '2026-11-28', 2, '2026-11-28', 1, '2026-11-29']);
    expect(p1).toMatchObject({ cliente_nome: 'Ana', total_centavos: 4000, status: 'criado', status_em: { criado: AGORA } });
    const ed = await repo.salvarPedido(db, { ...p1, status: 'pronto', desconto_centavos: 500 }, { uuid, agora: MADRUGADA });
    expect(ed).toMatchObject({ id: p1.id, numero: 1, total_centavos: 3500, status_em: { criado: AGORA, pronto: MADRUGADA } });
    const ed2 = await repo.salvarPedido(db, { ...ed, observacao: 'x' }, { uuid, agora: MADRUGADA });
    expect(ed2.status_em).toEqual(ed.status_em);
    await expect(repo.salvarPedido(db, { ...p1, id: 'nao' }, { uuid, agora: AGORA })).rejects.toThrow('não encontrado');
    expect((await repo.listarPedidos(db, '2026-11-28')).map((p) => p.numero)).toEqual([2, 1]);
    expect(await repo.listarPedidosPeriodo(db, '2026-11-28', '2026-11-29')).toHaveLength(3);
    expect(await repo.obterPedido(db, 'nao')).toBeNull();
  });

  it('pedido de delivery grava o cliente; o próximo pedido encontra pelo telefone', async () => {
    const db = await novoBanco();
    const linhas = [{ uid: 'l', tipo: 'comum', nome: 'X', preco_unitario_centavos: 2000, quantidade: 1, volumes: 1, escolhas: [] }];
    const base = { ...pedidoVazio('delivery'), linhas, cliente_nome: 'Ana', cliente_telefone: '(35) 99999-1111', bairro_id: 'b1', bairro_nome: 'Centro', logradouro: ' Rua A, 10 ', complemento: ' fundos ', taxa_entrega_centavos: 500 };
    const p = await repo.salvarPedido(db, base, { uuid, agora: AGORA });
    expect(p.cliente_telefone).toBe('35999991111');
    expect(await repo.buscarCliente(db, '(35) 99999-1111')).toMatchObject({ nome: 'Ana', bairro_id: 'b1', logradouro: 'Rua A, 10', complemento: 'fundos', pedidos: 1 });
    // retirada com o mesmo telefone não apaga o endereço; edição não conta pedido novo
    await repo.salvarPedido(db, { ...pedidoVazio('retirada'), linhas, cliente_nome: '', cliente_telefone: '35999991111' }, { uuid, agora: AGORA });
    await repo.salvarPedido(db, { ...p, observacao: 'x' }, { uuid, agora: AGORA });
    expect(await repo.buscarCliente(db, '35999991111')).toMatchObject({ nome: 'Ana', logradouro: 'Rua A, 10', pedidos: 2 });
    // retirada de cliente novo
    await repo.salvarPedido(db, { ...pedidoVazio('retirada'), linhas, cliente_nome: 'Bia', cliente_telefone: '35988887777' }, { uuid, agora: AGORA });
    expect(await repo.buscarCliente(db, '35988887777')).toMatchObject({ nome: 'Bia', bairro_id: null, logradouro: '' });
    // sem telefone: não grava cliente
    await repo.salvarPedido(db, { ...pedidoVazio('retirada'), linhas, cliente_telefone: '123' }, { uuid, agora: AGORA });
    expect(await repo.buscarCliente(db, '123')).toBeNull();
    expect(await repo.pedidosDoCliente(db, '35999991111')).toHaveLength(2);
    expect((await repo.listarClientes(db)).length).toBe(2);
    expect((await repo.listarClientes(db, 'bi')).map((c) => c.nome)).toEqual(['Bia']);
    expect((await repo.listarClientes(db, '1111')).map((c) => c.nome)).toEqual(['Ana']);
    await expect(repo.salvarCliente(db, { telefone: '99' }, AGORA)).rejects.toThrow('DDD');
    await repo.salvarCliente(db, { telefone: '35988887777', nome: ' Beatriz ' }, AGORA);
    expect(await repo.buscarCliente(db, '35988887777')).toMatchObject({ nome: 'Beatriz', pedidos: 1 });
    await repo.salvarCliente(db, { telefone: '35911112222' }, AGORA);
    expect(await repo.buscarCliente(db, '35911112222')).toMatchObject({ nome: '', pedidos: 0 });
    await repo.excluirCliente(db, '35988887777');
    expect(await repo.buscarCliente(db, '35988887777')).toBeNull();
  });

  it('status, cancelamento, reabrir, pago, impressões e limpeza', async () => {
    const db = await novoBanco();
    const linhas = [{ uid: 'l', tipo: 'comum', nome: 'X', preco_unitario_centavos: 1000, quantidade: 1, volumes: 1, escolhas: [] }];
    const p = await repo.salvarPedido(db, { ...pedidoVazio('retirada'), linhas }, { uuid, agora: AGORA });
    expect((await repo.mudarStatus(db, p.id, 'preparo', MADRUGADA)).status_em).toEqual({ criado: AGORA, preparo: MADRUGADA });
    await expect(repo.mudarStatus(db, 'nao', 'pronto', AGORA)).rejects.toThrow('não encontrado');
    expect(await repo.cancelarPedido(db, p.id, ' desistiu ', AGORA)).toMatchObject({ status: 'cancelado', motivo_cancelamento: 'desistiu' });
    expect(await repo.reabrirPedido(db, p.id, AGORA)).toMatchObject({ status: 'criado', motivo_cancelamento: '' });
    await repo.marcarPago(db, p.id, true, AGORA);
    await repo.contarImpressao(db, p.id);
    expect(await repo.obterPedido(db, p.id)).toMatchObject({ pago: true, impressoes: 1 });
    await repo.marcarPago(db, p.id, false, AGORA);
    expect((await repo.obterPedido(db, p.id)).pago).toBe(false);
    expect(await repo.apagarPedidosAntes(db, '2026-11-28')).toBe(0);
    expect(await repo.apagarPedidosAntes(db, '2026-11-29')).toBe(1);
  });

  it('backup: exporta e restaura tudo; restauração com erro não muda nada', async () => {
    const db = await novoBanco();
    await carregarExemplo(db, uuid);
    await repo.gravar(db, 'loja', { nome: 'Pizzaria' });
    const c = await repo.carregarCardapio(db);
    const linha = montarLinha(c, { uid: 'l', categoria: c.categorias[0], item: c.itens.find((i) => i.categoria_id === c.categorias[0].id), escolhas: { [c.grupos[0].id]: { [c.grupos[0].opcoes[1].id]: 1 } } });
    await repo.salvarPedido(db, { ...pedidoVazio('delivery'), linhas: [linha], cliente_telefone: '35999991111', bairro_id: 'b', logradouro: 'R', entrega_gratis: true, pago: true }, { uuid, agora: AGORA });
    const tabelas = await repo.exportarTabelas(db);
    expect(tabelas.pedidos[0]).toMatchObject({ entrega_gratis: true, pago: true });
    expect(tabelas.pedidos[0].linhas[0].nome).toBe('X-Burger');

    const outro = await novoBanco();
    await repo.gravar(outro, 'loja', { nome: 'Velho' });
    await repo.importarTabelas(outro, JSON.parse(JSON.stringify(tabelas)));
    expect(await repo.exportarTabelas(outro)).toEqual(tabelas);
    expect(await repo.ler(outro, 'loja')).toEqual({ nome: 'Pizzaria' });

    await expect(repo.importarTabelas(outro, { kv: [{ chave: 'a', valor: '1' }], itens: [{ nome: 'sem id e sem categoria' }] })).rejects.toThrow();
    expect(await repo.exportarTabelas(outro)).toEqual(tabelas);
    await repo.importarTabelas(outro, {});
    expect((await repo.exportarTabelas(outro)).pedidos).toEqual([]);
  });

  it('apagar tudo deixa o aparelho como novo', async () => {
    const db = await novoBanco();
    await carregarExemplo(db, uuid);
    await repo.gravar(db, 'loja', { nome: 'Pizzaria' });
    await repo.salvarPedido(db, { ...pedidoVazio('retirada'), linhas: [{ uid: 'l', tipo: 'comum', nome: 'X', preco_unitario_centavos: 100, quantidade: 1, volumes: 1, escolhas: [] }], cliente_telefone: '35999991111' }, { uuid, agora: AGORA });
    await repo.apagarTudo(db);
    const tabelas = await repo.exportarTabelas(db);
    for (const t of repo.TABELAS) expect(tabelas[t]).toEqual([]);
  });

  it('o resumo do dia sai dos pedidos gravados', async () => {
    const db = await novoBanco();
    const linhas = [{ uid: 'l', tipo: 'comum', nome: 'X', preco_unitario_centavos: 1000, quantidade: 3, volumes: 1, escolhas: [] }];
    await repo.salvarPedido(db, { ...pedidoVazio('retirada'), linhas, forma_pagamento: 'pix' }, { uuid, agora: AGORA });
    const r = resumoDia(await repo.listarPedidos(db, '2026-11-28'));
    expect(r).toMatchObject({ pedidos: 1, total: 3000 });
  });
});

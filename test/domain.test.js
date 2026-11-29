import * as c from '../src/domain/cardapio';
import * as p from '../src/domain/pedido';
import * as d from '../src/domain/datas';
import { resumoDia } from '../src/domain/fechamento';
import { lerBackup, montarBackup, pedidosCsv } from '../src/domain/exportar';
import { centavosParaTexto, digitosParaCentavos, formatBRL, textoParaCentavos } from '../src/domain/money';

const ponto = { id: 'g1', nome: 'Ponto', tipo: 'selecionavel', minimo: 1, maximo: 1, opcoes: [{ id: 'mal', nome: 'Mal passado', preco_centavos: 0 }, { id: 'bem', nome: 'Bem passado', preco_centavos: 0 }] };
const molhos = { id: 'g2', nome: 'Molhos', tipo: 'selecionavel', minimo: 0, maximo: 2, opcoes: [{ id: 'm1', nome: 'Barbecue', preco_centavos: 0 }, { id: 'm2', nome: 'Alho', preco_centavos: 100 }, { id: 'm3', nome: 'Ervas', preco_centavos: 0, ativo: false }, { id: 'm4', nome: 'Picante', preco_centavos: 0 }] };
const extras = { id: 'g3', nome: 'Adicionais', tipo: 'adicional', minimo: 0, maximo: 3, opcoes: [{ id: 'bac', nome: 'Bacon', preco_centavos: 400 }, { id: 'ovo', nome: 'Ovo', preco_centavos: 250 }] };
const borda = { id: 'g4', nome: 'Borda', tipo: 'selecionavel', minimo: 0, maximo: 1, opcoes: [{ id: 'cat', nome: 'Catupiry', preco_centavos: 800, precos: { G: 900 } }] };
const vazio = { id: 'g5', nome: 'Vazio', tipo: 'adicional', minimo: 0, maximo: 0, opcoes: [{ id: 'x', nome: 'X', ativo: false }] };
const lanches = { id: 'lan', nome: 'Lanches', tipo: 'comum', grupo_ids: ['g1', 'g3', 'nao-existe'], tamanhos: [] };
const pizzas = { id: 'piz', nome: 'Pizzas', tipo: 'pizza', grupo_ids: ['g4'], tamanhos: [{ id: 'B', nome: 'Broto', max_sabores: 1, volumes: 1 }, { id: 'G', nome: 'Grande', max_sabores: 3, volumes: 2 }, { id: 'X', nome: 'Gigante', max_sabores: 4 }] };
const bebidas = { id: 'beb', nome: 'Bebidas', tipo: 'comum', ativo: false, tamanhos: [] };
const xbacon = { id: 'xb', categoria_id: 'lan', nome: 'X-Bacon', preco_centavos: 2800, grupo_ids: ['g2', 'g1', 'g5'], volumes: 1 };
const xsalada = { id: 'xs', categoria_id: 'lan', nome: 'X-Salada', preco_centavos: 2400, ativo: false };
const mus = { id: 'mus', categoria_id: 'piz', nome: 'Mussarela', precos: { B: 3000, G: 5200 } };
const cal = { id: 'cal', categoria_id: 'piz', nome: 'Calabresa', precos: { B: 3200, G: 5500 } };
const qq = { id: 'qq', categoria_id: 'piz', nome: 'Quatro queijos', precos: { G: 6400, B: null } };
const cardapio = { categorias: [lanches, pizzas, bebidas], itens: [xbacon, xsalada, mus, cal, qq], grupos: [ponto, molhos, extras, borda, vazio] };

describe('cardápio', () => {
  it('grupos da categoria e do item, sem repetir e sem os vazios', () => {
    expect(c.gruposAplicaveis(cardapio, lanches, xbacon).map((g) => g.id)).toEqual(['g1', 'g3', 'g2']);
    expect(c.gruposAplicaveis(cardapio, lanches, xbacon)[2].opcoes.map((o) => o.id)).toEqual(['m1', 'm2', 'm4']);
    expect(c.gruposAplicaveis(cardapio, bebidas)).toEqual([]);
    expect(c.gruposAplicaveis(cardapio, null, null)).toEqual([]);
  });

  it('regra do grupo em texto', () => {
    expect(c.regraGrupo(ponto)).toBe('obrigatório · escolha 1');
    expect(c.regraGrupo(molhos)).toBe('opcional · até 2');
    expect(c.regraGrupo({ ...molhos, maximo: 0 })).toBe('opcional · até 1');
    expect(c.regraGrupo({ ...molhos, minimo: 1, maximo: 3 })).toBe('obrigatório · até 3');
    expect(c.regraGrupo(extras)).toBe('opcional · até 3');
    expect(c.regraGrupo({ ...extras, maximo: 0, minimo: 1 })).toBe('obrigatório');
  });

  it('tocar opções: escolha única troca, múltipla respeita o máximo, adicional soma até o limite', () => {
    let e = c.tocarOpcao({}, ponto, 'mal');
    e = c.tocarOpcao(e, ponto, 'bem');
    expect(e.g1).toEqual({ bem: 1 });
    expect(c.tocarOpcao(e, ponto, 'bem').g1).toEqual({});
    e = c.tocarOpcao(e, molhos, 'm1');
    e = c.tocarOpcao(e, molhos, 'm2');
    expect(c.tocarOpcao(e, molhos, 'm4')).toEqual(e); // passou do máximo: nada muda
    e = c.tocarOpcao(e, extras, 'bac');
    e = c.tocarOpcao(e, extras, 'bac');
    e = c.tocarOpcao(e, extras, 'ovo');
    expect(c.tocarOpcao(e, extras, 'ovo')).toBe(e);
    e = c.tocarOpcao(e, extras, 'ovo', -1);
    expect(e.g3).toEqual({ bac: 2 });
    expect(c.tocarOpcao(e, { ...extras, maximo: 0 }, 'bac').g3).toEqual({ bac: 3 });
    expect(c.tocarOpcao(undefined, ponto, 'mal')).toEqual({ g1: { mal: 1 } });
  });

  it('valida mínimos e máximos', () => {
    expect(c.validarEscolhas([ponto, extras], {})).toEqual(['Escolha: Ponto']);
    expect(c.validarEscolhas([{ ...molhos, minimo: 2 }], { g2: { m1: 1 } })).toEqual(['Escolha 2 em Molhos']);
    expect(c.validarEscolhas([extras], { g3: { bac: 4 } })).toEqual(['No máximo 3 em Adicionais']);
    expect(c.validarEscolhas([ponto], { g1: { mal: 1 } })).toEqual([]);
  });

  it('item comum: preço com adicionais e escolhas gravadas por nome', () => {
    const l = c.montarLinha(cardapio, { uid: 'u1', categoria: lanches, item: xbacon, escolhas: { g1: { bem: 1 }, g3: { bac: 2 }, g2: { m2: 1 } }, quantidade: 2, observacao: ' sem cebola ' });
    expect(l).toMatchObject({ tipo: 'comum', nome: 'X-Bacon', item_id: 'xb', preco_base_centavos: 2800, preco_unitario_centavos: 2800 + 800 + 100, quantidade: 2, observacao: 'sem cebola', volumes: 1 });
    expect(l.escolhas.map((g) => g.grupo)).toEqual(['Ponto', 'Adicionais', 'Molhos']);
    expect(c.detalhesLinha(l)).toEqual([
      { texto: '> Bem passado', valor: 0 }, { texto: '+ 2x Bacon', valor: 800 }, { texto: '> Alho', valor: 100 },
    ]);
    const semVolume = c.montarLinha(cardapio, { categoria: bebidas, item: { id: 'r', nome: 'Refri', preco_centavos: 600 } });
    expect(semVolume).toMatchObject({ volumes: 1, quantidade: 1, observacao: '', preco_unitario_centavos: 600 });
  });

  it('pizza: cobra o sabor mais caro, borda pelo tamanho, nome e frações', () => {
    const G = pizzas.tamanhos[1];
    const l = c.montarLinha(cardapio, { uid: 'u2', categoria: pizzas, tamanho: G, sabores: [mus, cal, qq], escolhas: { g4: { cat: 1 } } });
    expect(l).toMatchObject({ tipo: 'pizza', nome: 'Pizza Grande 3 sabores', tamanho: 'Grande', preco_base_centavos: 6400, preco_unitario_centavos: 7300, volumes: 2 });
    expect(c.detalhesLinha(l).map((x) => x.texto)).toEqual(['1/3 Mussarela', '1/3 Calabresa', '1/3 Quatro queijos', '> Catupiry']);
    const um = c.montarLinha(cardapio, { categoria: pizzas, tamanho: pizzas.tamanhos[0], sabores: [cal] });
    expect(um).toMatchObject({ nome: 'Pizza Calabresa (Broto)', preco_unitario_centavos: 3200 });
    expect(c.detalhesLinha(um)).toEqual([]);
    expect(c.montarLinha(cardapio, { categoria: pizzas, tamanho: pizzas.tamanhos[2], sabores: [mus] }).volumes).toBe(1);
    expect(c.precoPizza([qq], 'B')).toBe(0);
    expect(c.precoOpcao(borda.opcoes[0], 'B')).toBe(800);
    expect(c.precoOpcao({}, null)).toBe(0);
    expect(c.fracao(1)).toBe('');
  });

  it('linhas com a mesma montagem', () => {
    const a = c.montarLinha(cardapio, { uid: 'a', categoria: lanches, item: xbacon, escolhas: { g1: { mal: 1 } } });
    const b = c.montarLinha(cardapio, { uid: 'b', categoria: lanches, item: xbacon, escolhas: { g1: { mal: 1 } } });
    const outra = c.montarLinha(cardapio, { uid: 'c', categoria: lanches, item: xbacon, escolhas: { g1: { bem: 1 } } });
    expect(c.mesmaMontagem(a, b)).toBe(true);
    expect(c.mesmaMontagem(a, outra)).toBe(false);
  });

  it('o que aparece para vender', () => {
    expect(c.itensDaCategoria(cardapio, 'lan').map((i) => i.id)).toEqual(['xb']);
    expect(c.itensDaCategoria(cardapio, 'lan', { todos: true })).toHaveLength(2);
    expect(c.saboresNoTamanho(cardapio, 'piz', 'B').map((i) => i.id)).toEqual(['mus', 'cal']);
    expect(c.aPartirDe(cardapio, 'piz', 'G')).toBe(5200);
    expect(c.aPartirDe(cardapio, 'piz', 'X')).toBeNull();
    expect(c.categoriasVendaveis(cardapio).map((x) => x.id)).toEqual(['lan', 'piz']);
    expect(c.categoriasVendaveis({ ...cardapio, categorias: [{ ...pizzas, tamanhos: [pizzas.tamanhos[2]] }] })).toEqual([]);
  });
});

const linha = (preco, quantidade = 1, extra = {}) => ({ uid: String(Math.random()), tipo: 'comum', nome: 'Item', preco_unitario_centavos: preco, quantidade, volumes: 1, escolhas: [], ...extra });

describe('pedido', () => {
  it('etapas, próximo status e finalização', () => {
    expect(p.etapas('delivery')).toEqual(['criado', 'preparo', 'pronto', 'entregue']);
    expect(p.proximoStatus({ tipo: 'local', status: 'criado' })).toBe('preparo');
    expect(p.proximoStatus({ tipo: 'local', status: 'pronto' })).toBe('servido');
    expect(p.proximoStatus({ tipo: 'local', status: 'servido' })).toBeNull();
    expect(p.proximoStatus({ tipo: 'local', status: 'cancelado' })).toBeNull();
    expect(p.proximoStatus({ tipo: 'local', status: 'entregue' })).toBeNull();
    expect(p.finalizado({ tipo: 'retirada', status: 'retirado' })).toBe(true);
    expect(p.aberto({ tipo: 'retirada', status: 'pronto' })).toBe(true);
    expect(p.aberto({ tipo: 'retirada', status: 'cancelado' })).toBe(false);
    expect(p.ajustarStatusAoTipo('entregue', 'retirada')).toBe('retirado');
    expect(p.ajustarStatusAoTipo('pronto', 'retirada')).toBe('pronto');
    expect(p.rotuloForma('pix')).toBe('Pix');
    expect(p.rotuloForma(null)).toBe('Não informado');
  });

  it('telefone', () => {
    expect(p.formatarTelefone('')).toBe('');
    expect(p.formatarTelefone('3')).toBe('(3');
    expect(p.formatarTelefone('3599')).toBe('(35) 99');
    expect(p.formatarTelefone('3599998888')).toBe('(35) 9999-8888');
    expect(p.formatarTelefone('(35) 99999-8888')).toBe('(35) 99999-8888');
  });

  it('totais: entrega, entrega grátis, desconto e taxa de serviço', () => {
    const base = { ...p.pedidoVazio('delivery'), linhas: [linha(2000, 2), linha(600)], taxa_entrega_centavos: 700 };
    expect(p.calcularTotais(base)).toEqual({ subtotal: 4600, taxaEntrega: 700, desconto: 0, taxaServico: 0, total: 5300 });
    expect(p.calcularTotais({ ...base, entrega_gratis: true }).total).toBe(4600);
    expect(p.calcularTotais({ ...base, desconto_centavos: 9999 }).desconto).toBe(4600);
    expect(p.calcularTotais({ ...base, desconto_centavos: -5 }).desconto).toBe(0);
    const local = { ...base, tipo: 'local', taxa_servico_percentual: 10, desconto_centavos: 600 };
    expect(p.calcularTotais(local)).toEqual({ subtotal: 4600, taxaEntrega: 0, desconto: 600, taxaServico: 400, total: 4400 });
    expect(p.calcularTotais({ linhas: [], tipo: 'delivery' }).total).toBe(0);
    expect(p.calcularTotais({ linhas: [], tipo: 'local' }).total).toBe(0);
  });

  it('troco e volumes', () => {
    const ped = { forma_pagamento: 'dinheiro', troco_para_centavos: 5000, linhas: [linha(100, 2), linha(100, 1, { volumes: 0 }), linha(1, 1, { volumes: undefined })] };
    expect(p.troco(ped, 3800)).toBe(1200);
    expect(p.troco(ped, 6000)).toBe(0);
    expect(p.troco({ ...ped, forma_pagamento: 'pix' }, 10)).toBe(0);
    expect(p.volumes(ped)).toBe(3);
    expect(p.volumes({ ...ped, volumes_ajuste: 5 })).toBe(5);
    expect(p.unidades(ped.linhas)).toBe(4);
  });

  it('validação', () => {
    expect(p.validarPedido(p.pedidoVazio())).toEqual(['Adicione pelo menos um item.']);
    const d1 = { ...p.pedidoVazio('delivery'), linhas: [linha(1000)] };
    expect(p.validarPedido(d1)).toHaveLength(3);
    const ok = { ...d1, bairro_id: 'b', logradouro: 'Rua A, 10', cliente_telefone: '(35) 99999-1111' };
    expect(p.validarPedido(ok)).toEqual([]);
    expect(p.validarPedido({ ...ok, forma_pagamento: 'dinheiro', troco_para_centavos: 500 })).toEqual(['O "troco para" é menor que o total do pedido.']);
  });

  it('repetir, identificação e mapa', () => {
    let n = 0;
    const original = { ...p.pedidoVazio('delivery'), id: 'x', numero: 7, status: 'entregue', pago: true, entregador_nome: 'Zé', linhas: [linha(1000)], cliente_nome: 'Ana', logradouro: 'Rua A, 10', bairro_nome: 'Centro' };
    const r = p.repetirPedido(original, () => `n${(n += 1)}`);
    expect(r).toMatchObject({ id: null, numero: null, status: 'criado', pago: false, entregador_nome: '', cliente_nome: 'Ana' });
    expect(r.linhas[0].uid).toBe('n1');
    expect(p.identificacao({ tipo: 'local', mesa: '4', cliente_nome: 'Ana' })).toBe('Mesa 4 · Ana');
    expect(p.identificacao({ tipo: 'retirada', cliente_nome: '', cliente_telefone: '35999998888' })).toBe('(35) 99999-8888');
    expect(p.identificacao({ tipo: 'retirada' })).toBe('Sem nome');
    expect(p.linkMapa(original, 'Brazópolis')).toBe('https://www.google.com/maps/search/?api=1&query=Rua%20A%2C%2010%2C%20Centro%2C%20Braz%C3%B3polis');
    expect(p.linkMapa({ logradouro: 'Rua B' })).toContain('query=Rua%20B');
  });
});

describe('datas e dinheiro', () => {
  it('dia de trabalho vira de madrugada', () => {
    expect(d.diaOperacional('2026-11-29T03:30:00.000Z', 5)).toBe('2026-11-28'); // 00:30 em Brasília
    expect(d.diaOperacional('2026-11-29T09:00:00.000Z', 5)).toBe('2026-11-29');
    expect(d.diaOperacional('2026-11-29T03:30:00.000Z', 0)).toBe('2026-11-29');
    expect(d.diaOperacional('2026-11-29T15:00:00.000Z')).toBe('2026-11-29');
  });

  it('formatos', () => {
    expect(d.formatarDia('2026-11-28')).toBe('28/11/2026');
    expect(d.diaPorExtenso('2026-11-28')).toBe('sábado, 28/11/2026');
    expect(d.somarDias('2026-11-30', 1)).toBe('2026-12-01');
    expect(d.somarDias('2026-01-01', -1)).toBe('2025-12-31');
    expect(d.horaCurta('2026-11-28T23:47:00.000Z')).toBe('20:47');
    expect(d.dataHoraCurta('2026-11-28T23:47:00.000Z')).toBe('28/11/26 20:47');
    expect(d.minutosEntre('2026-11-28T20:00:00Z', '2026-11-28T21:05:30Z')).toBe(65);
    expect(d.minutosEntre('2026-11-28T21:00:00Z', '2026-11-28T20:00:00Z')).toBe(0);
    expect(d.tempoDecorrido(0)).toBe('agora');
    expect(d.tempoDecorrido(12)).toBe('12 min');
    expect(d.tempoDecorrido(65)).toBe('1h05');
  });

  it('valores', () => {
    expect(formatBRL(123456)).toBe('R$ 1.234,56');
    expect(formatBRL(-50)).toBe('-R$ 0,50');
    expect(digitosParaCentavos('0012a5')).toBe(125);
    expect(digitosParaCentavos('')).toBe(0);
    expect(textoParaCentavos('12,5')).toBe(1250);
    expect(textoParaCentavos('R$ 1.234,56')).toBe(123456);
    expect(textoParaCentavos('7.5')).toBe(750);
    expect(textoParaCentavos('')).toBe(0);
    expect(textoParaCentavos(null)).toBe(0);
    expect(textoParaCentavos('1-2')).toBe(0);
    expect(centavosParaTexto(1250)).toBe('12,50');
  });
});

const ped = (extra) => ({ ...p.pedidoVazio('retirada'), id: Math.random(), numero: 1, dia: '2026-11-28', criado_em: '2026-11-28T23:00:00.000Z', linhas: [linha(1000)], ...extra });

describe('fechamento do dia', () => {
  it('soma por forma, tipo e entregador; cancelados à parte; mais vendidos com sabores de pizza', () => {
    const pizza = { uid: 'p', tipo: 'pizza', nome: 'Pizza Grande 2 sabores', sabores: [{ nome: 'Calabresa' }, { nome: 'Mussarela' }], preco_unitario_centavos: 5000, quantidade: 1, volumes: 1, escolhas: [] };
    const pedidos = [
      ped({ forma_pagamento: 'pix', pago: true, status: 'retirado' }),
      ped({ tipo: 'delivery', status: 'entregue', taxa_entrega_centavos: 500, entregador_nome: 'Zé', forma_pagamento: 'dinheiro', linhas: [pizza] }),
      ped({ tipo: 'delivery', status: 'criado', taxa_entrega_centavos: 500, entrega_gratis: true, forma_pagamento: 'dinheiro', linhas: [linha(1000, 2, { nome: 'X-Bacon' })] }),
      ped({ tipo: 'delivery', taxa_entrega_centavos: 700, entregador_nome: 'Zé' }),
      ped({ tipo: 'local', taxa_servico_percentual: 10, desconto_centavos: 100, forma_pagamento: 'outra' }),
      ped({ status: 'cancelado', linhas: [linha(9999)] }),
    ];
    const r = resumoDia(pedidos);
    expect(r).toMatchObject({ pedidos: 5, cancelados: 1, cancelado_centavos: 9999, abertos: 3, taxasEntrega: 1200, descontos: 100, taxasServico: 90, naoPagos: 4 });
    expect(r.subtotal).toBe(1000 + 5000 + 2000 + 1000 + 1000);
    expect(r.total).toBe(r.subtotal + 1200 - 100 + 90);
    expect(r.ticketMedio).toBe(Math.round(r.total / 5));
    expect(r.porForma.pix).toMatchObject({ quantidade: 1, total: 1000 });
    expect(r.porForma.dinheiro).toMatchObject({ quantidade: 2, total: 7500 });
    expect(r.porForma.nao_informado.quantidade).toBe(2);
    expect(r.porTipo.delivery.quantidade).toBe(3);
    expect(r.porEntregador).toEqual([{ nome: 'Zé', entregas: 2, taxas: 1200 }, { nome: 'Sem entregador', entregas: 1, taxas: 0 }]);
    expect(r.maisVendidos[0]).toEqual({ nome: 'Item', quantidade: 3 });
    expect(r.maisVendidos.map((x) => x.nome)).toEqual(['Item', 'X-Bacon', 'Pizza Calabresa', 'Pizza Mussarela']);
  });

  it('dia vazio', () => {
    const r = resumoDia([]);
    expect(r).toMatchObject({ pedidos: 0, total: 0, ticketMedio: 0, porEntregador: [], maisVendidos: [] });
  });
});

describe('backup e CSV', () => {
  it('lê o próprio backup e recusa os outros', () => {
    const b = JSON.stringify(montarBackup({ kv: [], pedidos: [] }, 'agora'));
    expect(lerBackup(b, ['kv', 'pedidos']).tabelas.kv).toEqual([]);
    expect(() => lerBackup('{', ['kv'])).toThrow('não é JSON');
    expect(() => lerBackup('{"app":"x"}', ['kv'])).toThrow('não é um backup do Comanda');
    expect(() => lerBackup('{"app":"comanda-facil","versao":99}', ['kv'])).toThrow('versão mais nova');
    expect(() => lerBackup('{"app":"comanda-facil","versao":1,"tabelas":{}}', ['kv'])).toThrow('falta a tabela "kv"');
  });

  it('CSV com ponto e vírgula, aspas e BOM', () => {
    const csv = pedidosCsv([ped({ numero: 3, cliente_nome: 'Ana "da esquina"', observacao: 'troco; moedas', forma_pagamento: 'pix', pago: true, linhas: [linha(1250, 2, { nome: 'X-Bacon' })] }), ped({})]);
    const [cab, l1] = csv.replace('﻿', '').split('\r\n');
    expect(csv.startsWith('﻿')).toBe(true);
    expect(cab.split(';')).toHaveLength(21);
    expect(l1).toContain('"Ana ""da esquina"""');
    expect(l1).toContain('"troco; moedas"');
    expect(l1).toContain('2x X-Bacon');
    expect(l1).toContain(';25,00;');
    expect(l1).toContain(';Pix;Sim;');
  });
});

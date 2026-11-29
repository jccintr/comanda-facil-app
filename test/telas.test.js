// Teste de fumaça das telas com o provedor de verdade e SQLite real (sql.js): monta o cardápio de exemplo,
// faz um pedido de delivery pela tela, muda o status, imprime na impressora simulada e passa pelas demais telas.
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Alert, Text } from 'react-native';

const esperar = () => new Promise((r) => setTimeout(r, 15));
const assentar = async () => { for (let i = 0; i < 4; i += 1) await act(esperar); };
const toque = async (el) => { fireEvent.press(el); await assentar(); };
const digitar = async (el, texto) => { fireEvent.changeText(el, texto); await assentar(); };

const mockParams = {};
jest.mock('expo-router', () => {
  const router = { replace: jest.fn(), push: jest.fn(), back: jest.fn(), dismissAll: jest.fn(), canGoBack: jest.fn(() => true) };
  const React = require('react');
  return { router, useLocalSearchParams: () => mockParams, useFocusEffect: (fn) => React.useEffect(() => fn(), [fn]), Stack: () => null };
});
jest.mock('expo-keep-awake', () => ({ useKeepAwake: () => {} }));
jest.mock('../modules/bt-printer', () => null);
jest.mock('../src/lib/pin', () => ({ hashPin: async (p) => `h${p}`, conferirPin: async (p, h) => `h${p}` === h }));
jest.mock('../src/lib/arquivos', () => ({ compartilharTexto: jest.fn(async () => {}), escolherArquivoTexto: jest.fn(async () => null) }));
jest.mock('../src/lib/uuid', () => {
  let n = 0;
  return { uuid: () => `u${(n += 1)}`, agora: () => '2026-11-28T23:00:00.000Z' };
});
const mockBanco = { db: null };
jest.mock('../src/data/sqlite', () => ({
  abrirBanco: async () => {
    if (mockBanco.db) return mockBanco.db;
    const db = await require('./sqlite').abrirBanco();
    await require('../src/data/repo').migrar(db);
    mockBanco.db = db;
    return db;
  },
}));

const { router } = require('expo-router');
const { AppProvider, useApp } = require('../src/state/app');
const repo = require('../src/data/repo');

let appAtual;
function Sonda() {
  appAtual = useApp();
  return appAtual.simulacao ? <Text>{`SIMULADA:${appAtual.simulacao}`}</Text> : null;
}

function Pronto({ children }) {
  const { db } = useApp();
  return db ? children : null;
}

async function renderizar(Tela) {
  const r = render(<AppProvider><Sonda /><Pronto><Tela /></Pronto></AppProvider>);
  await assentar();
  return r;
}

const telas = {
  Pedidos: require('../src/app/index').default,
  Editor: require('../src/app/pedido/editar').default,
  Detalhe: require('../src/app/pedido/[id]').default,
  Menu: require('../src/app/menu').default,
  Cardapio: require('../src/app/cardapio/index').default,
  Categoria: require('../src/app/cardapio/categoria').default,
  Item: require('../src/app/cardapio/item').default,
  Grupo: require('../src/app/cardapio/grupo').default,
  Bairros: require('../src/app/bairros').default,
  Entregadores: require('../src/app/entregadores').default,
  Clientes: require('../src/app/clientes').default,
  Fechamento: require('../src/app/fechamento').default,
  Impressora: require('../src/app/impressora').default,
  Loja: require('../src/app/loja').default,
  Backup: require('../src/app/backup').default,
  Layout: require('../src/app/_layout').default,
};

// Alert: aperta o botão destrutivo (confirma excluir/descartar)
jest.spyOn(Alert, 'alert').mockImplementation((titulo, msg, botoes) => {
  const b = botoes?.find((x) => x.style === 'destructive');
  b?.onPress?.();
});

const limparParams = () => Object.keys(mockParams).forEach((k) => delete mockParams[k]);

describe('telas', () => {
  beforeEach(() => {
    limparParams();
    jest.clearAllMocks();
  });

  it('layout abre o banco', async () => {
    await renderizar(telas.Layout);
    expect(mockBanco.db).toBeTruthy();
  });

  it('pedidos: sem cardápio oferece o exemplo', async () => {
    await renderizar(telas.Pedidos);
    expect(screen.getByText('Comece pelo cardápio')).toBeTruthy();
    await toque(screen.getByText('Carregar cardápio de exemplo'));
    expect(screen.getByText(/Cardápio de exemplo carregado/)).toBeTruthy();
    expect(screen.getByText('Nenhum pedido em aberto')).toBeTruthy();
    await toque(screen.getByText('+ Novo pedido'));
    expect(router.push).toHaveBeenCalledWith('/pedido/editar');
  });

  it('novo pedido de delivery: lanche com opções, pizza meio a meio, cliente, bairro e troco', async () => {
    const { db } = mockBanco;
    await carregarSeVazio(db);
    await renderizar(telas.Editor);
    // lanche com grupo obrigatório: abre a montagem
    await toque(screen.getByText('X-Bacon'));
    expect(screen.getByText('Escolha: Ponto da carne')).toBeTruthy();
    await toque(screen.getByText('Ao ponto'));
    await toque(screen.getByText('Bacon'));
    await toque(screen.getByText('Bacon'));
    await toque(screen.getByText(/Adicionar · R\$ 36,00/));
    // pizza grande com 2 sabores: cobra a mais cara (Quatro queijos 64,00) + borda 9,00
    await toque(screen.getByText('Pizzas'));
    await toque(screen.getByText('Pizza Grande'));
    await toque(screen.getByText('Calabresa'));
    await toque(screen.getByText('Quatro queijos'));
    await toque(screen.getByText('Borda de catupiry'));
    await toque(screen.getByText(/Adicionar · R\$ 73,00/));
    // bebida sem opções entra direto, e de novo soma na mesma linha
    await toque(screen.getByText('Bebidas'));
    await toque(screen.getByText('Refrigerante 2 L'));
    await toque(screen.getByText('Refrigerante 2 L'));
    expect(screen.getByText('R$ 137,00')).toBeTruthy();
    await toque(screen.getByText('Continuar ›'));

    await toque(screen.getByText('🛵 Delivery'));
    await toque(screen.getByText(/Salvar pedido/));
    expect(screen.getByText('Escolha o bairro da entrega.')).toBeTruthy();
    await digitar(screen.getByPlaceholderText('(35) 99999-9999'), '35999991111');
    await digitar(screen.getByPlaceholderText('Nome do cliente'), 'Maria');
    await toque(screen.getByText('Vila Nova'));
    await digitar(screen.getByPlaceholderText('Rua das Flores, 120'), 'Rua A, 10');
    await toque(screen.getByText('Dinheiro'));
    await toque(screen.getByText('R$ 200,00'));
    expect(screen.getByText('Levar troco de R$ 56,00')).toBeTruthy(); // 137 + 7 de entrega = 144
    await toque(screen.getByText(/Salvar pedido · R\$ 144,00/));
    expect(router.replace).toHaveBeenCalledWith({ pathname: '/pedido/[id]', params: expect.objectContaining({ novo: '1' }) });
    const [p] = await repo.listarPedidos(db, '2026-11-28');
    expect(p).toMatchObject({ numero: 1, tipo: 'delivery', total_centavos: 14400, bairro_nome: 'Vila Nova', troco_para_centavos: 20000 });
    expect(p.linhas.map((l) => [l.nome, l.quantidade])).toEqual([['X-Bacon', 1], ['Pizza Grande 2 sabores', 1], ['Refrigerante 2 L', 2]]);
    expect(await repo.buscarCliente(db, '35999991111')).toMatchObject({ nome: 'Maria', logradouro: 'Rua A, 10' });
  });

  it('cliente conhecido: telefone preenche endereço e oferece repetir', async () => {
    await renderizar(telas.Editor);
    await toque(screen.getByText('Lanches'));
    await toque(screen.getByText('X-Burger'));
    await toque(screen.getByText('Bem passado'));
    await toque(screen.getByText(/Adicionar · /));
    await toque(screen.getByText('Continuar ›'));
    await toque(screen.getByText('🛵 Delivery'));
    await digitar(screen.getByPlaceholderText('(35) 99999-9999'), '(35) 99999-1111');
    expect(screen.getByText(/Cliente Maria/)).toBeTruthy();
    expect(screen.getByDisplayValue('Rua A, 10')).toBeTruthy();
    await toque(screen.getByText(/Repetir último pedido/));
    expect(screen.getByText('Pizza Grande 2 sabores')).toBeTruthy();
    await toque(screen.getByText('Já está pago'));
    await toque(screen.getByText(/Salvar pedido/));
    expect(router.replace).toHaveBeenCalled();
  });

  it('detalhe: avança status, imprime as vias na simulada, marca pago, cancela e reabre', async () => {
    const [, p] = await repo.listarPedidos(mockBanco.db, '2026-11-28');
    mockParams.id = p.id;
    await renderizar(telas.Detalhe);
    expect(screen.getByText('Pedido #001')).toBeTruthy();
    await toque(screen.getByText('Iniciar preparo'));
    expect(screen.getByText('Marcar como pronto')).toBeTruthy();
    await toque(screen.getByText('Entrega'));
    expect(screen.getByText(/SIMULADA:.*CUPOM DE ENTREGA/s)).toBeTruthy();
    expect(screen.getByText(/LEVAR TROCO/)).toBeTruthy();
    await toque(screen.getByText('Cozinha'));
    await toque(screen.getByText('Pedido'));
    expect(screen.getByText('Pedido enviado para a impressora.')).toBeTruthy();
    await toque(screen.getByText('Marcar como pago'));
    expect(screen.getByText('Desmarcar como pago')).toBeTruthy();
    await toque(screen.getByText('Cancelar pedido'));
    await toque(within(screen.getByText('Cancelar pedido #001?').parent.parent).getAllByText('Cancelar pedido')[0]);
    expect(screen.getByText(/Pedido cancelado/)).toBeTruthy();
    await toque(screen.getByText('Reabrir pedido'));
    expect(screen.getByText('Iniciar preparo')).toBeTruthy();
    await toque(screen.getByText('Repetir este pedido'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/pedido/editar', params: { repetir: p.id } });
  });

  it('editar pedido existente e repetir', async () => {
    const [, p] = await repo.listarPedidos(mockBanco.db, '2026-11-28');
    mockParams.id = p.id;
    await renderizar(telas.Editor);
    expect(screen.getByText('Editar pedido #001')).toBeTruthy();
    await toque(screen.getAllByText('Remover')[2]);
    await toque(screen.getByText(/Salvar alterações · R\$ 116,00/));
    expect((await repo.obterPedido(mockBanco.db, p.id)).total_centavos).toBe(11600);
    limparParams();
    mockParams.repetir = p.id;
    await renderizar(telas.Editor);
    expect(screen.getByText('Novo pedido')).toBeTruthy();
    expect(screen.getByText(/Salvar pedido · R\$ 116,00/)).toBeTruthy();
  });

  it('lista de pedidos: avança pelo cartão, filtra e busca', async () => {
    await renderizar(telas.Pedidos);
    expect(screen.getByText('Abertos 2')).toBeTruthy();
    await digitar(screen.getByPlaceholderText('Buscar nº, nome, telefone ou mesa'), '2');
    expect(screen.queryByText('#001')).toBeNull();
    await digitar(screen.getByPlaceholderText('Buscar nº, nome, telefone ou mesa'), '');
    await toque(screen.getAllByText('Em preparo ›')[0]);
    await toque(screen.getByText('Todos 2'));
    expect(screen.getByText('#001')).toBeTruthy();
  });

  it('fechamento: resumo, impressão e CSV', async () => {
    const total = (await repo.listarPedidos(mockBanco.db, '2026-11-28')).reduce((a, p) => a + p.total_centavos, 0);
    await renderizar(telas.Fechamento);
    expect(screen.getAllByText(require('../src/domain/money').formatBRL(total)).length).toBeGreaterThan(0);
    await toque(screen.getByText('Imprimir resumo do dia'));
    expect(screen.getByText(/SIMULADA:.*FECHAMENTO DO DIA/s)).toBeTruthy();
    await toque(screen.getByText('CSV do dia'));
    await toque(screen.getByText('CSV do mês'));
    expect(require('../src/lib/arquivos').compartilharTexto).toHaveBeenCalledTimes(2);
    await toque(screen.getByLabelText('Dia anterior'));
    expect(screen.getByText('Nenhum pedido neste dia.')).toBeTruthy();
  });

  it('cardápio: lista, categoria de pizza, item, grupo', async () => {
    await renderizar(telas.Cardapio);
    expect(screen.getByText('Quatro queijos')).toBeTruthy();
    await toque(screen.getAllByLabelText('Descer')[0]);
    await toque(screen.getByText('Adicionais e opções'));
    expect(screen.getByText('Ponto da carne')).toBeTruthy();

    await renderizar(telas.Categoria);
    await digitar(screen.getByPlaceholderText('Ex.: Lanches, Pizzas, Bebidas'), 'Esfihas');
    await toque(screen.getByText('Pizza'));
    expect(screen.getAllByPlaceholderText('Grande')).toHaveLength(3);
    await toque(screen.getByText('Salvar categoria'));
    expect(appAtual.cardapio.categorias.map((c) => c.nome)).toContain('Esfihas');

    const pizzas = appAtual.cardapio.categorias.find((c) => c.nome === 'Pizzas');
    limparParams();
    mockParams.categoria = pizzas.id;
    await renderizar(telas.Item);
    await toque(screen.getByText('Salvar'));
    expect(screen.getByText('Informe o preço em pelo menos um tamanho.')).toBeTruthy();
    await digitar(screen.getByPlaceholderText('Calabresa'), 'Marguerita');
    await digitar(screen.getAllByPlaceholderText('Não vende')[2], '5900');
    await toque(screen.getByText('Salvar'));
    expect(appAtual.cardapio.itens.find((i) => i.nome === 'Marguerita').precos).toEqual({ [pizzas.tamanhos[2].id]: 5900 });

    limparParams();
    await renderizar(telas.Grupo);
    await digitar(screen.getByPlaceholderText('Adicionais'), 'Molhos');
    await digitar(screen.getByPlaceholderText('Bacon'), 'Alho');
    await toque(screen.getByText('Preço por tamanho de pizza'));
    await toque(screen.getByText('Salvar grupo'));
    expect(appAtual.cardapio.grupos.map((g) => g.nome)).toContain('Molhos');
  });

  it('bairros, entregadores e clientes', async () => {
    await renderizar(telas.Bairros);
    await toque(screen.getByText('+ Novo bairro'));
    await digitar(screen.getAllByDisplayValue('')[0], 'Centro Novo');
    await toque(screen.getByText('Salvar'));
    expect(screen.getByText('Centro Novo')).toBeTruthy();
    await toque(screen.getByText('Centro Novo'));
    await toque(screen.getByText('Excluir'));
    expect(screen.queryByText('Centro Novo')).toBeNull();

    await renderizar(telas.Entregadores);
    await toque(screen.getByText('+ Novo entregador'));
    await digitar(screen.getAllByDisplayValue('')[0], 'Zé');
    await toque(screen.getByText('Salvar'));
    expect(screen.getByText('Zé')).toBeTruthy();

    await renderizar(telas.Clientes);
    await toque(screen.getByText('Maria'));
    await toque(screen.getByText('Novo pedido para este cliente'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/pedido/editar', params: { tipo: 'delivery', telefone: '35999991111' } });
  });

  it('impressora, loja com PIN, menu pedindo PIN e backup', async () => {
    await renderizar(telas.Impressora);
    await toque(screen.getByText('Imprimir página de teste'));
    expect(screen.getByText(/SIMULADA:.*PAGINA DE TESTE/s)).toBeTruthy();
    await toque(screen.getByText('Imprimir o pedido'));
    expect(appAtual.impressoraCfg.imprimir_ao_salvar).toBe(true);

    await renderizar(telas.Loja);
    await digitar(screen.getByPlaceholderText('Pizzaria do Bairro'), 'Pizzaria do Julio');
    await toque(screen.getByText('Salvar'));
    expect(appAtual.loja.nome).toBe('Pizzaria do Julio');
    const [pin, pin2] = screen.getAllByDisplayValue('').slice(-2);
    await digitar(pin, '1234');
    await digitar(pin2, '1234');
    await toque(screen.getByText('Definir PIN'));
    expect(appAtual.operacao.pin_hash).toBe('h1234');
    await toque(screen.getByText('Salvar'));
    expect(appAtual.operacao.pin_hash).toBe('h1234');

    await renderizar(telas.Menu);
    let liberado;
    await act(async () => { appAtual.exigirPin('teste').then((v) => { liberado = v; }); await esperar(); });
    expect(appAtual.pinPedido.motivo).toBe('teste');
    await act(async () => { expect(await appAtual.responderPin('9999')).toBe(false); });
    await act(async () => { expect(await appAtual.responderPin('1234')).toBe(true); });
    expect(liberado).toBe(true);
    await toque(screen.getByText('Cardápio'));
    expect(router.push).toHaveBeenCalledWith('/cardapio');

    await renderizar(telas.Backup);
    await toque(screen.getByText('Gerar e compartilhar backup'));
    expect(screen.getByText(/Backup gerado: 2 pedido/)).toBeTruthy();
    await toque(screen.getByText('Escolher arquivo de backup'));
    await toque(screen.getByText('Apagar tudo e começar do zero'));
    expect(router.replace).toHaveBeenCalledWith('/');
    expect(appAtual.cardapio.itens).toEqual([]);
    expect(appAtual.loja.nome).toBe('');
    expect(appAtual.operacao.pin_hash).toBeNull();
    expect(await repo.listarPedidos(mockBanco.db, '2026-11-28')).toEqual([]);
  });
});

async function carregarSeVazio(db) {
  const c = await repo.carregarCardapio(db);
  if (!c.itens.length) await require('../src/data/exemplo').carregarExemplo(db, () => Math.random().toString(36));
}

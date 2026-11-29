import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import BtPrinter from '../../modules/bt-printer';
import { abrirBanco } from '../data/sqlite';
import * as repo from '../data/repo';
import { diaOperacional } from '../domain/datas';
import { conferirPin } from '../lib/pin';
import { agora, uuid } from '../lib/uuid';
import { criarImpressora, SIMULADA } from '../print/impressora';
import { blocosCozinha, blocosEntrega, blocosPedido, blocosTeste } from '../print/layout';

export const LOJA_PADRAO = { nome: '', telefone: '', endereco: '', cidade: '', rodape: 'Obrigado pela preferência!' };
export const OPERACAO_PADRAO = { virada_hora: 5, taxa_servico_percentual: 10, taxa_servico_padrao: false, pin_hash: null };
export const IMPRESSAO_PADRAO = {
  endereco: null, nome: null, cortar: false, vias: 1, via_cozinha: false, imprimir_ao_salvar: false, entrega_ao_salvar: false, qr_mapa: true,
};
const DESBLOQUEIO_MS = 5 * 60 * 1000; // depois do PIN certo, 5 minutos sem pedir de novo

async function pedirPermissaoBluetooth() {
  if (Platform.OS !== 'android' || Platform.Version < 31) return true;
  const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT);
  return r === PermissionsAndroid.RESULTS.GRANTED;
}

const Contexto = createContext(null);

export function AppProvider({ children }) {
  const [db, setDb] = useState(null);
  const [erroBanco, setErroBanco] = useState(null);
  const [cardapio, setCardapio] = useState({ categorias: [], itens: [], grupos: [] });
  const [bairros, setBairros] = useState([]);
  const [entregadores, setEntregadores] = useState([]);
  const [loja, setLoja] = useState(LOJA_PADRAO);
  const [operacao, setOperacao] = useState(OPERACAO_PADRAO);
  const [impressoraCfg, setImpressoraCfg] = useState(IMPRESSAO_PADRAO);
  const [simulacao, setSimulacao] = useState(null);
  const [pinPedido, setPinPedido] = useState(null); // { motivo, resolver }
  const desbloqueadoAte = useRef(0);

  const impressora = useMemo(
    () => criarImpressora({ nativo: BtPrinter, pedirPermissao: pedirPermissaoBluetooth, aoSimular: setSimulacao, opcoes: { cortar: impressoraCfg.cortar } }),
    [impressoraCfg.cortar],
  );

  const recarregarCardapio = useCallback(async (d = db) => setCardapio(await repo.carregarCardapio(d)), [db]);
  const recarregarCadastros = useCallback(async (d = db) => {
    setBairros(await repo.listarBairros(d));
    setEntregadores(await repo.listarEntregadores(d));
  }, [db]);

  async function carregarTudo(d) {
    setCardapio(await repo.carregarCardapio(d));
    setBairros(await repo.listarBairros(d));
    setEntregadores(await repo.listarEntregadores(d));
    setLoja({ ...LOJA_PADRAO, ...(await repo.ler(d, 'loja', {})) });
    setOperacao({ ...OPERACAO_PADRAO, ...(await repo.ler(d, 'operacao', {})) });
    setImpressoraCfg({ ...IMPRESSAO_PADRAO, ...(await repo.ler(d, 'impressao', {})) });
  }

  useEffect(() => {
    abrirBanco()
      .then(async (d) => {
        await carregarTudo(d);
        setDb(d);
      })
      .catch((err) => setErroBanco(err.message));
  }, []);

  async function salvarLoja(parcial) {
    const novo = { ...loja, ...parcial };
    await repo.gravar(db, 'loja', novo);
    setLoja(novo);
  }

  async function salvarOperacao(parcial) {
    const novo = { ...operacao, ...parcial };
    await repo.gravar(db, 'operacao', novo);
    setOperacao(novo);
  }

  async function configurarImpressora(parcial) {
    const novo = { ...impressoraCfg, ...parcial };
    await repo.gravar(db, 'impressao', novo);
    setImpressoraCfg(novo);
  }

  /** Depois de restaurar um backup: relê tudo do banco. */
  const recarregarTudo = () => carregarTudo(db);

  const hoje = () => diaOperacional(agora(), operacao.virada_hora);

  // ---- impressão

  async function imprimir(documentos) {
    await impressora.imprimir(impressoraCfg.endereco ?? SIMULADA.address, documentos);
  }

  /**
   * Imprime as vias pedidas do pedido. `quais`: 'pedido' (com as vias configuradas), 'cozinha', 'entrega'.
   * Devolve a mensagem de erro (ou null): o pedido já está salvo, a impressão é que falhou.
   */
  async function imprimirPedido(p, quais) {
    const docs = [];
    for (const q of quais) {
      if (q === 'pedido') for (let i = 0; i < Math.max(1, impressoraCfg.vias); i += 1) docs.push(blocosPedido(p, loja));
      if (q === 'cozinha') docs.push(blocosCozinha(p));
      if (q === 'entrega' && p.tipo === 'delivery') docs.push(blocosEntrega(p, loja, { qrMapa: impressoraCfg.qr_mapa }));
    }
    if (!docs.length) return null;
    try {
      await imprimir(docs);
      await repo.contarImpressao(db, p.id);
      return null;
    } catch (err) {
      return err.message;
    }
  }

  /** O que sai sozinho ao salvar um pedido novo, conforme as configurações. */
  function viasAoSalvar(p) {
    const quais = [];
    if (impressoraCfg.imprimir_ao_salvar) quais.push('pedido');
    if (impressoraCfg.via_cozinha && impressoraCfg.imprimir_ao_salvar) quais.push('cozinha');
    if (impressoraCfg.entrega_ao_salvar && p.tipo === 'delivery') quais.push('entrega');
    return quais;
  }

  const imprimirTeste = () => imprimir([blocosTeste(loja, impressoraCfg.nome ?? '', agora())]);

  // ---- PIN do gerente

  /** Pede o PIN (se houver um configurado) e resolve true quando liberado. */
  function exigirPin(motivo) {
    if (!operacao.pin_hash || Date.now() < desbloqueadoAte.current) return Promise.resolve(true);
    return new Promise((resolver) => setPinPedido({ motivo, resolver }));
  }

  async function responderPin(pin) {
    if (pin === null) {
      pinPedido?.resolver(false);
      setPinPedido(null);
      return true;
    }
    if (!(await conferirPin(pin, operacao.pin_hash))) return false;
    desbloqueadoAte.current = Date.now() + DESBLOQUEIO_MS;
    pinPedido?.resolver(true);
    setPinPedido(null);
    return true;
  }

  const valor = {
    db, erroBanco, cardapio, bairros, entregadores, loja, operacao, impressoraCfg, impressora, simulacao, pinPedido,
    uuid, agora, hoje,
    recarregarCardapio, recarregarCadastros, recarregarTudo, salvarLoja, salvarOperacao, configurarImpressora,
    imprimir, imprimirPedido, viasAoSalvar, imprimirTeste, fecharSimulacao: () => setSimulacao(null),
    exigirPin, responderPin,
  };
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export const useApp = () => useContext(Contexto);

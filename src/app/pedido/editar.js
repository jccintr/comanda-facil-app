import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, BackHandler, Pressable, ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { useApp } from '../../state/app';
import * as repo from '../../data/repo';
import { aPartirDe, categoriasVendaveis, detalhesLinha, gruposAplicaveis, itensDaCategoria, mesmaMontagem, montarLinha, saboresNoTamanho } from '../../domain/cardapio';
import { formatBRL } from '../../domain/money';
import {
  ajustarStatusAoTipo, calcularTotais, FORMAS, formatarTelefone, pedidoVazio, repetirPedido, somenteDigitos, TIPOS, troco, unidades, validarPedido, volumes,
} from '../../domain/pedido';
import { numeroPedido } from '../../print/layout';
import { Aviso, Bordas, Botao, Campo, CampoValor, Carregando, Cartao, Chips, Contador, Interruptor, Linha, s, Secao } from '../../ui/componentes';
import { Montagem } from '../../ui/Montagem';
import { cores, corTipo, espaco } from '../../ui/tema';

const opcoesTipo = Object.entries(TIPOS).map(([valor, t]) => ({ valor, rotulo: `${t.icone} ${t.rotulo}`, cor: corTipo[valor] }));
const opcoesForma = Object.entries(FORMAS).map(([valor, rotulo]) => ({ valor, rotulo }));

function BotaoProduto({ titulo, detalhe, preco, quantidade, onPress, onLongPress }) {
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} delayLongPress={350}
      style={({ pressed }) => ({
        width: '48.5%', minHeight: 86, borderRadius: 12, padding: espaco(3), justifyContent: 'space-between', gap: espaco(1),
        backgroundColor: quantidade ? cores.selecionado : cores.superficie, borderWidth: 2, borderColor: quantidade ? cores.primaria : cores.borda,
        opacity: pressed ? 0.7 : 1,
      })}>
      <Text style={{ fontSize: 16, fontWeight: '800', color: cores.texto }} numberOfLines={2}>{titulo}</Text>
      {detalhe ? <Text style={{ fontSize: 12, color: cores.suave }} numberOfLines={1}>{detalhe}</Text> : null}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ color: cores.suave, fontSize: 14, fontWeight: '600' }}>{preco}</Text>
        {quantidade ? (
          <View style={{ backgroundColor: cores.primaria, borderRadius: 12, minWidth: 26, paddingHorizontal: 6, alignItems: 'center' }}>
            <Text style={{ color: cores.destaque, fontWeight: '900' }}>{quantidade}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

function LinhaItem({ linha, onQuantidade, onEditar, onRemover }) {
  return (
    <View style={{ paddingVertical: espaco(3), borderBottomWidth: 1, borderColor: cores.borda, gap: espaco(2) }}>
      <Pressable onPress={onEditar} style={{ flexDirection: 'row', gap: espaco(2) }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 16, fontWeight: '800', color: cores.texto }}>{linha.nome}</Text>
          {detalhesLinha(linha).map((d) => <Text key={d.texto} style={{ color: cores.suave }}>{d.texto}</Text>)}
          {linha.observacao ? <Text style={{ color: cores.aviso, fontWeight: '600' }}>Obs: {linha.observacao}</Text> : null}
        </View>
        <Text style={{ fontSize: 16, fontWeight: '800', color: cores.texto }}>{formatBRL(linha.preco_unitario_centavos * linha.quantidade)}</Text>
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco(3) }}>
        <Contador pequeno valor={linha.quantidade} minimo={1} onChange={onQuantidade} />
        <Text style={{ color: cores.suave, flex: 1 }}>{formatBRL(linha.preco_unitario_centavos)} cada</Text>
        <Pressable onPress={onEditar} hitSlop={8}><Text style={{ color: cores.info, fontWeight: '700' }}>Editar</Text></Pressable>
        <Pressable onPress={onRemover} hitSlop={8} accessibilityLabel={`Remover ${linha.nome}`}><Text style={{ color: cores.perigo, fontWeight: '700' }}>Remover</Text></Pressable>
      </View>
    </View>
  );
}

export default function Editor() {
  useKeepAwake();
  const params = useLocalSearchParams();
  const app = useApp();
  const { db, cardapio, bairros, entregadores, operacao, uuid, agora } = app;
  const [pedido, setPedido] = useState(null);
  const [etapa, setEtapa] = useState('itens');
  const [categoriaId, setCategoriaId] = useState(null);
  const [alvo, setAlvo] = useState(null);
  const [erros, setErros] = useState([]);
  const [salvando, setSalvando] = useState(false);
  const [clienteAchado, setClienteAchado] = useState(null);
  const [filtroBairro, setFiltroBairro] = useState('');
  const original = useRef(null);
  const editando = Boolean(params.id);

  const categorias = useMemo(() => categoriasVendaveis(cardapio), [cardapio]);
  useEffect(() => {
    if (!categoriaId && categorias.length) setCategoriaId(categorias[0].id);
  }, [categorias, categoriaId]);

  useEffect(() => {
    (async () => {
      const padraoServico = operacao.taxa_servico_padrao ? operacao.taxa_servico_percentual : 0;
      let p;
      if (params.id) p = await repo.obterPedido(db, params.id);
      else if (params.repetir) {
        const base = await repo.obterPedido(db, params.repetir);
        p = base ? repetirPedido(base, uuid) : null;
      }
      p ??= pedidoVazio(params.tipo ?? 'retirada', { taxaServico: padraoServico });
      if (p.tipo !== 'local' && !p.id) p.taxa_servico_percentual = padraoServico;
      original.current = JSON.stringify(p);
      // veio da tela de clientes: já preenche com os dados dele
      if (params.telefone) {
        const c = await repo.buscarCliente(db, params.telefone);
        const bairro = bairros.find((b) => b.id === c?.bairro_id && b.ativo);
        if (c) {
          p = {
            ...p, cliente_telefone: c.telefone, cliente_nome: c.nome, logradouro: c.logradouro, complemento: c.complemento,
            ...(bairro ? { bairro_id: bairro.id, bairro_nome: bairro.nome, taxa_entrega_centavos: bairro.taxa_centavos } : {}),
          };
        }
      }
      setPedido(p);
      if (params.id || params.repetir) setEtapa('dados');
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const mudou = () => pedido && JSON.stringify(pedido) !== original.current;

  const sair = useCallback(() => {
    if (!mudou()) return router.back();
    Alert.alert('Descartar pedido?', editando ? 'As alterações não salvas serão perdidas.' : 'Os itens escolhidos serão perdidos.', [
      { text: 'Continuar editando', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: () => router.back() },
    ]);
    return true;
  }, [pedido, editando]); // eslint-disable-line react-hooks/exhaustive-deps

  // botão voltar do Android: dos dados volta para os itens; dos itens pergunta antes de descartar
  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (alvo) { setAlvo(null); return true; }
      if (etapa === 'dados' && !editando) { setEtapa('itens'); return true; }
      sair();
      return true;
    });
    return () => sub.remove();
  }, [etapa, alvo, sair, editando]));

  if (!pedido) return <Bordas><Carregando /></Bordas>;

  const mudar = (parcial) => {
    setErros([]);
    setPedido((p) => ({ ...p, ...parcial }));
  };
  const totais = calcularTotais(pedido);
  const qtdItem = (itemId) => pedido.linhas.filter((l) => l.item_id === itemId).reduce((a, l) => a + l.quantidade, 0);
  const qtdTamanho = (tamId) => pedido.linhas.filter((l) => l.tamanho_id === tamId).reduce((a, l) => a + l.quantidade, 0);

  function adicionarLinha(linha) {
    setPedido((p) => {
      const existente = p.linhas.findIndex((l) => l.uid === linha.uid);
      if (existente >= 0) return { ...p, linhas: p.linhas.map((l, i) => (i === existente ? linha : l)) };
      const igual = p.linhas.findIndex((l) => mesmaMontagem(l, linha));
      if (igual >= 0) return { ...p, linhas: p.linhas.map((l, i) => (i === igual ? { ...l, quantidade: l.quantidade + linha.quantidade } : l)) };
      return { ...p, linhas: [...p.linhas, linha] };
    });
    setAlvo(null);
    setErros([]);
  }

  function tocarItem(categoria, item, sempreAbrir = false) {
    if (!sempreAbrir && !gruposAplicaveis(cardapio, categoria, item).length) {
      adicionarLinha(montarLinha(cardapio, { uid: uuid(), categoria, item }));
    } else setAlvo({ categoria, item });
  }

  function editarLinha(linha) {
    const categoria = cardapio.categorias.find((c) => c.id === linha.categoria_id);
    const item = linha.item_id ? cardapio.itens.find((i) => i.id === linha.item_id) : null;
    const tamanho = categoria?.tamanhos.find((t) => t.id === linha.tamanho_id);
    if (!categoria || (linha.tipo === 'pizza' ? !tamanho : !item)) {
      Alert.alert('Item fora do cardápio', 'Este item foi alterado ou excluído do cardápio. Dá para mudar a quantidade ou remover, mas não remontar.');
      return;
    }
    setAlvo({ categoria, item, tamanho, linha });
  }

  async function aoDigitarTelefone(t) {
    const tel = formatarTelefone(t);
    mudar({ cliente_telefone: tel });
    setClienteAchado(null);
    if (somenteDigitos(tel).length < 10 || editando) return;
    const c = await repo.buscarCliente(db, tel);
    if (!c) return;
    const ultimos = await repo.pedidosDoCliente(db, tel, 1);
    setClienteAchado({ ...c, ultimo: ultimos[0] ?? null });
    const bairro = bairros.find((b) => b.id === c.bairro_id && b.ativo);
    setPedido((p) => ({
      ...p,
      cliente_nome: p.cliente_nome || c.nome,
      ...(p.tipo === 'delivery' && !p.logradouro ? {
        logradouro: c.logradouro, complemento: c.complemento,
        ...(bairro ? { bairro_id: bairro.id, bairro_nome: bairro.nome, taxa_entrega_centavos: bairro.taxa_centavos } : {}),
      } : {}),
    }));
  }

  function repetirUltimo() {
    const u = clienteAchado.ultimo;
    setPedido((p) => ({ ...p, linhas: [...p.linhas, ...u.linhas.map((l) => ({ ...l, uid: uuid() }))] }));
    setClienteAchado({ ...clienteAchado, ultimo: null });
  }

  function mudarTipo(tipo) {
    const parcial = { tipo, status: ajustarStatusAoTipo(pedido.status, tipo) };
    if (tipo === 'local' && !pedido.taxa_servico_percentual && operacao.taxa_servico_padrao) parcial.taxa_servico_percentual = operacao.taxa_servico_percentual;
    mudar(parcial);
  }

  function escolherBairro(id) {
    const b = bairros.find((x) => x.id === id);
    mudar(b ? { bairro_id: b.id, bairro_nome: b.nome, taxa_entrega_centavos: b.taxa_centavos } : { bairro_id: null, bairro_nome: '', taxa_entrega_centavos: 0 });
  }

  async function salvar() {
    const e = validarPedido(pedido);
    setErros(e);
    if (e.length) return;
    setSalvando(true);
    try {
      const salvo = await repo.salvarPedido(db, pedido, { uuid, agora: agora(), virada: operacao.virada_hora });
      let erroImpressao = null;
      if (!editando) erroImpressao = await app.imprimirPedido(salvo, app.viasAoSalvar(salvo));
      original.current = JSON.stringify(pedido);
      router.replace({ pathname: '/pedido/[id]', params: { id: salvo.id, ...(erroImpressao ? { erroImpressao } : {}), ...(editando ? {} : { novo: '1' }) } });
    } catch (err) {
      setErros([err.message]);
      setSalvando(false);
    }
  }

  const titulo = editando ? `Editar pedido #${numeroPedido(pedido.numero)}` : 'Novo pedido';
  const categoria = categorias.find((c) => c.id === categoriaId);
  const bairrosAtivos = bairros.filter((b) => b.ativo || b.id === pedido.bairro_id);
  const bairrosVisiveis = filtroBairro ? bairrosAtivos.filter((b) => b.nome.toLowerCase().includes(filtroBairro.toLowerCase())) : bairrosAtivos;
  const entregadoresAtivos = entregadores.filter((x) => x.ativo || x.id === pedido.entregador_id);
  const trocoValor = troco(pedido, totais.total);
  const notas = [5000, 10000, 20000].filter((n) => n > totais.total);

  const cabecalho = (
    <View style={s.cabecalho}>
      <Pressable onPress={sair} hitSlop={12} accessibilityLabel="Voltar"><Text style={{ fontSize: 34, lineHeight: 34, color: cores.texto }}>‹</Text></Pressable>
      <View style={{ flex: 1 }}>
        <Text style={s.titulo} numberOfLines={1}>{titulo}</Text>
        <Text style={s.subtitulo}>{etapa === 'itens' ? 'Toque nos itens · segure para observação' : 'Cliente, entrega e pagamento'}</Text>
      </View>
    </View>
  );

  return (
    <Bordas>
      {cabecalho}
      {etapa === 'itens' ? (
        <>
          <View style={{ paddingHorizontal: espaco(4), paddingTop: espaco(3), gap: espaco(3) }}>
            <Chips opcoes={opcoesTipo} valor={pedido.tipo} onChange={mudarTipo} />
            <Chips rolar opcoes={categorias.map((c) => ({ valor: c.id, rotulo: c.nome }))} valor={categoriaId} onChange={setCategoriaId} />
          </View>
          <ScrollView contentContainerStyle={{ padding: espaco(4), flexDirection: 'row', flexWrap: 'wrap', gap: espaco(3), justifyContent: 'space-between' }}>
            {categoria?.tipo === 'pizza'
              ? categoria.tamanhos.filter((t) => saboresNoTamanho(cardapio, categoria.id, t.id).length).map((t) => (
                <BotaoProduto key={t.id} titulo={`Pizza ${t.nome}`} quantidade={qtdTamanho(t.id)}
                  detalhe={t.max_sabores > 1 ? `até ${t.max_sabores} sabores` : '1 sabor'}
                  preco={`a partir de ${formatBRL(aPartirDe(cardapio, categoria.id, t.id))}`}
                  onPress={() => setAlvo({ categoria, tamanho: t })} />
              ))
              : categoria ? itensDaCategoria(cardapio, categoria.id).map((i) => (
                <BotaoProduto key={i.id} titulo={i.nome} detalhe={gruposAplicaveis(cardapio, categoria, i).length ? 'com opções' : null}
                  preco={formatBRL(i.preco_centavos)} quantidade={qtdItem(i.id)}
                  onPress={() => tocarItem(categoria, i)} onLongPress={() => tocarItem(categoria, i, true)} />
              )) : null}
          </ScrollView>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco(3), padding: espaco(4), backgroundColor: cores.primaria }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: '#fffb' }}>{unidades(pedido.linhas)} {unidades(pedido.linhas) === 1 ? 'item' : 'itens'}</Text>
              <Text style={{ color: cores.destaque, fontSize: 22, fontWeight: '900' }}>{formatBRL(totais.subtotal)}</Text>
            </View>
            <Botao variante="destaque" grande desabilitado={!pedido.linhas.length} onPress={() => setEtapa('dados')} style={{ minWidth: 160 }}>
              <Text style={{ fontSize: 18, fontWeight: '900', color: cores.destaqueTexto }}>Continuar ›</Text>
            </Botao>
          </View>
        </>
      ) : (
        <>
          <ScrollView contentContainerStyle={[s.conteudo, { paddingBottom: espaco(6) }]} keyboardShouldPersistTaps="handled">
            <Chips grande opcoes={opcoesTipo} valor={pedido.tipo} onChange={mudarTipo} />

            <Secao titulo="Itens" direita={<Pressable onPress={() => setEtapa('itens')} hitSlop={8}><Text style={{ color: cores.info, fontWeight: '800' }}>+ Adicionar itens</Text></Pressable>} />
            <Cartao style={{ paddingVertical: 0 }}>
              {pedido.linhas.length ? pedido.linhas.map((l) => (
                <LinhaItem key={l.uid} linha={l}
                  onQuantidade={(q) => mudar({ linhas: pedido.linhas.map((x) => (x.uid === l.uid ? { ...x, quantidade: q } : x)) })}
                  onEditar={() => editarLinha(l)}
                  onRemover={() => mudar({ linhas: pedido.linhas.filter((x) => x.uid !== l.uid) })} />
              )) : <Text style={{ color: cores.suave, paddingVertical: espaco(4) }}>Nenhum item. Toque em “+ Adicionar itens”.</Text>}
            </Cartao>

            <Secao titulo={pedido.tipo === 'local' ? 'Mesa e cliente' : 'Cliente'} />
            {pedido.tipo === 'local' ? <Campo rotulo="Mesa / comanda" value={pedido.mesa} onChangeText={(t) => mudar({ mesa: t })} placeholder="Ex.: 5" /> : null}
            {pedido.tipo !== 'local' ? (
              <Campo rotulo={pedido.tipo === 'delivery' ? 'Telefone (com DDD)' : 'Telefone (opcional)'} value={formatarTelefone(pedido.cliente_telefone)}
                onChangeText={aoDigitarTelefone} keyboardType="phone-pad" placeholder="(35) 99999-9999" />
            ) : null}
            {clienteAchado ? (
              <View style={{ gap: espaco(2), marginTop: -espaco(2) }}>
                <Aviso tipo="sucesso">Cliente {clienteAchado.nome || 'conhecido'} · {clienteAchado.pedidos} pedido(s). Dados preenchidos com o último endereço.</Aviso>
                {clienteAchado.ultimo ? (
                  <Botao variante="secundario" titulo={`Repetir último pedido (${clienteAchado.ultimo.linhas.map((l) => `${l.quantidade}x ${l.nome}`).join(', ')})`.slice(0, 90)} onPress={repetirUltimo} />
                ) : null}
              </View>
            ) : null}
            <Campo rotulo={pedido.tipo === 'retirada' ? 'Nome (para chamar no balcão)' : 'Nome'} value={pedido.cliente_nome} onChangeText={(t) => mudar({ cliente_nome: t })}
              autoCapitalize="words" placeholder="Nome do cliente" />

            {pedido.tipo === 'delivery' ? (
              <>
                <Secao titulo="Entrega" />
                <Text style={s.rotulo}>Bairro</Text>
                {bairrosAtivos.length > 12 ? <Campo value={filtroBairro} onChangeText={setFiltroBairro} placeholder="Filtrar bairros" /> : null}
                {bairrosAtivos.length ? (
                  <Chips valor={pedido.bairro_id} onChange={escolherBairro}
                    opcoes={bairrosVisiveis.map((b) => ({ valor: b.id, rotulo: b.nome, detalhe: b.taxa_centavos ? formatBRL(b.taxa_centavos) : 'grátis' }))} />
                ) : (
                  <Aviso tipo="aviso">Nenhum bairro cadastrado. Cadastre em Menu › Bairros e taxas.</Aviso>
                )}
                <Campo rotulo="Endereço (rua e número)" value={pedido.logradouro} onChangeText={(t) => mudar({ logradouro: t })} placeholder="Rua das Flores, 120" />
                <Campo rotulo="Complemento / referência" value={pedido.complemento} onChangeText={(t) => mudar({ complemento: t })} placeholder="Apto 3, perto da padaria" />
                <Interruptor rotulo="Entrega grátis" detalhe={pedido.bairro_id ? `Taxa do bairro: ${formatBRL(pedido.taxa_entrega_centavos)}` : 'Sem cobrar a taxa do bairro'}
                  valor={pedido.entrega_gratis} onChange={(v) => mudar({ entrega_gratis: v })} />
                {entregadoresAtivos.length ? (
                  <>
                    <Text style={s.rotulo}>Entregador (opcional)</Text>
                    <Chips permitirNenhum valor={pedido.entregador_id}
                      onChange={(id) => mudar({ entregador_id: id, entregador_nome: entregadores.find((x) => x.id === id)?.nome ?? '' })}
                      opcoes={entregadoresAtivos.map((x) => ({ valor: x.id, rotulo: x.nome }))} />
                  </>
                ) : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <View>
                    <Text style={{ fontWeight: '700', color: cores.texto }}>Volumes para o entregador</Text>
                    <Text style={{ color: cores.suave, fontSize: 13 }}>
                      {pedido.volumes_ajuste === null ? 'Contado pelos itens' : 'Ajustado à mão · '}
                      {pedido.volumes_ajuste !== null ? <Text onPress={() => mudar({ volumes_ajuste: null })} style={{ color: cores.info }}>voltar ao automático</Text> : null}
                    </Text>
                  </View>
                  <Contador pequeno valor={volumes(pedido)} minimo={1} onChange={(v) => mudar({ volumes_ajuste: v })} />
                </View>
              </>
            ) : null}

            {pedido.tipo === 'local' ? (
              <Interruptor rotulo={`Cobrar taxa de serviço (${operacao.taxa_servico_percentual}%)`} valor={pedido.taxa_servico_percentual > 0}
                onChange={(v) => mudar({ taxa_servico_percentual: v ? operacao.taxa_servico_percentual : 0 })} />
            ) : null}

            <Secao titulo="Pagamento" />
            <Chips permitirNenhum opcoes={opcoesForma} valor={pedido.forma_pagamento} onChange={(f) => mudar({ forma_pagamento: f, ...(f !== 'dinheiro' ? { troco_para_centavos: 0 } : {}) })} />
            {pedido.forma_pagamento === 'dinheiro' && !pedido.pago ? (
              <>
                <CampoValor rotulo="Troco para" valor={pedido.troco_para_centavos} onChange={(v) => mudar({ troco_para_centavos: v })} placeholder="Sem troco" />
                <Chips valor={pedido.troco_para_centavos} onChange={(v) => mudar({ troco_para_centavos: v })}
                  opcoes={[{ valor: 0, rotulo: 'Sem troco' }, ...notas.map((n) => ({ valor: n, rotulo: formatBRL(n) }))]} />
                {trocoValor ? <Text style={{ fontWeight: '800', color: cores.texto }}>Levar troco de {formatBRL(trocoValor)}</Text> : null}
              </>
            ) : null}
            <Interruptor rotulo="Já está pago" detalhe="Pago antes (Pix, cartão no balcão). O entregador não cobra." valor={pedido.pago} onChange={(v) => mudar({ pago: v })} />
            <CampoValor rotulo="Desconto (R$)" valor={pedido.desconto_centavos} onChange={(v) => mudar({ desconto_centavos: v })} placeholder="Sem desconto" />
            <Campo rotulo="Observação do pedido" value={pedido.observacao} onChangeText={(t) => mudar({ observacao: t })} placeholder="Ex.: tocar o interfone 2x" multiline />

            <Cartao>
              <Linha rotulo="Itens" valor={formatBRL(totais.subtotal)} />
              {pedido.tipo === 'delivery' ? <Linha rotulo="Taxa de entrega" valor={pedido.entrega_gratis ? 'Grátis' : formatBRL(totais.taxaEntrega)} /> : null}
              {totais.desconto ? <Linha rotulo="Desconto" valor={`- ${formatBRL(totais.desconto)}`} /> : null}
              {totais.taxaServico ? <Linha rotulo={`Taxa de serviço (${pedido.taxa_servico_percentual}%)`} valor={formatBRL(totais.taxaServico)} /> : null}
              <Linha rotulo="Total" valor={formatBRL(totais.total)} forte />
            </Cartao>
          </ScrollView>
          <View style={{ padding: espaco(4), gap: espaco(2), borderTopWidth: 1, borderColor: cores.borda, backgroundColor: cores.superficie }}>
            {erros.map((e) => <Aviso key={e} tipo="perigo">{e}</Aviso>)}
            <Botao grande onPress={salvar} carregando={salvando}>
              <Text style={{ color: '#fff', fontSize: 19, fontWeight: '900' }}>
                {editando ? 'Salvar alterações' : 'Salvar pedido'} · {formatBRL(totais.total)}
              </Text>
            </Botao>
          </View>
        </>
      )}
      <Montagem alvo={alvo} cardapio={cardapio} uuid={uuid} onConfirmar={adicionarLinha} onFechar={() => setAlvo(null)} />
    </Bordas>
  );
}

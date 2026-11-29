import { useCallback, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useApp } from '../../state/app';
import * as repo from '../../data/repo';
import { detalhesLinha } from '../../domain/cardapio';
import { dataHoraCurta, horaCurta } from '../../domain/datas';
import { formatBRL } from '../../domain/money';
import {
  ACAO_STATUS, calcularTotais, etapas, formatarTelefone, proximoStatus, rotuloForma, STATUS, TIPOS, troco, volumes,
} from '../../domain/pedido';
import { numeroPedido } from '../../print/layout';
import { Aviso, Botao, Campo, Carregando, Cartao, Etiqueta, Janela, Linha, Secao, Tela, Bordas } from '../../ui/componentes';
import { cores, corStatus, corTipo, espaco } from '../../ui/tema';

/** Mensagem pronta para o WhatsApp do cliente, conforme o status. */
function mensagemWhats(p, loja) {
  const n = numeroPedido(p.numero);
  const de = loja.nome ? ` da ${loja.nome}` : '';
  if (p.status === 'entregue' || (p.tipo === 'delivery' && p.status === 'pronto')) return `Olá! Seu pedido #${n}${de} saiu para entrega.`;
  if (p.status === 'pronto') return `Olá! Seu pedido #${n}${de} está pronto para retirar.`;
  return `Olá! Recebemos seu pedido #${n}${de}. Total ${formatBRL(p.total_centavos)}.`;
}

export default function DetalhePedido() {
  const params = useLocalSearchParams();
  const app = useApp();
  const { db, agora, loja } = app;
  const [p, setP] = useState(null);
  const [msg, setMsg] = useState(params.erroImpressao ? { tipo: 'perigo', texto: `Pedido salvo, mas a impressão falhou: ${params.erroImpressao}` } : params.novo ? { tipo: 'sucesso', texto: 'Pedido salvo.' } : null);
  const [imprimindo, setImprimindo] = useState(null);
  const [cancelando, setCancelando] = useState(false);
  const [motivo, setMotivo] = useState('');

  const carregar = useCallback(async () => setP(await repo.obterPedido(db, params.id)), [db, params.id]);
  useFocusEffect(useCallback(() => { carregar(); }, [carregar]));

  if (!p) return <Bordas><Carregando /></Bordas>;

  const t = calcularTotais(p);
  const prox = proximoStatus(p);
  const cancelado = p.status === 'cancelado';
  const tr = troco(p, t.total);

  async function status(novo) {
    setP(await repo.mudarStatus(db, p.id, novo, agora()));
    setMsg(null);
  }

  async function imprimir(quais, rotulo) {
    setImprimindo(rotulo);
    const erro = await app.imprimirPedido(p, quais);
    setImprimindo(null);
    setMsg(erro ? { tipo: 'perigo', texto: `Não imprimiu: ${erro}` } : { tipo: 'sucesso', texto: `${rotulo} enviado para a impressora.` });
  }

  async function pago(v) {
    await repo.marcarPago(db, p.id, v, agora());
    carregar();
  }

  async function pedirCancelamento() {
    if (!(await app.exigirPin(`Cancelar o pedido #${numeroPedido(p.numero)}.`))) return;
    setMotivo('');
    setCancelando(true);
  }

  async function cancelar() {
    setP(await repo.cancelarPedido(db, p.id, motivo, agora()));
    setCancelando(false);
    setMsg({ tipo: 'aviso', texto: 'Pedido cancelado. Ele não entra no faturamento.' });
  }

  async function reabrir() {
    if (!(await app.exigirPin(`Reabrir o pedido #${numeroPedido(p.numero)}.`))) return;
    setP(await repo.reabrirPedido(db, p.id, agora()));
    setMsg(null);
  }

  const whats = p.cliente_telefone.length >= 10
    ? `https://wa.me/55${p.cliente_telefone}?text=${encodeURIComponent(mensagemWhats(p, loja))}`
    : null;

  return (
    <Tela titulo={`Pedido #${numeroPedido(p.numero)}`} subtitulo={dataHoraCurta(p.criado_em)} voltar={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      direita={!cancelado ? <Pressable onPress={() => router.push({ pathname: '/pedido/editar', params: { id: p.id } })} hitSlop={10}><Text style={{ color: cores.info, fontWeight: '800', fontSize: 16 }}>Editar</Text></Pressable> : null}>
      {msg ? <Aviso tipo={msg.tipo}>{msg.texto}</Aviso> : null}

      <View style={{ flexDirection: 'row', gap: espaco(2), flexWrap: 'wrap' }}>
        <Etiqueta texto={`${TIPOS[p.tipo].icone} ${TIPOS[p.tipo].rotulo}${p.tipo === 'local' && p.mesa ? ` · Mesa ${p.mesa}` : ''}`} cor={corTipo[p.tipo]} cheia />
        <Etiqueta texto={STATUS[p.status]} cor={corStatus[p.status]} />
        {p.pago ? <Etiqueta texto="Pago" cor={cores.sucesso} /> : null}
      </View>

      {cancelado ? (
        <Cartao style={{ gap: espaco(2) }}>
          <Text style={{ fontWeight: '800', color: cores.perigo }}>Cancelado{p.status_em.cancelado ? ` às ${horaCurta(p.status_em.cancelado)}` : ''}</Text>
          {p.motivo_cancelamento ? <Text style={{ color: cores.texto }}>Motivo: {p.motivo_cancelamento}</Text> : null}
          <Botao titulo="Reabrir pedido" variante="secundario" onPress={reabrir} />
        </Cartao>
      ) : (
        <Cartao style={{ gap: espaco(3) }}>
          <View style={{ flexDirection: 'row', gap: espaco(1) }}>
            {etapas(p.tipo).map((e) => {
              const feito = etapas(p.tipo).indexOf(e) <= etapas(p.tipo).indexOf(p.status);
              return (
                <Pressable key={e} onPress={() => status(e)} style={{ flex: 1, alignItems: 'center', gap: 4 }} accessibilityLabel={`Status ${STATUS[e]}`}>
                  <View style={{ height: 6, alignSelf: 'stretch', borderRadius: 3, backgroundColor: feito ? corStatus[e] : cores.borda }} />
                  <Text style={{ fontSize: 12, fontWeight: e === p.status ? '900' : '600', color: feito ? cores.texto : cores.suave }}>{STATUS[e]}</Text>
                  <Text style={{ fontSize: 11, color: cores.suave }}>{p.status_em[e] ? horaCurta(p.status_em[e]) : ' '}</Text>
                </Pressable>
              );
            })}
          </View>
          {prox ? <Botao grande titulo={ACAO_STATUS[prox]} onPress={() => status(prox)} /> : <Text style={{ textAlign: 'center', color: cores.sucesso, fontWeight: '800' }}>Pedido concluído</Text>}
        </Cartao>
      )}

      <Secao titulo="Imprimir" />
      <View style={{ flexDirection: 'row', gap: espaco(2) }}>
        <Botao titulo="Pedido" variante="secundario" style={{ flex: 1 }} carregando={imprimindo === 'Pedido'} onPress={() => imprimir(['pedido'], 'Pedido')} />
        <Botao titulo="Cozinha" variante="secundario" style={{ flex: 1 }} carregando={imprimindo === 'Via da cozinha'} onPress={() => imprimir(['cozinha'], 'Via da cozinha')} />
        {p.tipo === 'delivery' ? (
          <Botao titulo="Entrega" variante="secundario" style={{ flex: 1 }} carregando={imprimindo === 'Cupom de entrega'} onPress={() => imprimir(['entrega'], 'Cupom de entrega')} />
        ) : null}
      </View>

      {p.cliente_nome || p.cliente_telefone || p.tipo === 'delivery' ? (
        <>
          <Secao titulo={p.tipo === 'delivery' ? 'Cliente e entrega' : 'Cliente'} />
          <Cartao style={{ gap: espaco(1) }}>
            {p.cliente_nome ? <Text style={{ fontSize: 17, fontWeight: '800', color: cores.texto }}>{p.cliente_nome}</Text> : null}
            {p.cliente_telefone ? (
              <Text style={{ color: cores.info, fontWeight: '700' }} onPress={() => Linking.openURL(`tel:${p.cliente_telefone}`)}>{formatarTelefone(p.cliente_telefone)}</Text>
            ) : null}
            {p.tipo === 'delivery' ? (
              <>
                <Text style={{ color: cores.texto, marginTop: espaco(1) }}>{p.logradouro}</Text>
                {p.complemento ? <Text style={{ color: cores.suave }}>{p.complemento}</Text> : null}
                <Text style={{ color: cores.texto, fontWeight: '700' }}>{p.bairro_nome}</Text>
                <Text style={{ color: cores.suave }}>{volumes(p)} volume(s){p.entregador_nome ? ` · Entregador: ${p.entregador_nome}` : ''}</Text>
              </>
            ) : null}
            {whats ? <Botao titulo="Avisar no WhatsApp" variante="sucesso" style={{ marginTop: espaco(2) }} onPress={() => Linking.openURL(whats)} /> : null}
          </Cartao>
        </>
      ) : null}

      <Secao titulo="Itens" />
      <Cartao style={{ gap: espaco(2) }}>
        {p.linhas.map((l) => (
          <View key={l.uid} style={{ borderBottomWidth: 1, borderColor: cores.borda, paddingBottom: espaco(2) }}>
            <View style={{ flexDirection: 'row', gap: espaco(2) }}>
              <Text style={{ flex: 1, fontWeight: '800', fontSize: 16, color: cores.texto }}>{l.quantidade}x {l.nome}</Text>
              <Text style={{ fontWeight: '800', color: cores.texto }}>{formatBRL(l.preco_unitario_centavos * l.quantidade)}</Text>
            </View>
            {detalhesLinha(l).map((d) => <Text key={d.texto} style={{ color: cores.suave }}>   {d.texto}</Text>)}
            {l.observacao ? <Text style={{ color: cores.aviso, fontWeight: '600' }}>   Obs: {l.observacao}</Text> : null}
          </View>
        ))}
        <Linha rotulo="Itens" valor={formatBRL(t.subtotal)} />
        {p.tipo === 'delivery' ? <Linha rotulo="Taxa de entrega" valor={p.entrega_gratis ? 'Grátis' : formatBRL(t.taxaEntrega)} /> : null}
        {t.desconto ? <Linha rotulo="Desconto" valor={`- ${formatBRL(t.desconto)}`} /> : null}
        {t.taxaServico ? <Linha rotulo={`Taxa de serviço (${p.taxa_servico_percentual}%)`} valor={formatBRL(t.taxaServico)} /> : null}
        <Linha rotulo="Total" valor={formatBRL(t.total)} forte />
        <Linha rotulo="Pagamento" valor={rotuloForma(p.forma_pagamento)} />
        {p.forma_pagamento === 'dinheiro' && p.troco_para_centavos ? <Linha rotulo={`Troco para ${formatBRL(p.troco_para_centavos)}`} valor={formatBRL(tr)} /> : null}
        {p.observacao ? <Text style={{ color: cores.aviso, fontWeight: '700', marginTop: espaco(1) }}>Obs: {p.observacao}</Text> : null}
        {!cancelado ? (
          <Botao titulo={p.pago ? 'Desmarcar como pago' : 'Marcar como pago'} variante={p.pago ? 'secundario' : 'sucesso'} onPress={() => pago(!p.pago)} />
        ) : null}
      </Cartao>

      <Secao titulo="Ações" />
      <Botao titulo="Repetir este pedido" variante="secundario" onPress={() => router.push({ pathname: '/pedido/editar', params: { repetir: p.id } })} />
      {!cancelado ? <Botao titulo="Cancelar pedido" variante="perigo" onPress={pedirCancelamento} /> : null}

      <Janela visivel={cancelando} titulo={`Cancelar pedido #${numeroPedido(p.numero)}?`} aoFechar={() => setCancelando(false)}>
        <Campo rotulo="Motivo (opcional)" value={motivo} onChangeText={setMotivo} placeholder="Ex.: cliente desistiu" autoFocus />
        <View style={{ flexDirection: 'row', gap: espaco(2) }}>
          <Botao titulo="Voltar" variante="secundario" style={{ flex: 1 }} onPress={() => setCancelando(false)} />
          <Botao titulo="Cancelar pedido" variante="perigo" style={{ flex: 1 }} onPress={cancelar} />
        </View>
      </Janela>
    </Tela>
  );
}

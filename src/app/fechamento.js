import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useApp } from '../state/app';
import * as repo from '../data/repo';
import { diaPorExtenso, somarDias } from '../domain/datas';
import { pedidosCsv } from '../domain/exportar';
import { resumoDia } from '../domain/fechamento';
import { formatBRL } from '../domain/money';
import { compartilharTexto } from '../lib/arquivos';
import { blocosResumo } from '../print/layout';
import { Aviso, Botao, Cartao, Linha, Secao, Tela } from '../ui/componentes';
import { cores, espaco } from '../ui/tema';

function Destaque({ rotulo, valor }) {
  return (
    <View style={{ flex: 1, backgroundColor: cores.superficie, borderRadius: 12, borderWidth: 1, borderColor: cores.borda, padding: espaco(3) }}>
      <Text style={{ color: cores.suave, fontSize: 13, fontWeight: '600' }}>{rotulo}</Text>
      <Text style={{ color: cores.texto, fontSize: 20, fontWeight: '900' }} numberOfLines={1} adjustsFontSizeToFit>{valor}</Text>
    </View>
  );
}

export default function Fechamento() {
  const app = useApp();
  const { db, loja, agora } = app;
  const hoje = app.hoje();
  const [dia, setDia] = useState(hoje);
  const [pedidos, setPedidos] = useState([]);
  const [msg, setMsg] = useState(null);
  const [ocupado, setOcupado] = useState(null);

  const carregar = useCallback(async () => setPedidos(await repo.listarPedidos(db, dia)), [db, dia]);
  useFocusEffect(useCallback(() => { carregar(); }, [carregar]));

  const r = resumoDia(pedidos);

  async function executar(nome, fn, ok) {
    setOcupado(nome);
    setMsg(null);
    try {
      await fn();
      if (ok) setMsg({ tipo: 'sucesso', texto: ok });
    } catch (err) {
      setMsg({ tipo: 'perigo', texto: err.message });
    } finally {
      setOcupado(null);
    }
  }

  const imprimir = () => executar('imprimir', () => app.imprimir([blocosResumo(r, dia, loja, agora())]), 'Resumo enviado para a impressora.');
  const csvDia = () => executar('dia', () => compartilharTexto(`pedidos-${dia}.csv`, pedidosCsv([...pedidos].reverse()), 'text/csv'));
  const csvMes = () => executar('mes', async () => {
    const mes = dia.slice(0, 7);
    // comparação de texto: "2026-02-31" fica depois de todos os dias de fevereiro
    await compartilharTexto(`pedidos-${mes}.csv`, pedidosCsv(await repo.listarPedidosPeriodo(db, `${mes}-01`, `${mes}-31`)), 'text/csv');
  });

  return (
    <Tela titulo="Fechamento do dia" voltar={() => router.back()}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable onPress={() => setDia(somarDias(dia, -1))} hitSlop={10} accessibilityLabel="Dia anterior" style={{ padding: espaco(2) }}>
          <Text style={{ fontSize: 30, color: cores.texto }}>‹</Text>
        </Pressable>
        <Pressable onPress={() => setDia(hoje)}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: cores.texto, textAlign: 'center' }}>{diaPorExtenso(dia)}</Text>
          <Text style={{ color: cores.suave, textAlign: 'center' }}>{dia === hoje ? 'hoje' : 'toque para voltar a hoje'}</Text>
        </Pressable>
        <Pressable onPress={() => setDia(somarDias(dia, 1))} disabled={dia >= hoje} hitSlop={10} accessibilityLabel="Próximo dia" style={{ padding: espaco(2), opacity: dia >= hoje ? 0.25 : 1 }}>
          <Text style={{ fontSize: 30, color: cores.texto }}>›</Text>
        </Pressable>
      </View>

      <View style={{ flexDirection: 'row', gap: espaco(2) }}>
        <Destaque rotulo="Faturamento" valor={formatBRL(r.total)} />
        <Destaque rotulo="Pedidos" valor={String(r.pedidos)} />
      </View>
      <View style={{ flexDirection: 'row', gap: espaco(2) }}>
        <Destaque rotulo="Ticket médio" valor={formatBRL(r.ticketMedio)} />
        <Destaque rotulo="Taxas de entrega" valor={formatBRL(r.taxasEntrega)} />
      </View>
      {r.abertos ? <Aviso tipo="aviso">{r.abertos} pedido(s) ainda em aberto. Eles já contam no faturamento.</Aviso> : null}
      {r.naoPagos ? <Aviso tipo="info">{r.naoPagos} pedido(s) sem marcar como pago.</Aviso> : null}

      <Cartao>
        <Linha rotulo="Itens vendidos" valor={formatBRL(r.subtotal)} />
        <Linha rotulo="Taxas de entrega" valor={formatBRL(r.taxasEntrega)} />
        {r.taxasServico ? <Linha rotulo="Taxa de serviço" valor={formatBRL(r.taxasServico)} /> : null}
        {r.descontos ? <Linha rotulo="Descontos" valor={`- ${formatBRL(r.descontos)}`} /> : null}
        <Linha rotulo="Total" valor={formatBRL(r.total)} forte />
        {r.cancelados ? <Linha rotulo={`Cancelados (${r.cancelados}, fora do total)`} valor={formatBRL(r.cancelado_centavos)} /> : null}
      </Cartao>

      <Secao titulo="Por forma de pagamento" />
      <Cartao>
        {Object.values(r.porForma).filter((f) => f.quantidade).map((f) => <Linha key={f.rotulo} rotulo={`${f.rotulo} (${f.quantidade})`} valor={formatBRL(f.total)} />)}
        {!r.pedidos ? <Text style={{ color: cores.suave }}>Nenhum pedido neste dia.</Text> : null}
      </Cartao>

      <Secao titulo="Por tipo" />
      <Cartao>
        {Object.values(r.porTipo).map((f) => <Linha key={f.rotulo} rotulo={`${f.rotulo} (${f.quantidade})`} valor={formatBRL(f.total)} />)}
      </Cartao>

      {r.porEntregador.length ? (
        <>
          <Secao titulo="Entregadores" />
          <Cartao>
            {r.porEntregador.map((e) => <Linha key={e.nome} rotulo={`${e.nome} · ${e.entregas} entrega(s)`} valor={formatBRL(e.taxas)} />)}
          </Cartao>
        </>
      ) : null}

      {r.maisVendidos.length ? (
        <>
          <Secao titulo="Mais vendidos" />
          <Cartao>
            {r.maisVendidos.map((m) => <Linha key={m.nome} rotulo={m.nome} valor={`${m.quantidade}`} />)}
          </Cartao>
        </>
      ) : null}

      {msg ? <Aviso tipo={msg.tipo}>{msg.texto}</Aviso> : null}
      <Botao titulo="Imprimir resumo do dia" grande onPress={imprimir} carregando={ocupado === 'imprimir'} />
      <View style={{ flexDirection: 'row', gap: espaco(2) }}>
        <Botao titulo="CSV do dia" variante="secundario" style={{ flex: 1 }} onPress={csvDia} carregando={ocupado === 'dia'} desabilitado={!pedidos.length} />
        <Botao titulo="CSV do mês" variante="secundario" style={{ flex: 1 }} onPress={csvMes} carregando={ocupado === 'mes'} />
      </View>
    </Tela>
  );
}

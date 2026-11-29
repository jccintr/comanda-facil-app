import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useApp } from '../state/app';
import * as repo from '../data/repo';
import { carregarExemplo } from '../data/exemplo';
import { diaPorExtenso, horaCurta, minutosEntre, tempoDecorrido } from '../domain/datas';
import { formatBRL } from '../domain/money';
import { ACAO_STATUS, aberto, identificacao, proximoStatus, STATUS, TIPOS, unidades } from '../domain/pedido';
import { numeroPedido } from '../print/layout';
import { Aviso, Bordas, Botao, Cartao, Chips, Etiqueta, s, Vazio } from '../ui/componentes';
import { cores, corStatus, corTipo, espaco } from '../ui/tema';

const FILTROS = [
  { valor: 'abertos', rotulo: 'Abertos' },
  { valor: 'finalizados', rotulo: 'Finalizados' },
  { valor: 'cancelados', rotulo: 'Cancelados' },
  { valor: 'todos', rotulo: 'Todos' },
];

const filtrar = {
  abertos: (p) => aberto(p),
  finalizados: (p) => p.status !== 'cancelado' && !aberto(p),
  cancelados: (p) => p.status === 'cancelado',
  todos: () => true,
};

function CartaoPedido({ p, agora, onAvancar }) {
  const prox = proximoStatus(p);
  const min = minutosEntre(p.criado_em, agora);
  const atrasado = aberto(p) && min >= 40;
  return (
    <Pressable onPress={() => router.push(`/pedido/${p.id}`)} style={({ pressed }) => [s.cartao, { gap: espaco(2), borderLeftWidth: 6, borderLeftColor: corTipo[p.tipo] }, pressed && { opacity: 0.8 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco(2) }}>
        <Text style={{ fontSize: 24, fontWeight: '900', color: cores.texto }}>#{numeroPedido(p.numero)}</Text>
        <Etiqueta texto={`${TIPOS[p.tipo].icone} ${TIPOS[p.tipo].rotulo}`} cor={corTipo[p.tipo]} />
        <Etiqueta texto={STATUS[p.status]} cor={corStatus[p.status]} cheia={p.status !== 'criado'} />
        <View style={{ flex: 1 }} />
        <Text style={{ color: atrasado ? cores.perigo : cores.suave, fontWeight: atrasado ? '800' : '600' }}>
          {aberto(p) ? tempoDecorrido(min) : horaCurta(p.criado_em)}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco(3) }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 16, fontWeight: '700', color: cores.texto }} numberOfLines={1}>{identificacao(p)}</Text>
          <Text style={{ color: cores.suave }} numberOfLines={1}>
            {p.tipo === 'delivery' && p.bairro_nome ? `${p.bairro_nome} · ` : ''}{unidades(p.linhas)} {unidades(p.linhas) === 1 ? 'item' : 'itens'} · {formatBRL(p.total_centavos)}{p.pago ? ' · pago' : ''}
          </Text>
        </View>
        {prox ? (
          <Botao variante="secundario" onPress={() => onAvancar(p, prox)} style={{ minHeight: 42, paddingHorizontal: espaco(3) }}>
            <Text style={{ fontWeight: '800', color: corStatus[prox] }}>{STATUS[prox]} ›</Text>
          </Botao>
        ) : null}
      </View>
    </Pressable>
  );
}

export default function Pedidos() {
  const app = useApp();
  const { db, cardapio, hoje, agora, uuid } = app;
  const [pedidos, setPedidos] = useState([]);
  const [filtro, setFiltro] = useState('abertos');
  const [busca, setBusca] = useState('');
  const [instante, setInstante] = useState(agora());
  const [msg, setMsg] = useState(null);
  const dia = hoje();

  const carregar = useCallback(async () => {
    setPedidos(await repo.listarPedidos(db, dia));
    setInstante(agora());
  }, [db, dia, agora]);

  useFocusEffect(useCallback(() => { carregar(); }, [carregar]));
  // atualiza o tempo de espera na tela
  useEffect(() => {
    const t = setInterval(() => setInstante(agora()), 30000);
    return () => clearInterval(t);
  }, [agora]);

  const contagem = useMemo(() => Object.fromEntries(FILTROS.map((f) => [f.valor, pedidos.filter(filtrar[f.valor]).length])), [pedidos]);
  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase();
    const digitos = q.replace(/\D/g, '');
    return pedidos.filter(filtrar[filtro]).filter((p) => !q
      || String(p.numero) === digitos
      || p.cliente_nome.toLowerCase().includes(q)
      || (digitos.length >= 3 && p.cliente_telefone.includes(digitos))
      || (p.mesa && p.mesa.toLowerCase() === q))
      // abertos: o mais antigo em cima (é o próximo a sair)
      .sort((a, b) => (filtro === 'abertos' ? a.numero - b.numero : b.numero - a.numero));
  }, [pedidos, filtro, busca]);

  async function avancar(p, status) {
    await repo.mudarStatus(db, p.id, status, agora());
    carregar();
  }

  async function exemplo() {
    try {
      await carregarExemplo(db, uuid);
      await app.recarregarCardapio();
      await app.recarregarCadastros();
      setMsg({ tipo: 'sucesso', texto: 'Cardápio de exemplo carregado. Edite ou apague em Menu › Cardápio.' });
    } catch (err) {
      setMsg({ tipo: 'perigo', texto: err.message });
    }
  }

  const semCardapio = !cardapio.itens.length;

  return (
    <Bordas topo={cores.primaria}>
      <View style={{ backgroundColor: cores.primaria, paddingHorizontal: espaco(4), paddingTop: espaco(3), paddingBottom: espaco(4), gap: espaco(3) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: cores.destaque, fontWeight: '900', fontSize: 22 }}>{app.loja.nome || 'Comanda Fácil'}</Text>
            <Text style={{ color: '#fffb' }}>{diaPorExtenso(dia)}</Text>
          </View>
          <Pressable onPress={() => router.push('/menu')} hitSlop={12} accessibilityLabel="Menu" style={{ padding: espaco(2) }}>
            <Text style={{ color: '#fff', fontSize: 28 }}>☰</Text>
          </Pressable>
        </View>
        <TextInput value={busca} onChangeText={setBusca} placeholder="Buscar nº, nome, telefone ou mesa" placeholderTextColor="#fff8"
          style={{ backgroundColor: '#ffffff1f', color: '#fff', borderRadius: 10, minHeight: 44, paddingHorizontal: espaco(3), fontSize: 15 }} />
      </View>
      <View style={{ paddingHorizontal: espaco(4), paddingTop: espaco(3) }}>
        <Chips rolar valor={filtro} onChange={setFiltro} opcoes={FILTROS.map((f) => ({ ...f, rotulo: `${f.rotulo} ${contagem[f.valor]}` }))} />
      </View>
      {msg ? <View style={{ paddingHorizontal: espaco(4), paddingTop: espaco(3) }}><Aviso tipo={msg.tipo}>{msg.texto}</Aviso></View> : null}
      <FlatList
        data={lista}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ padding: espaco(4), gap: espaco(3) }}
        renderItem={({ item }) => <CartaoPedido p={item} agora={instante} onAvancar={avancar} />}
        ListEmptyComponent={semCardapio ? (
          <Cartao style={{ gap: espaco(3) }}>
            <Text style={{ fontSize: 18, fontWeight: '800', color: cores.texto }}>Comece pelo cardápio</Text>
            <Text style={{ color: cores.suave }}>
              Cadastre categorias, itens, adicionais e tamanhos de pizza. Para conhecer o app antes, carregue um cardápio de exemplo de hamburgueria e pizzaria.
            </Text>
            <Botao titulo="Montar meu cardápio" onPress={() => router.push('/cardapio')} />
            <Botao titulo="Carregar cardápio de exemplo" variante="secundario" onPress={exemplo} />
          </Cartao>
        ) : (
          <Vazio titulo={busca ? 'Nada encontrado' : filtro === 'abertos' ? 'Nenhum pedido em aberto' : 'Nenhum pedido aqui'}
            texto={busca ? 'Confira o número, o nome ou o telefone.' : 'Toque em "Novo pedido" para começar.'} />
        )}
      />
      {/* rodapé no fluxo normal (não absoluto): assim respeita a barra de navegação do Android */}
      <View style={{ paddingHorizontal: espaco(4), paddingTop: espaco(2), paddingBottom: espaco(3), backgroundColor: cores.fundo, borderTopWidth: 1, borderColor: cores.borda }}>
        <Botao variante="destaque" grande onPress={() => router.push('/pedido/editar')} desabilitado={semCardapio}
          style={{ borderWidth: 2, borderColor: cores.primaria }}>
          <Text style={{ fontSize: 20, fontWeight: '900', color: cores.destaqueTexto }}>+ Novo pedido</Text>
        </Botao>
      </View>
    </Bordas>
  );
}

import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useApp } from '../../state/app';
import * as repo from '../../data/repo';
import { regraGrupo } from '../../domain/cardapio';
import { Aviso, Botao, Campo, CampoValor, Cartao, Chips, Contador, Interruptor, Secao, Tela } from '../../ui/componentes';
import { cores, espaco } from '../../ui/tema';

export default function Grupo() {
  const { id } = useLocalSearchParams();
  const app = useApp();
  const { db, cardapio, uuid } = app;
  const atual = cardapio.grupos.find((g) => g.id === id);
  const [g, setG] = useState(() => atual ?? { nome: '', tipo: 'adicional', minimo: 0, maximo: 0, opcoes: [{ id: uuid(), nome: '', preco_centavos: 0, precos: {}, ativo: true }] });
  const [erro, setErro] = useState(null);
  const [porTamanho, setPorTamanho] = useState(() => (atual?.opcoes ?? []).some((o) => Object.keys(o.precos ?? {}).length));
  const mudar = (p) => { setErro(null); setG((x) => ({ ...x, ...p })); };
  const mudarOpcao = (i, p) => mudar({ opcoes: g.opcoes.map((o, j) => (j === i ? { ...o, ...p } : o)) });

  // tamanhos de todas as categorias de pizza (para preço da borda por tamanho)
  const tamanhos = cardapio.categorias.filter((c) => c.tipo === 'pizza').flatMap((c) => c.tamanhos.map((t) => ({ ...t, rotulo: `${c.nome} · ${t.nome}` })));
  const usadoEm = [
    ...cardapio.categorias.filter((c) => c.grupo_ids.includes(id)).map((c) => `categoria ${c.nome}`),
    ...cardapio.itens.filter((i) => i.grupo_ids.includes(id)).map((i) => i.nome),
  ];
  const selecionavel = g.tipo === 'selecionavel';
  const maxSel = Math.max(1, g.maximo || 1);

  async function salvar() {
    try {
      const opcoes = porTamanho ? g.opcoes : g.opcoes.map((o) => ({ ...o, precos: {} }));
      await repo.salvarGrupo(db, { ...g, opcoes }, uuid);
      await app.recarregarCardapio();
      router.back();
    } catch (err) {
      setErro(err.message);
    }
  }

  function excluir() {
    Alert.alert(`Excluir "${atual.nome}"?`, usadoEm.length ? `Ele sai de: ${usadoEm.join(', ')}.` : 'Nenhum item usa este grupo.', [
      { text: 'Voltar', style: 'cancel' },
      {
        text: 'Excluir', style: 'destructive', onPress: async () => {
          await repo.excluirGrupo(db, atual.id);
          await app.recarregarCardapio();
          router.back();
        },
      },
    ]);
  }

  return (
    <Tela titulo={atual ? 'Editar grupo' : 'Novo grupo'} voltar={() => router.back()}>
      <Campo rotulo="Nome do grupo" value={g.nome} onChangeText={(t) => mudar({ nome: t })} placeholder={selecionavel ? 'Ponto da carne' : 'Adicionais'} autoFocus={!atual} />
      <Chips grande valor={g.tipo} onChange={(tipo) => mudar({ tipo, maximo: tipo === 'selecionavel' ? 1 : 0, minimo: 0 })}
        opcoes={[{ valor: 'selecionavel', rotulo: 'Selecionável', detalhe: 'escolhe entre opções' }, { valor: 'adicional', rotulo: 'Adicional', detalhe: 'extras com quantidade' }]} />

      <Cartao style={{ gap: espaco(3) }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '700', color: cores.texto }}>Mínimo</Text>
            <Text style={{ color: cores.suave, fontSize: 13 }}>0 = opcional · 1 ou mais = obrigatório</Text>
          </View>
          <Contador pequeno valor={g.minimo} minimo={0} maximo={selecionavel ? maxSel : 20} onChange={(v) => mudar({ minimo: v })} />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '700', color: cores.texto }}>Máximo</Text>
            <Text style={{ color: cores.suave, fontSize: 13 }}>{selecionavel ? '1 = escolha única' : '0 = sem limite (total de extras)'}</Text>
          </View>
          <Contador pequeno valor={selecionavel ? maxSel : g.maximo} minimo={selecionavel ? 1 : 0} maximo={20}
            onChange={(v) => mudar({ maximo: v, minimo: Math.min(g.minimo, v || g.minimo) })} />
        </View>
        <Text style={{ color: cores.info, fontWeight: '700' }}>No pedido: {regraGrupo({ ...g, maximo: selecionavel ? maxSel : g.maximo })}</Text>
      </Cartao>

      <Secao titulo="Opções" />
      {tamanhos.length ? (
        <Interruptor rotulo="Preço por tamanho de pizza" detalhe="Ex.: borda mais cara na pizza grande. Sem preço no tamanho, vale o preço normal."
          valor={porTamanho} onChange={setPorTamanho} />
      ) : null}
      {g.opcoes.map((o, i) => (
        <Cartao key={o.id ?? i} style={{ gap: espaco(1), opacity: o.ativo ? 1 : 0.6 }}>
          <View style={{ flexDirection: 'row', gap: espaco(2), alignItems: 'flex-start' }}>
            <View style={{ flex: 3 }}><Campo rotulo="Opção" value={o.nome} onChangeText={(t) => mudarOpcao(i, { nome: t })} placeholder={selecionavel ? 'Ao ponto' : 'Bacon'} /></View>
            <View style={{ flex: 2 }}><CampoValor rotulo="Preço" valor={o.preco_centavos} onChange={(v) => mudarOpcao(i, { preco_centavos: v })} placeholder="Grátis" /></View>
          </View>
          {porTamanho ? tamanhos.map((t) => (
            <CampoValor key={t.id} rotulo={t.rotulo} valor={o.precos?.[t.id] ?? 0} placeholder="Preço normal"
              onChange={(v) => {
                const precos = { ...(o.precos ?? {}) };
                if (v) precos[t.id] = v;
                else delete precos[t.id];
                mudarOpcao(i, { precos });
              }} />
          )) : null}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Pressable onPress={() => mudarOpcao(i, { ativo: !o.ativo })} hitSlop={8}>
              <Text style={{ color: cores.info, fontWeight: '700' }}>{o.ativo ? 'Marcar esgotado' : 'Disponível de novo'}</Text>
            </Pressable>
            <Pressable onPress={() => mudar({ opcoes: g.opcoes.filter((_, j) => j !== i) })} hitSlop={8}>
              <Text style={{ color: cores.perigo, fontWeight: '700' }}>Remover</Text>
            </Pressable>
          </View>
        </Cartao>
      ))}
      <Botao titulo="+ Opção" variante="secundario" onPress={() => mudar({ opcoes: [...g.opcoes, { id: uuid(), nome: '', preco_centavos: 0, precos: {}, ativo: true }] })} />

      {atual ? <Text style={{ color: cores.suave }}>{usadoEm.length ? `Usado em: ${usadoEm.join(', ')}.` : 'Ainda não está ligado a nenhuma categoria ou item.'}</Text> : null}
      {erro ? <Aviso tipo="perigo">{erro}</Aviso> : null}
      <Botao titulo="Salvar grupo" grande onPress={salvar} />
      {atual ? <Botao titulo="Excluir grupo" variante="perigo" onPress={excluir} /> : null}
    </Tela>
  );
}

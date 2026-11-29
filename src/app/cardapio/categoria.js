import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useApp } from '../../state/app';
import * as repo from '../../data/repo';
import { Aviso, Botao, Campo, Cartao, Chips, Contador, Interruptor, Secao, Tela } from '../../ui/componentes';
import { SeletorGrupos } from '../../ui/SeletorGrupos';
import { cores, espaco } from '../../ui/tema';

const TAMANHOS_SUGERIDOS = [
  { nome: 'Broto', max_sabores: 1, volumes: 1 },
  { nome: 'Média', max_sabores: 2, volumes: 1 },
  { nome: 'Grande', max_sabores: 3, volumes: 1 },
];

export default function Categoria() {
  const { id } = useLocalSearchParams();
  const app = useApp();
  const { db, cardapio, uuid } = app;
  const atual = cardapio.categorias.find((c) => c.id === id);
  const [cat, setCat] = useState(() => atual ?? { nome: '', tipo: 'comum', ativo: true, grupo_ids: [], tamanhos: [] });
  const [erro, setErro] = useState(null);
  const mudar = (p) => { setErro(null); setCat((c) => ({ ...c, ...p })); };
  const mudarTamanho = (i, p) => mudar({ tamanhos: cat.tamanhos.map((t, j) => (j === i ? { ...t, ...p } : t)) });

  async function salvar() {
    try {
      await repo.salvarCategoria(db, cat, uuid);
      await app.recarregarCardapio();
      router.back();
    } catch (err) {
      setErro(err.message);
    }
  }

  function excluir() {
    Alert.alert(`Excluir "${atual.nome}"?`, 'A categoria precisa estar sem itens.', [
      { text: 'Voltar', style: 'cancel' },
      {
        text: 'Excluir', style: 'destructive', onPress: async () => {
          try {
            await repo.excluirCategoria(db, atual.id);
            await app.recarregarCardapio();
            router.back();
          } catch (err) {
            setErro(err.message);
          }
        },
      },
    ]);
  }

  function escolherTipo(tipo) {
    mudar({ tipo, ...(tipo === 'pizza' && !cat.tamanhos.length ? { tamanhos: TAMANHOS_SUGERIDOS.map((t) => ({ ...t, id: uuid() })) } : {}) });
  }

  return (
    <Tela titulo={atual ? 'Editar categoria' : 'Nova categoria'} voltar={() => router.back()}>
      <Campo rotulo="Nome" value={cat.nome} onChangeText={(t) => mudar({ nome: t })} placeholder="Ex.: Lanches, Pizzas, Bebidas" autoFocus={!atual} />
      <Text style={{ fontWeight: '700', color: cores.texto }}>Tipo</Text>
      <Chips grande valor={cat.tipo} onChange={escolherTipo}
        opcoes={[{ valor: 'comum', rotulo: 'Comum', detalhe: 'preço por item' }, { valor: 'pizza', rotulo: 'Pizza', detalhe: 'tamanhos e sabores' }]} />
      <Interruptor rotulo="Aparece no pedido" detalhe="Desligue para esconder a categoria sem apagar" valor={cat.ativo} onChange={(v) => mudar({ ativo: v })} />

      {cat.tipo === 'pizza' ? (
        <>
          <Secao titulo="Tamanhos" />
          <Text style={{ color: cores.suave }}>Cada sabor tem um preço por tamanho. Com vários sabores, cobra o do sabor mais caro.</Text>
          {cat.tamanhos.map((t, i) => (
            <Cartao key={t.id ?? i} style={{ gap: espaco(2) }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: espaco(2) }}>
                <View style={{ flex: 1 }}><Campo rotulo="Nome do tamanho" value={t.nome} onChangeText={(x) => mudarTamanho(i, { nome: x })} placeholder="Grande" /></View>
                <Pressable onPress={() => mudar({ tamanhos: cat.tamanhos.filter((_, j) => j !== i) })} hitSlop={8} style={{ paddingTop: 30 }}>
                  <Text style={{ color: cores.perigo, fontWeight: '800' }}>Remover</Text>
                </Pressable>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: cores.texto, fontWeight: '600' }}>Até quantos sabores</Text>
                <Contador pequeno valor={t.max_sabores} minimo={1} maximo={4} onChange={(v) => mudarTamanho(i, { max_sabores: v })} />
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: cores.texto, fontWeight: '600' }}>Volumes (caixas) por pizza</Text>
                <Contador pequeno valor={t.volumes ?? 1} minimo={0} maximo={9} onChange={(v) => mudarTamanho(i, { volumes: v })} />
              </View>
            </Cartao>
          ))}
          <Botao titulo="+ Tamanho" variante="secundario" onPress={() => mudar({ tamanhos: [...cat.tamanhos, { id: uuid(), nome: '', max_sabores: 1, volumes: 1 }] })} />
        </>
      ) : null}

      <Secao titulo="Grupos para todos os itens da categoria" />
      <Text style={{ color: cores.suave }}>{cat.tipo === 'pizza' ? 'Ex.: borda recheada, adicionais de pizza.' : 'Ex.: ponto da carne e adicionais para todos os lanches.'}</Text>
      <SeletorGrupos grupos={cardapio.grupos} selecionados={cat.grupo_ids} onChange={(g) => mudar({ grupo_ids: g })} />

      {erro ? <Aviso tipo="perigo">{erro}</Aviso> : null}
      <Botao titulo="Salvar categoria" grande onPress={salvar} />
      {atual ? <Botao titulo="Excluir categoria" variante="perigo" onPress={excluir} /> : null}
    </Tela>
  );
}

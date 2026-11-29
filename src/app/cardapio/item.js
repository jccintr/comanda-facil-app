import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useApp } from '../../state/app';
import * as repo from '../../data/repo';
import { Aviso, Botao, Campo, CampoValor, Chips, Contador, Interruptor, Secao, Tela } from '../../ui/componentes';
import { SeletorGrupos } from '../../ui/SeletorGrupos';
import { cores } from '../../ui/tema';

export default function Item() {
  const params = useLocalSearchParams();
  const app = useApp();
  const { db, cardapio, uuid } = app;
  const atual = cardapio.itens.find((i) => i.id === params.id);
  const [item, setItem] = useState(() => atual ?? {
    categoria_id: params.categoria ?? cardapio.categorias[0]?.id, nome: '', descricao: '', preco_centavos: 0, precos: {}, volumes: 1, ativo: true, grupo_ids: [],
  });
  const [erro, setErro] = useState(null);
  const categoria = cardapio.categorias.find((c) => c.id === item.categoria_id);
  const pizza = categoria?.tipo === 'pizza';
  const mudar = (p) => { setErro(null); setItem((i) => ({ ...i, ...p })); };

  function mudarPreco(tamanhoId, valor) {
    const precos = { ...item.precos };
    if (valor) precos[tamanhoId] = valor;
    else delete precos[tamanhoId];
    mudar({ precos });
  }

  async function salvar(duplicar = false) {
    try {
      if (!categoria) throw new Error('Escolha a categoria.');
      if (pizza && !Object.keys(item.precos).length) throw new Error('Informe o preço em pelo menos um tamanho.');
      const base = duplicar ? { ...item, id: undefined, nome: `${item.nome} (cópia)` } : item;
      await repo.salvarItem(db, base, uuid);
      await app.recarregarCardapio();
      router.back();
    } catch (err) {
      setErro(err.message);
    }
  }

  function excluir() {
    Alert.alert(`Excluir "${atual.nome}"?`, 'Os pedidos já feitos continuam com o item. Para tirar só por hoje, marque como esgotado.', [
      { text: 'Voltar', style: 'cancel' },
      {
        text: 'Excluir', style: 'destructive', onPress: async () => {
          await repo.excluirItem(db, atual.id);
          await app.recarregarCardapio();
          router.back();
        },
      },
    ]);
  }

  return (
    <Tela titulo={atual ? (pizza ? 'Editar sabor' : 'Editar item') : (pizza ? 'Novo sabor' : 'Novo item')} voltar={() => router.back()}>
      <Text style={{ fontWeight: '700', color: cores.texto }}>Categoria</Text>
      <Chips valor={item.categoria_id} onChange={(c) => mudar({ categoria_id: c })} opcoes={cardapio.categorias.map((c) => ({ valor: c.id, rotulo: c.nome }))} />
      <Campo rotulo={pizza ? 'Sabor' : 'Nome'} value={item.nome} onChangeText={(t) => mudar({ nome: t })} placeholder={pizza ? 'Calabresa' : 'X-Bacon'} autoFocus={!atual} />
      <Campo rotulo="Descrição (opcional)" value={item.descricao} onChangeText={(t) => mudar({ descricao: t })} placeholder="Ingredientes" multiline />

      {pizza ? (
        <>
          <Secao titulo="Preço por tamanho" />
          <Text style={{ color: cores.suave }}>Deixe vazio o tamanho em que este sabor não é vendido.</Text>
          {categoria.tamanhos.map((t) => (
            <CampoValor key={t.id} rotulo={t.nome} valor={item.precos[t.id] ?? 0} onChange={(v) => mudarPreco(t.id, v)} placeholder="Não vende" />
          ))}
        </>
      ) : (
        <CampoValor rotulo="Preço unitário (R$)" valor={item.preco_centavos} onChange={(v) => mudar({ preco_centavos: v })} />
      )}

      <Interruptor rotulo="Disponível" detalhe="Desligue quando acabar (esgotado). Volta a aparecer quando ligar." valor={item.ativo} onChange={(v) => mudar({ ativo: v })} />
      {!pizza ? (
        <>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '700', color: cores.texto }}>Volumes no cupom de entrega</Text>
              <Text style={{ color: cores.suave, fontSize: 13 }}>Quantos pacotes cada unidade ocupa. 0 = vai junto com outro (molho, sachê).</Text>
            </View>
            <Contador pequeno valor={item.volumes} minimo={0} maximo={9} onChange={(v) => mudar({ volumes: v })} />
          </View>
          <Secao titulo="Grupos de opções deste item" />
          <SeletorGrupos grupos={cardapio.grupos} selecionados={item.grupo_ids} herdados={categoria?.grupo_ids ?? []} onChange={(g) => mudar({ grupo_ids: g })} />
        </>
      ) : (
        <Text style={{ color: cores.suave }}>Borda e adicionais da pizza ficam na categoria ({categoria.nome}), valendo para todos os sabores.</Text>
      )}

      {erro ? <Aviso tipo="perigo">{erro}</Aviso> : null}
      <Botao titulo="Salvar" grande onPress={() => salvar()} />
      {atual ? (
        <>
          <Botao titulo="Duplicar" variante="secundario" onPress={() => salvar(true)} />
          <Botao titulo="Excluir" variante="perigo" onPress={excluir} />
        </>
      ) : null}
    </Tela>
  );
}

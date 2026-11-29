import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import {
  fracao, gruposAplicaveis, montarLinha, precoOpcao, precoSabor, regraGrupo, saboresNoTamanho, tocarOpcao, validarEscolhas,
} from '../domain/cardapio';
import { formatBRL } from '../domain/money';
import { Bordas, Botao, Campo, Contador, s } from './componentes';
import { cores, espaco } from './tema';

function Opcao({ marcado, titulo, preco, valorTexto, onPress, quantidade, onMenos, radio }) {
  return (
    <Pressable onPress={onPress} accessibilityRole={radio ? 'radio' : 'checkbox'} accessibilityState={{ checked: marcado }}
      style={({ pressed }) => [{
        flexDirection: 'row', alignItems: 'center', gap: espaco(3), padding: espaco(3), borderRadius: 10, borderWidth: 2,
        borderColor: marcado ? cores.primaria : cores.borda, backgroundColor: marcado ? cores.selecionado : cores.superficie,
      }, pressed && { opacity: 0.75 }]}>
      <View style={{
        width: 24, height: 24, borderRadius: radio ? 12 : 6, borderWidth: 2, borderColor: marcado ? cores.primaria : cores.suave,
        backgroundColor: marcado ? cores.primaria : 'transparent', alignItems: 'center', justifyContent: 'center',
      }}>
        {marcado ? <Text style={{ color: '#fff', fontWeight: '900', fontSize: 13 }}>{quantidade > 1 ? quantidade : '✓'}</Text> : null}
      </View>
      <Text style={{ flex: 1, fontSize: 16, fontWeight: '600', color: cores.texto }}>{titulo}</Text>
      {preco ? <Text style={{ color: cores.suave, fontWeight: '600' }}>+ {formatBRL(preco)}</Text> : null}
      {valorTexto ? <Text style={{ color: cores.suave, fontWeight: '600' }}>{valorTexto}</Text> : null}
      {onMenos && quantidade ? (
        <Pressable onPress={onMenos} hitSlop={10} accessibilityLabel={`Tirar ${titulo}`} style={{ paddingHorizontal: espaco(2) }}>
          <Text style={{ fontSize: 22, fontWeight: '900', color: cores.perigo }}>−</Text>
        </Pressable>
      ) : null}
    </Pressable>
  );
}

/**
 * Tela cheia para montar um item: sabores (pizza), escolhas, adicionais, quantidade e observação.
 * `alvo`: { categoria, item } ou { categoria, tamanho } (pizza); com `linha`, edita a linha existente.
 */
export function Montagem({ alvo, cardapio, uuid, onConfirmar, onFechar }) {
  const [sabores, setSabores] = useState([]);
  const [escolhas, setEscolhas] = useState({});
  const [quantidade, setQuantidade] = useState(1);
  const [observacao, setObservacao] = useState('');

  useEffect(() => {
    if (!alvo) return;
    setSabores(alvo.linha?.sabores?.map((x) => x.id) ?? (alvo.sabor ? [alvo.sabor.id] : []));
    setEscolhas(alvo.linha?.selecao ?? {});
    setQuantidade(alvo.linha?.quantidade ?? 1);
    setObservacao(alvo.linha?.observacao ?? '');
  }, [alvo]);

  const pizza = alvo?.categoria.tipo === 'pizza';
  const grupos = useMemo(() => (alvo ? gruposAplicaveis(cardapio, alvo.categoria, pizza ? null : alvo.item) : []), [alvo, cardapio, pizza]);
  const opcoesSabor = useMemo(() => (pizza ? saboresNoTamanho(cardapio, alvo.categoria.id, alvo.tamanho.id) : []), [alvo, cardapio, pizza]);
  if (!alvo) return null;

  const maxSabores = pizza ? alvo.tamanho.max_sabores : 0;
  const itensSabores = sabores.map((id) => cardapio.itens.find((i) => i.id === id)).filter(Boolean);
  const erros = [...(pizza && !itensSabores.length ? ['Escolha o sabor'] : []), ...validarEscolhas(grupos, escolhas)];
  const linha = !pizza || itensSabores.length
    ? montarLinha(cardapio, { uid: alvo.linha?.uid ?? uuid(), categoria: alvo.categoria, item: alvo.item, tamanho: alvo.tamanho, sabores: itensSabores, escolhas, quantidade, observacao })
    : null;
  const titulo = pizza ? `Pizza ${alvo.tamanho.nome}` : alvo.item.nome;

  function tocarSabor(id) {
    if (sabores.includes(id)) setSabores(sabores.filter((x) => x !== id));
    else if (maxSabores === 1) setSabores([id]);
    else if (sabores.length < maxSabores) setSabores([...sabores, id]);
  }

  return (
    <Modal visible animationType="slide" onRequestClose={onFechar} statusBarTranslucent navigationBarTranslucent>
      <Bordas>
        <View style={s.cabecalho}>
          <Pressable onPress={onFechar} hitSlop={12} accessibilityLabel="Fechar"><Text style={{ fontSize: 26, color: cores.texto }}>✕</Text></Pressable>
          <View style={{ flex: 1 }}>
            <Text style={s.titulo} numberOfLines={1}>{titulo}</Text>
            {!pizza && alvo.item.descricao ? <Text style={s.subtitulo} numberOfLines={2}>{alvo.item.descricao}</Text> : null}
          </View>
        </View>
        <ScrollView contentContainerStyle={[s.conteudo, { paddingBottom: espaco(8) }]} keyboardShouldPersistTaps="handled">
          {pizza ? (
            <View style={{ gap: espaco(2) }}>
              <Text style={s.secao}>Sabores</Text>
              <Text style={{ color: cores.suave }}>
                {maxSabores === 1 ? 'Escolha 1 sabor.' : `Até ${maxSabores} sabores (${sabores.length} escolhido${sabores.length === 1 ? '' : 's'}). Cobra o mais caro.`}
              </Text>
              {opcoesSabor.map((sab) => {
                const i = sabores.indexOf(sab.id);
                return (
                  <Opcao key={sab.id} radio={maxSabores === 1} marcado={i >= 0} onPress={() => tocarSabor(sab.id)}
                    titulo={i >= 0 && sabores.length > 1 ? `${fracao(sabores.length)} ${sab.nome}` : sab.nome}
                    valorTexto={formatBRL(precoSabor(sab, alvo.tamanho.id))} quantidade={1} />
                );
              })}
            </View>
          ) : null}
          {grupos.map((g) => {
            const marcadas = escolhas[g.id] ?? {};
            const radio = g.tipo === 'selecionavel' && Math.max(1, g.maximo || 1) === 1;
            return (
              <View key={g.id} style={{ gap: espaco(2) }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: espaco(2) }}>
                  <Text style={s.secao}>{g.nome}</Text>
                  <Text style={{ color: g.minimo > 0 ? cores.aviso : cores.suave, fontSize: 13, fontWeight: '600' }}>{regraGrupo(g)}</Text>
                </View>
                {g.opcoes.map((o) => (
                  <Opcao key={o.id} radio={radio} marcado={Boolean(marcadas[o.id])} quantidade={marcadas[o.id] ?? 0} titulo={o.nome}
                    preco={precoOpcao(o, pizza ? alvo.tamanho.id : null)}
                    onPress={() => setEscolhas(tocarOpcao(escolhas, g, o.id, 1))}
                    onMenos={g.tipo === 'adicional' ? () => setEscolhas(tocarOpcao(escolhas, g, o.id, -1)) : null} />
                ))}
              </View>
            );
          })}
          <Campo rotulo="Observação do item" value={observacao} onChangeText={setObservacao} placeholder="Ex.: sem cebola, molho à parte" />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={s.secao}>Quantidade</Text>
            <Contador valor={quantidade} onChange={setQuantidade} minimo={1} />
          </View>
        </ScrollView>
        <View style={{ padding: espaco(4), borderTopWidth: 1, borderColor: cores.borda, backgroundColor: cores.superficie, gap: espaco(2) }}>
          {erros.length ? <Text style={{ color: cores.aviso, fontWeight: '700', textAlign: 'center' }}>{erros[0]}</Text> : null}
          <Botao grande desabilitado={Boolean(erros.length)} onPress={() => onConfirmar(linha)}>
            <Text style={{ color: '#fff', fontSize: 18, fontWeight: '800' }}>
              {alvo.linha ? 'Salvar item' : 'Adicionar'} · {formatBRL(linha ? linha.preco_unitario_centavos * quantidade : 0)}
            </Text>
          </Botao>
        </View>
      </Bordas>
    </Modal>
  );
}

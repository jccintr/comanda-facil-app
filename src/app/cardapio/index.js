import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '../../state/app';
import * as repo from '../../data/repo';
import { carregarExemplo } from '../../data/exemplo';
import { itensDaCategoria, regraGrupo, TIPOS_GRUPO } from '../../domain/cardapio';
import { formatBRL } from '../../domain/money';
import { Aviso, Botao, Cartao, Chips, Etiqueta, ItemLista, Tela, Vazio } from '../../ui/componentes';
import { cores, espaco } from '../../ui/tema';

function precoResumo(item, categoria) {
  if (categoria.tipo !== 'pizza') return formatBRL(item.preco_centavos);
  const partes = categoria.tamanhos.filter((t) => item.precos[t.id] != null).map((t) => `${t.nome} ${formatBRL(item.precos[t.id]).replace('R$ ', '')}`);
  return partes.join(' · ') || 'sem preço';
}

function Seta({ rotulo, onPress, desabilitado }) {
  return (
    <Pressable onPress={desabilitado ? undefined : onPress} hitSlop={8} style={{ paddingHorizontal: 8, opacity: desabilitado ? 0.25 : 1 }} accessibilityLabel={rotulo === '↑' ? 'Subir' : 'Descer'}>
      <Text style={{ fontSize: 20, fontWeight: '900', color: cores.texto }}>{rotulo}</Text>
    </Pressable>
  );
}

export default function Cardapio() {
  const app = useApp();
  const { db, cardapio, uuid } = app;
  const [aba, setAba] = useState('itens');
  const [msg, setMsg] = useState(null);

  async function mover(tabela, lista, id, dir) {
    await repo.mover(db, tabela, lista, id, dir);
    await app.recarregarCardapio();
  }

  async function alternarAtivo(item) {
    await repo.salvarItem(db, { ...item, ativo: !item.ativo }, uuid);
    await app.recarregarCardapio();
  }

  async function exemplo() {
    await carregarExemplo(db, uuid);
    await app.recarregarCardapio();
    await app.recarregarCadastros();
    setMsg('Cardápio de exemplo carregado.');
  }

  return (
    <Tela titulo="Cardápio" subtitulo="Toque para editar · segure o item para marcar esgotado" voltar={() => router.back()}>
      <Chips opcoes={[{ valor: 'itens', rotulo: 'Categorias e itens' }, { valor: 'grupos', rotulo: 'Adicionais e opções' }]} valor={aba} onChange={setAba} grande />
      {msg ? <Aviso tipo="sucesso">{msg}</Aviso> : null}

      {aba === 'itens' ? (
        <>
          {!cardapio.categorias.length ? (
            <Vazio titulo="Cardápio vazio" texto="Crie uma categoria (Lanches, Pizzas, Bebidas...) e depois os itens dela.">
              <Botao titulo="Carregar cardápio de exemplo" variante="secundario" onPress={exemplo} />
            </Vazio>
          ) : null}
          {cardapio.categorias.map((c, ci) => (
            <Cartao key={c.id} style={{ gap: espaco(2), opacity: c.ativo ? 1 : 0.6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco(2) }}>
                <Pressable style={{ flex: 1 }} onPress={() => router.push({ pathname: '/cardapio/categoria', params: { id: c.id } })}>
                  <Text style={{ fontSize: 18, fontWeight: '900', color: cores.texto }}>{c.nome}</Text>
                  <View style={{ flexDirection: 'row', gap: espaco(2), marginTop: 2 }}>
                    {c.tipo === 'pizza' ? <Etiqueta texto={`Pizza · ${c.tamanhos.length} tamanho(s)`} cor={cores.aviso} /> : null}
                    {!c.ativo ? <Etiqueta texto="Oculta" cor={cores.suave} /> : null}
                    {c.grupo_ids.length ? <Etiqueta texto={`${c.grupo_ids.length} grupo(s)`} cor={cores.info} /> : null}
                  </View>
                </Pressable>
                <Seta rotulo="↑" desabilitado={ci === 0} onPress={() => mover('categorias', cardapio.categorias, c.id, -1)} />
                <Seta rotulo="↓" desabilitado={ci === cardapio.categorias.length - 1} onPress={() => mover('categorias', cardapio.categorias, c.id, 1)} />
              </View>
              {itensDaCategoria(cardapio, c.id, { todos: true }).map((i, ii, lista) => (
                <View key={i.id} style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderColor: cores.borda, paddingTop: espaco(2) }}>
                  <Pressable style={{ flex: 1 }} onPress={() => router.push({ pathname: '/cardapio/item', params: { id: i.id } })} onLongPress={() => alternarAtivo(i)}>
                    <Text style={{ fontSize: 16, fontWeight: '700', color: i.ativo ? cores.texto : cores.suave, textDecorationLine: i.ativo ? 'none' : 'line-through' }}>
                      {i.nome}{i.ativo ? '' : '  (esgotado)'}
                    </Text>
                    <Text style={{ color: cores.suave, fontSize: 13 }}>{precoResumo(i, c)}</Text>
                  </Pressable>
                  <Seta rotulo="↑" desabilitado={ii === 0} onPress={() => mover('itens', lista, i.id, -1)} />
                  <Seta rotulo="↓" desabilitado={ii === lista.length - 1} onPress={() => mover('itens', lista, i.id, 1)} />
                </View>
              ))}
              <Botao titulo={c.tipo === 'pizza' ? '+ Sabor' : '+ Item'} variante="secundario" onPress={() => router.push({ pathname: '/cardapio/item', params: { categoria: c.id } })} />
            </Cartao>
          ))}
          <Botao titulo="+ Nova categoria" onPress={() => router.push('/cardapio/categoria')} />
        </>
      ) : (
        <>
          <Text style={{ color: cores.suave }}>
            Grupos são criados uma vez e ligados a categorias (valem para todos os itens) ou a itens. Selecionável: o cliente escolhe (ponto da carne, borda).
            Adicional: extras pagos com quantidade (bacon, queijo).
          </Text>
          {cardapio.grupos.map((g) => (
            <ItemLista key={g.id} titulo={g.nome} onPress={() => router.push({ pathname: '/cardapio/grupo', params: { id: g.id } })}
              detalhe={`${TIPOS_GRUPO[g.tipo]} · ${regraGrupo(g)} · ${g.opcoes.map((o) => o.nome).join(', ')}`} />
          ))}
          <Botao titulo="+ Novo grupo" onPress={() => router.push('/cardapio/grupo')} />
        </>
      )}
    </Tela>
  );
}

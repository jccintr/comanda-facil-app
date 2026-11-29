import { useState } from 'react';
import { Alert, View } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '../state/app';
import * as repo from '../data/repo';
import { Aviso, Botao, Campo, Interruptor, ItemLista, Janela, Tela, Vazio } from '../ui/componentes';
import { espaco } from '../ui/tema';

export default function Entregadores() {
  const app = useApp();
  const { db, entregadores, uuid } = app;
  const [edicao, setEdicao] = useState(null);
  const [erro, setErro] = useState(null);
  const abrir = (e) => { setErro(null); setEdicao(e ?? { nome: '', ativo: true }); };

  async function salvar() {
    try {
      await repo.salvarEntregador(db, edicao, uuid);
      await app.recarregarCadastros();
      setEdicao(null);
    } catch (err) {
      setErro(err.message);
    }
  }

  function excluir() {
    Alert.alert(`Excluir ${edicao.nome}?`, 'Os pedidos antigos continuam com o nome.', [
      { text: 'Voltar', style: 'cancel' },
      { text: 'Excluir', style: 'destructive', onPress: async () => { await repo.excluirEntregador(db, edicao.id); await app.recarregarCadastros(); setEdicao(null); } },
    ]);
  }

  return (
    <Tela titulo="Entregadores" subtitulo="Para saber quem levou cada pedido e acertar as taxas" voltar={() => router.back()}>
      <Botao titulo="+ Novo entregador" onPress={() => abrir()} />
      {!entregadores.length ? <Vazio titulo="Nenhum entregador" texto="Opcional. Com entregadores, o fechamento do dia mostra as entregas e taxas de cada um." /> : null}
      {entregadores.map((e) => (
        <ItemLista key={e.id} titulo={e.nome} apagado={!e.ativo} detalhe={e.ativo ? null : 'Inativo'} onPress={() => abrir(e)} />
      ))}
      <Janela visivel={Boolean(edicao)} titulo={edicao?.id ? 'Editar entregador' : 'Novo entregador'} aoFechar={() => setEdicao(null)}>
        {edicao ? (
          <View>
            <Campo rotulo="Nome" value={edicao.nome} onChangeText={(t) => setEdicao({ ...edicao, nome: t })} autoFocus autoCapitalize="words" />
            <Interruptor rotulo="Ativo" detalhe="Inativo não aparece no pedido" valor={edicao.ativo} onChange={(v) => setEdicao({ ...edicao, ativo: v })} />
            {erro ? <View style={{ marginVertical: espaco(2) }}><Aviso tipo="perigo">{erro}</Aviso></View> : null}
            <View style={{ gap: espaco(2), marginTop: espaco(3) }}>
              <Botao titulo="Salvar" onPress={salvar} />
              {edicao.id ? <Botao titulo="Excluir" variante="perigo" onPress={excluir} /> : null}
              <Botao titulo="Cancelar" variante="texto" onPress={() => setEdicao(null)} />
            </View>
          </View>
        ) : null}
      </Janela>
    </Tela>
  );
}

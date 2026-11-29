import { useCallback, useState } from 'react';
import { Alert, Linking, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useApp } from '../state/app';
import * as repo from '../data/repo';
import { formatarTelefone } from '../domain/pedido';
import { Aviso, Botao, Campo, Chips, ItemLista, Janela, Tela, Vazio } from '../ui/componentes';
import { espaco } from '../ui/tema';

export default function Clientes() {
  const app = useApp();
  const { db, bairros, agora } = app;
  const [busca, setBusca] = useState('');
  const [lista, setLista] = useState([]);
  const [edicao, setEdicao] = useState(null);
  const [erro, setErro] = useState(null);

  const carregar = useCallback(async (q = busca) => setLista(await repo.listarClientes(db, q)), [db, busca]);
  useFocusEffect(useCallback(() => { carregar(); }, [carregar]));

  async function salvar() {
    try {
      await repo.salvarCliente(db, edicao, agora());
      setEdicao(null);
      carregar();
    } catch (err) {
      setErro(err.message);
    }
  }

  async function excluir() {
    if (!(await app.exigirPin('Excluir um cliente.'))) return;
    Alert.alert(`Excluir ${edicao.nome || formatarTelefone(edicao.telefone)}?`, 'Os pedidos antigos não mudam.', [
      { text: 'Voltar', style: 'cancel' },
      { text: 'Excluir', style: 'destructive', onPress: async () => { await repo.excluirCliente(db, edicao.telefone); setEdicao(null); carregar(); } },
    ]);
  }

  const nomeBairro = (id) => bairros.find((b) => b.id === id)?.nome;

  return (
    <Tela titulo="Clientes" subtitulo="Guardados sozinhos quando o pedido tem telefone" voltar={() => router.back()}>
      <Campo value={busca} onChangeText={(t) => { setBusca(t); carregar(t); }} placeholder="Buscar por nome ou telefone" />
      {!lista.length ? <Vazio titulo={busca ? 'Nenhum cliente encontrado' : 'Nenhum cliente ainda'} texto="Ao salvar um pedido com telefone, o cliente aparece aqui e o próximo pedido dele já vem com o endereço." /> : null}
      {lista.map((c) => (
        <ItemLista key={c.telefone} titulo={c.nome || 'Sem nome'} onPress={() => { setErro(null); setEdicao(c); }}
          detalhe={[formatarTelefone(c.telefone), c.logradouro, nomeBairro(c.bairro_id), `${c.pedidos} pedido(s)`].filter(Boolean).join(' · ')} />
      ))}
      <Janela visivel={Boolean(edicao)} titulo="Cliente" aoFechar={() => setEdicao(null)}>
        {edicao ? (
          <View>
            <Campo rotulo="Telefone" value={formatarTelefone(edicao.telefone)} editable={false} />
            <Campo rotulo="Nome" value={edicao.nome} onChangeText={(t) => setEdicao({ ...edicao, nome: t })} autoCapitalize="words" />
            <Campo rotulo="Endereço" value={edicao.logradouro} onChangeText={(t) => setEdicao({ ...edicao, logradouro: t })} />
            <Campo rotulo="Complemento" value={edicao.complemento} onChangeText={(t) => setEdicao({ ...edicao, complemento: t })} />
            <Chips permitirNenhum valor={edicao.bairro_id} onChange={(b) => setEdicao({ ...edicao, bairro_id: b })} opcoes={bairros.map((b) => ({ valor: b.id, rotulo: b.nome }))} />
            {erro ? <View style={{ marginVertical: espaco(2) }}><Aviso tipo="perigo">{erro}</Aviso></View> : null}
            <View style={{ gap: espaco(2), marginTop: espaco(3) }}>
              <Botao titulo="Salvar" onPress={salvar} />
              <Botao titulo="Novo pedido para este cliente" variante="destaque"
                onPress={() => { setEdicao(null); router.push({ pathname: '/pedido/editar', params: { tipo: 'delivery', telefone: edicao.telefone } }); }} />
              <Botao titulo="Ligar" variante="secundario" onPress={() => Linking.openURL(`tel:${edicao.telefone}`)} />
              <Botao titulo="Excluir" variante="perigo" onPress={excluir} />
            </View>
          </View>
        ) : null}
      </Janela>
    </Tela>
  );
}

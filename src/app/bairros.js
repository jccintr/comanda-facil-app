import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '../state/app';
import * as repo from '../data/repo';
import { formatBRL } from '../domain/money';
import { Aviso, Botao, Campo, CampoValor, Interruptor, ItemLista, Janela, Tela, Vazio } from '../ui/componentes';
import { cores, espaco } from '../ui/tema';

export default function Bairros() {
  const app = useApp();
  const { db, bairros, uuid } = app;
  const [edicao, setEdicao] = useState(null);
  const [erro, setErro] = useState(null);
  const [busca, setBusca] = useState('');

  const abrir = (b) => { setErro(null); setEdicao(b ?? { nome: '', taxa_centavos: 0, ativo: true }); };

  async function salvar(continuar = false) {
    try {
      await repo.salvarBairro(db, edicao, uuid);
      await app.recarregarCadastros();
      if (continuar) abrir({ nome: '', taxa_centavos: edicao.taxa_centavos, ativo: true });
      else setEdicao(null);
    } catch (err) {
      setErro(err.message);
    }
  }

  function excluir() {
    Alert.alert(`Excluir ${edicao.nome}?`, 'Os pedidos antigos continuam com o nome do bairro.', [
      { text: 'Voltar', style: 'cancel' },
      { text: 'Excluir', style: 'destructive', onPress: async () => { await repo.excluirBairro(db, edicao.id); await app.recarregarCadastros(); setEdicao(null); } },
    ]);
  }

  const lista = busca ? bairros.filter((b) => b.nome.toLowerCase().includes(busca.toLowerCase())) : bairros;

  return (
    <Tela titulo="Bairros e taxas" subtitulo="Taxa de entrega por bairro (R$ 0,00 = grátis)" voltar={() => router.back()}>
      <Botao titulo="+ Novo bairro" onPress={() => abrir()} />
      {bairros.length > 8 ? <Campo value={busca} onChangeText={setBusca} placeholder="Buscar bairro" /> : null}
      {!bairros.length ? <Vazio titulo="Nenhum bairro" texto="Cadastre os bairros que você atende e a taxa de cada um." /> : null}
      {lista.map((b) => (
        <ItemLista key={b.id} titulo={b.nome} apagado={!b.ativo} onPress={() => abrir(b)}
          detalhe={b.ativo ? null : 'Não atende no momento'}
          direita={<Text style={{ fontWeight: '800', color: b.taxa_centavos ? cores.texto : cores.sucesso }}>{b.taxa_centavos ? formatBRL(b.taxa_centavos) : 'Grátis'}</Text>} />
      ))}
      <Janela visivel={Boolean(edicao)} titulo={edicao?.id ? 'Editar bairro' : 'Novo bairro'} aoFechar={() => setEdicao(null)}>
        {edicao ? (
          <View>
            <Campo rotulo="Bairro" value={edicao.nome} onChangeText={(t) => setEdicao({ ...edicao, nome: t })} autoFocus autoCapitalize="words" />
            <CampoValor rotulo="Taxa de entrega" valor={edicao.taxa_centavos} onChange={(v) => setEdicao({ ...edicao, taxa_centavos: v })} placeholder="Grátis" />
            <Interruptor rotulo="Atende este bairro" valor={edicao.ativo} onChange={(v) => setEdicao({ ...edicao, ativo: v })} />
            {erro ? <View style={{ marginVertical: espaco(2) }}><Aviso tipo="perigo">{erro}</Aviso></View> : null}
            <View style={{ gap: espaco(2), marginTop: espaco(3) }}>
              <Botao titulo="Salvar" onPress={() => salvar()} />
              {!edicao.id ? <Botao titulo="Salvar e cadastrar outro" variante="secundario" onPress={() => salvar(true)} /> : null}
              {edicao.id ? <Botao titulo="Excluir" variante="perigo" onPress={excluir} /> : null}
              <Botao titulo="Cancelar" variante="texto" onPress={() => setEdicao(null)} />
            </View>
          </View>
        ) : null}
      </Janela>
    </Tela>
  );
}

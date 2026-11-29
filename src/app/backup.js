import { useState } from 'react';
import { Alert, Text } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '../state/app';
import * as repo from '../data/repo';
import { dataHoraCurta, somarDias } from '../domain/datas';
import { lerBackup, montarBackup } from '../domain/exportar';
import { compartilharTexto, escolherArquivoTexto } from '../lib/arquivos';
import { Aviso, Botao, Cartao, Chips, Secao, Tela } from '../ui/componentes';
import { cores, espaco } from '../ui/tema';

export default function Backup() {
  const app = useApp();
  const { db, agora } = app;
  const [msg, setMsg] = useState(null);
  const [ocupado, setOcupado] = useState(null);
  const [meses, setMeses] = useState(12);

  async function salvar() {
    setOcupado('salvar');
    setMsg(null);
    try {
      const tabelas = await repo.exportarTabelas(db);
      const quando = agora();
      const nome = `comanda-facil-backup-${quando.slice(0, 10)}.json`;
      await compartilharTexto(nome, JSON.stringify(montarBackup(tabelas, quando)), 'application/json');
      await repo.gravar(db, 'ultimo_backup', quando);
      setMsg({ tipo: 'sucesso', texto: `Backup gerado: ${tabelas.pedidos.length} pedido(s), ${tabelas.itens.length} item(ns) do cardápio, ${tabelas.clientes.length} cliente(s).` });
    } catch (err) {
      setMsg({ tipo: 'perigo', texto: err.message });
    } finally {
      setOcupado(null);
    }
  }

  async function restaurar() {
    setMsg(null);
    let backup;
    try {
      const texto = await escolherArquivoTexto();
      if (texto === null) return;
      backup = lerBackup(texto, repo.TABELAS);
    } catch (err) {
      setMsg({ tipo: 'perigo', texto: err.message });
      return;
    }
    const t = backup.tabelas;
    Alert.alert(
      'Restaurar este backup?',
      `Gerado em ${dataHoraCurta(backup.gerado_em)} com ${t.pedidos.length} pedido(s) e ${t.itens.length} item(ns). TUDO o que está neste aparelho será substituído.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Substituir tudo', style: 'destructive', onPress: async () => {
            setOcupado('restaurar');
            try {
              await repo.importarTabelas(db, t);
              await app.recarregarTudo();
              setMsg({ tipo: 'sucesso', texto: 'Backup restaurado.' });
            } catch (err) {
              setMsg({ tipo: 'perigo', texto: `Não restaurou (nada foi alterado): ${err.message}` });
            } finally {
              setOcupado(null);
            }
          },
        },
      ],
    );
  }

  function limpar() {
    const corte = somarDias(app.hoje(), -Math.round(meses * 30.5));
    Alert.alert('Apagar pedidos antigos?', `Pedidos de antes de ${corte.split('-').reverse().join('/')} serão apagados para sempre. Faça um backup antes.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar', style: 'destructive', onPress: async () => {
          const n = await repo.apagarPedidosAntes(db, corte);
          setMsg({ tipo: 'sucesso', texto: `${n} pedido(s) antigo(s) apagado(s).` });
        },
      },
    ]);
  }

  function apagarTudo() {
    Alert.alert(
      'Apagar tudo e começar do zero?',
      'Cardápio, bairros, entregadores, clientes, TODOS os pedidos e as configurações (loja, impressora e PIN) serão apagados para sempre. Faça um backup antes se quiser guardar algo.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar tudo', style: 'destructive', onPress: async () => {
            setOcupado('zerar');
            try {
              await repo.apagarTudo(db);
              await app.recarregarTudo();
              router.dismissAll?.();
              router.replace('/');
            } catch (err) {
              setMsg({ tipo: 'perigo', texto: `Não apagou (nada foi alterado): ${err.message}` });
              setOcupado(null);
            }
          },
        },
      ],
    );
  }

  return (
    <Tela titulo="Backup" voltar={() => router.back()}>
      <Aviso tipo="aviso">
        Os dados ficam só neste aparelho. Se ele quebrar, for roubado ou o app for desinstalado, tudo se perde. Faça backup toda semana e guarde no Drive ou mande para você no WhatsApp.
      </Aviso>
      <Cartao style={{ gap: espaco(2) }}>
        <Text style={{ fontWeight: '800', color: cores.texto }}>Salvar backup</Text>
        <Text style={{ color: cores.suave }}>Cardápio, bairros, entregadores, clientes, pedidos e configurações num arquivo .json.</Text>
        <Botao titulo="Gerar e compartilhar backup" grande onPress={salvar} carregando={ocupado === 'salvar'} />
      </Cartao>
      <Cartao style={{ gap: espaco(2) }}>
        <Text style={{ fontWeight: '800', color: cores.texto }}>Restaurar backup</Text>
        <Text style={{ color: cores.suave }}>Para trocar de celular: gere o backup no antigo, instale o app no novo e restaure aqui.</Text>
        <Botao titulo="Escolher arquivo de backup" variante="secundario" onPress={restaurar} carregando={ocupado === 'restaurar'} />
      </Cartao>
      <Secao titulo="Limpeza" />
      <Cartao style={{ gap: espaco(2) }}>
        <Text style={{ color: cores.suave }}>Apagar pedidos com mais de:</Text>
        <Chips valor={meses} onChange={setMeses} opcoes={[3, 6, 12, 24].map((m) => ({ valor: m, rotulo: `${m} meses` }))} />
        <Botao titulo="Apagar pedidos antigos" variante="perigo" onPress={limpar} />
      </Cartao>
      <Secao titulo="Começar do zero" />
      <Cartao style={{ gap: espaco(2), borderColor: cores.perigo }}>
        <Text style={{ color: cores.suave }}>
          Apaga tudo o que está no aparelho: o cardápio (inclusive o de exemplo), bairros, entregadores, clientes, pedidos e configurações.
          O app volta como recém-instalado.
        </Text>
        <Botao titulo="Apagar tudo e começar do zero" variante="perigo" onPress={apagarTudo} carregando={ocupado === 'zerar'} />
      </Cartao>
      {msg ? <Aviso tipo={msg.tipo}>{msg.texto}</Aviso> : null}
    </Tela>
  );
}

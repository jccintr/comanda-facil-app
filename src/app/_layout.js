import { useState } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from '../state/app';
import { aplicarTecla, Aviso, Bordas, Botao, Carregando, Janela, s, Teclado } from '../ui/componentes';
import { cores, espaco } from '../ui/tema';

/** Mostra na tela o que teria saído na impressora simulada. */
function ImpressaoSimulada() {
  const { simulacao, fecharSimulacao } = useApp();
  return (
    <Janela visivel={Boolean(simulacao)} titulo="Impressão simulada" aoFechar={fecharSimulacao}>
      <ScrollView nestedScrollEnabled style={{ maxHeight: 460, backgroundColor: '#FFFDF7', padding: 8, borderRadius: 8, marginBottom: 12, borderWidth: 1, borderColor: cores.borda }}>
        <Text style={s.mono}>{simulacao}</Text>
      </ScrollView>
      <Botao titulo="Fechar" onPress={fecharSimulacao} />
    </Janela>
  );
}

/** PIN do gerente, pedido antes de mexer no cardápio, nas configurações e de cancelar pedidos. */
function PinGerente() {
  const { pinPedido, responderPin } = useApp();
  const [pin, setPin] = useState('');
  const [erro, setErro] = useState(false);

  function tecla(t) {
    setPin(aplicarTecla(pin, t, 6));
    setErro(false);
  }

  async function confirmar() {
    if (await responderPin(pin)) setPin('');
    else {
      setErro(true);
      setPin('');
    }
  }

  function cancelar() {
    responderPin(null);
    setPin('');
    setErro(false);
  }

  return (
    <Janela visivel={Boolean(pinPedido)} titulo="PIN do gerente" aoFechar={cancelar}>
      <Text style={{ color: cores.suave, marginBottom: espaco(3) }}>{pinPedido?.motivo}</Text>
      <Text style={{ fontSize: 32, letterSpacing: 12, textAlign: 'center', fontWeight: '800', color: cores.texto, marginBottom: espaco(3) }}>
        {pin.replace(/./g, '●') || ' '}
      </Text>
      {erro ? <View style={{ marginBottom: espaco(3) }}><Aviso tipo="perigo">PIN errado.</Aviso></View> : null}
      <Teclado onTecla={tecla} />
      <View style={{ flexDirection: 'row', gap: espaco(2), marginTop: espaco(3) }}>
        <Botao titulo="Cancelar" variante="secundario" onPress={cancelar} style={{ flex: 1 }} />
        <Botao titulo="Entrar" onPress={confirmar} desabilitado={pin.length < 4} style={{ flex: 1 }} />
      </View>
    </Janela>
  );
}

function Conteudo() {
  const { db, erroBanco } = useApp();
  if (erroBanco) {
    return (
      <Bordas>
        <View style={{ padding: espaco(5) }}><Aviso tipo="perigo">Não foi possível abrir o banco do aparelho: {erroBanco}</Aviso></View>
      </Bordas>
    );
  }
  if (!db) return <Bordas><Carregando texto="Abrindo..." /></Bordas>;
  return (
    <>
      <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />
      <ImpressaoSimulada />
      <PinGerente />
    </>
  );
}

export default function Layout() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <StatusBar style="dark" />
        <Conteudo />
      </AppProvider>
    </SafeAreaProvider>
  );
}

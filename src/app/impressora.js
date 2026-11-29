import { useEffect, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '../state/app';
import { SIMULADA } from '../print/impressora';
import { Aviso, Botao, Cartao, Chips, Interruptor, Secao, Tela } from '../ui/componentes';
import { cores, espaco } from '../ui/tema';

export default function Impressora() {
  const { impressora, impressoraCfg, configurarImpressora, imprimirTeste } = useApp();
  const [lista, setLista] = useState([]);
  const [msg, setMsg] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  async function carregar() {
    setMsg(null);
    try {
      setLista(await impressora.listar());
    } catch (err) {
      setMsg({ tipo: 'perigo', texto: err.message });
    }
  }

  useEffect(() => { carregar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function teste() {
    setOcupado(true);
    try {
      await imprimirTeste();
      setMsg({ tipo: 'sucesso', texto: 'Página de teste enviada.' });
    } catch (err) {
      setMsg({ tipo: 'perigo', texto: err.message });
    } finally {
      setOcupado(false);
    }
  }

  const escolhida = impressoraCfg.endereco ?? SIMULADA.address;

  return (
    <Tela titulo="Impressora" voltar={() => router.back()}>
      {!impressora.temBluetooth ? (
        <Aviso tipo="aviso">Bluetooth indisponível nesta versão do app (Expo Go ou web). Só a impressora simulada funciona.</Aviso>
      ) : (
        <Cartao style={{ gap: espaco(2) }}>
          <Text style={{ fontWeight: '800', color: cores.texto }}>Como parear</Text>
          <Text style={{ color: cores.suave }}>
            1. Ligue a impressora. 2. Nas configurações de Bluetooth do Android, procure e pareie (o PIN costuma ser 0000 ou 1234).
            3. Volte aqui, toque em “Atualizar lista” e escolha a impressora. 4. Imprima a página de teste.
          </Text>
          <Botao titulo="Abrir Bluetooth do Android" variante="secundario" onPress={() => Linking.sendIntent('android.settings.BLUETOOTH_SETTINGS').catch(() => Linking.openSettings())} />
        </Cartao>
      )}

      <Secao titulo="Impressoras pareadas" direita={<Pressable onPress={carregar} hitSlop={8}><Text style={{ color: cores.info, fontWeight: '800' }}>Atualizar lista</Text></Pressable>} />
      {lista.map((p) => {
        const sel = p.address === escolhida;
        return (
          <Pressable key={p.address} onPress={() => configurarImpressora({ endereco: p.address, nome: p.name })}>
            <Cartao style={sel ? { borderColor: cores.primaria, borderWidth: 2, backgroundColor: cores.selecionado } : null}>
              <Text style={{ fontWeight: '800', fontSize: 16, color: cores.texto }}>{sel ? '✓ ' : ''}{p.name}</Text>
              <Text style={{ color: cores.suave }}>{p.address === SIMULADA.address ? 'Mostra na tela o que seria impresso' : p.address}</Text>
            </Cartao>
          </Pressable>
        );
      })}
      {msg ? <Aviso tipo={msg.tipo}>{msg.texto}</Aviso> : null}
      <Botao titulo="Imprimir página de teste" grande onPress={teste} carregando={ocupado} />

      <Secao titulo="Ao salvar um pedido novo" />
      <Cartao>
        <Interruptor rotulo="Imprimir o pedido" detalhe="Sai sozinho ao salvar, sem precisar tocar em Imprimir" valor={impressoraCfg.imprimir_ao_salvar}
          onChange={(v) => configurarImpressora({ imprimir_ao_salvar: v })} />
        <Interruptor rotulo="Junto, a via da cozinha" detalhe="Só os itens, em letra maior e sem preços" valor={impressoraCfg.via_cozinha}
          onChange={(v) => configurarImpressora({ via_cozinha: v })} />
        <Interruptor rotulo="Cupom de entrega no delivery" detalhe="Endereço, volumes, quanto cobrar e troco" valor={impressoraCfg.entrega_ao_salvar}
          onChange={(v) => configurarImpressora({ entrega_ao_salvar: v })} />
      </Cartao>

      <Secao titulo="Papel" />
      <Cartao style={{ gap: espaco(2) }}>
        <Text style={{ fontWeight: '700', color: cores.texto }}>Vias do pedido</Text>
        <Chips valor={impressoraCfg.vias} onChange={(v) => configurarImpressora({ vias: v })} opcoes={[1, 2, 3].map((n) => ({ valor: n, rotulo: `${n} via${n > 1 ? 's' : ''}` }))} />
        <Interruptor rotulo="QR do mapa no cupom de entrega" detalhe="O entregador aponta a câmera e abre a rota no Google Maps" valor={impressoraCfg.qr_mapa}
          onChange={(v) => configurarImpressora({ qr_mapa: v })} />
        <Interruptor rotulo="Cortar o papel" detalhe="Só para impressoras com guilhotina" valor={impressoraCfg.cortar}
          onChange={(v) => configurarImpressora({ cortar: v })} />
      </Cartao>
      <View style={{ height: espaco(4) }} />
    </Tela>
  );
}

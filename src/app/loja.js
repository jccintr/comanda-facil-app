import { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '../state/app';
import { hashPin } from '../lib/pin';
import { Aviso, Botao, Campo, Cartao, Chips, Interruptor, Secao, Tela } from '../ui/componentes';
import { cores, espaco } from '../ui/tema';

export default function Loja() {
  const app = useApp();
  const [loja, setLoja] = useState(app.loja);
  const [op, setOp] = useState(app.operacao);
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [msg, setMsg] = useState(null);

  async function salvar() {
    await app.salvarLoja(loja);
    const { pin_hash: _pin, ...resto } = op; // o PIN tem botões próprios
    await app.salvarOperacao({ ...resto, taxa_servico_percentual: Math.min(30, Math.max(0, Number(String(op.taxa_servico_percentual).replace(',', '.')) || 0)) });
    setMsg({ tipo: 'sucesso', texto: 'Configurações salvas.' });
  }

  async function definirPin() {
    if (!/^\d{4,6}$/.test(pin)) return setMsg({ tipo: 'perigo', texto: 'O PIN deve ter de 4 a 6 números.' });
    if (pin !== pin2) return setMsg({ tipo: 'perigo', texto: 'Os dois PINs não são iguais.' });
    await app.salvarOperacao({ pin_hash: await hashPin(pin) });
    setPin('');
    setPin2('');
    return setMsg({ tipo: 'sucesso', texto: 'PIN do gerente definido. Anote: sem ele não dá para mexer no cardápio nem nas configurações.' });
  }

  async function removerPin() {
    await app.salvarOperacao({ pin_hash: null });
    setMsg({ tipo: 'sucesso', texto: 'PIN removido.' });
  }

  return (
    <Tela titulo="Loja e operação" voltar={() => router.back()}>
      <Secao titulo="No cabeçalho e rodapé dos cupons" />
      <Campo rotulo="Nome da loja" value={loja.nome} onChangeText={(t) => setLoja({ ...loja, nome: t })} placeholder="Pizzaria do Bairro" />
      <Campo rotulo="Telefone / WhatsApp" value={loja.telefone} onChangeText={(t) => setLoja({ ...loja, telefone: t })} keyboardType="phone-pad" />
      <Campo rotulo="Cidade (para o mapa do entregador)" value={loja.cidade} onChangeText={(t) => setLoja({ ...loja, cidade: t })} placeholder="Brazópolis - MG" />
      <Campo rotulo="Mensagem no fim do pedido" value={loja.rodape} onChangeText={(t) => setLoja({ ...loja, rodape: t })} />

      <Secao titulo="Operação" />
      <Cartao style={{ gap: espaco(2) }}>
        <Text style={{ fontWeight: '700', color: cores.texto }}>O dia vira às</Text>
        <Text style={{ color: cores.suave, fontSize: 13 }}>Pedidos antes desse horário contam no dia anterior (numeração e fechamento). Para quem fecha depois da meia-noite.</Text>
        <Chips valor={op.virada_hora} onChange={(v) => setOp({ ...op, virada_hora: v })} opcoes={[0, 2, 4, 5, 6].map((h) => ({ valor: h, rotulo: `${String(h).padStart(2, '0')}:00` }))} />
      </Cartao>
      <Cartao style={{ gap: espaco(2) }}>
        <Campo rotulo="Taxa de serviço no consumo no local (%)" value={String(op.taxa_servico_percentual)} keyboardType="decimal-pad"
          onChangeText={(t) => setOp({ ...op, taxa_servico_percentual: t })} />
        <Interruptor rotulo="Já vem marcada nos pedidos no local" valor={op.taxa_servico_padrao} onChange={(v) => setOp({ ...op, taxa_servico_padrao: v })} />
      </Cartao>
      {msg ? <Aviso tipo={msg.tipo}>{msg.texto}</Aviso> : null}
      <Botao titulo="Salvar" grande onPress={salvar} />

      <Secao titulo="PIN do gerente" />
      <Cartao style={{ gap: espaco(2) }}>
        <Text style={{ color: cores.suave }}>
          {app.operacao.pin_hash ? 'PIN ativo. ' : 'Sem PIN: qualquer pessoa mexe em tudo. '}
          Com PIN, cardápio, bairros, entregadores, configurações, backup e cancelamentos pedem o PIN (vale por 5 minutos).
        </Text>
        <View style={{ flexDirection: 'row', gap: espaco(2) }}>
          <View style={{ flex: 1 }}><Campo rotulo={app.operacao.pin_hash ? 'Novo PIN' : 'PIN (4 a 6 números)'} value={pin} onChangeText={setPin} keyboardType="number-pad" secureTextEntry maxLength={6} /></View>
          <View style={{ flex: 1 }}><Campo rotulo="Repita o PIN" value={pin2} onChangeText={setPin2} keyboardType="number-pad" secureTextEntry maxLength={6} /></View>
        </View>
        <Botao titulo={app.operacao.pin_hash ? 'Trocar PIN' : 'Definir PIN'} variante="secundario" onPress={definirPin} />
        {app.operacao.pin_hash ? <Botao titulo="Remover PIN" variante="texto" onPress={removerPin} /> : null}
      </Cartao>
    </Tela>
  );
}

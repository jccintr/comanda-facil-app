import { useEffect, useState } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { centavosParaTexto, digitosParaCentavos } from '../domain/money';
import { cores, espaco } from './tema';

/** true enquanto o teclado virtual está aberto. */
function useTecladoAberto() {
  const [aberto, setAberto] = useState(Keyboard.isVisible());
  useEffect(() => {
    const a = Keyboard.addListener('keyboardDidShow', () => setAberto(true));
    const b = Keyboard.addListener('keyboardDidHide', () => setAberto(false));
    return () => { a.remove(); b.remove(); };
  }, []);
  return aberto;
}

/**
 * Empurra o conteúdo para cima do teclado. Com edge-to-edge (padrão no Expo 54 / Android 15+) o
 * windowSoftInputMode="adjustResize" não encolhe mais a janela, então o app tem de fazer isso sozinho.
 * Precisa ficar na raiz da tela (y = 0): o KeyboardAvoidingView mede a própria posição em relação ao pai.
 */
export function EvitaTeclado({ style, children }) {
  return (
    <KeyboardAvoidingView behavior="padding" style={[{ flex: 1 }, style]}>
      {children}
    </KeyboardAvoidingView>
  );
}

/**
 * O app desenha por baixo da barra de status (edge-to-edge): a faixa de cima ganha a cor do cabeçalho (ou do fundo,
 * em tela sem cabeçalho) e a de baixo, a do fundo. Também afasta o conteúdo do teclado virtual.
 */
export function Bordas({ topo = cores.superficie, fundo = cores.fundo, children }) {
  const teclado = useTecladoAberto();
  return (
    <EvitaTeclado style={{ backgroundColor: fundo }}>
      <SafeAreaView style={{ flex: 1, backgroundColor: topo }} edges={['top']}>
        {/* texto da barra de status contrastando com a faixa de cima: branco no cabeçalho escuro (tela inicial).
            Cada tela empilhada põe a sua; ao voltar, a da tela de baixo vale de novo */}
        <StatusBar style={topo === cores.primaria ? 'light' : 'dark'} />
        {/* com o teclado aberto a barra de navegação fica atrás dele: não sobra margem extra embaixo */}
        <SafeAreaView style={{ flex: 1, backgroundColor: fundo }} edges={teclado ? [] : ['bottom']}>
          {children}
        </SafeAreaView>
      </SafeAreaView>
    </EvitaTeclado>
  );
}

export function Tela({ titulo, subtitulo, direita, children, rolar = true, voltar }) {
  const Corpo = rolar ? ScrollView : View;
  const temCabecalho = Boolean(titulo || voltar);
  return (
    <Bordas topo={temCabecalho ? cores.superficie : cores.fundo}>
      {temCabecalho && (
        <View style={s.cabecalho}>
          {voltar && (
            <Pressable onPress={voltar} hitSlop={12} style={s.voltar} accessibilityLabel="Voltar">
              <Text style={s.voltarTexto}>‹</Text>
            </Pressable>
          )}
          <View style={{ flex: 1 }}>
            <Text style={s.titulo} numberOfLines={1}>{titulo}</Text>
            {subtitulo ? <Text style={s.subtitulo} numberOfLines={1}>{subtitulo}</Text> : null}
          </View>
          {direita}
        </View>
      )}
      <Corpo style={{ flex: 1 }} contentContainerStyle={rolar ? s.conteudo : undefined} keyboardShouldPersistTaps="handled">
        {children}
      </Corpo>
    </Bordas>
  );
}

const VARIANTES = {
  primario: { bg: cores.primaria, fg: cores.primariaTexto },
  secundario: { bg: cores.superficie, fg: cores.texto, borda: cores.borda },
  perigo: { bg: cores.perigo, fg: '#fff' },
  sucesso: { bg: cores.sucesso, fg: '#fff' },
  destaque: { bg: cores.destaque, fg: cores.destaqueTexto },
  texto: { bg: 'transparent', fg: cores.texto },
};

export function Botao({ titulo, onPress, variante = 'primario', desabilitado, carregando, grande, style, children }) {
  const v = VARIANTES[variante];
  const off = desabilitado || carregando;
  return (
    <Pressable
      onPress={off ? undefined : onPress}
      style={({ pressed }) => [
        s.botao,
        grande && s.botaoGrande,
        { backgroundColor: v.bg, borderColor: v.borda ?? v.bg, opacity: off ? 0.45 : pressed ? 0.8 : 1 },
        style,
      ]}
      accessibilityRole="button"
      accessibilityState={{ disabled: off }}
    >
      {carregando ? <ActivityIndicator color={v.fg} /> : children ?? <Text style={[s.botaoTexto, grande && s.botaoTextoGrande, { color: v.fg }]}>{titulo}</Text>}
    </Pressable>
  );
}

export function Campo({ rotulo, ...props }) {
  return (
    <View style={{ marginBottom: espaco(3) }}>
      {rotulo ? <Text style={s.rotulo}>{rotulo}</Text> : null}
      <TextInput placeholderTextColor={cores.suave} style={s.campo} {...props} />
    </View>
  );
}

export function Cartao({ children, style }) {
  return <View style={[s.cartao, style]}>{children}</View>;
}

export function Aviso({ tipo = 'info', children }) {
  const cor = { info: cores.info, aviso: cores.aviso, perigo: cores.perigo, sucesso: cores.sucesso }[tipo];
  return (
    <View style={[s.aviso, { borderColor: cor, backgroundColor: `${cor}14` }]}>
      <Text style={{ color: cor, fontWeight: '600' }}>{children}</Text>
    </View>
  );
}

export function Linha({ rotulo, valor, forte }) {
  return (
    <View style={s.linha}>
      <Text style={[s.linhaRotulo, forte && s.forte]}>{rotulo}</Text>
      <Text style={[s.linhaValor, forte && s.forte]}>{valor}</Text>
    </View>
  );
}

/** Teclado numérico grande (PIN). */
const TECLAS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'];

export function Teclado({ onTecla }) {
  return (
    <View style={s.teclado}>
      {TECLAS.map((t) => (
        <Pressable key={t} onPress={() => onTecla(t)} style={({ pressed }) => [s.tecla, pressed && { backgroundColor: cores.selecionado }]}>
          <Text style={s.teclaTexto}>{t}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Aplica uma tecla do Teclado a uma string de dígitos. */
export function aplicarTecla(atual, tecla, max = 9) {
  if (tecla === 'C') return '';
  if (tecla === '⌫') return atual.slice(0, -1);
  return (atual + tecla).slice(0, max);
}

export function Carregando({ texto }) {
  return (
    <View style={s.centro}>
      <ActivityIndicator size="large" color={cores.primaria} />
      {texto ? <Text style={{ marginTop: espaco(3), color: cores.suave }}>{texto}</Text> : null}
    </View>
  );
}

export function Janela({ visivel, titulo, children, aoFechar }) {
  return (
    <Modal visible={visivel} transparent animationType="fade" onRequestClose={aoFechar} statusBarTranslucent navigationBarTranslucent>
      {/* o Modal é outra janela: precisa do seu próprio EvitaTeclado (cadastros de bairro, entregador, cliente...) */}
      <EvitaTeclado>
        {/* janelas altas (PIN, impressão simulada) não ficam atrás das barras do sistema */}
        <SafeAreaView style={s.modalFundo} edges={['top', 'bottom']}>
          <View style={s.modal}>
            {titulo ? <Text style={[s.titulo, { marginBottom: espaco(3) }]}>{titulo}</Text> : null}
            <ScrollView keyboardShouldPersistTaps="handled" bounces={false}>{children}</ScrollView>
          </View>
        </SafeAreaView>
      </EvitaTeclado>
    </Modal>
  );
}


/** Linha de botões de escolha (tipo do pedido, forma de pagamento, bairro...). */
export function Chips({ opcoes, valor, onChange, grande, rolar, permitirNenhum }) {
  const lista = opcoes.map((o) => {
    const sel = o.valor === valor;
    return (
      <Pressable key={String(o.valor)} onPress={() => onChange(sel && permitirNenhum ? null : o.valor)}
        accessibilityRole="button" accessibilityState={{ selected: sel }}
        style={({ pressed }) => [s.chip, grande && s.chipGrande, sel && { backgroundColor: o.cor ?? cores.primaria, borderColor: o.cor ?? cores.primaria }, pressed && { opacity: 0.75 }]}>
        <Text style={[s.chipTexto, grande && { fontSize: 16 }, sel && { color: '#fff' }]} numberOfLines={1}>{o.rotulo}</Text>
        {o.detalhe ? <Text style={[s.chipDetalhe, sel && { color: '#fffc' }]} numberOfLines={1}>{o.detalhe}</Text> : null}
      </Pressable>
    );
  });
  if (rolar) {
    return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espaco(2), paddingRight: espaco(4) }} keyboardShouldPersistTaps="handled">{lista}</ScrollView>;
  }
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2) }}>{lista}</View>;
}

/** Interruptor com rótulo e explicação. */
export function Interruptor({ rotulo, detalhe, valor, onChange }) {
  return (
    <Pressable onPress={() => onChange(!valor)} style={s.interruptor} accessibilityRole="switch" accessibilityState={{ checked: valor }}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '700', color: cores.texto, fontSize: 15 }}>{rotulo}</Text>
        {detalhe ? <Text style={{ color: cores.suave, fontSize: 13 }}>{detalhe}</Text> : null}
      </View>
      <Switch value={valor} onValueChange={onChange} trackColor={{ true: cores.destaque }} thumbColor={valor ? cores.primaria : undefined} />
    </Pressable>
  );
}

/** − quantidade + */
export function Contador({ valor, onChange, minimo = 0, maximo = 999, pequeno }) {
  const tam = pequeno ? 36 : 46;
  const botao = (rot, novo, off) => (
    <Pressable onPress={off ? undefined : () => onChange(novo)} hitSlop={6} accessibilityLabel={rot === '+' ? 'Mais' : 'Menos'}
      style={({ pressed }) => [s.contadorBotao, { width: tam, height: tam, opacity: off ? 0.3 : pressed ? 0.6 : 1 }]}>
      <Text style={{ fontSize: pequeno ? 20 : 24, fontWeight: '800', color: cores.texto }}>{rot}</Text>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco(2) }}>
      {botao('−', valor - 1, valor <= minimo)}
      <Text style={{ fontSize: pequeno ? 16 : 20, fontWeight: '800', minWidth: 26, textAlign: 'center', color: cores.texto }}>{valor}</Text>
      {botao('+', valor + 1, valor >= maximo)}
    </View>
  );
}

/** Etiqueta colorida (tipo e status do pedido). */
export function Etiqueta({ texto, cor, cheia }) {
  return (
    <View style={{ borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: cheia ? cor : `${cor}1A`, borderWidth: 1, borderColor: cor, alignSelf: 'flex-start' }}>
      <Text style={{ color: cheia ? '#fff' : cor, fontWeight: '800', fontSize: 12 }}>{texto}</Text>
    </View>
  );
}

/** Mensagem de lista vazia. */
export function Vazio({ titulo, texto, children }) {
  return (
    <View style={{ alignItems: 'center', padding: espaco(8), gap: espaco(2) }}>
      <Text style={{ fontSize: 18, fontWeight: '800', color: cores.texto, textAlign: 'center' }}>{titulo}</Text>
      {texto ? <Text style={{ color: cores.suave, textAlign: 'center' }}>{texto}</Text> : null}
      {children}
    </View>
  );
}

/** Título de seção dentro de uma tela. */
export function Secao({ titulo, direita }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: espaco(2) }}>
      <Text style={s.secao}>{titulo}</Text>
      {direita}
    </View>
  );
}

/** Item de lista tocável (menu, cadastros). */
export function ItemLista({ titulo, detalhe, direita, onPress, apagado }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.itemLista, pressed && { backgroundColor: cores.selecionado }, apagado && { opacity: 0.5 }]}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: cores.texto }}>{titulo}</Text>
        {detalhe ? <Text style={{ color: cores.suave, marginTop: 2 }} numberOfLines={2}>{detalhe}</Text> : null}
      </View>
      {direita ?? <Text style={{ fontSize: 22, color: cores.suave }}>›</Text>}
    </Pressable>
  );
}

export const s = StyleSheet.create({
  cabecalho: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: espaco(4), paddingVertical: espaco(3), backgroundColor: cores.superficie, borderBottomWidth: 3, borderColor: cores.destaque, gap: espaco(3) },
  voltar: { paddingRight: espaco(1) },
  voltarTexto: { fontSize: 34, lineHeight: 34, color: cores.texto },
  titulo: { fontSize: 20, fontWeight: '700', color: cores.texto },
  subtitulo: { fontSize: 13, color: cores.suave, marginTop: 2 },
  conteudo: { padding: espaco(4), gap: espaco(3) },
  botao: { minHeight: 48, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: espaco(4) },
  botaoGrande: { minHeight: 60 },
  botaoTexto: { fontSize: 16, fontWeight: '700' },
  botaoTextoGrande: { fontSize: 19 },
  rotulo: { fontSize: 13, fontWeight: '600', color: cores.suave, marginBottom: espaco(1) },
  campo: { minHeight: 48, borderWidth: 1, borderColor: cores.borda, borderRadius: 10, paddingHorizontal: espaco(3), fontSize: 16, backgroundColor: cores.superficie, color: cores.texto },
  cartao: { backgroundColor: cores.superficie, borderRadius: 12, borderWidth: 1, borderColor: cores.borda, padding: espaco(4) },
  aviso: { borderWidth: 1, borderRadius: 10, padding: espaco(3) },
  linha: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: espaco(1) },
  linhaRotulo: { color: cores.suave, fontSize: 15 },
  linhaValor: { color: cores.texto, fontSize: 15, fontVariant: ['tabular-nums'] },
  forte: { fontWeight: '800', color: cores.texto, fontSize: 17 },
  teclado: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2) },
  tecla: { width: '31.5%', height: 60, borderRadius: 10, backgroundColor: cores.superficie, borderWidth: 1, borderColor: cores.borda, alignItems: 'center', justifyContent: 'center' },
  teclaTexto: { fontSize: 24, fontWeight: '600', color: cores.texto },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: espaco(6) },
  modalFundo: { flex: 1, backgroundColor: '#0008', justifyContent: 'center', padding: espaco(5) },
  modal: { backgroundColor: cores.superficie, borderRadius: 14, padding: espaco(5), maxHeight: '90%' },
  mono: { fontFamily: 'monospace', fontSize: 12, color: cores.texto },
  chip: { minHeight: 42, borderRadius: 10, borderWidth: 1.5, borderColor: cores.borda, backgroundColor: cores.superficie, paddingHorizontal: espaco(3), paddingVertical: espaco(2), justifyContent: 'center' },
  chipGrande: { minHeight: 54, flexGrow: 1, alignItems: 'center' },
  chipTexto: { fontSize: 15, fontWeight: '700', color: cores.texto },
  chipDetalhe: { fontSize: 12, color: cores.suave },
  interruptor: { flexDirection: 'row', alignItems: 'center', gap: espaco(3), paddingVertical: espaco(2) },
  contadorBotao: { borderRadius: 10, borderWidth: 1.5, borderColor: cores.borda, backgroundColor: cores.superficie, alignItems: 'center', justifyContent: 'center' },
  secao: { fontSize: 13, fontWeight: '800', color: cores.suave, textTransform: 'uppercase', letterSpacing: 0.5 },
  itemLista: { flexDirection: 'row', alignItems: 'center', gap: espaco(3), backgroundColor: cores.superficie, borderRadius: 12, borderWidth: 1, borderColor: cores.borda, padding: espaco(4) },
});

/**
 * Campo de valor em reais no estilo maquininha: os dígitos entram pela direita ("1250" = 12,50).
 * `valor` e `onChange` em centavos.
 */
export function CampoValor({ rotulo, valor, onChange, placeholder = '0,00', ...props }) {
  return (
    <Campo
      rotulo={rotulo}
      value={valor ? centavosParaTexto(valor) : ''}
      onChangeText={(t) => onChange(digitosParaCentavos(t))}
      keyboardType="number-pad"
      placeholder={placeholder}
      {...props}
    />
  );
}

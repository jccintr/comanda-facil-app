import { Pressable, Text, View } from 'react-native';
import { regraGrupo, TIPOS_GRUPO } from '../domain/cardapio';
import { cores, espaco } from './tema';

/** Marca quais grupos de opções valem aqui. `herdados` = já vêm da categoria (só informativo). */
export function SeletorGrupos({ grupos, selecionados, onChange, herdados = [] }) {
  if (!grupos.length) return <Text style={{ color: cores.suave }}>Nenhum grupo cadastrado. Crie em Cardápio › Adicionais e opções.</Text>;
  return (
    <View style={{ gap: espaco(2) }}>
      {grupos.map((g) => {
        const herdado = herdados.includes(g.id);
        const marcado = herdado || selecionados.includes(g.id);
        return (
          <Pressable key={g.id} disabled={herdado} accessibilityRole="checkbox" accessibilityState={{ checked: marcado, disabled: herdado }}
            onPress={() => onChange(marcado ? selecionados.filter((x) => x !== g.id) : [...selecionados, g.id])}
            style={{ flexDirection: 'row', alignItems: 'center', gap: espaco(3), padding: espaco(3), borderRadius: 10, borderWidth: 1.5,
              borderColor: marcado ? cores.primaria : cores.borda, backgroundColor: marcado ? cores.selecionado : cores.superficie, opacity: herdado ? 0.6 : 1 }}>
            <View style={{ width: 22, height: 22, borderRadius: 5, borderWidth: 2, borderColor: cores.primaria, backgroundColor: marcado ? cores.primaria : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              {marcado ? <Text style={{ color: '#fff', fontWeight: '900', fontSize: 12 }}>✓</Text> : null}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '700', color: cores.texto }}>{g.nome}</Text>
              <Text style={{ color: cores.suave, fontSize: 13 }}>{herdado ? 'Já vem da categoria' : `${TIPOS_GRUPO[g.tipo]} · ${regraGrupo(g)}`}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

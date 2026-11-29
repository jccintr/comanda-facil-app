import { Text } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { useApp } from '../state/app';
import { ItemLista, Secao, Tela } from '../ui/componentes';
import { cores } from '../ui/tema';

export default function Menu() {
  const app = useApp();
  const { cardapio, bairros, entregadores, impressoraCfg, operacao } = app;

  // telas de gerente pedem o PIN (quando houver um)
  const gerente = (rota, motivo) => async () => {
    if (await app.exigirPin(motivo)) router.push(rota);
  };

  return (
    <Tela titulo="Menu" voltar={() => router.back()}>
      <Secao titulo="Dia a dia" />
      <ItemLista titulo="Fechamento do dia" detalhe="Faturamento por pagamento, tipo e entregador; imprimir e exportar" onPress={() => router.push('/fechamento')} />
      <ItemLista titulo="Clientes" detalhe="Telefones e endereços guardados pelos pedidos" onPress={() => router.push('/clientes')} />
      <ItemLista titulo="Impressora" detalhe={impressoraCfg.nome ?? (impressoraCfg.endereco ? impressoraCfg.endereco : 'Nenhuma escolhida (usa a simulada)')} onPress={() => router.push('/impressora')} />

      <Secao titulo="Cadastros" />
      <ItemLista titulo="Cardápio" detalhe={`${cardapio.categorias.length} categoria(s) · ${cardapio.itens.length} item(ns) · ${cardapio.grupos.length} grupo(s) de opções`}
        onPress={gerente('/cardapio', 'Mexer no cardápio.')} />
      <ItemLista titulo="Bairros e taxas de entrega" detalhe={`${bairros.length} bairro(s)`} onPress={gerente('/bairros', 'Mexer nos bairros e taxas.')} />
      <ItemLista titulo="Entregadores" detalhe={`${entregadores.length} entregador(es)`} onPress={gerente('/entregadores', 'Mexer nos entregadores.')} />

      <Secao titulo="Configurações" />
      <ItemLista titulo="Loja e operação" detalhe="Nome no cupom, taxa de serviço, virada do dia, PIN do gerente" onPress={gerente('/loja', 'Mudar as configurações da loja.')} />
      <ItemLista titulo="Backup" detalhe="Salvar e restaurar todos os dados do aparelho" onPress={gerente('/backup', 'Fazer ou restaurar backup.')} />

      <Text style={{ textAlign: 'center', color: cores.suave, marginTop: 12 }}>
        Comanda Fácil {Constants.expoConfig?.version ?? ''}{operacao.pin_hash ? ' · PIN do gerente ativo' : ''}
      </Text>
    </Tela>
  );
}

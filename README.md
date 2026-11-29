# Comanda Fácil

App Android para **anotar, acompanhar e imprimir pedidos** de hamburguerias e pizzarias.
Expo SDK 54 + React Native 0.81, JavaScript, Expo Router.

- **Sem backend e sem login**: tudo fica no SQLite do aparelho (funciona sem internet).
- Impressão em impressora térmica **Bluetooth 58 mm (ESC/POS)**, com o mesmo módulo nativo do Ficha Fácil.
- O app usa código nativo (Bluetooth), então **não roda no Expo Go**: precisa de development build.

```bash
npm install
npm run android    # compila e instala o development build no celular/emulador (expo run:android)
npm start          # depois, só o Metro: abre o app já instalado
npm test           # 64 testes (regras, banco, impressão e telas)
npm run coverage
```

Para um APK de teste sem Metro: `npm run android:release`.

## O que faz

### Pedidos
- **Lista do dia** com abas Abertos / Finalizados / Cancelados / Todos, busca por número, nome, telefone ou mesa,
  tempo de espera (fica vermelho a partir de 40 min) e botão no próprio cartão para **avançar o status**.
- **Novo pedido em duas etapas**, pensado para o balcão:
  1. **Itens**: tipo (Retirada, Delivery, No local), categorias em abas e botões grandes. Item sem opções entra
     com um toque (tocar de novo soma); item com opções abre a montagem. **Segurar** o item abre a montagem para pôr observação.
  2. **Dados**: itens com +/−, editar e remover; cliente; entrega; pagamento; desconto; observação; totais.
- **Montagem do item**: grupos **selecionáveis** (ponto da carne, borda: escolha única ou múltipla, obrigatório ou
  opcional) e **adicionais** com quantidade (2x bacon), observação e quantidade. O preço soma os adicionais.
- **Pizza**: categoria do tipo pizza com tamanhos (Broto, Média, Grande...), cada um com o máximo de sabores.
  Cada sabor tem preço por tamanho; com vários sabores **cobra o mais caro**. Opções podem ter preço por tamanho (borda).
- **Status**: Criado → Em preparo → Pronto → Retirado / Entregue / Servido (conforme o tipo). Dá para pular etapas
  tocando na barra de status. A hora de cada etapa fica guardada. **Cancelar** (com motivo) e **reabrir**.
- **Delivery**: bairro (com a taxa), endereço, complemento, telefone e nome. **Entrega grátis** zera a taxa.
  **Entregador** opcional. **Volumes** contados pelos itens, com ajuste manual.
- **Cliente pelo telefone**: ao digitar um telefone conhecido, preenche nome, bairro e endereço e oferece
  **repetir o último pedido**. Clientes são guardados sozinhos ao salvar pedidos com telefone.
- **Pagamento**: Dinheiro, Pix, Débito, Crédito, Vale-refeição (ou não informado). **Troco para** com atalhos
  (R$ 50/100/200) e o troco calculado. **Já está pago** (o entregador não cobra).
- **Consumo no local**: mesa/comanda e **taxa de serviço** (% configurável, opcional por pedido).
- **Repetir pedido** e **editar** pedido já salvo (mantém o número).
- **Avisar no WhatsApp**: abre a conversa com a mensagem pronta (recebido, pronto para retirar, saiu para entrega).

### Impressão (58 mm, 32 colunas)
- **Pedido**: itens com adicionais e escolhas, observações, totais, pagamento, troco e endereço. 1 a 3 vias.
- **Via da cozinha**: só o que preparar, letra maior, sem preços.
- **Cupom de entrega**: nome, telefone, endereço, bairro, **volumes**, quanto **cobrar** (ou PAGO), **troco a levar**,
  entregador e **QR com a rota no Google Maps**. Não lista os produtos.
- **Resumo do dia** e **página de teste**.
- Impressão automática ao salvar (pedido, cozinha e/ou cupom de entrega), configurável.
- **Impressora simulada**: mostra na tela o que sairia no papel (para testar sem impressora).

### Fechamento do dia
- Faturamento, pedidos, ticket médio, taxas de entrega e de serviço, descontos, cancelados (fora do total),
  por forma de pagamento, por tipo, **por entregador** (entregas e taxas) e os 10 mais vendidos
  (pizza meio a meio conta nos dois sabores). Navega entre os dias.
- **Imprimir** o resumo e **exportar CSV** do dia ou do mês (separado por `;`, abre no Excel).
- **Virada do dia** configurável (padrão 05:00): pedidos de madrugada contam no dia anterior e a numeração
  (#001, #002...) recomeça a cada dia de trabalho.

### Cadastros e configurações
- **Cardápio**: categorias (comum ou pizza), itens/sabores, grupos de opções reutilizáveis (ligados à categoria, valendo
  para todos os itens, ou a itens), ordem com ↑ ↓, **esgotado** sem apagar (segure o item na lista), duplicar item.
- **Cardápio de exemplo** (hamburgueria + pizzaria + bebidas + 3 bairros) para conhecer o app.
- **Bairros e taxas**, **entregadores**, **clientes** (editar, ligar, novo pedido para o cliente).
- **Loja**: nome, telefone, cidade (para o mapa) e mensagem do rodapé; taxa de serviço; virada do dia.
- **PIN do gerente** (opcional): protege cardápio, bairros, entregadores, configurações, backup e cancelamentos.
  Depois do PIN certo, vale por 5 minutos.
- **Backup**: gera um `.json` com tudo e abre o compartilhar do Android (Drive, WhatsApp, e-mail). **Restaurar**
  substitui tudo numa transação (se o arquivo tiver problema, nada muda). Limpeza de pedidos antigos.

## Impressora

- Bluetooth **Classic** (SPP), 58 mm, ESC/POS: o padrão das térmicas portáteis baratas.
- Pareie primeiro no Bluetooth do Android (PIN 0000 ou 1234), depois escolha em **Menu › Impressora** e imprima a página de teste.
- Os comandos ESC/POS são gerados em JavaScript (`src/print/escpos.js`); o módulo nativo (`modules/bt-printer`) só
  conecta e envia os bytes. Texto sem acento (as impressoras baratas variam na tabela de caracteres).

## Estrutura

```
src/
  app/            telas (Expo Router)
    index.js        pedidos do dia
    pedido/editar   novo pedido / editar / repetir
    pedido/[id]     detalhe, status, impressões, cancelar
    cardapio/       categorias, itens, grupos de opções
    bairros, entregadores, clientes, fechamento, impressora, loja, backup, menu
  domain/         regras sem React (cardápio e preços, pedido e totais, fechamento, datas, CSV/backup)
  data/           SQLite (repo.js), cardápio de exemplo
  print/          layouts dos cupons, ESC/POS, impressora
  state/app.js    estado do app (banco, configurações, impressão, PIN)
  ui/             componentes, tema, montagem do item
modules/bt-printer  módulo nativo Bluetooth (Kotlin)
test/             jest (sql.js no lugar do expo-sqlite)
```

O pedido guarda uma **cópia** dos nomes e preços dos itens: mudar ou apagar algo no cardápio não altera
pedidos já feitos nem o fechamento.

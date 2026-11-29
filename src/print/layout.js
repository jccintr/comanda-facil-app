import { formatBRL } from '../domain/money.js';
import { dataHoraCurta, diaPorExtenso, horaCurta } from '../domain/datas.js';
import { detalhesLinha } from '../domain/cardapio.js';
import { calcularTotais, formatarTelefone, linkMapa, rotuloForma, TIPOS, troco, volumes } from '../domain/pedido.js';

/*
 * Documentos impressos, como listas de blocos (ver escpos.js). Bobina de 58 mm = 32 colunas.
 *  - pedido: via do cliente/balcão, com itens e valores
 *  - cozinha: só o que preparar, em letra maior e sem preços
 *  - entrega: o que o entregador precisa (endereço, volumes, quanto cobrar e troco), sem os itens
 *  - resumo do dia e página de teste
 */

export const COLUNAS = 32;

export const numeroPedido = (n) => String(n).padStart(3, '0');

const sep = (char = '-') => ({ t: 'sep', char });
const texto = (text, extra = {}) => ({ t: 'text', text, ...extra });
const centro = (text, extra = {}) => texto(text, { align: 'center', ...extra });

/** Texto com valor à direita; se não couber numa linha, o texto quebra e o valor fica na linha de baixo. */
function comValor(esquerda, valor, bold = false) {
  const direita = typeof valor === 'number' ? formatBRL(valor) : valor;
  if (esquerda.length + 1 + direita.length <= COLUNAS) return [{ t: 'pair', left: esquerda, right: direita, bold }];
  return [texto(esquerda, { bold }), { t: 'pair', left: '', right: direita, bold }];
}

function cabecalhoLoja(loja) {
  const b = [centro(loja.nome || 'Comanda Fácil', { bold: true })];
  if (loja.telefone) b.push(centro(loja.telefone));
  return b;
}

/** "DELIVERY", "RETIRADA", "MESA 4" ou "CONSUMO NO LOCAL". */
export function rotuloTipo(p) {
  if (p.tipo === 'local' && p.mesa) return `MESA ${p.mesa}`.toUpperCase();
  return TIPOS[p.tipo].curto;
}

function blocosCliente(p) {
  const b = [];
  if (p.cliente_nome) b.push(texto(`Cliente: ${p.cliente_nome}`, { bold: true }));
  if (p.cliente_telefone) b.push(texto(`Tel: ${formatarTelefone(p.cliente_telefone)}`));
  return b;
}

function blocosEndereco(p) {
  const b = [texto(p.logradouro, { bold: true })];
  if (p.complemento) b.push(texto(p.complemento));
  b.push(texto(`Bairro: ${p.bairro_nome}`, { bold: true }));
  return b;
}

function blocosPagamento(p, total) {
  const b = [];
  const forma = rotuloForma(p.forma_pagamento);
  b.push({ t: 'pair', left: 'Pagamento', right: p.pago ? `${forma} - PAGO` : forma, bold: true });
  const t = troco(p, total);
  if (p.forma_pagamento === 'dinheiro' && p.troco_para_centavos) {
    b.push(...comValor('Troco para', p.troco_para_centavos));
    b.push(...comValor('Troco', t, true));
  }
  return b;
}

/** Via do pedido com itens e valores. */
export function blocosPedido(p, loja = {}) {
  const t = calcularTotais(p);
  const b = [...cabecalhoLoja(loja), sep('=')];
  b.push(centro(`PEDIDO ${numeroPedido(p.numero)}`, { bold: true, size: 2 }));
  b.push(centro(rotuloTipo(p), { bold: true, size: 'alto' }));
  b.push(centro(dataHoraCurta(p.criado_em)));
  if (p.status === 'cancelado') b.push(centro('*** PEDIDO CANCELADO ***', { bold: true }));
  b.push(sep());
  const cliente = blocosCliente(p);
  if (cliente.length) b.push(...cliente, sep());
  for (const l of p.linhas) {
    b.push(...comValor(`${l.quantidade}x ${l.nome}`, l.preco_unitario_centavos * l.quantidade, true));
    for (const d of detalhesLinha(l)) b.push(texto(`   ${d.texto}`));
    if (l.observacao) b.push(texto(`   Obs: ${l.observacao}`));
  }
  b.push(sep());
  b.push(...comValor('Itens', t.subtotal));
  if (p.tipo === 'delivery') b.push(...comValor('Taxa de entrega', p.entrega_gratis ? 'GRATIS' : formatBRL(t.taxaEntrega)));
  if (t.desconto) b.push(...comValor('Desconto', -t.desconto));
  if (t.taxaServico) b.push(...comValor(`Taxa de servico (${p.taxa_servico_percentual}%)`, t.taxaServico));
  b.push({ t: 'pair', left: 'TOTAL', right: formatBRL(t.total), bold: true });
  b.push(...blocosPagamento(p, t.total));
  if (p.tipo === 'delivery') b.push(sep(), centro('ENTREGA', { bold: true }), ...blocosEndereco(p));
  if (p.observacao) b.push(sep(), texto(`Obs: ${p.observacao}`, { bold: true }));
  if (loja.rodape) b.push(sep(), centro(loja.rodape));
  b.push({ t: 'feed', n: 3 }, { t: 'cut' });
  return b;
}

/** Via da cozinha: o que preparar, letra maior, sem preços. */
export function blocosCozinha(p) {
  const b = [centro('COZINHA'), centro(`PEDIDO ${numeroPedido(p.numero)}`, { bold: true, size: 2 })];
  b.push(centro(rotuloTipo(p), { bold: true }));
  const quem = [p.cliente_nome, horaCurta(p.criado_em)].filter(Boolean).join(' - ');
  b.push(centro(quem), sep('='));
  for (const l of p.linhas) {
    b.push(texto(`${l.quantidade}x ${l.nome}`, { bold: true, size: 'alto' }));
    for (const d of detalhesLinha(l)) b.push(texto(`  ${d.texto}`, { bold: true }));
    if (l.observacao) b.push(texto(`  OBS: ${l.observacao}`, { bold: true }));
    b.push(sep());
  }
  if (p.observacao) b.push(texto(`OBS DO PEDIDO: ${p.observacao}`, { bold: true }), sep());
  b.push({ t: 'feed', n: 3 }, { t: 'cut' });
  return b;
}

/** Cupom de entrega: endereço, volumes, quanto cobrar e troco. Sem a lista de itens. */
export function blocosEntrega(p, loja = {}, { qrMapa = true } = {}) {
  const t = calcularTotais(p);
  const b = [centro(loja.nome || 'Comanda Fácil', { bold: true }), centro('CUPOM DE ENTREGA')];
  b.push(centro(`PEDIDO ${numeroPedido(p.numero)}`, { bold: true, size: 2 }), centro(dataHoraCurta(p.criado_em)), sep('='));
  if (p.cliente_nome) b.push(texto(p.cliente_nome, { bold: true, size: 'alto' }));
  if (p.cliente_telefone) b.push(texto(`Tel: ${formatarTelefone(p.cliente_telefone)}`, { bold: true }));
  b.push(...blocosEndereco(p), sep());
  const v = volumes(p);
  b.push(centro(`${v} ${v === 1 ? 'VOLUME' : 'VOLUMES'}`, { bold: true, size: 2 }), sep());
  if (p.pago) {
    b.push(centro('PAGO - NAO COBRAR', { bold: true, size: 'alto' }));
  } else {
    b.push(centro('COBRAR', { bold: true }), centro(formatBRL(t.total), { bold: true, size: 2 }));
    b.push(centro(rotuloForma(p.forma_pagamento), { bold: true }));
    const tr = troco(p, t.total);
    if (p.forma_pagamento === 'dinheiro' && p.troco_para_centavos) {
      b.push(...comValor('Troco para', p.troco_para_centavos), ...comValor('LEVAR TROCO', tr, true));
    }
  }
  if (p.entrega_gratis) b.push(centro('Entrega gratis'));
  if (p.entregador_nome) b.push(sep(), texto(`Entregador: ${p.entregador_nome}`));
  if (p.observacao) b.push(sep(), texto(`Obs: ${p.observacao}`, { bold: true }));
  if (qrMapa) b.push(sep(), { t: 'qr', data: linkMapa(p, loja.cidade), size: 5 }, centro('Aponte a camera: rota no mapa'));
  b.push({ t: 'feed', n: 3 }, { t: 'cut' });
  return b;
}

/** Resumo do faturamento do dia. */
export function blocosResumo(r, dia, loja = {}, agora) {
  const b = [...cabecalhoLoja(loja), centro('FECHAMENTO DO DIA', { bold: true }), centro(diaPorExtenso(dia))];
  b.push(centro(`Impresso em ${dataHoraCurta(agora)}`), sep('='));
  b.push({ t: 'pair', left: 'Pedidos', right: String(r.pedidos) });
  if (r.abertos) b.push({ t: 'pair', left: 'Ainda em aberto', right: String(r.abertos) });
  if (r.cancelados) b.push(...comValor(`Cancelados (${r.cancelados})`, r.cancelado_centavos));
  b.push(sep());
  b.push(...comValor('Itens', r.subtotal));
  if (r.taxasEntrega) b.push(...comValor('Taxas de entrega', r.taxasEntrega));
  if (r.taxasServico) b.push(...comValor('Taxa de servico', r.taxasServico));
  if (r.descontos) b.push(...comValor('Descontos', -r.descontos));
  b.push({ t: 'pair', left: 'TOTAL', right: formatBRL(r.total), bold: true });
  b.push(...comValor('Ticket medio', r.ticketMedio));

  const secao = (titulo, linhas) => {
    if (!linhas.length) return;
    b.push(sep(), texto(titulo, { bold: true }), ...linhas);
  };
  secao('POR PAGAMENTO', Object.values(r.porForma).filter((f) => f.quantidade).flatMap((f) => comValor(`${f.rotulo} (${f.quantidade})`, f.total)));
  secao('POR TIPO', Object.values(r.porTipo).filter((f) => f.quantidade).flatMap((f) => comValor(`${f.rotulo} (${f.quantidade})`, f.total)));
  secao('ENTREGADORES (taxas)', r.porEntregador.flatMap((e) => comValor(`${e.nome} (${e.entregas})`, e.taxas)));
  secao('MAIS VENDIDOS', r.maisVendidos.map((m) => texto(`${m.quantidade}x ${m.nome}`)));
  if (r.naoPagos) b.push(sep(), texto(`${r.naoPagos} pedido(s) sem marcar como pago.`));
  b.push({ t: 'feed', n: 3 }, { t: 'cut' });
  return b;
}

/** Página de teste da impressora. */
export function blocosTeste(loja = {}, impressora = '', agora) {
  return [
    centro(loja.nome || 'Comanda Fácil', { bold: true }),
    centro('PAGINA DE TESTE', { bold: true, size: 'alto' }),
    centro(dataHoraCurta(agora)),
    ...(impressora ? [centro(impressora)] : []),
    sep('='),
    texto('Letra normal: ABCDEFGHIJ 0123456789'),
    texto('Negrito', { bold: true }),
    texto('Letra alta', { size: 'alto', bold: true }),
    texto('GRANDE', { size: 2, bold: true }),
    { t: 'pair', left: '2x X-Bacon', right: formatBRL(5600) },
    texto('Acentos saem sem acento: ação, pão, café'),
    sep(),
    { t: 'qr', data: 'Comanda Facil - teste', size: 5 },
    centro('Se o QR acima aparece, o cupom de entrega pode levar o mapa.'),
    sep(),
    centro('Impressora pronta!', { bold: true }),
    { t: 'feed', n: 3 },
    { t: 'cut' },
  ];
}

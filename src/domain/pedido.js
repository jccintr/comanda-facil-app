import { somar } from './money.js';

/*
 * Pedido.
 *
 * Status: criado → preparo → pronto → (retirado | entregue | servido), conforme o tipo; cancelado à parte.
 * O operador pode pular etapas (lanchonete pequena vai direto de "criado" para "entregue").
 */

export const TIPOS = {
  retirada: { rotulo: 'Retirada', curto: 'RETIRADA', final: 'retirado', icone: '🛍️' },
  delivery: { rotulo: 'Delivery', curto: 'DELIVERY', final: 'entregue', icone: '🛵' },
  local: { rotulo: 'No local', curto: 'CONSUMO NO LOCAL', final: 'servido', icone: '🍽️' },
};

export const STATUS = {
  criado: 'Criado',
  preparo: 'Em preparo',
  pronto: 'Pronto',
  retirado: 'Retirado',
  entregue: 'Entregue',
  servido: 'Servido',
  cancelado: 'Cancelado',
};

/** Ação do botão que leva para cada status. */
export const ACAO_STATUS = {
  preparo: 'Iniciar preparo',
  pronto: 'Marcar como pronto',
  retirado: 'Cliente retirou',
  entregue: 'Saiu / entregue',
  servido: 'Servido na mesa',
};

export const FORMAS = {
  dinheiro: 'Dinheiro',
  pix: 'Pix',
  debito: 'Débito',
  credito: 'Crédito',
  vale: 'Vale-refeição',
};

export const rotuloForma = (f) => FORMAS[f] ?? 'Não informado';

/** Etapas do tipo, na ordem. */
export const etapas = (tipo) => ['criado', 'preparo', 'pronto', TIPOS[tipo].final];

export const finalizado = (p) => p.status === TIPOS[p.tipo].final;
export const aberto = (p) => p.status !== 'cancelado' && !finalizado(p);

/** Próximo status (null quando finalizado ou cancelado). */
export function proximoStatus(p) {
  if (p.status === 'cancelado') return null;
  const e = etapas(p.tipo);
  const i = e.indexOf(p.status);
  return i >= 0 && i < e.length - 1 ? e[i + 1] : null;
}

/**
 * Ao trocar o tipo do pedido já andando, o status final do tipo antigo vira o do novo
 * (um "entregue" que passa a ser retirada fica "retirado").
 */
export function ajustarStatusAoTipo(status, tipo) {
  if (['retirado', 'entregue', 'servido'].includes(status)) return TIPOS[tipo].final;
  return status;
}

export const somenteDigitos = (s) => String(s ?? '').replace(/\D/g, '');

/** "35999998888" → "(35) 99999-8888". Aceita parcial enquanto digita. */
export function formatarTelefone(s) {
  const d = somenteDigitos(s).slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  const ddd = d.slice(0, 2);
  const resto = d.slice(2);
  if (resto.length <= 4) return `(${ddd}) ${resto}`;
  const corte = resto.length === 9 ? 5 : 4;
  return `(${ddd}) ${resto.slice(0, corte)}-${resto.slice(corte)}`;
}

/** Quantidade de unidades nas linhas. */
export const unidades = (linhas) => somar(linhas, (l) => l.quantidade);

/** Volumes para o entregador: ajustado à mão ou a soma dos volumes das linhas. */
export function volumes(p) {
  if (p.volumes_ajuste !== null && p.volumes_ajuste !== undefined) return p.volumes_ajuste;
  return somar(p.linhas, (l) => (l.volumes ?? 1) * l.quantidade);
}

/**
 * Totais do pedido.
 * - subtotal: itens com adicionais
 * - taxa de entrega: só no delivery, zero com "entrega grátis"
 * - desconto: valor em reais, nunca maior que o subtotal
 * - taxa de serviço: % do subtotal com desconto, só no consumo no local
 */
export function calcularTotais(p) {
  const subtotal = somar(p.linhas, (l) => l.preco_unitario_centavos * l.quantidade);
  const taxaEntrega = p.tipo === 'delivery' && !p.entrega_gratis ? (p.taxa_entrega_centavos ?? 0) : 0;
  const desconto = Math.min(Math.max(0, p.desconto_centavos ?? 0), subtotal);
  const pct = p.tipo === 'local' ? (p.taxa_servico_percentual ?? 0) : 0;
  const taxaServico = Math.round(((subtotal - desconto) * pct) / 100);
  return { subtotal, taxaEntrega, desconto, taxaServico, total: subtotal - desconto + taxaEntrega + taxaServico };
}

/** Troco a levar (0 quando não precisa). */
export function troco(p, total) {
  if (p.forma_pagamento !== 'dinheiro' || !p.troco_para_centavos) return 0;
  return Math.max(0, p.troco_para_centavos - total);
}

/** Problemas que impedem salvar (lista vazia = pode salvar). */
export function validarPedido(p) {
  const erros = [];
  if (!p.linhas.length) erros.push('Adicione pelo menos um item.');
  if (p.tipo === 'delivery') {
    if (!p.bairro_id) erros.push('Escolha o bairro da entrega.');
    if (!p.logradouro?.trim()) erros.push('Informe o endereço da entrega.');
    if (somenteDigitos(p.cliente_telefone).length < 10) erros.push('Informe o telefone do cliente com DDD.');
  }
  const { total } = calcularTotais(p);
  if (p.forma_pagamento === 'dinheiro' && p.troco_para_centavos && p.troco_para_centavos < total) {
    erros.push('O "troco para" é menor que o total do pedido.');
  }
  return erros;
}

/** Pedido em branco para o editor. */
export function pedidoVazio(tipo = 'retirada', { taxaServico = 0 } = {}) {
  return {
    id: null,
    numero: null,
    tipo,
    status: 'criado',
    linhas: [],
    cliente_nome: '',
    cliente_telefone: '',
    mesa: '',
    bairro_id: null,
    bairro_nome: '',
    logradouro: '',
    complemento: '',
    entrega_gratis: false,
    taxa_entrega_centavos: 0,
    entregador_id: null,
    entregador_nome: '',
    forma_pagamento: null,
    pago: false,
    troco_para_centavos: 0,
    desconto_centavos: 0,
    taxa_servico_percentual: taxaServico,
    volumes_ajuste: null,
    observacao: '',
  };
}

/** Cópia para "repetir pedido": mesmos itens e cliente, sem número, status, pagamento confirmado e entregador. */
export function repetirPedido(p, novoUid) {
  const base = pedidoVazio(p.tipo, { taxaServico: p.taxa_servico_percentual });
  return {
    ...base,
    linhas: p.linhas.map((l) => ({ ...l, uid: novoUid() })),
    cliente_nome: p.cliente_nome,
    cliente_telefone: p.cliente_telefone,
    mesa: p.mesa,
    bairro_id: p.bairro_id,
    bairro_nome: p.bairro_nome,
    logradouro: p.logradouro,
    complemento: p.complemento,
    entrega_gratis: p.entrega_gratis,
    taxa_entrega_centavos: p.taxa_entrega_centavos,
    forma_pagamento: p.forma_pagamento,
    observacao: p.observacao,
  };
}

/** Rótulo de quem é o pedido na lista: nome, mesa ou telefone. */
export function identificacao(p) {
  const partes = [];
  if (p.tipo === 'local' && p.mesa) partes.push(`Mesa ${p.mesa}`);
  if (p.cliente_nome) partes.push(p.cliente_nome);
  if (!partes.length && p.cliente_telefone) partes.push(formatarTelefone(p.cliente_telefone));
  return partes.join(' · ') || 'Sem nome';
}

/** Link do Google Maps para o endereço (vai no QR do cupom de entrega). */
export function linkMapa(p, cidade) {
  const partes = [p.logradouro, p.bairro_nome, cidade].map((x) => (x ?? '').trim()).filter(Boolean);
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(partes.join(', '))}`;
}

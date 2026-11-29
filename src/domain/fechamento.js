import { calcularTotais, FORMAS, rotuloForma, TIPOS, aberto } from './pedido.js';

/**
 * Resumo do faturamento de um dia. Cancelados ficam fora dos valores (só contados).
 * Pedidos ainda abertos entram no faturamento (foram vendidos) e são contados à parte.
 */
export function resumoDia(pedidos) {
  const validos = pedidos.filter((p) => p.status !== 'cancelado');
  const r = {
    pedidos: validos.length,
    cancelados: pedidos.length - validos.length,
    cancelado_centavos: 0,
    abertos: validos.filter(aberto).length,
    subtotal: 0,
    taxasEntrega: 0,
    descontos: 0,
    taxasServico: 0,
    total: 0,
    ticketMedio: 0,
    naoPagos: 0,
    porForma: {},
    porTipo: {},
    porEntregador: [],
    maisVendidos: [],
  };
  for (const f of [...Object.keys(FORMAS), 'nao_informado']) r.porForma[f] = { rotulo: rotuloForma(f), quantidade: 0, total: 0 };
  for (const [t, def] of Object.entries(TIPOS)) r.porTipo[t] = { rotulo: def.rotulo, quantidade: 0, total: 0 };

  const entregadores = new Map();
  const vendidos = new Map();
  for (const p of pedidos) {
    if (p.status === 'cancelado') r.cancelado_centavos += calcularTotais(p).total;
  }
  for (const p of validos) {
    const t = calcularTotais(p);
    r.subtotal += t.subtotal;
    r.taxasEntrega += t.taxaEntrega;
    r.descontos += t.desconto;
    r.taxasServico += t.taxaServico;
    r.total += t.total;
    if (!p.pago) r.naoPagos += 1;
    const forma = r.porForma[p.forma_pagamento] ? p.forma_pagamento : 'nao_informado';
    r.porForma[forma].quantidade += 1;
    r.porForma[forma].total += t.total;
    r.porTipo[p.tipo].quantidade += 1;
    r.porTipo[p.tipo].total += t.total;
    if (p.tipo === 'delivery') {
      const nome = p.entregador_nome || 'Sem entregador';
      const e = entregadores.get(nome) ?? { nome, entregas: 0, taxas: 0 };
      e.entregas += 1;
      e.taxas += t.taxaEntrega;
      entregadores.set(nome, e);
    }
    for (const l of p.linhas) {
      // pizza conta cada sabor (a pizza meio a meio soma nos dois)
      const nomes = l.tipo === 'pizza' ? l.sabores.map((s) => `Pizza ${s.nome}`) : [l.nome];
      for (const nome of nomes) vendidos.set(nome, (vendidos.get(nome) ?? 0) + l.quantidade);
    }
  }
  r.ticketMedio = r.pedidos ? Math.round(r.total / r.pedidos) : 0;
  r.porEntregador = [...entregadores.values()].sort((a, b) => b.entregas - a.entregas || a.nome.localeCompare(b.nome));
  r.maisVendidos = [...vendidos.entries()]
    .map(([nome, quantidade]) => ({ nome, quantidade }))
    .sort((a, b) => b.quantidade - a.quantidade || a.nome.localeCompare(b.nome))
    .slice(0, 10);
  return r;
}

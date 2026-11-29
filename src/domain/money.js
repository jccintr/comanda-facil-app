/** Formata centavos como "R$ 1.234,56" (sem depender do Intl do aparelho). */
export function formatBRL(centavos) {
  const negativo = centavos < 0;
  const abs = Math.abs(Math.round(centavos));
  const reais = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const cents = String(abs % 100).padStart(2, '0');
  return `${negativo ? '-' : ''}R$ ${reais},${cents}`;
}

/** Valor digitado num teclado numérico (só dígitos, da direita para a esquerda) → centavos. */
export function digitosParaCentavos(digitos) {
  const limpo = String(digitos).replace(/\D/g, '').replace(/^0+/, '').slice(0, 9);
  return limpo ? Number(limpo) : 0;
}

export const somar = (lista, fn) => lista.reduce((acc, x) => acc + fn(x), 0);

/** "12,5" / "12.50" / "R$ 1.234,56" → centavos (para campos de valor digitados livremente). */
export function textoParaCentavos(texto) {
  const limpo = String(texto ?? '').replace(/[^\d,.-]/g, '');
  if (!limpo) return 0;
  // vírgula é o separador decimal; pontos antes dela são de milhar
  const normal = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo;
  const n = Number(normal);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

/** Centavos → "12,50" (sem o "R$"), para preencher campos de edição. */
export const centavosParaTexto = (c) => formatBRL(c).replace('R$ ', '');

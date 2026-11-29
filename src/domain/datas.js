const dd = (n) => String(n).padStart(2, '0');

/**
 * Dia de trabalho do pedido (AAAA-MM-DD, no horário do aparelho). Pedidos feitos de madrugada, antes da
 * `virada` (hora), contam no dia anterior: a pizzaria que fecha à 1h não começa um "dia" novo à meia-noite.
 */
export function diaOperacional(iso, virada = 5) {
  const d = new Date(iso);
  if (d.getHours() < virada) d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${dd(d.getMonth() + 1)}-${dd(d.getDate())}`;
}

/** "2026-11-28" → "28/11/2026". */
export function formatarDia(dia) {
  const [a, m, d] = dia.split('-');
  return `${d}/${m}/${a}`;
}

const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/** "sábado, 28/11/2026". */
export function diaPorExtenso(dia) {
  const [a, m, d] = dia.split('-').map(Number);
  return `${SEMANA[new Date(a, m - 1, d).getDay()]}, ${formatarDia(dia)}`;
}

/** Soma (ou subtrai) dias a um dia AAAA-MM-DD. */
export function somarDias(dia, n) {
  const [a, m, d] = dia.split('-').map(Number);
  const x = new Date(a, m - 1, d + n);
  return `${x.getFullYear()}-${dd(x.getMonth() + 1)}-${dd(x.getDate())}`;
}

/** "21:47" no horário do aparelho. */
export function horaCurta(iso) {
  const d = new Date(iso);
  return `${dd(d.getHours())}:${dd(d.getMinutes())}`;
}

/** "28/11/26 21:47" no horário do aparelho. */
export function dataHoraCurta(iso) {
  const d = new Date(iso);
  return `${dd(d.getDate())}/${dd(d.getMonth() + 1)}/${dd(d.getFullYear() % 100)} ${horaCurta(iso)}`;
}

/** Minutos inteiros entre dois instantes ISO (nunca negativo). */
export const minutosEntre = (de, ate) => Math.max(0, Math.floor((new Date(ate) - new Date(de)) / 60000));

/** "agora", "12 min", "1h05". */
export function tempoDecorrido(minutos) {
  if (minutos < 1) return 'agora';
  if (minutos < 60) return `${minutos} min`;
  return `${Math.floor(minutos / 60)}h${dd(minutos % 60)}`;
}

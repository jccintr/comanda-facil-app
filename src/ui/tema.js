// Grafite com mostarda: alto contraste para balcão claro e cozinha, e diferente do laranja do Ficha Fácil.
export const cores = {
  fundo: '#F3EFE6',
  superficie: '#FFFFFF',
  borda: '#D9D1C2',
  texto: '#191512',
  suave: '#5A5248',
  primaria: '#191512',
  primariaTexto: '#FFFFFF',
  destaque: '#F2A900',
  destaqueTexto: '#191512',
  selecionado: '#FFF0BF',
  sucesso: '#2B8A3E',
  perigo: '#C92A2A',
  aviso: '#C2410C',
  info: '#1864AB',
};

/** Cor de cada tipo de pedido (etiqueta na lista e no detalhe). */
export const corTipo = { retirada: '#1864AB', delivery: '#C2410C', local: '#2B8A3E' };

/** Cor de cada status. */
export const corStatus = {
  criado: '#5A5248', preparo: '#B35C00', pronto: '#1864AB', retirado: '#2B8A3E', entregue: '#2B8A3E', servido: '#2B8A3E', cancelado: '#C92A2A',
};

export const espaco = (n) => n * 4;

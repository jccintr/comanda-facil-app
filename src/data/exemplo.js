import { salvarBairro, salvarCategoria, salvarGrupo, salvarItem } from './repo.js';

/**
 * Cardápio de exemplo (hamburgueria + pizzaria + bebidas) e três bairros, para conhecer o app
 * sem cadastrar tudo. Só é oferecido com o cardápio vazio.
 */
export async function carregarExemplo(db, uuid) {
  const ponto = await salvarGrupo(db, {
    nome: 'Ponto da carne', tipo: 'selecionavel', minimo: 1, maximo: 1,
    opcoes: [{ nome: 'Mal passado' }, { nome: 'Ao ponto' }, { nome: 'Bem passado' }],
  }, uuid);
  const adicionais = await salvarGrupo(db, {
    nome: 'Adicionais', tipo: 'adicional', minimo: 0, maximo: 0,
    opcoes: [
      { nome: 'Bacon', preco_centavos: 400 }, { nome: 'Cheddar', preco_centavos: 300 },
      { nome: 'Ovo', preco_centavos: 250 }, { nome: 'Hambúrguer extra', preco_centavos: 800 },
    ],
  }, uuid);
  const lanches = await salvarCategoria(db, { nome: 'Lanches', tipo: 'comum', grupo_ids: [ponto.id, adicionais.id] }, uuid);
  for (const [nome, preco, descricao] of [
    ['X-Burger', 2200, 'Pão, hambúrguer 150 g, queijo e maionese da casa'],
    ['X-Salada', 2400, 'Pão, hambúrguer, queijo, alface, tomate e maionese'],
    ['X-Bacon', 2800, 'Pão, hambúrguer, queijo, bacon e maionese'],
    ['X-Tudo', 3400, 'Pão, 2 hambúrgueres, queijo, bacon, ovo, presunto e salada'],
  ]) await salvarItem(db, { categoria_id: lanches.id, nome, preco_centavos: preco, descricao }, uuid);

  const tamanhos = [
    { id: uuid(), nome: 'Broto', max_sabores: 1, volumes: 1 },
    { id: uuid(), nome: 'Média', max_sabores: 2, volumes: 1 },
    { id: uuid(), nome: 'Grande', max_sabores: 3, volumes: 1 },
  ];
  const [broto, media, grande] = tamanhos.map((t) => t.id);
  const borda = await salvarGrupo(db, {
    nome: 'Borda', tipo: 'selecionavel', minimo: 0, maximo: 1,
    opcoes: [
      { nome: 'Borda de catupiry', preco_centavos: 800, precos: { [broto]: 500, [media]: 700, [grande]: 900 } },
      { nome: 'Borda de cheddar', preco_centavos: 800, precos: { [broto]: 500, [media]: 700, [grande]: 900 } },
    ],
  }, uuid);
  const pizzas = await salvarCategoria(db, { nome: 'Pizzas', tipo: 'pizza', tamanhos, grupo_ids: [borda.id] }, uuid);
  for (const [nome, b, m, g] of [
    ['Mussarela', 3000, 4200, 5200], ['Calabresa', 3200, 4500, 5500], ['Frango com catupiry', 3500, 4900, 5900],
    ['Portuguesa', 3500, 4900, 5900], ['Quatro queijos', 3800, 5200, 6400],
  ]) await salvarItem(db, { categoria_id: pizzas.id, nome, precos: { [broto]: b, [media]: m, [grande]: g } }, uuid);

  const bebidas = await salvarCategoria(db, { nome: 'Bebidas', tipo: 'comum' }, uuid);
  for (const [nome, preco] of [['Refrigerante lata', 600], ['Refrigerante 2 L', 1400], ['Suco natural', 900], ['Água', 400]]) {
    await salvarItem(db, { categoria_id: bebidas.id, nome, preco_centavos: preco }, uuid);
  }
  for (const [nome, taxa] of [['Centro', 500], ['Vila Nova', 700], ['Jardim América', 900]]) {
    await salvarBairro(db, { nome, taxa_centavos: taxa }, uuid);
  }
}

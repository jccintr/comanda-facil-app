/*
 * Cardápio e montagem de itens.
 *
 * cardapio = {
 *   categorias: [{ id, nome, tipo: 'comum'|'pizza', ativo, ordem, grupo_ids: [], tamanhos: [{ id, nome, max_sabores, volumes }] }],
 *   itens:      [{ id, categoria_id, nome, descricao, preco_centavos, precos: { [tamanhoId]: centavos }, volumes, ativo, grupo_ids: [] }],
 *   grupos:     [{ id, nome, tipo: 'selecionavel'|'adicional', minimo, maximo, opcoes: [{ id, nome, preco_centavos, precos, ativo }] }],
 * }
 *
 * - Selecionável: o cliente escolhe entre as opções (ponto da carne, molho, sabor do suco). `minimo` 1 = obrigatório,
 *   `maximo` = quantas pode marcar (1 = escolha única). Cada opção marcada conta 1.
 * - Adicional: extras pagos com quantidade (2x bacon). `maximo` 0 = sem limite.
 * - Grupos da categoria valem para todos os itens dela; o item pode ter grupos próprios.
 * - Pizza: a categoria tem tamanhos (Broto, Média, Grande...) e cada sabor (item) tem um preço por tamanho.
 *   Com vários sabores cobra-se o do sabor mais caro. Opções podem ter preço por tamanho (borda recheada).
 *
 * escolhas (na montagem) = { [grupoId]: { [opcaoId]: quantidade } }
 */

export const TIPOS_GRUPO = {
  selecionavel: 'Selecionável',
  adicional: 'Adicional',
};

/** Preço da opção no tamanho (pizza) ou o preço único. */
export function precoOpcao(opcao, tamanhoId = null) {
  const porTamanho = tamanhoId ? opcao.precos?.[tamanhoId] : undefined;
  return porTamanho ?? opcao.preco_centavos ?? 0;
}

/** Preço do sabor no tamanho; `null` quando o sabor não é vendido nesse tamanho. */
export function precoSabor(item, tamanhoId) {
  const p = item.precos?.[tamanhoId];
  return p === undefined || p === null ? null : p;
}

/** Grupos que se aplicam: os da categoria e depois os do item, sem repetir, só os que têm opção ativa. */
export function gruposAplicaveis(cardapio, categoria, item = null) {
  const ids = [...(categoria?.grupo_ids ?? []), ...(item?.grupo_ids ?? [])];
  const vistos = new Set();
  const out = [];
  for (const id of ids) {
    if (vistos.has(id)) continue;
    vistos.add(id);
    const g = cardapio.grupos.find((x) => x.id === id);
    if (!g) continue;
    const opcoes = g.opcoes.filter((o) => o.ativo !== false);
    if (opcoes.length) out.push({ ...g, opcoes });
  }
  return out;
}

/** Texto curto da regra do grupo: "obrigatório · escolha 1", "opcional · até 3". */
export function regraGrupo(g) {
  const parte = g.minimo > 0 ? 'obrigatório' : 'opcional';
  if (g.tipo === 'selecionavel') {
    const max = Math.max(1, g.maximo || 1);
    if (g.minimo > 0 && g.minimo === max) return `${parte} · escolha ${max}`;
    return `${parte} · até ${max}`;
  }
  if (g.maximo > 0) return `${parte} · até ${g.maximo}`;
  return parte;
}

const totalGrupo = (escolhas, gid) => Object.values(escolhas?.[gid] ?? {}).reduce((a, b) => a + b, 0);

/**
 * Aplica um toque numa opção e devolve as novas escolhas.
 *  - selecionável de escolha única: troca a opção marcada
 *  - selecionável múltiplo: marca/desmarca, respeitando o máximo
 *  - adicional: `delta` +1/-1, respeitando o máximo do grupo
 */
export function tocarOpcao(escolhas, grupo, opcaoId, delta = 1) {
  const atual = { ...(escolhas?.[grupo.id] ?? {}) };
  if (grupo.tipo === 'selecionavel') {
    const max = Math.max(1, grupo.maximo || 1);
    if (atual[opcaoId]) delete atual[opcaoId];
    else if (max === 1) {
      for (const k of Object.keys(atual)) delete atual[k];
      atual[opcaoId] = 1;
    } else if (Object.keys(atual).length < max) atual[opcaoId] = 1;
  } else {
    const total = Object.values(atual).reduce((a, b) => a + b, 0);
    const q = (atual[opcaoId] ?? 0) + delta;
    if (delta > 0 && grupo.maximo > 0 && total >= grupo.maximo) return escolhas;
    if (q <= 0) delete atual[opcaoId];
    else atual[opcaoId] = q;
  }
  return { ...escolhas, [grupo.id]: atual };
}

/** Problemas das escolhas (lista vazia = pode adicionar). */
export function validarEscolhas(grupos, escolhas) {
  const erros = [];
  for (const g of grupos) {
    const total = totalGrupo(escolhas, g.id);
    const max = g.tipo === 'selecionavel' ? Math.max(1, g.maximo || 1) : g.maximo;
    if (total < g.minimo) erros.push(g.minimo === 1 ? `Escolha: ${g.nome}` : `Escolha ${g.minimo} em ${g.nome}`);
    else if (max > 0 && total > max) erros.push(`No máximo ${max} em ${g.nome}`);
  }
  return erros;
}

/** Escolhas → lista gravada no pedido (só nomes e preços; o pedido não depende mais do cardápio). */
export function resolverEscolhas(grupos, escolhas, tamanhoId = null) {
  const out = [];
  for (const g of grupos) {
    const marcadas = escolhas?.[g.id] ?? {};
    const opcoes = g.opcoes
      .filter((o) => marcadas[o.id])
      .map((o) => ({ id: o.id, nome: o.nome, quantidade: marcadas[o.id], preco_centavos: precoOpcao(o, tamanhoId) }));
    if (opcoes.length) out.push({ grupo_id: g.id, grupo: g.nome, tipo: g.tipo, opcoes });
  }
  return out;
}

/** Soma dos extras de uma linha (por unidade). */
export const somaEscolhas = (escolhas) => escolhas.reduce(
  (acc, g) => acc + g.opcoes.reduce((a, o) => a + o.preco_centavos * o.quantidade, 0), 0,
);

/** Fração impressa de cada sabor: 1 sabor = '', 2 = '1/2', 3 = '1/3'... */
export const fracao = (n) => (n > 1 ? `1/${n}` : '');

/** Preço base da pizza: o do sabor mais caro no tamanho. */
export function precoPizza(sabores, tamanhoId) {
  const precos = sabores.map((s) => precoSabor(s, tamanhoId)).filter((p) => p !== null);
  return precos.length ? Math.max(...precos) : 0;
}

/**
 * Monta a linha do pedido (cópia de nomes e preços).
 *
 * Comum: { categoria, item, escolhas, quantidade, observacao }
 * Pizza: { categoria, tamanho, sabores: [item...], escolhas, quantidade, observacao }
 */
export function montarLinha(cardapio, { uid, categoria, item, tamanho, sabores, escolhas = {}, quantidade = 1, observacao = '' }) {
  const pizza = categoria.tipo === 'pizza';
  const grupos = gruposAplicaveis(cardapio, categoria, pizza ? null : item);
  const resolvidas = resolverEscolhas(grupos, escolhas, pizza ? tamanho.id : null);
  const base = pizza ? precoPizza(sabores, tamanho.id) : item.preco_centavos;
  const linha = {
    uid,
    tipo: pizza ? 'pizza' : 'comum',
    categoria_id: categoria.id,
    categoria: categoria.nome,
    quantidade,
    observacao: observacao.trim(),
    escolhas: resolvidas,
    // guardadas para reabrir a montagem na edição do pedido
    selecao: escolhas,
    preco_base_centavos: base,
    preco_unitario_centavos: base + somaEscolhas(resolvidas),
  };
  if (pizza) {
    Object.assign(linha, {
      tamanho_id: tamanho.id,
      tamanho: tamanho.nome,
      sabores: sabores.map((s) => ({ id: s.id, nome: s.nome })),
      nome: sabores.length === 1 ? `Pizza ${sabores[0].nome} (${tamanho.nome})` : `Pizza ${tamanho.nome} ${sabores.length} sabores`,
      volumes: tamanho.volumes ?? 1,
    });
  } else {
    Object.assign(linha, { item_id: item.id, nome: item.nome, volumes: item.volumes ?? 1 });
  }
  return linha;
}

/** Duas linhas iguais (mesmo item, mesmas escolhas, sem observação diferente) podem virar uma só. */
export function mesmaMontagem(a, b) {
  return a.tipo === b.tipo && a.item_id === b.item_id && a.tamanho_id === b.tamanho_id
    && JSON.stringify(a.sabores ?? null) === JSON.stringify(b.sabores ?? null)
    && JSON.stringify(a.escolhas) === JSON.stringify(b.escolhas)
    && a.observacao === b.observacao;
}

/**
 * Detalhes da linha para mostrar e imprimir: sabores ("1/2 Calabresa"), escolhas ("> Ao ponto") e
 * adicionais ("+ 2x Bacon"), cada um com o valor que soma a uma unidade do item (0 quando não cobra).
 */
export function detalhesLinha(linha) {
  const out = [];
  if (linha.tipo === 'pizza' && linha.sabores.length > 1) {
    const f = fracao(linha.sabores.length);
    for (const s of linha.sabores) out.push({ texto: `${f} ${s.nome}`, valor: 0 });
  }
  for (const g of linha.escolhas) {
    for (const o of g.opcoes) {
      const qtd = o.quantidade > 1 ? `${o.quantidade}x ` : '';
      out.push({ texto: g.tipo === 'adicional' ? `+ ${qtd}${o.nome}` : `> ${o.nome}`, valor: o.preco_centavos * o.quantidade });
    }
  }
  return out;
}

/** Itens disponíveis (ativos) de uma categoria, na ordem. */
export const itensDaCategoria = (cardapio, categoriaId, { todos = false } = {}) => cardapio.itens
  .filter((i) => i.categoria_id === categoriaId && (todos || i.ativo !== false));

/** Sabores que existem no tamanho. */
export const saboresNoTamanho = (cardapio, categoriaId, tamanhoId) => itensDaCategoria(cardapio, categoriaId)
  .filter((i) => precoSabor(i, tamanhoId) !== null);

/** Menor preço de um tamanho ("a partir de"). */
export function aPartirDe(cardapio, categoriaId, tamanhoId) {
  const precos = saboresNoTamanho(cardapio, categoriaId, tamanhoId).map((i) => precoSabor(i, tamanhoId));
  return precos.length ? Math.min(...precos) : null;
}

/** Categorias que aparecem no pedido: ativas e com algo para vender. */
export function categoriasVendaveis(cardapio) {
  return cardapio.categorias.filter((c) => c.ativo !== false && (c.tipo === 'pizza'
    ? c.tamanhos.some((t) => saboresNoTamanho(cardapio, c.id, t.id).length)
    : itensDaCategoria(cardapio, c.id).length));
}

import { diaOperacional } from '../domain/datas.js';
import { calcularTotais, somenteDigitos } from '../domain/pedido.js';

/*
 * Banco local do aparelho. Recebe um `db` com a API assíncrona do expo-sqlite
 * (execAsync, runAsync, getFirstAsync, getAllAsync, withExclusiveTransactionAsync).
 * Listas e mapas (preços por tamanho, grupos, linhas do pedido) ficam em colunas JSON.
 */

export const ESQUEMA = `
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS kv (chave TEXT PRIMARY KEY NOT NULL, valor TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS categorias (
  id TEXT PRIMARY KEY NOT NULL, nome TEXT NOT NULL, tipo TEXT NOT NULL DEFAULT 'comum', ordem INTEGER NOT NULL DEFAULT 0,
  ativo INTEGER NOT NULL DEFAULT 1, grupo_ids TEXT NOT NULL DEFAULT '[]', tamanhos TEXT NOT NULL DEFAULT '[]');
CREATE TABLE IF NOT EXISTS itens (
  id TEXT PRIMARY KEY NOT NULL, categoria_id TEXT NOT NULL, nome TEXT NOT NULL, descricao TEXT NOT NULL DEFAULT '',
  preco_centavos INTEGER NOT NULL DEFAULT 0, precos TEXT NOT NULL DEFAULT '{}', volumes INTEGER NOT NULL DEFAULT 1,
  ativo INTEGER NOT NULL DEFAULT 1, ordem INTEGER NOT NULL DEFAULT 0, grupo_ids TEXT NOT NULL DEFAULT '[]');
CREATE INDEX IF NOT EXISTS itens_categoria ON itens (categoria_id);
CREATE TABLE IF NOT EXISTS grupos (
  id TEXT PRIMARY KEY NOT NULL, nome TEXT NOT NULL, tipo TEXT NOT NULL, minimo INTEGER NOT NULL DEFAULT 0,
  maximo INTEGER NOT NULL DEFAULT 0, ordem INTEGER NOT NULL DEFAULT 0, opcoes TEXT NOT NULL DEFAULT '[]');
CREATE TABLE IF NOT EXISTS bairros (
  id TEXT PRIMARY KEY NOT NULL, nome TEXT NOT NULL, taxa_centavos INTEGER NOT NULL DEFAULT 0, ativo INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS entregadores (id TEXT PRIMARY KEY NOT NULL, nome TEXT NOT NULL, ativo INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS clientes (
  telefone TEXT PRIMARY KEY NOT NULL, nome TEXT NOT NULL DEFAULT '', bairro_id TEXT, logradouro TEXT NOT NULL DEFAULT '',
  complemento TEXT NOT NULL DEFAULT '', pedidos INTEGER NOT NULL DEFAULT 0, atualizado_em TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS pedidos (
  id TEXT PRIMARY KEY NOT NULL, numero INTEGER NOT NULL, dia TEXT NOT NULL, criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL,
  tipo TEXT NOT NULL, status TEXT NOT NULL, status_em TEXT NOT NULL DEFAULT '{}', linhas TEXT NOT NULL,
  cliente_nome TEXT NOT NULL DEFAULT '', cliente_telefone TEXT NOT NULL DEFAULT '', mesa TEXT NOT NULL DEFAULT '',
  bairro_id TEXT, bairro_nome TEXT NOT NULL DEFAULT '', logradouro TEXT NOT NULL DEFAULT '', complemento TEXT NOT NULL DEFAULT '',
  entrega_gratis INTEGER NOT NULL DEFAULT 0, taxa_entrega_centavos INTEGER NOT NULL DEFAULT 0,
  entregador_id TEXT, entregador_nome TEXT NOT NULL DEFAULT '',
  forma_pagamento TEXT, pago INTEGER NOT NULL DEFAULT 0, troco_para_centavos INTEGER NOT NULL DEFAULT 0,
  desconto_centavos INTEGER NOT NULL DEFAULT 0, taxa_servico_percentual REAL NOT NULL DEFAULT 0,
  volumes_ajuste INTEGER, observacao TEXT NOT NULL DEFAULT '', total_centavos INTEGER NOT NULL DEFAULT 0,
  motivo_cancelamento TEXT NOT NULL DEFAULT '', impressoes INTEGER NOT NULL DEFAULT 0,
  UNIQUE (dia, numero));
CREATE INDEX IF NOT EXISTS pedidos_dia ON pedidos (dia);
CREATE INDEX IF NOT EXISTS pedidos_telefone ON pedidos (cliente_telefone);
`;

export const TABELAS = ['kv', 'categorias', 'itens', 'grupos', 'bairros', 'entregadores', 'clientes', 'pedidos'];

// colunas JSON e booleanas de cada tabela (para ler/gravar e para o backup)
const JSON_COLS = {
  categorias: ['grupo_ids', 'tamanhos'], itens: ['precos', 'grupo_ids'], grupos: ['opcoes'], pedidos: ['linhas', 'status_em'],
};
const BOOL_COLS = {
  categorias: ['ativo'], itens: ['ativo'], bairros: ['ativo'], entregadores: ['ativo'], pedidos: ['entrega_gratis', 'pago'],
};

function deLinha(tabela, row) {
  if (!row) return null;
  const o = { ...row };
  for (const c of JSON_COLS[tabela] ?? []) o[c] = JSON.parse(o[c]);
  for (const c of BOOL_COLS[tabela] ?? []) o[c] = Boolean(o[c]);
  return o;
}

function paraLinha(tabela, obj) {
  const o = { ...obj };
  for (const c of JSON_COLS[tabela] ?? []) if (c in o) o[c] = JSON.stringify(o[c]);
  for (const c of BOOL_COLS[tabela] ?? []) if (c in o) o[c] = o[c] ? 1 : 0;
  return o;
}

/** INSERT OR REPLACE de um objeto com as colunas dele. */
async function gravarLinha(db, tabela, obj) {
  const o = paraLinha(tabela, obj);
  const cols = Object.keys(o);
  await db.runAsync(
    `INSERT OR REPLACE INTO ${tabela} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
    cols.map((c) => o[c]),
  );
}

export const transacao = (db, fn) => db.withExclusiveTransactionAsync((txn) => fn(txn));

export async function migrar(db) {
  await db.execAsync(ESQUEMA);
}

// ---- chave/valor (JSON)

export async function ler(db, chave, padrao = null) {
  const r = await db.getFirstAsync('SELECT valor FROM kv WHERE chave = ?', chave);
  return r ? JSON.parse(r.valor) : padrao;
}

export async function gravar(db, chave, valor) {
  await db.runAsync('INSERT OR REPLACE INTO kv (chave, valor) VALUES (?, ?)', chave, JSON.stringify(valor));
}

// ---- cardápio

export async function carregarCardapio(db) {
  const categorias = (await db.getAllAsync('SELECT * FROM categorias ORDER BY ordem, nome')).map((r) => deLinha('categorias', r));
  const itens = (await db.getAllAsync('SELECT * FROM itens ORDER BY ordem, nome')).map((r) => deLinha('itens', r));
  const grupos = (await db.getAllAsync('SELECT * FROM grupos ORDER BY ordem, nome')).map((r) => deLinha('grupos', r));
  return { categorias, itens, grupos };
}

async function proximaOrdem(db, tabela, where = '', ...params) {
  const r = await db.getFirstAsync(`SELECT COALESCE(MAX(ordem), -1) + 1 AS o FROM ${tabela} ${where}`, ...params);
  return r.o;
}

export async function salvarCategoria(db, cat, uuid) {
  const nova = !cat.id;
  const o = {
    id: cat.id ?? uuid(),
    nome: cat.nome.trim(),
    tipo: cat.tipo ?? 'comum',
    ativo: cat.ativo ?? true,
    grupo_ids: cat.grupo_ids ?? [],
    tamanhos: (cat.tamanhos ?? []).map((t) => ({
      id: t.id ?? uuid(), nome: t.nome.trim(), max_sabores: Math.max(1, t.max_sabores ?? 1), volumes: t.volumes ?? 1,
    })),
    ordem: nova ? await proximaOrdem(db, 'categorias') : cat.ordem ?? 0,
  };
  if (!o.nome) throw new Error('Dê um nome para a categoria.');
  if (o.tipo === 'pizza' && !o.tamanhos.length) throw new Error('Cadastre pelo menos um tamanho de pizza.');
  await transacao(db, async (db) => {
    await gravarLinha(db, 'categorias', o);
    // tamanho removido: tira o preço dele dos sabores
    const ids = new Set(o.tamanhos.map((t) => t.id));
    for (const r of await db.getAllAsync('SELECT id, precos FROM itens WHERE categoria_id = ?', o.id)) {
      const precos = JSON.parse(r.precos);
      const limpos = Object.fromEntries(Object.entries(precos).filter(([k]) => ids.has(k)));
      if (Object.keys(limpos).length !== Object.keys(precos).length) {
        await db.runAsync('UPDATE itens SET precos = ? WHERE id = ?', JSON.stringify(limpos), r.id);
      }
    }
  });
  return o;
}

export async function excluirCategoria(db, id) {
  const r = await db.getFirstAsync('SELECT COUNT(*) AS n FROM itens WHERE categoria_id = ?', id);
  if (r.n) throw new Error('Exclua ou mova os itens da categoria antes.');
  await db.runAsync('DELETE FROM categorias WHERE id = ?', id);
}

export async function salvarItem(db, item, uuid) {
  const nova = !item.id;
  const o = {
    id: item.id ?? uuid(),
    categoria_id: item.categoria_id,
    nome: item.nome.trim(),
    descricao: (item.descricao ?? '').trim(),
    preco_centavos: item.preco_centavos ?? 0,
    precos: item.precos ?? {},
    volumes: Math.max(0, item.volumes ?? 1),
    ativo: item.ativo ?? true,
    grupo_ids: item.grupo_ids ?? [],
    ordem: nova ? await proximaOrdem(db, 'itens', 'WHERE categoria_id = ?', item.categoria_id) : item.ordem ?? 0,
  };
  if (!o.nome) throw new Error('Dê um nome para o item.');
  await gravarLinha(db, 'itens', o);
  return o;
}

export const excluirItem = (db, id) => db.runAsync('DELETE FROM itens WHERE id = ?', id);

export async function salvarGrupo(db, grupo, uuid) {
  const nova = !grupo.id;
  const o = {
    id: grupo.id ?? uuid(),
    nome: grupo.nome.trim(),
    tipo: grupo.tipo,
    minimo: Math.max(0, grupo.minimo ?? 0),
    maximo: Math.max(0, grupo.maximo ?? 0),
    opcoes: (grupo.opcoes ?? []).filter((op) => op.nome.trim()).map((op) => ({
      id: op.id ?? uuid(), nome: op.nome.trim(), preco_centavos: op.preco_centavos ?? 0, precos: op.precos ?? {}, ativo: op.ativo ?? true,
    })),
    ordem: nova ? await proximaOrdem(db, 'grupos') : grupo.ordem ?? 0,
  };
  if (!o.nome) throw new Error('Dê um nome para o grupo.');
  if (!o.opcoes.length) throw new Error('Cadastre pelo menos uma opção.');
  if (o.tipo === 'selecionavel') o.maximo = Math.max(1, o.maximo);
  if (o.maximo && o.minimo > o.maximo) throw new Error('O mínimo não pode ser maior que o máximo.');
  if (o.tipo === 'selecionavel' && o.minimo > o.opcoes.length) throw new Error('O mínimo é maior que o número de opções.');
  await gravarLinha(db, 'grupos', o);
  return o;
}

/** Exclui o grupo e tira ele das categorias e itens que o usavam. */
export async function excluirGrupo(db, id) {
  await transacao(db, async (db) => {
    for (const tabela of ['categorias', 'itens']) {
      for (const r of await db.getAllAsync(`SELECT id, grupo_ids FROM ${tabela}`)) {
        const ids = JSON.parse(r.grupo_ids);
        if (ids.includes(id)) await db.runAsync(`UPDATE ${tabela} SET grupo_ids = ? WHERE id = ?`, JSON.stringify(ids.filter((x) => x !== id)), r.id);
      }
    }
    await db.runAsync('DELETE FROM grupos WHERE id = ?', id);
  });
}

/** Troca a posição com o vizinho (direcao -1 sobe, +1 desce). `lista` é a lista na ordem da tela. */
export async function mover(db, tabela, lista, id, direcao) {
  const i = lista.findIndex((x) => x.id === id);
  const j = i + direcao;
  if (i < 0 || j < 0 || j >= lista.length) return;
  const nova = [...lista];
  [nova[i], nova[j]] = [nova[j], nova[i]];
  await transacao(db, async (db) => {
    for (const [ordem, x] of nova.entries()) await db.runAsync(`UPDATE ${tabela} SET ordem = ? WHERE id = ?`, ordem, x.id);
  });
}

// ---- bairros e entregadores

export async function listarBairros(db) {
  return (await db.getAllAsync('SELECT * FROM bairros ORDER BY nome')).map((r) => deLinha('bairros', r));
}

export async function salvarBairro(db, b, uuid) {
  const o = { id: b.id ?? uuid(), nome: b.nome.trim(), taxa_centavos: Math.max(0, b.taxa_centavos ?? 0), ativo: b.ativo ?? true };
  if (!o.nome) throw new Error('Informe o nome do bairro.');
  const igual = await db.getFirstAsync('SELECT id FROM bairros WHERE lower(nome) = lower(?) AND id <> ?', o.nome, o.id);
  if (igual) throw new Error('Já existe um bairro com esse nome.');
  await gravarLinha(db, 'bairros', o);
  return o;
}

export const excluirBairro = (db, id) => db.runAsync('DELETE FROM bairros WHERE id = ?', id);

export async function listarEntregadores(db) {
  return (await db.getAllAsync('SELECT * FROM entregadores ORDER BY nome')).map((r) => deLinha('entregadores', r));
}

export async function salvarEntregador(db, e, uuid) {
  const o = { id: e.id ?? uuid(), nome: e.nome.trim(), ativo: e.ativo ?? true };
  if (!o.nome) throw new Error('Informe o nome do entregador.');
  await gravarLinha(db, 'entregadores', o);
  return o;
}

export const excluirEntregador = (db, id) => db.runAsync('DELETE FROM entregadores WHERE id = ?', id);

// ---- clientes (preenchidos a partir dos pedidos)

export async function buscarCliente(db, telefone) {
  const t = somenteDigitos(telefone);
  if (t.length < 8) return null;
  return db.getFirstAsync('SELECT * FROM clientes WHERE telefone = ?', t);
}

export async function listarClientes(db, busca = '') {
  const q = busca.trim();
  if (!q) return db.getAllAsync('SELECT * FROM clientes ORDER BY atualizado_em DESC LIMIT 200');
  const digitos = somenteDigitos(q);
  return db.getAllAsync(
    'SELECT * FROM clientes WHERE nome LIKE ? OR (? <> \'\' AND telefone LIKE ?) ORDER BY nome LIMIT 200',
    `%${q}%`, digitos, `%${digitos}%`,
  );
}

export async function salvarCliente(db, c, agora) {
  const t = somenteDigitos(c.telefone);
  if (t.length < 10) throw new Error('Telefone com DDD, só números.');
  const atual = await db.getFirstAsync('SELECT pedidos FROM clientes WHERE telefone = ?', t);
  await gravarLinha(db, 'clientes', {
    telefone: t, nome: (c.nome ?? '').trim(), bairro_id: c.bairro_id ?? null, logradouro: (c.logradouro ?? '').trim(),
    complemento: (c.complemento ?? '').trim(), pedidos: c.pedidos ?? atual?.pedidos ?? 0, atualizado_em: agora,
  });
}

export async function excluirCliente(db, telefone) {
  await db.runAsync('DELETE FROM clientes WHERE telefone = ?', telefone);
}

/** Últimos pedidos do telefone (para "repetir pedido"). */
export async function pedidosDoCliente(db, telefone, limite = 5) {
  const t = somenteDigitos(telefone);
  const rows = await db.getAllAsync(
    "SELECT * FROM pedidos WHERE cliente_telefone = ? AND status <> 'cancelado' ORDER BY criado_em DESC LIMIT ?", t, limite,
  );
  return rows.map((r) => deLinha('pedidos', r));
}

// ---- pedidos

const CAMPOS_PEDIDO = ['tipo', 'status', 'linhas', 'cliente_nome', 'cliente_telefone', 'mesa', 'bairro_id', 'bairro_nome', 'logradouro',
  'complemento', 'entrega_gratis', 'taxa_entrega_centavos', 'entregador_id', 'entregador_nome', 'forma_pagamento', 'pago',
  'troco_para_centavos', 'desconto_centavos', 'taxa_servico_percentual', 'volumes_ajuste', 'observacao'];

/**
 * Grava o pedido. Novo: ganha o próximo número do dia de trabalho (`virada` = hora em que o dia vira).
 * Com telefone, o cliente é guardado/atualizado para preencher o próximo pedido sozinho.
 */
export async function salvarPedido(db, pedido, { uuid, agora, virada = 5 }) {
  let salvo;
  await transacao(db, async (db) => {
    const dados = Object.fromEntries(CAMPOS_PEDIDO.map((c) => [c, pedido[c]]));
    dados.cliente_telefone = somenteDigitos(dados.cliente_telefone);
    dados.cliente_nome = (dados.cliente_nome ?? '').trim();
    dados.total_centavos = calcularTotais(dados).total;
    if (pedido.id) {
      const atual = deLinha('pedidos', await db.getFirstAsync('SELECT * FROM pedidos WHERE id = ?', pedido.id));
      if (!atual) throw new Error('Pedido não encontrado.');
      const statusEm = atual.status !== dados.status ? { ...atual.status_em, [dados.status]: agora } : atual.status_em;
      salvo = { ...atual, ...dados, status_em: statusEm, atualizado_em: agora };
    } else {
      const dia = diaOperacional(agora, virada);
      const r = await db.getFirstAsync('SELECT COALESCE(MAX(numero), 0) + 1 AS n FROM pedidos WHERE dia = ?', dia);
      salvo = {
        ...dados, id: uuid(), numero: r.n, dia, criado_em: agora, atualizado_em: agora, status: dados.status ?? 'criado',
        status_em: { [dados.status ?? 'criado']: agora }, motivo_cancelamento: '', impressoes: 0,
      };
    }
    await gravarLinha(db, 'pedidos', salvo);
    if (salvo.cliente_telefone.length >= 10) {
      const c = await db.getFirstAsync('SELECT * FROM clientes WHERE telefone = ?', salvo.cliente_telefone);
      const entrega = salvo.tipo === 'delivery';
      await gravarLinha(db, 'clientes', {
        telefone: salvo.cliente_telefone,
        nome: salvo.cliente_nome || c?.nome || '',
        bairro_id: entrega ? salvo.bairro_id : c?.bairro_id ?? null,
        logradouro: entrega ? salvo.logradouro.trim() : c?.logradouro ?? '',
        complemento: entrega ? salvo.complemento.trim() : c?.complemento ?? '',
        pedidos: (c?.pedidos ?? 0) + (pedido.id ? 0 : 1),
        atualizado_em: agora,
      });
    }
  });
  return salvo;
}

export async function obterPedido(db, id) {
  return deLinha('pedidos', await db.getFirstAsync('SELECT * FROM pedidos WHERE id = ?', id));
}

export async function listarPedidos(db, dia) {
  const rows = await db.getAllAsync('SELECT * FROM pedidos WHERE dia = ? ORDER BY numero DESC', dia);
  return rows.map((r) => deLinha('pedidos', r));
}

export async function listarPedidosPeriodo(db, de, ate) {
  const rows = await db.getAllAsync('SELECT * FROM pedidos WHERE dia >= ? AND dia <= ? ORDER BY dia, numero', de, ate);
  return rows.map((r) => deLinha('pedidos', r));
}

/** Muda o status e guarda a hora de cada etapa. */
export async function mudarStatus(db, id, status, agora, extra = {}) {
  const p = await obterPedido(db, id);
  if (!p) throw new Error('Pedido não encontrado.');
  const o = { ...p, ...extra, status, status_em: { ...p.status_em, [status]: agora }, atualizado_em: agora };
  await gravarLinha(db, 'pedidos', o);
  return o;
}

export const cancelarPedido = (db, id, motivo, agora) => mudarStatus(db, id, 'cancelado', agora, { motivo_cancelamento: motivo.trim() });

export const reabrirPedido = (db, id, agora) => mudarStatus(db, id, 'criado', agora, { motivo_cancelamento: '' });

export const marcarPago = async (db, id, pago, agora) => {
  await db.runAsync('UPDATE pedidos SET pago = ?, atualizado_em = ? WHERE id = ?', pago ? 1 : 0, agora, id);
};

export const contarImpressao = (db, id) => db.runAsync('UPDATE pedidos SET impressoes = impressoes + 1 WHERE id = ?', id);

/** Apaga pedidos com dia anterior a `dia` (limpeza de histórico antigo). Devolve quantos. */
export async function apagarPedidosAntes(db, dia) {
  const r = await db.runAsync('DELETE FROM pedidos WHERE dia < ?', dia);
  return r.changes;
}

// ---- backup

/** Todas as tabelas como listas de objetos (colunas JSON já convertidas). */
export async function exportarTabelas(db) {
  const out = {};
  for (const t of TABELAS) out[t] = (await db.getAllAsync(`SELECT * FROM ${t}`)).map((r) => (t === 'kv' ? { ...r } : deLinha(t, r)));
  return out;
}

/** Apaga tudo do aparelho (cardápio, cadastros, clientes, pedidos e configurações), numa transação. */
export async function apagarTudo(db) {
  await transacao(db, async (db) => {
    for (const t of TABELAS) await db.runAsync(`DELETE FROM ${t}`);
  });
}

/** Substitui todo o conteúdo do aparelho pelo do backup, numa transação (se der erro, nada muda). */
export async function importarTabelas(db, tabelas) {
  await transacao(db, async (db) => {
    for (const t of TABELAS) await db.runAsync(`DELETE FROM ${t}`);
    for (const t of TABELAS) {
      for (const row of tabelas[t] ?? []) await gravarLinha(db, t, row);
    }
  });
}

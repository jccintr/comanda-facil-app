import { calcularTotais, rotuloForma, STATUS, TIPOS, volumes } from './pedido.js';
import { dataHoraCurta } from './datas.js';

export const APP_BACKUP = 'comanda-facil';
export const VERSAO_BACKUP = 1;

/** Arquivo de backup: todas as tabelas do aparelho em JSON. */
export const montarBackup = (tabelas, agora) => ({ app: APP_BACKUP, versao: VERSAO_BACKUP, gerado_em: agora, tabelas });

/** Confere se o JSON é um backup deste app; devolve as tabelas ou lança um erro com mensagem para o operador. */
export function lerBackup(texto, tabelasEsperadas) {
  let obj;
  try {
    obj = JSON.parse(texto);
  } catch {
    throw new Error('O arquivo não é um backup válido (não é JSON).');
  }
  if (obj?.app !== APP_BACKUP) throw new Error('Este arquivo não é um backup do Comanda Fácil.');
  if (obj.versao > VERSAO_BACKUP) throw new Error('Backup de uma versão mais nova do app. Atualize o app para restaurar.');
  for (const t of tabelasEsperadas) {
    if (!Array.isArray(obj.tabelas?.[t])) throw new Error(`Backup incompleto: falta a tabela "${t}".`);
  }
  return obj;
}

const reais = (c) => (c / 100).toFixed(2).replace('.', ',');
const celula = (v) => {
  const s = String(v ?? '');
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV (separado por ";", padrão do Excel em português) com um pedido por linha. */
export function pedidosCsv(pedidos) {
  const cab = ['Dia', 'Número', 'Data e hora', 'Tipo', 'Status', 'Cliente', 'Telefone', 'Mesa', 'Bairro', 'Endereço',
    'Itens', 'Volumes', 'Subtotal', 'Taxa de entrega', 'Desconto', 'Taxa de serviço', 'Total', 'Pagamento', 'Pago', 'Entregador', 'Observação'];
  const linhas = pedidos.map((p) => {
    const t = calcularTotais(p);
    const itens = p.linhas.map((l) => `${l.quantidade}x ${l.nome}`).join(', ');
    return [p.dia, p.numero, dataHoraCurta(p.criado_em), TIPOS[p.tipo].rotulo, STATUS[p.status], p.cliente_nome, p.cliente_telefone,
      p.mesa, p.bairro_nome, p.logradouro, itens, volumes(p), reais(t.subtotal), reais(t.taxaEntrega), reais(t.desconto),
      reais(t.taxaServico), reais(t.total), rotuloForma(p.forma_pagamento), p.pago ? 'Sim' : 'Não', p.entregador_nome, p.observacao];
  });
  return `﻿${[cab, ...linhas].map((l) => l.map(celula).join(';')).join('\r\n')}\r\n`;
}

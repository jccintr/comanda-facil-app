import { alinhar, par, paraAscii, quebrar } from '../src/print/texto';
import { largura, renderEscpos, renderTexto, toBase64 } from '../src/print/escpos';


const bytes = (...b) => Array.from(b);
const contem = (arr, seq) => {
  const a = Array.from(arr);
  return a.some((_, i) => seq.every((v, j) => a[i + j] === v));
};

describe('texto', () => {
  it('converte para ASCII', () => {
    expect(paraAscii('Ação Pão Açaí — ÁÉÍÓÚ ç º · “x” ‘y’ …')).toBe('Acao Pao Acai - AEIOU c o - "x" \'y\' ...');
    expect(paraAscii('emoji 🎉')).toBe('emoji ?');
  });

  it('quebra por palavra e corta palavras gigantes', () => {
    expect(quebrar('um dois tres quatro', 9)).toEqual(['um dois', 'tres', 'quatro']);
    expect(quebrar('abcdefghijkl x', 5)).toEqual(['abcde', 'fghij', 'kl x']);
    expect(quebrar('ab abcdefghij', 5)).toEqual(['ab', 'abcde', 'fghij']);
    expect(quebrar('a\nb', 5)).toEqual(['a', 'b']);
    expect(quebrar('', 5)).toEqual(['']);
  });

  it('alinha e monta pares', () => {
    expect(alinhar('ab', 6, 'center')).toBe('  ab');
    expect(alinhar('ab', 6, 'right')).toBe('    ab');
    expect(alinhar('ab', 6, 'left')).toBe('ab');
    expect(alinhar('abcdefgh', 6, 'center')).toBe('abcdefgh');
    expect(par('Total', 'R$ 1,00', 16)).toBe('Total    R$ 1,00');
    expect(par('Um nome bem comprido', 'X', 10)).toBe('Um nome  X');
    expect(par('abc', 'muito longo', 8)).toBe(' muito longo');
  });
});

describe('ESC/POS', () => {
  it('gera os comandos de cada bloco', () => {
    const out = renderEscpos([
      { t: 'text', text: 'Olá', align: 'center', bold: true, size: 2 },
      { t: 'text', text: 'x' },
      { t: 'text', text: 'alto alto', size: 'alto' },
      { t: 'pair', left: 'A', right: 'B', bold: true },
      { t: 'pair', left: 'C', right: 'D' },
      { t: 'sep' },
      { t: 'sep', char: '=' },
      { t: 'qr', data: 'ABC' },
      { t: 'qr', data: 'D', size: 3 },
      { t: 'feed', n: 3 },
      { t: 'cut' },
    ], { colunas: 8, cortar: true });
    expect(out).toBeInstanceOf(Uint8Array);
    expect(Array.from(out.slice(0, 2))).toEqual([0x1b, 0x40]);
    expect(contem(out, bytes(0x1b, 0x61, 1, 0x1b, 0x45, 1, 0x1d, 0x21, 0x11, 0x1b, 0x20, 0, 0x4f, 0x6c, 0x61, 0x0a))).toBe(true); // "Ola"
    expect(contem(out, bytes(0x1d, 0x21, 0x00, 0x1b, 0x20, 0, ...Array.from('x', (ch) => ch.charCodeAt(0)), 0x0a))).toBe(true);
    expect(contem(out, bytes(0x1d, 0x21, 0x01, 0x1b, 0x20, 4, ...Array.from('alto', (ch) => ch.charCodeAt(0)), 0x0a, ...Array.from('alto', (ch) => ch.charCodeAt(0)), 0x0a))).toBe(true); // altura dupla + espaço entre letras, 6 colunas
    expect(contem(out, bytes(0x1d, 0x21, 0x00, 0x1b, 0x20, 0, 0x1b, 0x45, 0))).toBe(true); // volta ao normal
    expect(contem(out, Array.from('A      B', (ch) => ch.charCodeAt(0)))).toBe(true);
    expect(contem(out, Array.from('========', (ch) => ch.charCodeAt(0)))).toBe(true);
    expect(contem(out, bytes(0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, 5))).toBe(true);
    expect(contem(out, bytes(0x1d, 0x28, 0x6b, 6, 0, 0x31, 0x50, 0x30, 65, 66, 67))).toBe(true);
    expect(contem(out, bytes(0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, 3))).toBe(true);
    expect(contem(out, bytes(0x1b, 0x64, 3))).toBe(true);
    expect(Array.from(out.slice(-4))).toEqual([0x1d, 0x56, 0x42, 0x00]);
    expect(Array.from(renderEscpos([{ t: 'cut' }]))).toEqual([0x1b, 0x40]);
  });

  it('colunas por tamanho de letra', () => {
    expect([largura(1, 32), largura('alto', 32), largura(2, 32)]).toEqual([32, 24, 16]);
  });

  it('QR grande usa os dois bytes de tamanho', () => {
    const out = renderEscpos([{ t: 'qr', data: 'x'.repeat(300) }]);
    expect(contem(out, bytes(0x1d, 0x28, 0x6b, 303 & 0xff, 303 >> 8, 0x31, 0x50))).toBe(true);
  });

  it('recusa bloco desconhecido', () => {
    expect(() => renderEscpos([{ t: 'x' }])).toThrow('desconhecido');
    expect(() => renderTexto([{ t: 'x' }])).toThrow('desconhecido');
  });

  it('renderiza a prévia em texto', () => {
    const txt = renderTexto([
      { t: 'text', text: 'AB', align: 'center', size: 2 },
      { t: 'text', text: 'oi', align: 'right' },
      { t: 'text', text: 'alto', align: 'center', size: 'alto' },
      { t: 'text', text: 'esq' },
      { t: 'pair', left: 'a', right: 'b' },
      { t: 'sep' },
      { t: 'sep', char: '=' },
      { t: 'qr', data: 'x' },
      { t: 'feed', n: 2 },
      { t: 'cut' },
    ], { colunas: 10 });
    expect(txt.split('\n')).toEqual(['   A B', '        oi', '   alto', 'esq', 'a        b', '----------', '==========', '   [QR]', '', '', '']);
    expect(renderTexto([{ t: 'text', text: 'x' }])).toBe('x');
  });

  it('codifica base64 igual ao Buffer', () => {
    for (const s of ['', 'a', 'ab', 'abc', 'abcd', 'Ficha Fácil ESC/POS \u0000ÿ']) {
      const b = Uint8Array.from(Buffer.from(s, 'latin1'));
      expect(toBase64(b)).toBe(Buffer.from(b).toString('base64'));
    }
  });
});

// ---- layouts do Comanda Fácil
import * as L from '../src/print/layout';
import { resumoDia } from '../src/domain/fechamento';
import { pedidoVazio } from '../src/domain/pedido';

const loja = { nome: 'Pizzaria do Julio', telefone: '(35) 3641-0000', rodape: 'Volte sempre', cidade: 'Brazópolis' };
const xbacon = { tipo: 'comum', nome: 'X-Bacon', quantidade: 2, preco_unitario_centavos: 3200, volumes: 1, observacao: 'sem cebola', escolhas: [{ tipo: 'selecionavel', opcoes: [{ nome: 'Ao ponto', quantidade: 1, preco_centavos: 0 }] }, { tipo: 'adicional', opcoes: [{ nome: 'Bacon', quantidade: 2, preco_centavos: 400 }] }] };
const pizza = { tipo: 'pizza', nome: 'Pizza Grande 2 sabores', sabores: [{ nome: 'Calabresa' }, { nome: 'Mussarela' }], quantidade: 1, preco_unitario_centavos: 6000, volumes: 1, escolhas: [] };
const refri = { tipo: 'comum', nome: 'Refrigerante 2 L', quantidade: 1, preco_unitario_centavos: 1400, volumes: 0, escolhas: [] };
const delivery = {
  ...pedidoVazio('delivery'), numero: 7, criado_em: '2026-11-28T23:47:00.000Z', cliente_nome: 'Maria', cliente_telefone: '35999998888',
  bairro_nome: 'Centro', logradouro: 'Rua A, 10', complemento: 'fundos', taxa_entrega_centavos: 700, forma_pagamento: 'dinheiro',
  troco_para_centavos: 20000, desconto_centavos: 500, observacao: 'Interfone quebrado', entregador_nome: 'Zé', linhas: [xbacon, pizza, refri],
};
const txt = (b) => renderTexto(b);

describe('layouts', () => {
  it('número com 3 dígitos e rótulo do tipo', () => {
    expect(L.numeroPedido(7)).toBe('007');
    expect(L.rotuloTipo({ tipo: 'local', mesa: '4b' })).toBe('MESA 4B');
    expect(L.rotuloTipo({ tipo: 'local', mesa: '' })).toBe('CONSUMO NO LOCAL');
    expect(L.rotuloTipo({ tipo: 'retirada' })).toBe('RETIRADA');
  });

  it('via do pedido: itens com detalhes recuados, totais, troco, endereço e rodapé', () => {
    const t = txt(L.blocosPedido(delivery, loja));
    expect(t).toContain('P E D I D O   0 0 7');
    expect(t).toContain('2x X-Bacon              R$ 64,00');
    expect(t).toContain('   + 2x Bacon');
    expect(t).toContain('   > Ao ponto');
    expect(t).toContain('   Obs: sem cebola');
    expect(t).toContain('   1/2 Calabresa');
    expect(t).toMatch(/1x Pizza Grande 2 sabores\n {24}R\$ 60,00/);
    expect(t).toMatch(/Taxa de entrega +R\$ 7,00/);
    expect(t).toMatch(/Desconto +-R\$ 5,00/);
    expect(t).toMatch(/TOTAL +R\$ 140,00/);
    expect(t).toMatch(/Troco para +R\$ 200,00/);
    expect(t).toMatch(/Troco +R\$ 60,00/);
    expect(t).toContain('Bairro: Centro');
    expect(t).toContain('Obs: Interfone quebrado');
    expect(t).toContain('Volte sempre');
    for (const l of t.split('\n')) expect(l.length).toBeLessThanOrEqual(32);
  });

  it('via do pedido: entrega grátis, taxa de serviço, pago, cancelado, sem cliente e sem loja', () => {
    const gratis = txt(L.blocosPedido({ ...delivery, entrega_gratis: true, pago: true, forma_pagamento: 'pix', status: 'cancelado' }, {}));
    expect(gratis).toMatch(/Taxa de entrega +GRATIS/);
    expect(gratis).toMatch(/Pagamento +Pix - PAGO/);
    expect(gratis).toContain('PEDIDO CANCELADO');
    expect(gratis).toContain('Comanda Facil');
    const mesa = txt(L.blocosPedido({ ...pedidoVazio('local'), numero: 1, mesa: '5', criado_em: delivery.criado_em, taxa_servico_percentual: 10, linhas: [refri] }));
    expect(mesa).toContain('MESA 5');
    expect(mesa).toMatch(/Taxa de servico \(10%\) +R\$ 1,40/);
    expect(mesa).toMatch(/Pagamento +Nao informado/);
    expect(mesa).not.toContain('Cliente:');
    expect(mesa).not.toContain('ENTREGA');
  });

  it('via da cozinha: sem preços, itens grandes, observações', () => {
    const t = txt(L.blocosCozinha(delivery));
    expect(t).toContain('COZINHA');
    expect(t).not.toContain('R$');
    expect(t).toContain('2x X-Bacon');
    expect(t).toContain('  OBS: sem cebola');
    expect(t).toContain('OBS DO PEDIDO: Interfone');
    expect(t).toContain('Maria - 20:47');
    expect(txt(L.blocosCozinha({ ...delivery, cliente_nome: '', observacao: '', linhas: [refri] }))).toContain('20:47');
  });

  it('cupom de entrega: itens sem valor, cobrar e levar troco, QR do mapa', () => {
    const b = L.blocosEntrega(delivery, loja);
    const t = txt(b);
    expect(t).toContain('2x X-Bacon');
    expect(t).toContain('1x Pizza Grande 2 sabores');
    expect(t).toContain('1x Refrigerante 2 L');
    expect(t).not.toContain('64,00'); // sem o valor dos itens
    expect(t).not.toContain('VOLUME');
    expect(t).toContain('COBRAR');
    expect(t).toContain('R $   1 4 0 , 0 0');
    expect(t).toMatch(/LEVAR TROCO +R\$ 60,00/);
    expect(t).toContain('Entregador: Ze');
    expect(b.find((x) => x.t === 'qr').data).toContain('Braz%C3%B3polis');
    const pago = txt(L.blocosEntrega({ ...delivery, pago: true, entrega_gratis: true, volumes_ajuste: 1, cliente_nome: '', cliente_telefone: '', entregador_nome: '', observacao: '', complemento: '' }, {}, { qrMapa: false }));
    expect(pago).toContain('PAGO - NAO COBRAR');
    expect(pago).toContain('2x X-Bacon');
    expect(pago).toContain('Entrega gratis');
    expect(pago).not.toContain('[QR]');
    const pix = txt(L.blocosEntrega({ ...delivery, forma_pagamento: 'pix' }, loja));
    expect(pix).not.toContain('TROCO');
  });

  it('resumo do dia com e sem movimento', () => {
    const pedidos = [
      { ...delivery, status: 'entregue', dia: '2026-11-28' },
      { ...pedidoVazio('local'), numero: 2, criado_em: delivery.criado_em, taxa_servico_percentual: 10, linhas: [refri], forma_pagamento: 'pix', pago: true },
      { ...pedidoVazio('retirada'), numero: 3, criado_em: delivery.criado_em, status: 'cancelado', linhas: [refri] },
    ];
    const t = txt(L.blocosResumo(resumoDia(pedidos), '2026-11-28', loja, '2026-11-29T03:00:00.000Z'));
    expect(t).toContain('FECHAMENTO DO DIA');
    expect(t).toContain('sabado, 28/11/2026');
    expect(t).toMatch(/Cancelados \(1\) +R\$ 14,00/);
    expect(t).toMatch(/Ainda em aberto +1/);
    expect(t).toMatch(/Taxa de servico +R\$ 1,40/);
    expect(t).toMatch(/Dinheiro \(1\) +R\$ 140,00/);
    expect(t).toMatch(/Ze \(1\) +R\$ 7,00/);
    expect(t).toContain('2x X-Bacon');
    expect(t).toContain('1 pedido(s) sem marcar como');
    const vazio = txt(L.blocosResumo(resumoDia([]), '2026-11-28', {}, '2026-11-29T03:00:00.000Z'));
    expect(vazio).toMatch(/Pedidos +0/);
    expect(vazio).not.toContain('POR PAGAMENTO');
    expect(vazio).not.toContain('Cancelados');
  });

  it('página de teste com e sem nome da impressora', () => {
    expect(txt(L.blocosTeste(loja, 'MPT-II', delivery.criado_em))).toContain('MPT-II');
    const t = txt(L.blocosTeste({}, '', delivery.criado_em));
    expect(t).toContain('PAGINA DE TESTE');
    expect(t).toContain('[QR]');
  });

  it('nome comprido quebra e mantém o recuo', () => {
    expect(quebrar('   palavra palavra palavra', 12)).toEqual(['   palavra', '   palavra', '   palavra']);
  });
});

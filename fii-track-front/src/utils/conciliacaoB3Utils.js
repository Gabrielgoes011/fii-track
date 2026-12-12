/**
 * conciliacaoB3Utils.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Funções da tela de Conciliação B3:
 *   - STATUS_CONCILIACAO: texto/cor de cada status devolvido pelo backend
 *   - unificarDivergencias(resultado): junta rendimentos, operações e quantidades
 *     em uma lista única (aba "Tudo")
 *   - exportarConciliacaoExcel(resultado, nomeArquivo): gera o .xlsx para análise
 * ─────────────────────────────────────────────────────────────────────────────
 */

export const STATUS_CONCILIACAO = {
  ok: { txt: 'OK', tom: 'sucesso' },
  falta_no_sistema: { txt: 'Falta no sistema', tom: 'perigo' },
  falta_na_b3: { txt: 'Não está na B3', tom: 'aviso' },
  valor_diferente: { txt: 'Valor diferente', tom: 'aviso' },
  preco_diferente: { txt: 'Preço diferente', tom: 'aviso' },
  quantidade_diferente: { txt: 'Qtde diferente', tom: 'perigo' },
  ativo_nao_cadastrado: { txt: 'Fundo não cadastrado', tom: 'perigo' },
};
export const textoStatus = (status) => STATUS_CONCILIACAO[status]?.txt || status;

const dataBr = (iso) => {
  if (!iso) return '';
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
};
const mesBr = (ym) => { const [a, m] = ym.split('-'); return `${m}/${a}`; };
const r2 = (v) => (v === null || v === undefined ? null : Math.round(v * 100) / 100);

// ── Lista unificada (aba "Tudo") ─────────────────────────────────────────────
// Cada item: { conferencia, status, ticker, data (ISO p/ ordenar), dataTxt, b3, sistema, diferenca, detalhe }
export function unificarDivergencias(resultado) {
  if (!resultado) return [];
  const itens = [];

  for (const l of resultado.rendimentos) {
    itens.push({
      conferencia: 'Rendimento', status: l.status, ticker: l.ticker,
      data: `${l.mes}-01`, dataTxt: mesBr(l.mes),
      b3: l.valorB3 ? `R$ ${l.valorB3.toFixed(2).replace('.', ',')}` : '—',
      sistema: l.valorSistema ? `R$ ${l.valorSistema.toFixed(2).replace('.', ',')}` : '—',
      detalhe: l.status === 'valor_diferente' ? `Diferença R$ ${l.diferenca.toFixed(2).replace('.', ',')}` : '',
    });
  }
  for (const l of resultado.operacoes) {
    const fmt = (q, p) => (q === null ? '—' : `${q} × R$ ${Number(p).toFixed(2).replace('.', ',')}`);
    itens.push({
      conferencia: l.tipo === 'Venda' ? 'Venda' : 'Compra', status: l.status, ticker: l.ticker,
      data: l.dataB3 || l.dataSistema, dataTxt: dataBr(l.dataB3 || l.dataSistema),
      b3: fmt(l.quantidadeB3, l.precoB3), sistema: fmt(l.quantidadeSistema, l.precoSistema),
      detalhe: l.observacao || (l.dataSistema && l.dataB3 ? `Pregão no sistema: ${dataBr(l.dataSistema)}` : ''),
    });
  }
  for (const l of resultado.quantidades) {
    itens.push({
      conferencia: 'Qtde de cotas', status: l.status, ticker: l.ticker,
      data: l.dataPagamento, dataTxt: dataBr(l.dataPagamento),
      b3: `${l.quantidadeB3} cotas`, sistema: l.quantidadeSistema === null ? '—' : `${l.quantidadeSistema} cotas`,
      detalhe: 'Cotas na data-com do rendimento',
    });
  }
  return itens.sort((a, b) => (b.data || '').localeCompare(a.data || ''));
}

// ── Exportação para Excel ────────────────────────────────────────────────────
function planilha(XLSX, linhas, larguras) {
  const ws = XLSX.utils.json_to_sheet(linhas.length ? linhas : [{ Info: 'Sem registros' }]);
  if (linhas.length) ws['!autofilter'] = { ref: ws['!ref'] }; // filtro no cabeçalho
  ws['!cols'] = larguras.map((wch) => ({ wch }));
  return ws;
}

export async function exportarConciliacaoExcel(resultado, nomeArquivoOrigem = '') {
  // A biblioteca de Excel é grande: só é baixada quando o usuário exporta.
  const modulo = await import('xlsx');
  const XLSX = modulo.default ?? modulo;
  const wb = XLSX.utils.book_new();
  const r = resultado.resumo;

  // Resumo
  XLSX.utils.book_append_sheet(wb, planilha(XLSX, [
    { Item: 'Arquivo B3', Valor: nomeArquivoOrigem },
    { Item: 'Período', Valor: `${dataBr(resultado.periodo.de)} a ${dataBr(resultado.periodo.ate)}` },
    { Item: 'Linhas do arquivo', Valor: resultado.totalLinhasArquivo },
    { Item: 'Rendimentos divergentes', Valor: `${r.rendimentos.divergentes} de ${r.rendimentos.total}` },
    { Item: 'Operações divergentes', Valor: `${r.operacoes.divergentes} de ${r.operacoes.total}` },
    { Item: 'Qtde de cotas divergente', Valor: `${r.quantidades.divergentes} de ${r.quantidades.total}` },
    { Item: 'Eventos (amortizações)', Valor: `${r.eventos.total} (${r.eventos.importantes})` },
    { Item: 'Fundos na B3 não cadastrados', Valor: r.ativosNaoCadastrados.join(', ') || '—' },
    { Item: 'Gerado em', Valor: new Date().toLocaleString('pt-BR') },
  ], [30, 50]), 'Resumo');

  // Rendimentos
  XLSX.utils.book_append_sheet(wb, planilha(XLSX, resultado.rendimentos.map((l) => ({
    Status: textoStatus(l.status), Fundo: l.ticker, 'Mês': mesBr(l.mes),
    'Valor B3': r2(l.valorB3), 'Valor sistema': r2(l.valorSistema), 'Diferença': r2(l.diferenca),
    'Datas B3': l.datasB3.map(dataBr).join(', '), 'Datas sistema': l.datasSistema.map(dataBr).join(', '),
  })), [18, 10, 9, 12, 14, 11, 24, 24]), 'Rendimentos');

  // Operações
  XLSX.utils.book_append_sheet(wb, planilha(XLSX, resultado.operacoes.map((l) => ({
    Status: textoStatus(l.status), Fundo: l.ticker, Tipo: l.tipo,
    'Liquidação B3': dataBr(l.dataB3), 'Pregão sistema': dataBr(l.dataSistema),
    'Qtde B3': l.quantidadeB3, 'Qtde sistema': l.quantidadeSistema,
    'Preço B3': l.precoB3, 'Preço sistema': l.precoSistema, 'Valor B3': r2(l.valorB3),
    'Observação': l.observacao || '',
  })), [18, 10, 8, 14, 14, 9, 12, 10, 13, 11, 60]), 'Operações');

  // Quantidades
  XLSX.utils.book_append_sheet(wb, planilha(XLSX, resultado.quantidades.map((l) => ({
    Status: textoStatus(l.status), Fundo: l.ticker, 'Pagamento': dataBr(l.dataPagamento),
    'Cotas B3': l.quantidadeB3, 'Cotas sistema': l.quantidadeSistema,
    'Diferença': l.quantidadeSistema === null ? null : l.quantidadeSistema - l.quantidadeB3,
  })), [20, 10, 12, 10, 13, 10]), 'Qtde de cotas');

  // Eventos
  XLSX.utils.book_append_sheet(wb, planilha(XLSX, resultado.eventos.map((l) => ({
    Data: dataBr(l.data), 'Movimentação': l.movimentacao, Produto: l.ticker, Fundo: l.tickerFundo,
    'Entrada/Saída': l.entradaSaida === 'debito' ? 'Débito' : 'Crédito',
    Quantidade: l.quantidade, Valor: r2(l.valor), 'Atenção': l.importante ? 'Amortização: reduz preço médio' : '',
  })), [12, 38, 10, 10, 13, 11, 11, 32]), 'Eventos');

  XLSX.writeFile(wb, `conciliacao-b3-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

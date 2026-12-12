/**
 * relatorioIaUtils.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Monta o texto (Markdown) do relatório "Análise da carteira para IA", pronto
 * para copiar e colar em qualquer IA (ChatGPT, Claude, Gemini...).
 *
 * Funções puras: recebem os dados do backend + opções da tela e devolvem string.
 *
 * Opções:
 *   modoPrivado     boolean → oculta valores absolutos em R$ e quantidades
 *                             (mantém preços unitários, % e pesos)
 *   incluirPrompt   boolean → adiciona as instruções de análise para a IA
 *   valorAporte     number? → quanto o investidor tem para aportar agora
 *   observacoes     string? → objetivo, perfil, prazo, restrições...
 * ─────────────────────────────────────────────────────────────────────────────
 */

const NOMES_MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

// ── Formatadores ─────────────────────────────────────────────────────────────
const vazio = (v) => v === null || v === undefined || Number.isNaN(v);

export const fmtRs = (v) => (vazio(v) ? '—' : 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
export const fmtNum = (v, casas = 2) => (vazio(v) ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }));
export const fmtPerc = (v, casas = 1) => (vazio(v) ? '—' : (Number(v) * 100).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }) + '%');
export const fmtPercSinal = (v, casas = 1) => (vazio(v) ? '—' : (v > 0 ? '+' : '') + fmtPerc(v, casas));
export const fmtPP = (v, casas = 1) => (vazio(v) ? '—' : (v > 0 ? '+' : '') + (Number(v) * 100).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }) + ' p.p.');
export const fmtData = (iso) => {
  if (!iso) return '—';
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
};
const fmtMes = (ym) => {
  const [a, m] = ym.split('-');
  return `${NOMES_MES[Number(m) - 1]}/${a.slice(2)}`;
};

// Linha de tabela Markdown
const linha = (cols) => `| ${cols.join(' | ')} |`;
const tabela = (cab, linhas) => [linha(cab), linha(cab.map(() => '---')), ...linhas.map(linha)].join('\n');

// ── Seções ───────────────────────────────────────────────────────────────────
function secaoResumo(d, privado) {
  const r = d.resumo;
  const itens = [
    `- Ativos acompanhados: ${r.qtdAtivos} (${r.qtdComPosicao} com posição)`,
    !privado && `- Valor investido (custo): ${fmtRs(r.custoTotal)}`,
    !privado && `- Valor de mercado: ${fmtRs(r.valorMercadoTotal)}`,
    `- Resultado sobre o custo (sem proventos): ${privado ? '' : fmtRs(r.resultadoRs) + ' / '}${fmtPercSinal(r.resultadoPerc, 2)}`,
    !privado && `- Proventos recebidos no período: ${fmtRs(r.proventosPeriodo)} (média ${fmtRs(r.mediaMensalProventos)}/mês)`,
    `- DY do período sobre o custo: ${fmtPerc(r.dyPeriodoSobreCusto, 2)}`,
    `- Soma das metas (% ideal) definidas: ${fmtPerc(r.somaPesoIdeal)}`,
    `- Cotações de: ${fmtData(r.cotacaoMaisAntiga)} a ${fmtData(r.cotacaoMaisRecente)}`,
  ].filter(Boolean);
  return `## 1. Resumo da carteira\n\n${itens.join('\n')}`;
}

function secaoPosicao(d, privado) {
  const cab = privado
    ? ['Ativo', 'Segmento', 'Objetivo', 'Preço médio', 'Preço atual', 'Resultado', 'Peso atual', 'Peso ideal', 'Desvio']
    : ['Ativo', 'Segmento', 'Objetivo', 'Qtde', 'Preço médio', 'Preço atual', 'Custo', 'Valor mercado', 'Resultado', 'Peso atual', 'Peso ideal', 'Desvio', 'Falta p/ meta'];

  const linhas = d.ativos.map((a) => {
    const base = [a.ticker + (a.semPosicao ? ' (sem posição)' : ''), a.segmento, a.objetivo || '—'];
    if (privado) {
      return [...base, fmtRs(a.precoMedio), fmtRs(a.precoAtual), fmtPercSinal(a.resultadoPerc), fmtPerc(a.pesoAtual), fmtPerc(a.pesoIdeal), fmtPP(a.desvioPeso)];
    }
    return [...base, fmtNum(a.quantidade, 0), fmtRs(a.precoMedio), fmtRs(a.precoAtual), fmtRs(a.custo), fmtRs(a.valorMercado),
      fmtPercSinal(a.resultadoPerc), fmtPerc(a.pesoAtual), fmtPerc(a.pesoIdeal), fmtPP(a.desvioPeso), fmtRs(a.valorParaMeta)];
  });

  return `## 2. Posição por ativo\n\nDesvio = peso atual − peso ideal (negativo = abaixo da meta).\n\n${tabela(cab, linhas)}`;
}

function secaoPrecos(d) {
  const cab = ['Ativo', 'Preço atual', 'Preço teto', 'Margem p/ teto', 'Mínima (data)', 'Máxima (data)', 'Média', 'Posição na faixa', 'Dist. da máxima', 'Variação no período', 'Dias c/ cotação'];
  const linhas = d.ativos.map((a) => {
    const f = a.faixaPreco;
    return [
      a.ticker,
      fmtRs(a.precoAtual),
      a.precoTeto !== null ? `${fmtRs(a.precoTeto)}${a.modoPrecoTeto === 'pvp' ? ' (P/VP)' : ''}` : 'não definido',
      fmtPercSinal(a.margemTeto),
      f ? `${fmtRs(f.minimo)} (${fmtData(f.dtMinimo)})` : '—',
      f ? `${fmtRs(f.maximo)} (${fmtData(f.dtMaximo)})` : '—',
      f ? fmtRs(f.media) : '—',
      f ? fmtPerc(f.posicaoNaFaixa, 0) : '—',
      f ? fmtPercSinal(f.distanciaDaMaxima) : '—',
      f ? fmtPercSinal(f.variacaoNoPeriodo) : '—',
      f ? String(f.diasComCotacao) : '0',
    ];
  });
  return [
    '## 3. Preços: teto, altas e baixas',
    '',
    'Margem p/ teto positiva = preço atual ABAIXO do teto. Posição na faixa: 0% = na mínima do período, 100% = na máxima.',
    'A faixa usa apenas as cotações registradas no app (dias em que as cotações foram atualizadas), não o histórico completo da bolsa.',
    '',
    tabela(cab, linhas),
  ].join('\n');
}

function secaoProventos(d, privado) {
  const meses = d.mesesPeriodo;
  const cabResumo = privado
    ? ['Ativo', 'Meses c/ provento', 'DY período s/ custo', 'DY período s/ preço atual']
    : ['Ativo', 'Total período', 'Média mensal', 'Meses c/ provento', 'DY período s/ custo', 'DY período s/ preço atual', 'Total desde o início'];

  const linhasResumo = d.ativos.map((a) => {
    const p = a.proventos;
    const freq = `${p.mesesComProvento}/${meses.length}`;
    return privado
      ? [a.ticker, freq, fmtPerc(p.dySobreCusto, 2), fmtPerc(p.dySobreMercado, 2)]
      : [a.ticker, fmtRs(p.totalPeriodo), fmtRs(p.mediaMensal), freq, fmtPerc(p.dySobreCusto, 2), fmtPerc(p.dySobreMercado, 2), fmtRs(p.totalDesdeInicio)];
  });

  const partes = [
    `## 4. Proventos (últimos ${d.periodoMeses} meses)`,
    '',
    'DY aproximado: proventos do período ÷ posição atual (compras recentes podem distorcer).',
    '',
    tabela(cabResumo, linhasResumo),
  ];

  // Tabela mês a mês (valores em R$) — só no modo completo
  if (!privado) {
    const linhasMes = d.ativos
      .filter((a) => a.proventos.totalPeriodo > 0)
      .map((a) => [a.ticker, ...meses.map((m) => (a.proventos.porMes[m] ? fmtNum(a.proventos.porMes[m]) : '-'))]);
    if (linhasMes.length > 0) {
      partes.push('', '### Proventos mês a mês (R$)', '', tabela(['Ativo', ...meses.map(fmtMes)], linhasMes));
    }
  }
  return partes.join('\n');
}

function secaoSegmentos(d, privado) {
  const cab = privado
    ? ['Segmento', 'Ativos', 'Peso atual', 'Meta', 'Desvio']
    : ['Segmento', 'Ativos', 'Valor mercado', 'Peso atual', 'Meta', 'Desvio', 'Proventos período'];
  const linhas = d.segmentos.map((s) => (privado
    ? [s.segmento, String(s.qtdAtivos), fmtPerc(s.pesoAtual), fmtPerc(s.pesoIdeal), fmtPP(s.desvioPeso)]
    : [s.segmento, String(s.qtdAtivos), fmtRs(s.valorMercado), fmtPerc(s.pesoAtual), fmtPerc(s.pesoIdeal), fmtPP(s.desvioPeso), fmtRs(s.proventosPeriodo)]));
  return `## 5. Diversificação por segmento\n\n${tabela(cab, linhas)}`;
}

function secaoOperacoes(d, privado) {
  const comOp = d.ativos.filter((a) => a.operacoesPeriodo);
  if (comOp.length === 0) return `## 6. Aportes e vendas no período\n\nNenhuma operação nos últimos ${d.periodoMeses} meses.`;
  const cab = privado
    ? ['Ativo', 'Nº compras', 'Nº vendas', 'Última compra', 'Preço última compra']
    : ['Ativo', 'Nº compras', 'Valor comprado', 'Nº vendas', 'Valor vendido', 'Última compra', 'Preço última compra'];
  const linhas = comOp.map((a) => {
    const o = a.operacoesPeriodo;
    return privado
      ? [a.ticker, String(o.qtdCompras), String(o.qtdVendas), fmtData(o.ultimaCompra), fmtRs(o.precoUltimaCompra)]
      : [a.ticker, String(o.qtdCompras), fmtRs(o.valorComprado), String(o.qtdVendas), fmtRs(o.valorVendido), fmtData(o.ultimaCompra), fmtRs(o.precoUltimaCompra)];
  });
  return `## 6. Aportes e vendas no período\n\n${tabela(cab, linhas)}`;
}

function secaoEvolucao(d, privado) {
  if (!d.evolucaoPatrimonio?.length) return null;
  const cab = privado ? ['Mês', 'Rentabilidade'] : ['Mês', 'Custo', 'Valor mercado', 'Rentabilidade', 'Proventos acumulados'];
  const linhas = d.evolucaoPatrimonio.map((e) => (privado
    ? [fmtMes(e.mes), fmtPercSinal(e.rentabilidadePerc / 100, 2)]
    : [fmtMes(e.mes), fmtRs(e.custoTotal), fmtRs(e.valorMercadoTotal), fmtPercSinal(e.rentabilidadePerc / 100, 2), fmtRs(e.proventosTotais)]));
  return `## 7. Evolução do patrimônio (fechamento de cada mês)\n\n${tabela(cab, linhas)}`;
}

function secaoLimitacoes(d) {
  const r = d.resumo;
  const itens = [
    r.ativosSemCotacao.length && `- Sem cotação atual: ${r.ativosSemCotacao.join(', ')}`,
    r.ativosSemPrecoTeto.length && `- Sem preço teto definido: ${r.ativosSemPrecoTeto.join(', ')}`,
    r.ativosSemHistoricoPreco.length && `- Sem histórico de preço no período: ${r.ativosSemHistoricoPreco.join(', ')}`,
    '- O relatório NÃO traz P/VP, vacância, inadimplência, alavancagem, liquidez diária nem gestão. Se necessário, considere dados públicos atuais desses fundos e diga quais usou.',
  ].filter(Boolean);
  return `## 8. Dados ausentes e limitações\n\n${itens.join('\n')}`;
}

function secaoContexto({ valorAporte, observacoes, modoPrivado }) {
  const itens = [
    valorAporte > 0 && `- Valor disponível para aportar agora: ${fmtRs(valorAporte)}`,
    observacoes?.trim() && `- Objetivo / observações do investidor: ${observacoes.trim()}`,
    modoPrivado && '- Valores absolutos (R$ e quantidades) foram omitidos por privacidade; use pesos, preços unitários e percentuais.',
  ].filter(Boolean);
  return itens.length ? `## Contexto do investidor\n\n${itens.join('\n')}` : null;
}

function secaoPrompt({ valorAporte }) {
  return [
    '## O que preciso de você',
    '',
    'Atue como analista de fundos imobiliários (FIIs) e analise a carteira acima com profundidade:',
    '',
    '1. **Diagnóstico geral**: concentração por ativo e segmento, consistência de renda, pontos fortes e riscos.',
    '2. **Ativo por ativo**: preço atual × teto, posição na faixa de alta/baixa, DY, regularidade dos proventos e peso atual × meta. Classifique cada um em **APORTAR**, **MANTER (não aportar agora)** ou **REAVALIAR**, com a justificativa em 1–2 linhas.',
    '3. **Ranking de aporte**: ordem de prioridade para os próximos aportes, considerando margem para o teto, desvio de meta e renda.',
    valorAporte > 0
      ? `4. **Distribuição do aporte**: divida ${fmtRs(valorAporte)} entre os ativos (valor e número aproximado de cotas pelo preço atual).`
      : '4. **Distribuição do aporte**: sugira percentuais de divisão para o próximo aporte.',
    '5. **Onde NÃO aportar**: ativos caros (acima do teto ou perto da máxima), acima da meta ou com sinais de queda de renda.',
    '6. **Melhorias na carteira**: ajustes de metas (% ideal), segmentos sub ou sobre-representados e preços teto que pareçam desatualizados.',
    '7. **Dados que faltam**: o que eu deveria levantar para uma decisão melhor.',
    '',
    'Seja objetivo, use tabelas quando ajudar e deixe claras as premissas. Isto é apoio à decisão, não recomendação formal de investimento.',
  ].join('\n');
}

// ── Função principal ─────────────────────────────────────────────────────────
export function montarRelatorioIA(dados, opcoes = {}) {
  if (!dados || dados.vazio) return '';
  const { modoPrivado = false, incluirPrompt = true } = opcoes;

  const cabecalho = [
    '# Relatório da minha carteira de FIIs — para análise',
    '',
    `Gerado em ${new Date(dados.geradoEm).toLocaleString('pt-BR')} · Período analisado: últimos ${dados.periodoMeses} meses · Fonte: FII-Track`,
  ].join('\n');

  return [
    cabecalho,
    secaoContexto(opcoes),
    secaoResumo(dados, modoPrivado),
    secaoPosicao(dados, modoPrivado),
    secaoPrecos(dados),
    secaoProventos(dados, modoPrivado),
    secaoSegmentos(dados, modoPrivado),
    secaoOperacoes(dados, modoPrivado),
    secaoEvolucao(dados, modoPrivado),
    secaoLimitacoes(dados),
    incluirPrompt && secaoPrompt(opcoes),
  ].filter(Boolean).join('\n\n') + '\n';
}

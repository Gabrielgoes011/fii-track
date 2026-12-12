// Serviço do módulo Relatórios.
//
// Relatório "Análise da carteira para IA": junta, por ativo, os dados que uma IA
// precisa para sugerir onde aportar e onde não aportar:
//   - posição (quantidade, preço médio, custo, valor de mercado, resultado)
//   - preço atual × preço teto (margem)
//   - faixa de preço no período (mínima, máxima, média, onde o preço está na faixa)
//   - proventos no período (total, média mensal, meses pagos, DY sobre custo e sobre mercado)
//   - peso atual × peso ideal (e quanto falta para chegar na meta)
//   - operações no período
// Também agrega por segmento e devolve a evolução mensal do patrimônio.
//
// O service só entrega números: a decisão (comprar / não comprar) fica para a IA.

import pgErrorHandler from '../../utils/pgErrorHandler.js';
import { cotacaoEstaAtual } from '../../utils/pregaoUtils.js';
import {
  getPosicaoRelatorioRepo,
  getProventosMensaisRepo,
  getOperacoesPeriodoRepo,
  getFaixaPrecosRepo,
  getEvolucaoPatrimonioRepo,
  getOperacoesConciliacaoRepo,
  getRendimentosConciliacaoRepo,
} from './relatorios.repository.js';

// Períodos aceitos (em meses). Exportado para o controller validar o body.
const PERIODOS_VALIDOS = [3, 6, 12, 24];

// Converte numeric do pg (string) em número; null/'' viram null.
function num(valor) {
  if (valor === null || valor === undefined || valor === '') return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

// Arredonda (2 casas para R$, 4 para frações).
function arred(valor, casas = 2) {
  if (valor === null || !Number.isFinite(valor)) return null;
  const fator = 10 ** casas;
  return Math.round(valor * fator) / fator;
}

// Divisão segura: retorna null quando o divisor é 0/nulo.
function dividir(a, b) {
  if (a === null || b === null || !b) return null;
  return a / b;
}

// Data (Date | string) em ISO curto 'YYYY-MM-DD', ou null.
function dataIso(valor) {
  if (!valor) return null;
  const d = new Date(valor);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

// Lista os meses 'YYYY-MM' do período, do mais antigo ao atual.
function listarMeses(meses) {
  const hoje = new Date();
  const lista = [];
  for (let i = meses - 1; i >= 0; i--) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
    lista.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return lista;
}

//#region função montar o relatório de análise da carteira para IA
async function getAnaliseCarteiraService(idUser, meses) {
  try {

    // ── 1. Leituras (todas na mesma transação/contexto RLS do request) ──────
    const posicao = await getPosicaoRelatorioRepo(idUser);

    if (posicao.length === 0) {
      return { geradoEm: new Date().toISOString(), periodoMeses: meses, vazio: true, ativos: [], segmentos: [], resumo: null, evolucaoPatrimonio: [], mesesPeriodo: listarMeses(meses) };
    }

    const tickers = posicao.map((linha) => linha.ticker.toUpperCase());

    const proventosMensais = await getProventosMensaisRepo(idUser, meses);
    const operacoesPeriodo = await getOperacoesPeriodoRepo(idUser, meses);
    const faixasPreco = await getFaixaPrecosRepo(tickers, meses);
    const evolucao = await getEvolucaoPatrimonioRepo(idUser, meses);

    // Índices para cruzar por ativo/ticker.
    const proventosPorAtivo = new Map();
    for (const p of proventosMensais) {
      if (!proventosPorAtivo.has(p.idAtivo)) proventosPorAtivo.set(p.idAtivo, {});
      proventosPorAtivo.get(p.idAtivo)[p.mes] = num(p.total) || 0;
    }
    const operacoesPorAtivo = new Map(operacoesPeriodo.map((o) => [o.idAtivo, o]));
    const faixaPorTicker = new Map(faixasPreco.map((f) => [f.ticker.toUpperCase(), f]));

    const mesesPeriodo = listarMeses(meses);

    // ── 2. Valor de mercado de cada ativo (para os pesos) ──────────────────
    // Mesma regra da Diversificação: cotação atual; sem cotação, cai no preço médio.
    const base = posicao.map((linha) => {
      const quantidade = num(linha.quantidade) || 0;
      const precoMedio = num(linha.precoMedio) || 0;
      const precoAtual = num(linha.precoAtual);
      const cotacaoRef = precoAtual !== null && precoAtual > 0 ? precoAtual : precoMedio;
      return { linha, quantidade, precoMedio, precoAtual, valorMercado: quantidade * cotacaoRef };
    });

    const valorMercadoTotal = base.reduce((s, a) => s + a.valorMercado, 0);
    const custoTotal = base.reduce((s, a) => s + a.quantidade * a.precoMedio, 0);

    // ── 3. Métricas por ativo ──────────────────────────────────────────────
    const ativos = base.map(({ linha, quantidade, precoMedio, precoAtual, valorMercado }) => {
      const ticker = linha.ticker.toUpperCase();
      const custo = quantidade * precoMedio;

      // Proventos do período
      const porMes = proventosPorAtivo.get(linha.idAtivo) || {};
      const proventosPeriodo = Object.values(porMes).reduce((s, v) => s + v, 0);
      const mesesComProvento = Object.values(porMes).filter((v) => v > 0).length;

      // Preço teto
      const precoTeto = num(linha.precoTeto);
      const margemTeto = precoTeto !== null && precoAtual ? precoTeto / precoAtual - 1 : null;

      // Faixa de preço no período
      const faixa = faixaPorTicker.get(ticker);
      let faixaPreco = null;
      if (faixa) {
        const minimo = num(faixa.minimo);
        const maximo = num(faixa.maximo);
        const primeiro = num(faixa.primeiro);
        const ref = precoAtual ?? num(faixa.ultimo);
        faixaPreco = {
          minimo: arred(minimo),
          dtMinimo: dataIso(faixa.dtMinimo),
          maximo: arred(maximo),
          dtMaximo: dataIso(faixa.dtMaximo),
          media: arred(num(faixa.media)),
          primeiro: arred(primeiro),
          dtPrimeiro: dataIso(faixa.dtPrimeiro),
          diasComCotacao: Number(faixa.diasComCotacao) || 0,
          // 0 = na mínima do período, 1 = na máxima
          posicaoNaFaixa: maximo !== null && minimo !== null && maximo > minimo && ref !== null
            ? arred((ref - minimo) / (maximo - minimo), 4) : null,
          distanciaDaMaxima: arred(dividir(ref, maximo) !== null ? ref / maximo - 1 : null, 4),
          distanciaDaMinima: arred(dividir(ref, minimo) !== null ? ref / minimo - 1 : null, 4),
          variacaoNoPeriodo: arred(dividir(ref, primeiro) !== null ? ref / primeiro - 1 : null, 4),
        };
      }

      // Pesos
      const pesoAtual = dividir(valorMercado, valorMercadoTotal) || 0;
      const pesoIdeal = num(linha.percIdeal) || 0;
      const valorAlvo = pesoIdeal * valorMercadoTotal;

      // Operações do período
      const op = operacoesPorAtivo.get(linha.idAtivo);

      return {
        ticker,
        segmento: linha.segmento,
        objetivo: linha.objetivo,
        semPosicao: quantidade <= 0,
        quantidade: arred(quantidade, 4),
        precoMedio: arred(precoMedio),
        precoAtual: arred(precoAtual),
        variacaoDia: arred(num(linha.variacaoPercDia), 4),
        dtCotacao: dataIso(linha.dtConsultaCotacao),
        custo: arred(custo),
        valorMercado: arred(valorMercado),
        resultadoRs: arred(valorMercado - custo),
        resultadoPerc: arred(precoAtual && precoMedio ? precoAtual / precoMedio - 1 : null, 4),
        precoTeto: arred(precoTeto),
        modoPrecoTeto: linha.modoPrecoTeto,
        margemTeto: arred(margemTeto, 4), // + = preço abaixo do teto
        abaixoDoTeto: margemTeto !== null ? margemTeto >= 0 : null,
        faixaPreco,
        proventos: {
          totalPeriodo: arred(proventosPeriodo),
          mediaMensal: arred(proventosPeriodo / meses),
          mesesComProvento,
          porMes, // { 'YYYY-MM': valor }
          totalDesdeInicio: arred(num(linha.totalProventos) || 0),
          // DY do período (aproximado: usa a posição atual como base)
          dySobreCusto: arred(dividir(proventosPeriodo, custo), 4),
          dySobreMercado: arred(dividir(proventosPeriodo, valorMercado), 4),
        },
        pesoAtual: arred(pesoAtual, 4),
        pesoIdeal: arred(pesoIdeal, 4),
        desvioPeso: arred(pesoAtual - pesoIdeal, 4), // − = abaixo da meta
        valorParaMeta: arred(Math.max(0, valorAlvo - valorMercado)),
        operacoesPeriodo: op ? {
          qtdCompras: Number(op.qtdCompras) || 0,
          qtdVendas: Number(op.qtdVendas) || 0,
          quantidadeComprada: arred(num(op.quantidadeComprada), 4),
          valorComprado: arred(num(op.valorComprado)),
          quantidadeVendida: arred(num(op.quantidadeVendida), 4),
          valorVendido: arred(num(op.valorVendido)),
          ultimaCompra: dataIso(op.ultimaCompra),
          precoUltimaCompra: arred(num(op.precoUltimaCompra)),
        } : null,
      };
    });

    // ── 4. Agregação por segmento ──────────────────────────────────────────
    const mapaSeg = new Map();
    for (const a of ativos) {
      if (!mapaSeg.has(a.segmento)) {
        mapaSeg.set(a.segmento, { segmento: a.segmento, qtdAtivos: 0, valorMercado: 0, pesoAtual: 0, pesoIdeal: 0, proventosPeriodo: 0 });
      }
      const s = mapaSeg.get(a.segmento);
      s.qtdAtivos += 1;
      s.valorMercado += a.valorMercado || 0;
      s.pesoAtual += a.pesoAtual || 0;
      s.pesoIdeal += a.pesoIdeal || 0;
      s.proventosPeriodo += a.proventos.totalPeriodo || 0;
    }
    const segmentos = [...mapaSeg.values()]
      .map((s) => ({
        ...s,
        valorMercado: arred(s.valorMercado),
        pesoAtual: arred(s.pesoAtual, 4),
        pesoIdeal: arred(s.pesoIdeal, 4),
        desvioPeso: arred(s.pesoAtual - s.pesoIdeal, 4),
        proventosPeriodo: arred(s.proventosPeriodo),
      }))
      .sort((a, b) => b.pesoAtual - a.pesoAtual);

    // ── 5. Resumo geral ────────────────────────────────────────────────────
    const proventosPeriodoTotal = ativos.reduce((s, a) => s + (a.proventos.totalPeriodo || 0), 0);
    const datasCotacao = ativos.map((a) => a.dtCotacao).filter(Boolean).sort();

    const resumo = {
      qtdAtivos: ativos.length,
      qtdComPosicao: ativos.filter((a) => !a.semPosicao).length,
      custoTotal: arred(custoTotal),
      valorMercadoTotal: arred(valorMercadoTotal),
      resultadoRs: arred(valorMercadoTotal - custoTotal),
      resultadoPerc: arred(dividir(valorMercadoTotal - custoTotal, custoTotal), 4),
      proventosPeriodo: arred(proventosPeriodoTotal),
      mediaMensalProventos: arred(proventosPeriodoTotal / meses),
      dyPeriodoSobreCusto: arred(dividir(proventosPeriodoTotal, custoTotal), 4),
      somaPesoIdeal: arred(ativos.reduce((s, a) => s + (a.pesoIdeal || 0), 0), 4),
      cotacaoMaisAntiga: datasCotacao[0] || null,
      cotacaoMaisRecente: datasCotacao[datasCotacao.length - 1] || null,
      ativosSemCotacao: ativos.filter((a) => a.precoAtual === null).map((a) => a.ticker),
      ativosSemPrecoTeto: ativos.filter((a) => a.precoTeto === null).map((a) => a.ticker),
      ativosSemHistoricoPreco: ativos.filter((a) => !a.faixaPreco).map((a) => a.ticker),
      // Tickers sem cotação ou com cotação anterior ao último fechamento do pregão
      // (mesma regra do botão "Atualizar Cotações"). O front usa para atualizar antes de gerar.
      cotacoesDesatualizadas: posicao
        .filter((linha) => !linha.dtConsultaCotacao || !cotacaoEstaAtual(linha.dtConsultaCotacao))
        .map((linha) => linha.ticker.toUpperCase()),
    };

    // ── 6. Evolução do patrimônio ──────────────────────────────────────────
    const evolucaoPatrimonio = evolucao.map((e) => ({
      mes: e.mes,
      custoTotal: arred(num(e.custoTotal)),
      valorMercadoTotal: arred(num(e.valorMercadoTotal)),
      rentabilidadePerc: arred(num(e.rentabilidadePerc)),
      proventosTotais: arred(num(e.proventosTotais)),
    }));

    return {
      geradoEm: new Date().toISOString(),
      periodoMeses: meses,
      mesesPeriodo,
      vazio: false,
      resumo,
      segmentos,
      ativos,
      evolucaoPatrimonio,
    };

  } catch (error) {
    console.error('Erro ao montar o relatório de análise da carteira na etapa do service:', error);
    const secureMessage = pgErrorHandler(error, 'Erro ao montar o relatório de análise da carteira.');
    throw new Error(secureMessage);
  }
}
//#endregion

// ═════════════════════════════════════════════════════════════════════════════
// Conciliação B3 (somente leitura)
// ═════════════════════════════════════════════════════════════════════════════
// Compara o extrato de movimentação da B3 (enviado pelo front já normalizado) com
// o que está lançado no sistema. NÃO grava nem corrige nada: só aponta divergências.
//
// Conferências:
//   1. Rendimentos      → B3 "Rendimento" × tabela rendimentos (ticker + mês, soma do valor)
//   2. Compras/vendas   → B3 "Transferência - Liquidação" × operacoes
//                         (a B3 usa a data de LIQUIDAÇÃO; o sistema, a do pregão → janela de dias)
//   3. Quantidade       → a coluna Quantidade do "Rendimento" é a posição na data-com;
//                         compara com a posição calculada pelas operações do sistema
//   4. Eventos          → subscrição, cessão, amortização, desdobro... (o sistema não modela: só alerta)

// Limite de linhas aceitas do arquivo (exportado para o controller validar).
const LIMITE_LINHAS_B3 = 50000;

// Tolerâncias
const TOLERANCIA_VALOR = 0.01;           // R$
const JANELA_LIQUIDACAO_DIAS = 7;        // pregão (sistema) até liquidação (B3): D+2 úteis + feriados
const JANELA_DATA_COM_DIAS = 35;         // data-com fica até ~1 mês antes do pagamento

// Datas 'YYYY-MM-DD' ↔ número de dias (UTC, sem fuso)
const diaNum = (ymd) => {
  const [a, m, d] = ymd.split('-').map(Number);
  return Math.floor(Date.UTC(a, m - 1, d) / 86400000);
};
const somarDias = (ymd, dias) => new Date((diaNum(ymd) + dias) * 86400000).toISOString().slice(0, 10);

// Ticker de direito/recibo de subscrição (final 12, 13, 14, 15) → ticker do fundo (final 11).
const ehDireito = (ticker) => /^[A-Z]{4}1[2-5]$/.test(ticker);
const tickerBase = (ticker) => (ehDireito(ticker) ? ticker.slice(0, 4) + '11' : ticker);

// Normaliza o texto da movimentação (sem acento, minúsculo) para classificar.
const normalizarTexto = (txt) => String(txt || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

function classificarMovimentacao(mov) {
  const m = normalizarTexto(mov);
  if (m === 'rendimento') return 'rendimento';
  if (m === 'transferencia - liquidacao') return 'liquidacao';
  if (m.startsWith('amortizacao')) return 'amortizacao';
  return 'evento';
}

const iguais = (a, b, tol = TOLERANCIA_VALOR) => Math.abs((a || 0) - (b || 0)) <= tol;

//#region 1. Rendimentos
function conciliarRendimentos(rendB3, rendSistema) {
  const mapa = new Map(); // chave ticker|YYYY-MM

  const acumular = (lado, ticker, data, valor) => {
    const chave = `${ticker}|${data.slice(0, 7)}`;
    if (!mapa.has(chave)) mapa.set(chave, { ticker, mes: data.slice(0, 7), b3: 0, sistema: 0, qtdB3: 0, qtdSistema: 0, datasB3: [], datasSistema: [] });
    const item = mapa.get(chave);
    item[lado] += valor;
    item[lado === 'b3' ? 'qtdB3' : 'qtdSistema'] += 1;
    item[lado === 'b3' ? 'datasB3' : 'datasSistema'].push(data);
  };

  rendB3.forEach((r) => acumular('b3', r.ticker, r.data, r.valor || 0));
  rendSistema.forEach((r) => acumular('sistema', r.ticker.toUpperCase(), r.dtRendimento, Number(r.valorRecebido) || 0));

  return [...mapa.values()]
    .map((i) => {
      let status = 'ok';
      if (i.qtdSistema === 0) status = 'falta_no_sistema';
      else if (i.qtdB3 === 0) status = 'falta_na_b3';
      else if (!iguais(i.b3, i.sistema)) status = 'valor_diferente';
      return {
        ticker: i.ticker,
        mes: i.mes,
        valorB3: arred(i.b3),
        valorSistema: arred(i.sistema),
        diferenca: arred(i.sistema - i.b3),
        datasB3: i.datasB3,
        datasSistema: i.datasSistema,
        status,
      };
    })
    .sort((a, b) => a.mes.localeCompare(b.mes) || a.ticker.localeCompare(b.ticker));
}
//#endregion

//#region 2. Compras e vendas
function conciliarOperacoes(liqB3, opsSistema, periodo, tickersComSubscricao) {
  // Operações do sistema que deveriam aparecer no arquivo: pregão dentro do período.
  // (Uma compra feita nos últimos dias do período pode liquidar depois do fim do arquivo.)
  const candidatas = opsSistema
    .filter((o) => o.dtOperacao >= somarDias(periodo.de, -JANELA_LIQUIDACAO_DIAS) && o.dtOperacao <= periodo.ate)
    .map((o) => ({ ...o, ticker: o.ticker.toUpperCase(), quantidade: Number(o.quantidade), preco: Number(o.preco), usada: false }));

  const resultado = [];

  // Procura a operação do sistema mais próxima (pregão entre liquidação − janela e a liquidação).
  const buscar = (l, exigirQuantidade) => {
    let melhor = null;
    for (const o of candidatas) {
      if (o.usada || o.ticker !== l.ticker || o.tipo !== l.tipo) continue;
      if (exigirQuantidade && !iguais(o.quantidade, l.quantidade, 0.0001)) continue;
      const dist = diaNum(l.data) - diaNum(o.dtOperacao);
      if (dist < 0 || dist > JANELA_LIQUIDACAO_DIAS) continue;
      if (!melhor || dist < melhor.dist) melhor = { o, dist };
    }
    return melhor?.o || null;
  };

  // Primeiro casa as exatas (mesma quantidade), depois as com quantidade diferente.
  const pendentes = [];
  for (const l of liqB3) {
    const o = buscar(l, true);
    if (o) {
      o.usada = true;
      resultado.push(montarLinhaOperacao(l, o, iguais(o.preco, l.preco) ? 'ok' : 'preco_diferente'));
    } else {
      pendentes.push(l);
    }
  }
  for (const l of pendentes) {
    const o = buscar(l, false);
    if (o) {
      o.usada = true;
      resultado.push(montarLinhaOperacao(l, o, 'quantidade_diferente'));
    } else {
      resultado.push(montarLinhaOperacao(l, null, 'falta_no_sistema'));
    }
  }

  // Sobras do sistema: lançadas no app, mas sem liquidação no arquivo.
  for (const o of candidatas) {
    if (o.usada || o.dtOperacao < periodo.de) continue;
    let observacao = null;
    if (tickersComSubscricao.has(o.ticker)) observacao = 'Há subscrição deste fundo no período: pode ser cota subscrita (não aparece como liquidação).';
    else if (diaNum(periodo.ate) - diaNum(o.dtOperacao) < 3) observacao = 'Pregão no fim do período: a liquidação pode ter caído depois da data final do arquivo.';
    resultado.push({ ...montarLinhaOperacao(null, o, 'falta_na_b3'), observacao });
  }

  return resultado.sort((a, b) => (a.dataB3 || a.dataSistema).localeCompare(b.dataB3 || b.dataSistema));
}

function montarLinhaOperacao(l, o, status) {
  return {
    ticker: l?.ticker || o?.ticker,
    tipo: l?.tipo || o?.tipo,
    dataB3: l?.data || null,
    dataSistema: o?.dtOperacao || null,
    quantidadeB3: l ? arred(l.quantidade, 4) : null,
    quantidadeSistema: o ? arred(o.quantidade, 4) : null,
    precoB3: l ? arred(l.preco, 4) : null,
    precoSistema: o ? arred(o.preco, 4) : null,
    valorB3: l ? arred(l.valor) : null,
    status,
    observacao: null,
  };
}
//#endregion

//#region 3. Quantidade na data do rendimento
function conciliarQuantidades(rendB3, opsSistema, tickersSistema) {
  // Agrupa operações por ticker, em ordem de data.
  const opsPorTicker = new Map();
  for (const o of opsSistema) {
    const t = o.ticker.toUpperCase();
    if (!opsPorTicker.has(t)) opsPorTicker.set(t, []);
    opsPorTicker.get(t).push({ data: o.dtOperacao, delta: (o.tipo === 'Compra' ? 1 : -1) * Number(o.quantidade) });
  }

  // Posição acumulada até uma data (inclusive).
  const posicaoAte = (ticker, data) => (opsPorTicker.get(ticker) || [])
    .filter((o) => o.data <= data)
    .reduce((s, o) => s + o.delta, 0);

  return rendB3.map((r) => {
    if (!tickersSistema.has(r.ticker)) {
      return { ticker: r.ticker, dataPagamento: r.data, quantidadeB3: r.quantidade, quantidadeSistema: null, status: 'ativo_nao_cadastrado' };
    }

    // A data-com não vem no arquivo: aceita qualquer posição que o sistema teve
    // entre (pagamento − janela) e o pagamento.
    const inicio = somarDias(r.data, -JANELA_DATA_COM_DIAS);
    const possiveis = new Set([arred(posicaoAte(r.ticker, inicio), 4)]);
    let acumulado = posicaoAte(r.ticker, inicio);
    for (const o of (opsPorTicker.get(r.ticker) || [])) {
      if (o.data > inicio && o.data <= r.data) {
        acumulado += o.delta;
        possiveis.add(arred(acumulado, 4));
      }
    }

    const qtdSistema = arred(posicaoAte(r.ticker, r.data), 4);
    const confere = possiveis.has(arred(r.quantidade, 4));
    return {
      ticker: r.ticker,
      dataPagamento: r.data,
      quantidadeB3: r.quantidade,
      quantidadeSistema: qtdSistema,
      quantidadesPossiveis: [...possiveis],
      status: confere ? 'ok' : 'quantidade_diferente',
    };
  }).sort((a, b) => a.dataPagamento.localeCompare(b.dataPagamento) || a.ticker.localeCompare(b.ticker));
}
//#endregion

//#region função conciliar o extrato de movimentação da B3 com o sistema
async function getConciliacaoB3Service(idUser, movimentacoes) {
  try {

    // ── Normaliza e separa por categoria ──────────────────────────────────
    const linhas = movimentacoes.map((m) => ({
      entradaSaida: normalizarTexto(m.entradaSaida),
      data: m.data,
      movimentacao: m.movimentacao,
      categoria: classificarMovimentacao(m.movimentacao),
      tickerOriginal: m.ticker,
      ticker: m.ticker,
      quantidade: Number(m.quantidade) || 0,
      preco: m.preco === null || m.preco === undefined ? null : Number(m.preco),
      valor: m.valor === null || m.valor === undefined ? null : Number(m.valor),
    }));

    const datas = linhas.map((l) => l.data).sort();
    const periodo = { de: datas[0], ate: datas[datas.length - 1] };

    const rendB3 = linhas.filter((l) => l.categoria === 'rendimento' && !ehDireito(l.ticker));
    const liqB3 = linhas
      .filter((l) => l.categoria === 'liquidacao' && !ehDireito(l.ticker))
      .map((l) => ({ ...l, tipo: l.entradaSaida === 'debito' ? 'Venda' : 'Compra' }));
    const eventos = linhas.filter((l) => l.categoria === 'evento' || l.categoria === 'amortizacao' || ((l.categoria === 'rendimento' || l.categoria === 'liquidacao') && ehDireito(l.ticker)));

    // Fundos com subscrição no período (ajuda a explicar compras sem liquidação).
    const tickersComSubscricao = new Set(eventos.filter((e) => ehDireito(e.ticker) || /subscri/i.test(normalizarTexto(e.movimentacao))).map((e) => tickerBase(e.ticker)));

    // ── Dados do sistema ───────────────────────────────────────────────────
    const opsSistema = await getOperacoesConciliacaoRepo(idUser);
    const rendSistema = await getRendimentosConciliacaoRepo(idUser, periodo.de, periodo.ate);
    const tickersSistema = new Set(opsSistema.map((o) => o.ticker.toUpperCase()));

    // ── Conferências ───────────────────────────────────────────────────────
    const rendimentos = conciliarRendimentos(rendB3, rendSistema);
    const operacoes = conciliarOperacoes(liqB3, opsSistema, periodo, tickersComSubscricao);
    const quantidades = conciliarQuantidades(rendB3, opsSistema, tickersSistema);

    const eventosSaida = eventos
      .map((e) => ({
        data: e.data,
        movimentacao: e.movimentacao,
        ticker: e.ticker,
        tickerFundo: tickerBase(e.ticker),
        entradaSaida: e.entradaSaida,
        quantidade: e.quantidade,
        valor: e.valor,
        // Amortização devolve capital: reduz o preço médio e não é rendimento.
        importante: e.categoria === 'amortizacao',
      }))
      .sort((a, b) => b.data.localeCompare(a.data));

    // Fundos que aparecem na B3 mas não existem no sistema.
    const tickersB3 = new Set([...rendB3, ...liqB3].map((l) => l.ticker));
    const ativosNaoCadastrados = [...tickersB3].filter((t) => !tickersSistema.has(t)).sort();

    // ── Resumo ─────────────────────────────────────────────────────────────
    const contar = (lista) => ({
      total: lista.length,
      ok: lista.filter((i) => i.status === 'ok').length,
      divergentes: lista.filter((i) => i.status !== 'ok').length,
    });

    return {
      periodo,
      totalLinhasArquivo: linhas.length,
      resumo: {
        rendimentos: contar(rendimentos),
        operacoes: contar(operacoes),
        quantidades: contar(quantidades),
        eventos: { total: eventosSaida.length, importantes: eventosSaida.filter((e) => e.importante).length },
        ativosNaoCadastrados,
      },
      rendimentos,
      operacoes,
      quantidades,
      eventos: eventosSaida,
    };

  } catch (error) {
    console.error('Erro ao conciliar o extrato da B3 na etapa do service:', error);
    const secureMessage = pgErrorHandler(error, 'Erro ao conciliar o extrato da B3.');
    throw new Error(secureMessage);
  }
}
//#endregion

export {
  LIMITE_LINHAS_B3,
  getConciliacaoB3Service,
  PERIODOS_VALIDOS,
  getAnaliseCarteiraService,
};

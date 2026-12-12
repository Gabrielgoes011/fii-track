// Repositório do módulo Relatórios.
//
// O relatório "Análise da carteira para IA" não precisa de estrutura nova no banco:
// ele junta o que já existe (posição, proventos, operações, histórico de cotações e
// histórico do patrimônio). A posição reaproveita `getControleAtivosRepo`, para não
// duplicar as CTEs de preço médio (mesmo padrão do módulo Diversificação).

import { openDb } from '../../config/configDb.js';
import { getControleAtivosRepo } from '../controlAtivos/controleAtivos.repository.js';

//#region Query para ler a posição da carteira (reaproveitada do Controle de Ativos)
// Retorna, por ativo do controle: ticker, segmento, objetivo, percIdeal, precoTeto,
// quantidade, precoMedio, custo, totalProventos, precoAtual e dtConsultaCotacao.
async function getPosicaoRelatorioRepo(idUser) {

  // Reaproveita a leitura já existente (mesmo contexto/transação RLS do request).
  const linhas = await getControleAtivosRepo(idUser);

  return linhas;
}
//#endregion

//#region Query para somar os proventos por ativo e por mês no período
// Período: do primeiro dia de (mês atual − meses + 1) até hoje.
// Retorna: Array<{ idAtivo, mes: 'YYYY-MM', total }>
async function getProventosMensaisRepo(idUser, meses) {

  const db = await openDb();

  const result = await db.query(`
    SELECT
      a."idAtivo",
      TO_CHAR(DATE_TRUNC('month', a."dtRendimento"), 'YYYY-MM') "mes",
      SUM(a."valorRecebido") "total"
    FROM rendimentos a
    WHERE a."idUser" = $1
      AND a."dtRendimento" >= DATE_TRUNC('month', CURRENT_DATE) - MAKE_INTERVAL(months => $2::int - 1)
    GROUP BY a."idAtivo", DATE_TRUNC('month', a."dtRendimento")
    ORDER BY "mes" ASC
  `, [idUser, meses]);

  return result.rows;
}
//#endregion

//#region Query para resumir as operações por ativo no período
// Retorna: Array<{ idAtivo, qtdCompras, qtdVendas, quantidadeComprada, valorComprado,
//   quantidadeVendida, valorVendido, ultimaCompra, precoUltimaCompra }>
async function getOperacoesPeriodoRepo(idUser, meses) {

  const db = await openDb();

  const result = await db.query(`
    SELECT
      a."idAtivo",
      COUNT(*) FILTER (WHERE a.tipo = 'Compra') "qtdCompras",
      COUNT(*) FILTER (WHERE a.tipo = 'Venda') "qtdVendas",
      COALESCE(SUM(a.quantidade) FILTER (WHERE a.tipo = 'Compra'), 0) "quantidadeComprada",
      COALESCE(SUM(a.quantidade * a.preco) FILTER (WHERE a.tipo = 'Compra'), 0) "valorComprado",
      COALESCE(SUM(a.quantidade) FILTER (WHERE a.tipo = 'Venda'), 0) "quantidadeVendida",
      COALESCE(SUM(a.quantidade * a.preco) FILTER (WHERE a.tipo = 'Venda'), 0) "valorVendido",
      MAX(a."dtOperacao") FILTER (WHERE a.tipo = 'Compra') "ultimaCompra",
      (ARRAY_AGG(a.preco ORDER BY a."dtOperacao" DESC, a.id DESC) FILTER (WHERE a.tipo = 'Compra'))[1] "precoUltimaCompra"
    FROM operacoes a
    WHERE a."idUser" = $1
      AND a."dtOperacao" >= DATE_TRUNC('month', CURRENT_DATE) - MAKE_INTERVAL(months => $2::int - 1)
    GROUP BY a."idAtivo"
  `, [idUser, meses]);

  return result.rows;
}
//#endregion

//#region Query para a faixa de preço (mínima, máxima, média) de cada ticker no período
// Lê `historicoCotacoes` (alimentada a cada "Atualizar Cotações"). Tabela compartilhada
// entre usuários e sem dado pessoal: o filtro é pelos tickers da carteira.
// Retorna: Array<{ ticker, minimo, dtMinimo, maximo, dtMaximo, media, primeiro,
//   dtPrimeiro, ultimo, dtUltimo, diasComCotacao }>
async function getFaixaPrecosRepo(tickers, meses) {

  // Sem tickers não há o que consultar.
  if (!tickers || tickers.length === 0) return [];

  const db = await openDb();

  const result = await db.query(`
    SELECT
      a.ticker,
      MIN(a.preco) "minimo",
      (ARRAY_AGG(COALESCE(a."dtPregao", a."dtCaptura") ORDER BY a.preco ASC, a."dtCaptura" ASC))[1] "dtMinimo",
      MAX(a.preco) "maximo",
      (ARRAY_AGG(COALESCE(a."dtPregao", a."dtCaptura") ORDER BY a.preco DESC, a."dtCaptura" ASC))[1] "dtMaximo",
      AVG(a.preco) "media",
      (ARRAY_AGG(a.preco ORDER BY a."dtCaptura" ASC))[1] "primeiro",
      MIN(a."dtCaptura") "dtPrimeiro",
      (ARRAY_AGG(a.preco ORDER BY a."dtCaptura" DESC))[1] "ultimo",
      MAX(a."dtCaptura") "dtUltimo",
      COUNT(DISTINCT (COALESCE(a."dtPregao", a."dtCaptura") AT TIME ZONE 'America/Sao_Paulo')::date) "diasComCotacao"
    FROM "historicoCotacoes" a
    WHERE a.ticker = ANY($1)
      AND a.preco IS NOT NULL
      AND a."dtCaptura" >= NOW() - MAKE_INTERVAL(months => $2::int)
    GROUP BY a.ticker
  `, [tickers, meses]);

  return result.rows;
}
//#endregion

//#region Query para a evolução mensal do patrimônio (último snapshot de cada mês)
// Retorna: Array<{ mes: 'YYYY-MM', custoTotal, valorMercadoTotal, rentabilidadePerc, proventosTotais }>
async function getEvolucaoPatrimonioRepo(idUser, meses) {

  const db = await openDb();

  const result = await db.query(`
    SELECT DISTINCT ON (DATE_TRUNC('month', a."dtCaptura" AT TIME ZONE 'America/Sao_Paulo'))
      TO_CHAR(DATE_TRUNC('month', a."dtCaptura" AT TIME ZONE 'America/Sao_Paulo'), 'YYYY-MM') "mes",
      a."custoTotal",
      a."valorMercadoTotal",
      a."rentabilidadePerc",
      a."proventosTotais"
    FROM "historicoCarteiraGeral" a
    WHERE a."idUser" = $1
      AND a."dtCaptura" >= NOW() - MAKE_INTERVAL(months => $2::int)
    ORDER BY DATE_TRUNC('month', a."dtCaptura" AT TIME ZONE 'America/Sao_Paulo') ASC, a."dtCaptura" DESC
  `, [idUser, meses]);

  return result.rows;
}
//#endregion

//#region Query para listar TODAS as operações do usuário (conciliação B3)
// Traz o histórico completo (não só o período do arquivo) porque a conferência de
// quantidade precisa da posição acumulada em cada data.
// Retorna: Array<{ id, ticker, tipo, quantidade, preco, dtOperacao }>
async function getOperacoesConciliacaoRepo(idUser) {

  const db = await openDb();

  const result = await db.query(`
    SELECT
      a.id,
      b.ticker,
      a.tipo,
      a.quantidade,
      a.preco,
      TO_CHAR(a."dtOperacao", 'YYYY-MM-DD') "dtOperacao"
    FROM operacoes a INNER JOIN ativos b
      ON b.id = a."idAtivo"
    WHERE a."idUser" = $1
    ORDER BY a."dtOperacao" ASC, a.id ASC
  `, [idUser]);

  return result.rows;
}
//#endregion

//#region Query para listar os rendimentos do usuário no período (conciliação B3)
// Retorna: Array<{ id, ticker, valorRecebido, dtRendimento }>
async function getRendimentosConciliacaoRepo(idUser, de, ate) {

  const db = await openDb();

  const result = await db.query(`
    SELECT
      a.id,
      b.ticker,
      a."valorRecebido",
      TO_CHAR(a."dtRendimento", 'YYYY-MM-DD') "dtRendimento"
    FROM rendimentos a INNER JOIN ativos b
      ON b.id = a."idAtivo"
    WHERE a."idUser" = $1
      AND a."dtRendimento" BETWEEN $2::date AND $3::date
    ORDER BY a."dtRendimento" ASC, a.id ASC
  `, [idUser, de, ate]);

  return result.rows;
}
//#endregion

export {
  getPosicaoRelatorioRepo,
  getProventosMensaisRepo,
  getOperacoesPeriodoRepo,
  getFaixaPrecosRepo,
  getEvolucaoPatrimonioRepo,
  getOperacoesConciliacaoRepo,
  getRendimentosConciliacaoRepo,
};

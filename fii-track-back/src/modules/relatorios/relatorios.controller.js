import apiResponse from '../../utils/httpResponse.js';
import pgErrorHandler from '../../utils/pgErrorHandler.js';
import { PERIODOS_VALIDOS, getAnaliseCarteiraService, LIMITE_LINHAS_B3, getConciliacaoB3Service } from './relatorios.service.js';

//#region função gerar o relatório de análise da carteira para IA
async function getAnaliseCarteiraController(req, res) {
  try {
    // O usuário vem do token (nunca do body).
    const idUser = req.user.id;

    // Período em meses (padrão 12).
    const meses = req.body?.meses === undefined ? 12 : Number(req.body.meses);

    if (!PERIODOS_VALIDOS.includes(meses)) {
      return apiResponse.validationError(res, `Período inválido. Use: ${PERIODOS_VALIDOS.join(', ')} meses.`);
    }

    // Monta o relatório (só dados; a análise fica para a IA).
    const resultado = await getAnaliseCarteiraService(idUser, meses);

    return apiResponse.success(res, 'Relatório gerado com sucesso.', resultado);

  } catch (error) {
    console.error('Erro ao gerar o relatório de análise da carteira na etapa do controller:', error);
    const secureMessage = pgErrorHandler(error, 'Erro ao gerar o relatório de análise da carteira.');
    return apiResponse.error(res, secureMessage);
  }
}
//#endregion

//#region função conciliar o extrato de movimentação da B3 com o sistema (somente leitura)
async function getConciliacaoB3Controller(req, res) {
  try {
    const idUser = req.user.id;
    const movimentacoes = req.body?.movimentacoes;

    // Valida o formato enviado pelo front (linhas já normalizadas do Excel da B3).
    if (!Array.isArray(movimentacoes) || movimentacoes.length === 0) {
      return apiResponse.validationError(res, 'Envie as movimentações do extrato da B3.');
    }
    if (movimentacoes.length > LIMITE_LINHAS_B3) {
      return apiResponse.validationError(res, `O arquivo tem mais de ${LIMITE_LINHAS_B3} linhas. Exporte um período menor.`);
    }
    const dataValida = /^\d{4}-\d{2}-\d{2}$/;
    const invalida = movimentacoes.findIndex((m) => !m || !dataValida.test(m.data) || !m.ticker || !m.movimentacao);
    if (invalida !== -1) {
      return apiResponse.validationError(res, `Linha ${invalida + 1} do arquivo inválida (data, movimentação ou produto ausente).`);
    }

    const resultado = await getConciliacaoB3Service(idUser, movimentacoes);

    return apiResponse.success(res, 'Conciliação concluída.', resultado);

  } catch (error) {
    console.error('Erro ao conciliar o extrato da B3 na etapa do controller:', error);
    const secureMessage = pgErrorHandler(error, 'Erro ao conciliar o extrato da B3.');
    return apiResponse.error(res, secureMessage);
  }
}
//#endregion

export {
  getConciliacaoB3Controller,
  getAnaliseCarteiraController,
};

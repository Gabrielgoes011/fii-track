import express from 'express';
import verificaToken from '../../middleware/auth/verificaToken.js';
import { rlsMiddleware } from '../../middleware/rlsMiddleware.js';

import {
  getAnaliseCarteiraController,
  getConciliacaoB3Controller,
} from './relatorios.controller.js';

const router = express.Router();

// Relatório "Análise da carteira para IA": posição, preço × teto, faixa de alta/baixa,
// proventos, pesos, operações, segmentos e evolução do patrimônio no período.
// POST — os dados do usuário ficam no token, não na URL.
router.post('/relatorios/analise-carteira', verificaToken, rlsMiddleware, getAnaliseCarteiraController);
// body: { meses } — 3 | 6 | 12 | 24 (padrão 12)

// Conciliação B3 (somente leitura): compara o extrato de movimentação da B3 com o sistema.
// O limite de tamanho do body desta rota é maior (ver app.js): o extrato pode ter anos de histórico.
router.post('/relatorios/conciliacao-b3', verificaToken, rlsMiddleware, getConciliacaoB3Controller);
// body: { movimentacoes: [{ entradaSaida, data: 'YYYY-MM-DD', movimentacao, ticker, quantidade, preco, valor }] }

export default router;

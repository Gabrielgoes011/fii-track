import api from '../../config/api';

export const relatoriosService = {
  // Relatório "Análise da carteira para IA" (dados calculados no backend).
  // meses: 3 | 6 | 12 | 24
  // Retorna: { geradoEm, periodoMeses, mesesPeriodo, vazio, resumo, segmentos[], ativos[], evolucaoPatrimonio[] }
  analiseCarteira: async ({ meses }) => {
    const res = await api.post('/relatorios/analise-carteira', { meses });
    return res.data;
  },

  // Conciliação B3 (somente leitura): compara o extrato de movimentação com o sistema.
  // movimentacoes: linhas normalizadas por utils/b3MovimentacaoUtils.js
  // Retorna: { periodo, totalLinhasArquivo, resumo, rendimentos[], operacoes[], quantidades[], eventos[] }
  conciliacaoB3: async (movimentacoes) => {
    const res = await api.post('/relatorios/conciliacao-b3', { movimentacoes });
    return res.data;
  },
};

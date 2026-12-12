import { useState, useCallback, useMemo } from 'react';
import { toastSuccess, toastError, toastInfo, toastWarn, handleError } from '../../utils/responseUtils';
import { relatoriosService } from '../../services/relatorios/relatoriosService';
import { controleAtivosService } from '../../services/controleAtivos/controleAtivosService';
import { montarRelatorioIA } from '../../utils/relatorioIaUtils';

// Hook do relatório "Análise da carteira para IA".
// Busca os dados no backend e monta o texto Markdown conforme as opções da tela.
export const useRelatorioAnalise = () => {
  const [dados, setDados] = useState(null);
  const [loading, setLoading] = useState(false);
  // Tickers com cotação desatualizada aguardando a resposta do usuário (null = nada a perguntar).
  const [cotacoesPendentes, setCotacoesPendentes] = useState(null);
  const [atualizandoCotacoes, setAtualizandoCotacoes] = useState(false);

  // Opções da tela (só afetam o texto; o período refaz a busca).
  const [meses, setMeses] = useState(12);
  const [modoPrivado, setModoPrivado] = useState(false);
  const [incluirPrompt, setIncluirPrompt] = useState(true);
  const [valorAporte, setValorAporte] = useState('');
  const [observacoes, setObservacoes] = useState('');

  // Busca o relatório no backend para o período escolhido.
  // Se vier com cotações desatualizadas (anteriores ao último fechamento do pregão),
  // guarda a lista: a tela pede para atualizar e só libera o relatório depois disso.
  const carregar = useCallback(async (periodo) => {
    setLoading(true);
    try {
      const resultado = await relatoriosService.analiseCarteira({ meses: periodo });
      setDados(resultado);
      const desatualizadas = resultado?.resumo?.cotacoesDesatualizadas || [];
      setCotacoesPendentes(desatualizadas.length > 0 ? desatualizadas : null);
    } catch (error) {
      handleError(error);
      setDados(null);
    } finally {
      setLoading(false);
    }
  }, []);

  // Usuário escolheu atualizar: chama o mesmo fluxo do botão "Atualizar Cotações"
  // do Controle de Ativos (que também grava o histórico de preços) e gera o relatório de novo.
  const atualizarCotacoes = useCallback(async () => {
    setAtualizandoCotacoes(true);
    try {
      await controleAtivosService.atualizarCotacoes();
      const resultado = await relatoriosService.analiseCarteira({ meses });
      setDados(resultado);
      const ainda = resultado?.resumo?.cotacoesDesatualizadas || [];
      if (ainda.length > 0) {
        toastWarn(`Não foi possível atualizar: ${ainda.join(', ')}. O relatório usa a última cotação salva.`);
      } else {
        toastSuccess('Cotações atualizadas! Relatório gerado com os preços do último pregão.');
      }
      setCotacoesPendentes(null);
    } catch (error) {
      handleError(error, 'Falha ao atualizar as cotações. O relatório usa a última cotação salva.');
    } finally {
      setAtualizandoCotacoes(false);
    }
  }, [meses]);

  // Converte o texto do campo de aporte ("1.500,50") em número.
  const valorAporteNum = useMemo(() => {
    const limpo = String(valorAporte).replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, '');
    const n = Number(limpo);
    return Number.isFinite(n) ? n : 0;
  }, [valorAporte]);

  // Texto final pronto para a IA.
  const texto = useMemo(
    () => (cotacoesPendentes ? '' : montarRelatorioIA(dados, { modoPrivado, incluirPrompt, valorAporte: valorAporteNum, observacoes })),
    [dados, cotacoesPendentes, modoPrivado, incluirPrompt, valorAporteNum, observacoes]
  );

  // Copia o texto para a área de transferência (com fallback para navegadores antigos).
  const copiar = useCallback(async () => {
    if (!texto) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(texto);
      } else {
        const area = document.createElement('textarea');
        area.value = texto;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        document.body.removeChild(area);
      }
      toastSuccess('Relatório copiado! É só colar na IA.');
    } catch {
      toastError('Não foi possível copiar. Selecione o texto e copie manualmente.');
    }
  }, [texto]);

  // Baixa o texto como arquivo .md (útil para anexar na IA).
  const baixar = useCallback(() => {
    if (!texto) return;
    const blob = new Blob([texto], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `carteira-fiis-${new Date().toISOString().slice(0, 10)}.md`;
    link.click();
    URL.revokeObjectURL(url);
  }, [texto]);

  return {
    dados, loading, texto, carregar, copiar, baixar,
    cotacoesPendentes, atualizandoCotacoes, atualizarCotacoes,
    meses, setMeses,
    modoPrivado, setModoPrivado,
    incluirPrompt, setIncluirPrompt,
    valorAporte, setValorAporte,
    observacoes, setObservacoes,
  };
};

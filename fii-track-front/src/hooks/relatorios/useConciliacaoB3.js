import { useState, useCallback } from 'react';
import { toastSuccess, toastError, handleError } from '../../utils/responseUtils';
import { relatoriosService } from '../../services/relatorios/relatoriosService';
import { lerExtratoB3 } from '../../utils/b3MovimentacaoUtils';

// Hook da Conciliação B3: lê o Excel no navegador, envia as linhas normalizadas
// e guarda o resultado. Somente leitura: nada é gravado no sistema.
export const useConciliacaoB3 = () => {
  const [resultado, setResultado] = useState(null);
  const [loading, setLoading] = useState(false);
  const [nomeArquivo, setNomeArquivo] = useState('');

  const conciliar = useCallback(async (file) => {
    if (!file) return;
    setLoading(true);
    setNomeArquivo(file.name);
    try {
      let linhas;
      try {
        ({ linhas } = await lerExtratoB3(file));
      } catch (erroLeitura) {
        toastError(erroLeitura.message || 'Erro ao ler o arquivo. Verifique se é o Excel da B3 (.xlsx).');
        setResultado(null);
        return;
      }

      const dados = await relatoriosService.conciliacaoB3(linhas);
      setResultado(dados);

      const r = dados.resumo;
      const divergencias = r.rendimentos.divergentes + r.operacoes.divergentes + r.quantidades.divergentes;
      if (divergencias === 0) toastSuccess('Conciliação concluída: nenhuma divergência encontrada!');
      else toastSuccess(`Conciliação concluída: ${divergencias} divergência${divergencias > 1 ? 's' : ''} encontrada${divergencias > 1 ? 's' : ''}.`);
    } catch (error) {
      handleError(error);
      setResultado(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const limpar = useCallback(() => {
    setResultado(null);
    setNomeArquivo('');
  }, []);

  return { resultado, loading, nomeArquivo, conciliar, limpar };
};

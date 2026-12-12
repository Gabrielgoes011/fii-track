import { useEffect } from 'react';
import { FiCopy, FiDownload, FiRefreshCw, FiAlertTriangle, FiArrowLeft } from 'react-icons/fi';
import { useNavigate } from 'react-router-dom';
import { AiOutlineInfoCircle } from 'react-icons/ai';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { useRelatorioAnalise } from '../../../hooks/relatorios/useRelatorioAnalise';
import { fmtRs, fmtPerc, fmtPercSinal } from '../../../utils/relatorioIaUtils';
import { Botao, Card, CardMetrica, CabecalhoPagina, Campo, EstadoVazio } from '../../../components/ui';
import SkeletonTable from '../../../components/SkeletonTable/SkeletonTable';

const PERIODOS = [3, 6, 12, 24];

// Estilos compartilhados dos controles que não estão no kit (select, textarea, checkbox).
const estiloRotulo = { display: 'block', fontSize: '12px', color: 'var(--texto-suave)', marginBottom: '6px' };
const estiloEntrada = {
  width: '100%', boxSizing: 'border-box', background: 'var(--surface-2)', color: 'var(--texto)',
  border: '1px solid var(--borda-forte)', borderRadius: 'var(--raio-md, 8px)', padding: '9px 10px', fontSize: '14px',
};

function Checkbox({ checked, onChange, children }) {
  return (
    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: 'var(--texto-2)', cursor: 'pointer' }}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} style={{ accentColor: 'var(--accent)' }} />
      {children}
    </label>
  );
}

// Relatório 'Análise da carteira para IA' (aberto a partir da central em /relatorios).
export default function PaginaAnaliseCarteiraIA() {
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const {
    dados, loading, texto, carregar, copiar, baixar,
    cotacoesPendentes, atualizandoCotacoes, atualizarCotacoes,
    meses, setMeses, modoPrivado, setModoPrivado, incluirPrompt, setIncluirPrompt,
    valorAporte, setValorAporte, observacoes, setObservacoes,
  } = useRelatorioAnalise();

  // Recarrega sempre que o período muda.
  useEffect(() => {
    carregar(meses);
  }, [carregar, meses]);

  const r = dados?.resumo;

  return (
    <div style={{ minHeight: 'var(--altura-util, 100vh)', backgroundColor: 'var(--bg-pagina)', color: 'var(--texto)' }}>
      <main style={{ padding: isMobile ? '0.5rem 0.75rem' : '1rem 0.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>

        <Botao variante="fantasma" tamanho="sm" icone={<FiArrowLeft size={14} />} onClick={() => navigate('/relatorios')} style={{ alignSelf: 'flex-start' }}>
          Relatórios
        </Botao>

        <CabecalhoPagina
          titulo="Análise da carteira para IA"
          subtitulo="Seus dados prontos para copiar e colar no ChatGPT, Claude ou Gemini"
          acao={<Botao icone={<FiCopy size={15} />} onClick={copiar} disabled={!texto || loading}>Copiar para IA</Botao>}
        />

        {/* ── Opções ── */}
        <Card titulo="Opções do relatório">
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '160px 220px 1fr', gap: '12px', alignItems: 'start' }}>
            <div>
              <label style={estiloRotulo} htmlFor="rel-periodo">Período</label>
              <select id="rel-periodo" value={meses} onChange={(e) => setMeses(Number(e.target.value))} style={estiloEntrada}>
                {PERIODOS.map((p) => <option key={p} value={p}>Últimos {p} meses</option>)}
              </select>
            </div>
            <Campo
              rotulo="Valor para aportar (R$)"
              inputMode="decimal"
              placeholder="Ex.: 1.500,00"
              value={valorAporte}
              onChange={(e) => setValorAporte(e.target.value)}
            />
            <div>
              <label style={estiloRotulo} htmlFor="rel-obs">Objetivo / observações (vai para a IA)</label>
              <textarea
                id="rel-obs" rows={2} value={observacoes} onChange={(e) => setObservacoes(e.target.value)}
                placeholder="Ex.: foco em renda mensal, prazo de 10 anos, evitar fundos de papel high yield..."
                style={{ ...estiloEntrada, resize: 'vertical', fontFamily: 'inherit' }}
              />
            </div>
          </div>
          <div style={{ display: 'flex', gap: '18px', flexWrap: 'wrap', marginTop: '12px' }}>
            <Checkbox checked={incluirPrompt} onChange={setIncluirPrompt}>Incluir instruções de análise para a IA</Checkbox>
            <Checkbox checked={modoPrivado} onChange={setModoPrivado}>Ocultar valores em R$ e quantidades (só % e preços)</Checkbox>
          </div>
        </Card>

        {/* ── Pergunta: cotações desatualizadas ── */}
        {cotacoesPendentes && !loading && (
          <div role="alert" style={{ display: 'flex', gap: '12px', alignItems: isMobile ? 'stretch' : 'center', flexDirection: isMobile ? 'column' : 'row', background: 'var(--surface)', border: '1px solid var(--borda)', borderLeft: '3px solid var(--aviso)', borderRadius: '10px', padding: '12px 14px' }}>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', flex: 1, fontSize: '13px', color: 'var(--texto-2)', lineHeight: 1.5 }}>
              <FiAlertTriangle size={16} color="var(--aviso)" style={{ marginTop: '2px', flexShrink: 0 }} />
              <span>
                <strong style={{ color: 'var(--texto)' }}>Cotações desatualizadas</strong> em {cotacoesPendentes.length} ativo{cotacoesPendentes.length > 1 ? 's' : ''} ({cotacoesPendentes.join(', ')}).
                {' '}O relatório só é gerado com os preços do último pregão. Deseja atualizar agora?
              </span>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
              <Botao tamanho="sm" icone={<FiRefreshCw size={14} />} onClick={atualizarCotacoes} disabled={atualizandoCotacoes}>
                {atualizandoCotacoes ? 'Atualizando...' : 'Atualizar cotações'}
              </Botao>
            </div>
          </div>
        )}

        {loading ? (
          <SkeletonTable />
        ) : cotacoesPendentes ? null : !dados || dados.vazio ? (
          <EstadoVazio>Nenhum ativo na carteira. Adicione ativos em <strong>Controle de Ativos</strong> para gerar o relatório.</EstadoVazio>
        ) : (
          <>
            {/* ── Resumo rápido ── */}
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(4, 1fr)', gap: '10px' }}>
              <CardMetrica rotulo="Ativos" valor={`${r.qtdComPosicao}/${r.qtdAtivos}`} tom="texto" />
              <CardMetrica rotulo="Valor de mercado" valor={fmtRs(r.valorMercadoTotal)} privado />
              <CardMetrica rotulo="Resultado s/ custo" valor={fmtPercSinal(r.resultadoPerc, 2)} tom={r.resultadoPerc < 0 ? 'perigo' : 'accent'} />
              <CardMetrica rotulo={`DY ${meses}m s/ custo`} valor={fmtPerc(r.dyPeriodoSobreCusto, 2)} />
            </div>

            {/* ── Avisos de dados ausentes ── */}
            {(r.ativosSemCotacao.length > 0 || r.ativosSemPrecoTeto.length > 0 || r.ativosSemHistoricoPreco.length > 0) && (
              <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', background: 'var(--surface)', border: '1px solid var(--borda)', borderLeft: '3px solid var(--aviso)', borderRadius: '10px', padding: '10px 12px' }}>
                <AiOutlineInfoCircle size={15} color="var(--aviso)" style={{ marginTop: '2px', flexShrink: 0 }} />
                <div style={{ fontSize: '12px', color: 'var(--texto-2)', lineHeight: 1.6 }}>
                  Para uma análise melhor, complete em <strong>Controle de Ativos</strong>:
                  {r.ativosSemCotacao.length > 0 && <div>• Sem cotação: {r.ativosSemCotacao.join(', ')} (clique em "Atualizar Cotações")</div>}
                  {r.ativosSemPrecoTeto.length > 0 && <div>• Sem preço teto: {r.ativosSemPrecoTeto.join(', ')}</div>}
                  {r.ativosSemHistoricoPreco.length > 0 && <div>• Sem histórico de preço no período: {r.ativosSemHistoricoPreco.join(', ')}</div>}
                </div>
              </div>
            )}

            {/* ── Prévia do texto ── */}
            <Card
              titulo="Prévia do texto"
              subtitulo={`${texto.length.toLocaleString('pt-BR')} caracteres`}
              acao={(
                <>
                  <Botao variante="fantasma" tamanho="sm" icone={<FiRefreshCw size={14} />} onClick={() => carregar(meses)}>Atualizar</Botao>
                  <Botao variante="secundario" tamanho="sm" icone={<FiDownload size={14} />} onClick={baixar}>Baixar .md</Botao>
                  <Botao tamanho="sm" icone={<FiCopy size={14} />} onClick={copiar}>Copiar</Botao>
                </>
              )}
            >
              <pre className={modoPrivado ? '' : 'vp'} style={{
                margin: 0, maxHeight: '55vh', overflow: 'auto', whiteSpace: 'pre', fontSize: '12px', lineHeight: 1.5,
                color: 'var(--texto-2)', background: 'var(--bg-pagina)', border: '1px solid var(--borda)', borderRadius: '8px', padding: '12px',
                fontFamily: 'ui-monospace, SFMono-Regular, Consolas, monospace',
              }}>
                {texto}
              </pre>
            </Card>

            <p style={{ margin: 0, fontSize: '11px', color: 'var(--texto-mudo)', lineHeight: 1.5 }}>
              A faixa de alta/baixa usa as cotações registradas no app (cada vez que você atualiza as cotações).
              Quanto mais vezes atualizar, mais completo fica o histórico. A análise da IA é apoio à decisão, não recomendação de investimento.
            </p>
          </>
        )}
      </main>
    </div>
  );
}

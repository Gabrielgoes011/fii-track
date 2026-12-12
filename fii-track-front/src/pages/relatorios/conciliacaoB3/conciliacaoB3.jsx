import { useRef, useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiArrowLeft, FiUpload, FiCheckCircle, FiAlertTriangle, FiInfo, FiDownload } from 'react-icons/fi';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { useConciliacaoB3 } from '../../../hooks/relatorios/useConciliacaoB3';
import { fmtRs, fmtNum, fmtData } from '../../../utils/relatorioIaUtils';
import { Botao, Card, CardMetrica, CabecalhoPagina, Selo, EstadoVazio } from '../../../components/ui';
import SkeletonTable from '../../../components/SkeletonTable/SkeletonTable';
import { STATUS_CONCILIACAO, textoStatus, unificarDivergencias, exportarConciliacaoExcel } from '../../../utils/conciliacaoB3Utils';
import { toastError } from '../../../utils/responseUtils';

const SeloStatus = ({ status }) => {
  const st = STATUS_CONCILIACAO[status] || { txt: status, tom: 'neutro' };
  return <Selo tom={st.tom}>{st.txt}</Selo>;
};

const fmtMes = (ym) => { const [a, m] = ym.split('-'); return `${m}/${a}`; };
const fmtQtd = (v) => (v === null || v === undefined ? '—' : fmtNum(v, Number.isInteger(v) ? 0 : 2));
const fmtDif = (v) => (v === null || v === undefined || v === 0 ? '—' : (v > 0 ? '+' : '') + fmtRs(v));

// ─── Tabela simples com rolagem horizontal ────────────────────────────────────
const estTh = { textAlign: 'left', padding: '8px 10px', fontSize: '11px', color: 'var(--texto-mudo)', textTransform: 'uppercase', letterSpacing: '0.4px', borderBottom: '1px solid var(--borda)', whiteSpace: 'nowrap', background: 'var(--surface-2)', position: 'sticky', top: 0 };
const estTd = { padding: '8px 10px', fontSize: '13px', color: 'var(--texto-2)', borderBottom: '1px solid var(--borda)', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' };

function Tabela({ colunas, linhas, vazio }) {
  if (linhas.length === 0) return <EstadoVazio>{vazio}</EstadoVazio>;
  return (
    <div style={{ overflow: 'auto', maxHeight: '60vh' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead><tr>{colunas.map((c) => <th key={c.titulo} style={{ ...estTh, textAlign: c.direita ? 'right' : 'left' }}>{c.titulo}</th>)}</tr></thead>
        <tbody>
          {linhas.map((l, i) => (
            <tr key={i}>
              {colunas.map((c) => <td key={c.titulo} style={{ ...estTd, textAlign: c.direita ? 'right' : 'left', ...(c.quebra && { whiteSpace: 'normal', minWidth: '220px' }) }}>{c.render(l)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─── Colunas de cada aba ──────────────────────────────────────────────────────
const COLS_TUDO = [
  { titulo: 'Status', render: (l) => <SeloStatus status={l.status} /> },
  { titulo: 'Conferência', render: (l) => l.conferencia },
  { titulo: 'Fundo', render: (l) => <strong>{l.ticker}</strong> },
  { titulo: 'Data', render: (l) => l.dataTxt },
  { titulo: 'B3', direita: true, render: (l) => l.b3 },
  { titulo: 'Sistema', direita: true, render: (l) => l.sistema },
  { titulo: 'Detalhe', quebra: true, render: (l) => l.detalhe },
];
const COLS_RENDIMENTOS = [
  { titulo: 'Status', render: (l) => <SeloStatus status={l.status} /> },
  { titulo: 'Fundo', render: (l) => <strong>{l.ticker}</strong> },
  { titulo: 'Mês', render: (l) => fmtMes(l.mes) },
  { titulo: 'B3', direita: true, render: (l) => (l.valorB3 ? fmtRs(l.valorB3) : '—') },
  { titulo: 'Sistema', direita: true, render: (l) => (l.valorSistema ? fmtRs(l.valorSistema) : '—') },
  { titulo: 'Diferença', direita: true, render: (l) => fmtDif(l.diferenca) },
  { titulo: 'Datas B3 / Sistema', render: (l) => `${l.datasB3.map(fmtData).join(', ') || '—'} / ${l.datasSistema.map(fmtData).join(', ') || '—'}` },
];
const COLS_OPERACOES = [
  { titulo: 'Status', render: (l) => <SeloStatus status={l.status} /> },
  { titulo: 'Fundo', render: (l) => <strong>{l.ticker}</strong> },
  { titulo: 'Tipo', render: (l) => l.tipo },
  { titulo: 'Liquidação B3', render: (l) => fmtData(l.dataB3) },
  { titulo: 'Pregão sistema', render: (l) => fmtData(l.dataSistema) },
  { titulo: 'Qtde B3', direita: true, render: (l) => fmtQtd(l.quantidadeB3) },
  { titulo: 'Qtde sistema', direita: true, render: (l) => fmtQtd(l.quantidadeSistema) },
  { titulo: 'Preço B3', direita: true, render: (l) => (l.precoB3 !== null ? fmtRs(l.precoB3) : '—') },
  { titulo: 'Preço sistema', direita: true, render: (l) => (l.precoSistema !== null ? fmtRs(l.precoSistema) : '—') },
  { titulo: 'Observação', quebra: true, render: (l) => l.observacao || '' },
];
const COLS_QUANTIDADES = [
  { titulo: 'Status', render: (l) => <SeloStatus status={l.status} /> },
  { titulo: 'Fundo', render: (l) => <strong>{l.ticker}</strong> },
  { titulo: 'Pagamento', render: (l) => fmtData(l.dataPagamento) },
  { titulo: 'Cotas na B3', direita: true, render: (l) => fmtQtd(l.quantidadeB3) },
  { titulo: 'Cotas no sistema', direita: true, render: (l) => fmtQtd(l.quantidadeSistema) },
  { titulo: 'Diferença', direita: true, render: (l) => (l.quantidadeSistema === null ? '—' : fmtQtd(l.quantidadeSistema - l.quantidadeB3)) },
];
const COLS_EVENTOS = [
  { titulo: 'Data', render: (l) => fmtData(l.data) },
  { titulo: 'Movimentação', render: (l) => (l.importante ? <><Selo tom="aviso">Atenção</Selo> {l.movimentacao}</> : l.movimentacao) },
  { titulo: 'Produto', render: (l) => <strong>{l.ticker}</strong> },
  { titulo: 'Fundo', render: (l) => l.tickerFundo },
  { titulo: 'E/S', render: (l) => (l.entradaSaida === 'debito' ? 'Débito' : 'Crédito') },
  { titulo: 'Qtde', direita: true, render: (l) => fmtQtd(l.quantidade) },
  { titulo: 'Valor', direita: true, render: (l) => (l.valor ? fmtRs(l.valor) : '—') },
];

const EXPLICACAO = {
  tudo: 'Todas as divergências juntas, da mais recente para a mais antiga. Use os filtros para resolver uma de cada vez.',
  rendimentos: 'Rendimentos da B3 × lançados no sistema, somados por fundo e mês (tolerância de R$ 0,01).',
  operacoes: 'Compras/vendas liquidadas na B3 × operações do sistema. A B3 usa a data de liquidação (D+2); o sistema, a do pregão, por isso as datas podem diferir em alguns dias.',
  quantidades: 'Na linha de Rendimento, a B3 informa quantas cotas você tinha na data-com. Se o sistema mostra outro número, falta (ou sobra) alguma compra/venda/subscrição.',
  eventos: 'Movimentações que o sistema não controla: subscrições, cessões, amortizações, desdobros, bonificações etc. Amortização devolve capital e reduz o preço médio.',
};

// ─── Página ───────────────────────────────────────────────────────────────────
export default function PaginaConciliacaoB3() {
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const { resultado, loading, nomeArquivo, conciliar } = useConciliacaoB3();
  const [aba, setAba] = useState('tudo');
  const [soDivergencias, setSoDivergencias] = useState(true);
  const [filtroStatus, setFiltroStatus] = useState('');
  const [filtroFundo, setFiltroFundo] = useState('');
  const [exportando, setExportando] = useState(false);

  // Novo arquivo: volta para a aba "Tudo" e limpa os filtros.
  useEffect(() => { setAba('tudo'); setFiltroStatus(''); setFiltroFundo(''); }, [resultado]);

  const exportar = async () => {
    setExportando(true);
    try {
      await exportarConciliacaoExcel(resultado, nomeArquivo);
    } catch (err) {
      console.error('Erro ao exportar a conciliação:', err);
      toastError('Não foi possível gerar o Excel.');
    } finally {
      setExportando(false);
    }
  };

  const selecionarArquivo = (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // permite escolher o mesmo arquivo de novo
    conciliar(file);
  };

  const r = resultado?.resumo;
  const tudo = useMemo(() => unificarDivergencias(resultado), [resultado]);
  const abas = r ? [
    { id: 'tudo', titulo: 'Tudo', div: tudo.filter((l) => l.status !== 'ok').length, total: tudo.length },
    { id: 'rendimentos', titulo: 'Rendimentos', div: r.rendimentos.divergentes, total: r.rendimentos.total },
    { id: 'operacoes', titulo: 'Compras/Vendas', div: r.operacoes.divergentes, total: r.operacoes.total },
    { id: 'quantidades', titulo: 'Qtde de cotas', div: r.quantidades.divergentes, total: r.quantidades.total },
    { id: 'eventos', titulo: 'Eventos', div: null, total: r.eventos.total },
  ] : [];

  // Lista da aba atual (sem filtros) → base para as opções dos filtros.
  const listaAba = resultado ? { tudo, rendimentos: resultado.rendimentos, operacoes: resultado.operacoes, quantidades: resultado.quantidades, eventos: resultado.eventos }[aba] : [];
  const comStatus = aba !== 'eventos';
  const baseFiltros = comStatus && soDivergencias ? listaAba.filter((l) => l.status !== 'ok') : listaAba;
  const opcoesStatus = comStatus ? [...new Set(baseFiltros.map((l) => l.status))] : [];
  const opcoesFundo = [...new Set(baseFiltros.map((l) => l.ticker))].sort();

  // Aplica: só divergências → tipo de divergência → fundo.
  const linhasFiltradas = baseFiltros
    .filter((l) => !filtroStatus || !comStatus || l.status === filtroStatus)
    .filter((l) => !filtroFundo || l.ticker === filtroFundo);

  const colunasAba = { tudo: COLS_TUDO, rendimentos: COLS_RENDIMENTOS, operacoes: COLS_OPERACOES, quantidades: COLS_QUANTIDADES, eventos: COLS_EVENTOS }[aba];
  const filtroAtivo = filtroStatus || filtroFundo;
  const conteudoAba = resultado && (
    <Tabela
      colunas={colunasAba}
      linhas={linhasFiltradas}
      vazio={filtroAtivo ? 'Nada encontrado com esses filtros.' : aba === 'eventos' ? 'Nenhum evento no período.' : 'Nenhuma divergência aqui. 🎉'}
    />
  );

  const trocarAba = (id) => { setAba(id); setFiltroStatus(''); setFiltroFundo(''); };
  const estSelect = { background: 'var(--surface-2)', color: 'var(--texto)', border: '1px solid var(--borda-forte)', borderRadius: '8px', padding: '6px 8px', fontSize: '12.5px', fontFamily: 'inherit', minWidth: 0 };

  const totalDiv = r ? r.rendimentos.divergentes + r.operacoes.divergentes + r.quantidades.divergentes : 0;

  return (
    <div style={{ minHeight: 'var(--altura-util, 100vh)', backgroundColor: 'var(--bg-pagina)', color: 'var(--texto)' }}>
      <main style={{ padding: isMobile ? '0.5rem 0.75rem' : '1rem 0.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>

        <Botao variante="fantasma" tamanho="sm" icone={<FiArrowLeft size={14} />} onClick={() => navigate('/relatorios')} style={{ alignSelf: 'flex-start' }}>
          Relatórios
        </Botao>

        <CabecalhoPagina
          titulo="Conciliação B3"
          subtitulo="Confere o extrato de movimentação da B3 com o que está lançado no sistema (somente leitura)"
          acao={(
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {resultado && !loading && (
                <Botao variante="secundario" icone={<FiDownload size={15} />} onClick={exportar} disabled={exportando}>
                  {exportando ? 'Gerando...' : 'Exportar Excel'}
                </Botao>
              )}
              <Botao icone={<FiUpload size={15} />} onClick={() => inputRef.current?.click()} disabled={loading}>
                {resultado ? 'Outro arquivo' : 'Enviar extrato B3'}
              </Botao>
            </div>
          )}
        />
        <input ref={inputRef} type="file" accept=".xlsx,.xls" onChange={selecionarArquivo} style={{ display: 'none' }} />

        {loading ? (
          <SkeletonTable />
        ) : !resultado ? (
          <Card>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px', color: 'var(--texto-2)', lineHeight: 1.6 }}>
              <p style={{ margin: 0 }}><strong style={{ color: 'var(--texto)' }}>Como gerar o arquivo:</strong> Área do Investidor B3 → Extratos → Movimentação → escolha o período → Baixar Excel.</p>
              <p style={{ margin: 0 }}>O arquivo é lido no seu navegador e <strong>nada é gravado ou alterado</strong> no sistema. Arquivos com vários anos de histórico funcionam normalmente.</p>
              <div><Botao icone={<FiUpload size={15} />} onClick={() => inputRef.current?.click()}>Escolher arquivo .xlsx</Botao></div>
            </div>
          </Card>
        ) : (
          <>
            {/* ── Resumo ── */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: 'var(--texto-2)', flexWrap: 'wrap' }}>
              {totalDiv === 0 ? <FiCheckCircle color="var(--sucesso)" /> : <FiAlertTriangle color="var(--aviso)" />}
              <span>
                <strong style={{ color: 'var(--texto)' }}>{nomeArquivo}</strong> · {fmtData(resultado.periodo.de)} a {fmtData(resultado.periodo.ate)} · {resultado.totalLinhasArquivo.toLocaleString('pt-BR')} linhas
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(4, 1fr)', gap: '10px' }}>
              <CardMetrica rotulo="Rendimentos divergentes" valor={`${r.rendimentos.divergentes}/${r.rendimentos.total}`} tom={r.rendimentos.divergentes ? 'aviso' : 'accent'} />
              <CardMetrica rotulo="Operações divergentes" valor={`${r.operacoes.divergentes}/${r.operacoes.total}`} tom={r.operacoes.divergentes ? 'aviso' : 'accent'} />
              <CardMetrica rotulo="Qtde de cotas divergente" valor={`${r.quantidades.divergentes}/${r.quantidades.total}`} tom={r.quantidades.divergentes ? 'perigo' : 'accent'} />
              <CardMetrica rotulo="Eventos (amortizações)" valor={`${r.eventos.total} (${r.eventos.importantes})`} tom="texto" />
            </div>

            {r.ativosNaoCadastrados.length > 0 && (
              <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', background: 'var(--surface)', border: '1px solid var(--borda)', borderLeft: '3px solid var(--perigo)', borderRadius: '10px', padding: '10px 12px', fontSize: '13px', color: 'var(--texto-2)' }}>
                <FiAlertTriangle color="var(--perigo)" style={{ marginTop: '3px', flexShrink: 0 }} />
                <span>Fundos na B3 que não existem no sistema: <strong style={{ color: 'var(--texto)' }}>{r.ativosNaoCadastrados.join(', ')}</strong></span>
              </div>
            )}

            {/* ── Abas ── */}
            <Card
              semPadding
              titulo={(
                <span role="tablist" style={{ display: 'inline-flex', gap: '4px', flexWrap: 'wrap' }}>
                  {abas.map((a) => (
                    <button
                      key={a.id} role="tab" aria-selected={aba === a.id} type="button" onClick={() => trocarAba(a.id)}
                      style={{
                        background: aba === a.id ? 'var(--surface-2)' : 'transparent', color: aba === a.id ? 'var(--texto)' : 'var(--texto-suave)',
                        border: '1px solid', borderColor: aba === a.id ? 'var(--borda-forte)' : 'transparent', borderRadius: '8px',
                        padding: '6px 10px', fontSize: '13px', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
                      }}
                    >
                      {a.titulo}{' '}
                      <span style={{ color: a.div ? 'var(--aviso)' : 'var(--texto-mudo)', fontWeight: 700 }}>
                        {a.div === null ? a.total : a.div}
                      </span>
                    </button>
                  ))}
                </span>
              )}
            >
              <div style={{ display: 'flex', gap: '6px', alignItems: 'flex-start', padding: '10px 14px', fontSize: '12px', color: 'var(--texto-mudo)', lineHeight: 1.5 }}>
                <FiInfo size={13} style={{ marginTop: '2px', flexShrink: 0 }} />
                <span>{EXPLICACAO[aba]}</span>
              </div>

              {/* ── Filtros ── */}
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', padding: '0 14px 12px' }}>
                {comStatus && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', color: 'var(--texto-2)', cursor: 'pointer' }}>
                    <input type="checkbox" checked={soDivergencias} onChange={(e) => { setSoDivergencias(e.target.checked); setFiltroStatus(''); }} style={{ accentColor: 'var(--accent)' }} />
                    Só divergências
                  </label>
                )}
                {comStatus && (
                  <select aria-label="Filtrar por tipo de divergência" value={filtroStatus} onChange={(e) => setFiltroStatus(e.target.value)} style={estSelect}>
                    <option value="">Todos os tipos</option>
                    {opcoesStatus.map((st) => (
                      <option key={st} value={st}>{textoStatus(st)} ({baseFiltros.filter((l) => l.status === st).length})</option>
                    ))}
                  </select>
                )}
                <select aria-label="Filtrar por fundo" value={filtroFundo} onChange={(e) => setFiltroFundo(e.target.value)} style={estSelect}>
                  <option value="">Todos os fundos</option>
                  {opcoesFundo.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
                {filtroAtivo && (
                  <Botao variante="fantasma" tamanho="sm" onClick={() => { setFiltroStatus(''); setFiltroFundo(''); }}>Limpar filtros</Botao>
                )}
                <span style={{ marginLeft: 'auto', fontSize: '12px', color: 'var(--texto-mudo)' }}>
                  {linhasFiltradas.length} {linhasFiltradas.length === 1 ? 'registro' : 'registros'}
                </span>
              </div>
              {conteudoAba}
            </Card>
          </>
        )}
      </main>
    </div>
  );
}

import { useNavigate } from 'react-router-dom';
import { FiCpu, FiCheckSquare, FiFileText, FiDollarSign, FiTrendingUp, FiList, FiChevronRight } from 'react-icons/fi';
import { useIsMobile } from '../../hooks/useIsMobile';
import { CabecalhoPagina, Selo } from '../../components/ui';

// ─── Catálogo de relatórios ───────────────────────────────────────────────────
// Para criar um relatório novo: adicione um item aqui, crie a página em
// pages/relatorios/<nome>/ e registre a rota em App.jsx. `rota: null` = em breve.
const RELATORIOS = [
  {
    id: 'analise-carteira-ia',
    titulo: 'Análise da carteira para IA',
    descricao: 'Posição, preço × teto, altas e baixas, proventos e pesos, em um texto pronto para colar na IA e decidir onde aportar.',
    icone: FiCpu,
    cor: '#10b981',
    categoria: 'Análise',
    rota: '/relatorios/analise-carteira-ia',
  },
  {
    id: 'conciliacao-b3',
    titulo: 'Conciliação B3',
    descricao: 'Envie o extrato de movimentação da B3 e veja o que diverge do sistema: rendimentos, compras/vendas, quantidade de cotas e eventos.',
    icone: FiCheckSquare,
    cor: '#f97316',
    categoria: 'Conferência',
    rota: '/relatorios/conciliacao-b3',
  },
  {
    id: 'imposto-renda',
    titulo: 'Imposto de Renda',
    descricao: 'Posição em 31/12 com custo de aquisição e rendimentos isentos por fundo (CNPJ), no formato da declaração.',
    icone: FiFileText,
    cor: '#60a5fa',
    categoria: 'Fiscal',
    rota: null,
  },
  {
    id: 'proventos',
    titulo: 'Extrato de proventos',
    descricao: 'Rendimentos por fundo e por mês, com evolução da renda passiva e regularidade dos pagamentos.',
    icone: FiDollarSign,
    cor: '#fbbf24',
    categoria: 'Renda',
    rota: null,
  },
  {
    id: 'rentabilidade',
    titulo: 'Rentabilidade da carteira',
    descricao: 'Evolução do patrimônio e retorno total (valorização + proventos) por período.',
    icone: FiTrendingUp,
    cor: '#a78bfa',
    categoria: 'Desempenho',
    rota: null,
  },
  {
    id: 'operacoes',
    titulo: 'Extrato de operações',
    descricao: 'Todas as compras e vendas do período, com preço médio resultante por fundo.',
    icone: FiList,
    cor: '#22d3ee',
    categoria: 'Movimentação',
    rota: null,
  },
];

// ─── Card de um relatório ─────────────────────────────────────────────────────
function CardRelatorio({ relatorio, onAbrir, compacto }) {
  const { titulo, descricao, icone: Icone, cor, categoria, rota } = relatorio;
  const disponivel = Boolean(rota);

  return (
    <button
      type="button"
      onClick={disponivel ? onAbrir : undefined}
      disabled={!disponivel}
      aria-label={disponivel ? `Abrir relatório ${titulo}` : `${titulo} (em breve)`}
      style={{
        display: 'flex', flexDirection: 'column', gap: compacto ? '8px' : '10px', textAlign: 'left', width: '100%', minWidth: 0,
        background: 'var(--surface)', border: '1px solid var(--borda)', borderRadius: '12px', padding: compacto ? '12px' : '16px',
        color: 'var(--texto)', cursor: disponivel ? 'pointer' : 'default', opacity: disponivel ? 1 : 0.6,
        transition: 'border-color 0.15s, transform 0.15s', fontFamily: 'inherit',
      }}
      onMouseEnter={(e) => { if (disponivel) { e.currentTarget.style.borderColor = cor; e.currentTarget.style.transform = 'translateY(-2px)'; } }}
      onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--borda)'; e.currentTarget.style.transform = 'none'; }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', width: '100%' }}>
        <div style={{ width: compacto ? '32px' : '40px', height: compacto ? '32px' : '40px', borderRadius: '10px', flexShrink: 0, background: `${cor}1a`, border: `1px solid ${cor}40`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icone size={compacto ? 16 : 19} color={cor} />
        </div>
        {disponivel
          ? !compacto && <span style={{ fontSize: '11px', color: 'var(--texto-mudo)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{categoria}</span>
          : <Selo>Em breve</Selo>}
      </div>
      <div>
        <p style={{ margin: 0, fontSize: compacto ? '13.5px' : '15px', fontWeight: 700, lineHeight: 1.3 }}>{titulo}</p>
        <p style={{
          margin: '4px 0 0', fontSize: compacto ? '11.5px' : '12.5px', color: 'var(--texto-suave)', lineHeight: 1.45,
          // No celular corta em 3 linhas para os cards ficarem com altura parecida.
          ...(compacto && { display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }),
        }}>{descricao}</p>
      </div>
      {disponivel && (
        <span style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', gap: '4px', fontSize: compacto ? '12px' : '12.5px', fontWeight: 600, color: cor }}>
          {compacto ? 'Abrir' : 'Abrir relatório'} <FiChevronRight size={14} />
        </span>
      )}
    </button>
  );
}

// ─── Página: central de relatórios ────────────────────────────────────────────
export default function PaginaRelatorios() {
  const isMobile = useIsMobile();
  const navigate = useNavigate();

  return (
    <div style={{ minHeight: 'var(--altura-util, 100vh)', backgroundColor: 'var(--bg-pagina)', color: 'var(--texto)' }}>
      <main style={{ padding: isMobile ? '0.5rem 0.75rem' : '1rem 0.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <CabecalhoPagina titulo="Relatórios" subtitulo="Escolha um relatório da sua carteira" />

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, minmax(0, 1fr))' : 'repeat(auto-fill, minmax(280px, 1fr))', gap: isMobile ? '8px' : '12px' }}>
          {RELATORIOS.map((relatorio) => (
            <CardRelatorio key={relatorio.id} relatorio={relatorio} compacto={isMobile} onAbrir={() => navigate(relatorio.rota)} />
          ))}
        </div>
      </main>
    </div>
  );
}

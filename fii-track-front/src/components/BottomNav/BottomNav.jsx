import { useLocation, useNavigate } from 'react-router-dom';
import { FaHome, FaWallet, FaChartLine, FaExchangeAlt } from 'react-icons/fa';
import './BottomNav.css';

// Telas fixas da barra inferior no mobile (padrão app da B3/HUB3).
// As demais telas (Diversificação, Precificação, Relatórios, Cadastros,
// Administração, Perfil...) ficam no drawer, aberto pelo avatar no TopBar.
const itens = [
  { path: '/', label: 'Início', icon: FaHome },
  { path: '/controle-ativos', label: 'Ativos', icon: FaWallet },
  { path: '/rendimentos', label: 'Rendimentos', icon: FaChartLine },
  { path: '/operacoes', label: 'Operações', icon: FaExchangeAlt },
];

// Cápsula flutuante que encolhe ao rolar para baixo e volta ao rolar para cima (ver BottomNav.css).
//  compacta: vem do hook useBarraCompacta (Layout)
//  aoTocar : chamado em qualquer toque na barra (o Layout usa para voltar ao tamanho normal)
function BottomNav({ compacta = false, aoTocar }) {
  const location = useLocation();
  const navigate = useNavigate();
  const currentPath = location.pathname;

  return (
    <nav
      aria-label="Navegação principal"
      className={`bottomnav${compacta ? ' bottomnav--compacta' : ''}`}
      onClick={aoTocar}
    >
      {itens.map((item) => {
        const Icon = item.icon;
        const isActive = currentPath === item.path;

        return (
          <button
            key={item.path}
            type="button"
            aria-label={item.label}
            aria-current={isActive ? 'page' : undefined}
            onClick={() => navigate(item.path)}
            className={`bottomnav__item${isActive ? ' bottomnav__item--ativo' : ''}`}
          >
            <Icon size={19} />
            <span className="bottomnav__rotulo" style={{ fontWeight: isActive ? 700 : 500 }}>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

export default BottomNav;

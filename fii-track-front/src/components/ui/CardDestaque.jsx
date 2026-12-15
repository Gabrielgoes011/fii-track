import { useEffect, useRef } from 'react';
import './ui.css';

/**
 * CardDestaque — envolve um card e faz um anel verde aparecer e sumir quando o `valor` muda por AÇÃO do usuário
 * (ex.: clicar em "Atualizar Cotações" e ver o saldo mudar). Sem isso o número troca em silêncio.
 *
 * Props:
 *  valor    o valor mostrado no card (texto ou número). null/undefined = ainda carregando (não conta como mudança).
 *  chave    identifica o conjunto de dados mostrado (ex.: id da carteira). Se a chave muda, são OUTROS dados: não pisca.
 *  raio     arredondamento do card, para o anel acompanhar a borda (padrão: var(--raio-md))
 *  style    estilo extra do envoltório (ex.: flex)
 */
export default function CardDestaque({ valor, chave, raio = 'var(--raio-md)', style, children }) {
  const caixa = useRef(null);
  const anterior = useRef({ valor, chave });

  useEffect(() => {
    const antes = anterior.current;
    anterior.current = { valor, chave };

    // primeira exibição, ainda carregando, outro conjunto de dados ou mesmo valor: nada a destacar
    if (antes.valor == null || valor == null) return;
    if (antes.chave !== chave || antes.valor === valor) return;

    const elemento = caixa.current;
    if (!elemento) return;

    // reinicia a animação mesmo se o valor mudar de novo antes dela acabar
    elemento.classList.remove('card-destaque');
    void elemento.offsetWidth; // força o navegador a "esquecer" a animação anterior
    elemento.classList.add('card-destaque');
  }, [valor, chave]);

  // Tira a classe no fim para o card poder piscar de novo na próxima mudança.
  // Só vale o fim DESTA animação: animações de elementos dentro do card (ex.: esqueleto) também
  // disparam este evento, porque ele sobe até aqui, e não podem encerrar o destaque antes da hora.
  const aoTerminar = (evento) => {
    if (evento.animationName === 'card-destaque') evento.currentTarget.classList.remove('card-destaque');
  };

  return (
    <div ref={caixa} onAnimationEnd={aoTerminar} style={{ borderRadius: raio, ...style }}>
      {children}
    </div>
  );
}

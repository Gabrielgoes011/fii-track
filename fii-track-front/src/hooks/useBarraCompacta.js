// Diz se a barra inferior do celular deve ficar COMPACTA, olhando a direção da rolagem de um elemento:
// rolou para baixo = compacta (libera espaço para ler), rolou para cima = volta ao tamanho normal.
//
// Cuidados para a barra não ficar "nervosa":
//  - só troca depois de LIMITE_MOVIMENTO px na mesma direção (tremida do dedo não conta);
//  - perto do topo ela sempre fica normal;
//  - página curta (quase sem rolagem) nunca encolhe;
//  - o "elástico" do iPhone (rolar além do topo ou do fim) não conta como rolagem do usuário.
// Só guarda um boolean e só atualiza quando ele muda: rolar não redesenha a tela a cada pixel.
// (Mesmo hook do MoneySpace: mantenha os dois iguais.)
import { useEffect, useState } from 'react';

const LIMITE_MOVIMENTO = 10;  // px rolados na mesma direção antes de trocar de estado
const ZONA_DO_TOPO = 40;      // até aqui a barra fica sempre normal
const ROLAGEM_MINIMA = 80;    // página com menos rolagem que isso não encolhe a barra

// refRolagem: ref do elemento que rola (no app, a área de conteúdo do Layout)
// ativo: só no celular (no PC não existe barra inferior)
// chaveDaPagina: ao mudar (trocou de rota), a barra volta ao tamanho normal
export default function useBarraCompacta(refRolagem, ativo, chaveDaPagina) {
  const [compacta, setCompacta] = useState(false);

  useEffect(() => { setCompacta(false); }, [chaveDaPagina]);

  useEffect(() => {
    const elemento = refRolagem.current;
    if (!ativo || !elemento) {
      setCompacta(false);
      return undefined;
    }

    let ultimaPosicao = elemento.scrollTop;
    let acumulado = 0;   // positivo = descendo, negativo = subindo (zera quando muda a direção)
    let quadro = null;

    // roda no máximo uma vez por quadro de tela, mesmo com dezenas de eventos de rolagem
    const tratar = () => {
      quadro = null;
      const maximo = Math.max(elemento.scrollHeight - elemento.clientHeight, 0);
      const posicao = Math.min(Math.max(elemento.scrollTop, 0), maximo);
      const diferenca = posicao - ultimaPosicao;
      ultimaPosicao = posicao;

      if (maximo < ROLAGEM_MINIMA || posicao < ZONA_DO_TOPO) {
        acumulado = 0;
        setCompacta(false);
        return;
      }

      // mudou de direção: recomeça a contagem
      if ((diferenca > 0 && acumulado < 0) || (diferenca < 0 && acumulado > 0)) acumulado = 0;
      acumulado += diferenca;

      if (acumulado > LIMITE_MOVIMENTO) setCompacta(true);
      else if (acumulado < -LIMITE_MOVIMENTO) setCompacta(false);
    };

    const aoRolar = () => {
      if (quadro === null) quadro = requestAnimationFrame(tratar);
    };

    elemento.addEventListener('scroll', aoRolar, { passive: true });
    return () => {
      elemento.removeEventListener('scroll', aoRolar);
      if (quadro !== null) cancelAnimationFrame(quadro);
    };
  }, [refRolagem, ativo]);

  return [compacta, setCompacta];
}

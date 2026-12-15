import './ui.css';
import Card from './Card';

/**
 * Esqueleto — bloco cinza que "respira" no lugar de um conteúdo que ainda está carregando.
 * Use para a PRIMEIRA carga: a tela já mostra a forma do conteúdo e nada pula quando os dados chegam.
 *
 * Props: largura (padrão 100%), altura (padrão 1rem), raio (padrão 6px), style
 */
export default function Esqueleto({ largura = '100%', altura = '1rem', raio = '6px', style }) {
  return <span className="ui-esqueleto" aria-hidden="true" style={{ width: largura, height: altura, borderRadius: raio, ...style }} />;
}

// Lista de cards (versão celular de uma tabela): título e valor em cima, dois campos embaixo.
export function EsqueletoLista({ linhas = 4 }) {
  return (
    <div role="status" aria-label="Carregando a lista" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {Array.from({ length: linhas }, (_, i) => (
        <Card key={i} compacto>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', marginBottom: '10px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: 1 }}>
              <Esqueleto largura="55%" altura="0.9rem" />
              <Esqueleto largura="30%" altura="0.7rem" />
            </div>
            <Esqueleto largura="4.5rem" altura="1rem" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <Esqueleto altura="2.25rem" raio="8px" />
            <Esqueleto altura="2.25rem" raio="8px" />
          </div>
        </Card>
      ))}
    </div>
  );
}

// Página inteira (usada enquanto o arquivo da tela é baixado): título, 4 totais e uma lista.
export function EsqueletoPagina() {
  return (
    <div role="status" aria-label="Carregando a página" style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '0.25rem 0' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <Esqueleto largura="12rem" altura="1.5rem" />
        <Esqueleto largura="18rem" altura="0.8rem" />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(9rem, 1fr))', gap: '10px' }}>
        {Array.from({ length: 4 }, (_, i) => (
          <Card key={i} compacto>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <Esqueleto largura="50%" altura="0.65rem" />
              <Esqueleto largura="75%" altura="1.1rem" />
            </div>
          </Card>
        ))}
      </div>
      <EsqueletoLista linhas={3} />
    </div>
  );
}

/**
 * b3MovimentacaoUtils.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Lê o Excel "Extrato de movimentação" da B3 (Área do Investidor) e devolve as
 * linhas normalizadas para a conciliação no backend.
 *
 * Colunas esperadas: Entrada/Saída | Data | Movimentação | Produto | Instituição |
 *                    Quantidade | Preço unitário | Valor da Operação
 *
 * Saída: Array<{ entradaSaida, data: 'YYYY-MM-DD', movimentacao, ticker,
 *               quantidade, preco, valor }>
 * ─────────────────────────────────────────────────────────────────────────────
 */

const COLUNAS_OBRIGATORIAS = ['Entrada/Saída', 'Data', 'Movimentação', 'Produto', 'Quantidade'];

// Pega o valor de uma coluna aceitando variações sem acento.
const coluna = (row, nome) => {
  if (row[nome] !== undefined) return row[nome];
  const semAcento = nome.normalize('NFD').replace(/[̀-ͯ]/g, '');
  return row[semAcento];
};

// Número a partir de número ou texto ("R$ 1.234,56", "0,085", "-", "").
export function paraNumero(valor) {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : null;
  const txt = String(valor ?? '').replace(/R\$\s*/g, '').trim();
  if (!txt || txt === '-') return null;
  const n = Number(txt.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

// Data a partir de 'DD/MM/AAAA' ou número serial do Excel → 'YYYY-MM-DD'.
export function paraData(valor) {
  if (typeof valor === 'number') {
    // Serial do Excel (dias desde 30/12/1899)
    const d = new Date(Math.round((valor - 25569) * 86400000));
    return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
  }
  const txt = String(valor ?? '').trim();
  const m = txt.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return /^\d{4}-\d{2}-\d{2}$/.test(txt) ? txt : null;
}

// "ALZR11 - ALIANZA TRUST..." → "ALZR11"
export const extrairTicker = (produto) => String(produto || '').split(' - ')[0].trim().split(' ')[0].trim().toUpperCase();

// Lê o arquivo (File) e devolve { linhas, ignoradas }. Lança Error com mensagem amigável.
export async function lerExtratoB3(file) {
  const buffer = await file.arrayBuffer();

  // A biblioteca de Excel é grande: só é baixada quando o usuário importa um arquivo.
  const modulo = await import('xlsx');
  const XLSX = modulo.default ?? modulo;
  const workbook = XLSX.read(new Uint8Array(buffer), { type: 'array' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const json = XLSX.utils.sheet_to_json(sheet, { defval: '' });

  if (json.length === 0) throw new Error('A planilha está vazia.');

  const faltando = COLUNAS_OBRIGATORIAS.filter((c) => coluna(json[0], c) === undefined);
  if (faltando.length > 0) {
    throw new Error(`Não parece o extrato de movimentação da B3. Colunas ausentes: ${faltando.join(', ')}.`);
  }

  let ignoradas = 0;
  const linhas = [];
  for (const row of json) {
    const data = paraData(coluna(row, 'Data'));
    const movimentacao = String(coluna(row, 'Movimentação') || '').trim();
    const ticker = extrairTicker(coluna(row, 'Produto'));
    if (!data || !movimentacao || !ticker) { ignoradas += 1; continue; }

    linhas.push({
      entradaSaida: String(coluna(row, 'Entrada/Saída') || '').trim(),
      data,
      movimentacao,
      ticker,
      quantidade: paraNumero(coluna(row, 'Quantidade')) ?? 0,
      preco: paraNumero(coluna(row, 'Preço unitário')),
      valor: paraNumero(coluna(row, 'Valor da Operação')),
    });
  }

  if (linhas.length === 0) throw new Error('Nenhuma linha válida encontrada no arquivo.');
  return { linhas, ignoradas };
}

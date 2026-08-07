// ============================================================
// Conversão de valores vindos como string
//
// O driver "pg" devolve colunas NUMERIC como STRING (ex: "20.40"),
// para não perder precisão. O Recharts, porém, precisa de number:
// se receber string ele não quebra, só desenha o eixo/linha vazios,
// sem erro nenhum no console. Cópia da versão em web/src/api.js —
// duplicada de propósito para não montar um pacote compartilhado
// entre api/ e web/ só por causa de uma função de 3 linhas.
// ============================================================

/**
 * Converte para número os campos que o Postgres manda como string.
 * Number(null) e Number(undefined) viram NaN/0 sem lançar erro,
 * então cobrimos esse caso mantendo null quando o valor original é
 * null/undefined (cidade sem medição ainda, por exemplo).
 *
 * String vazia entra no mesmo tratamento — Number("") é 0, não
 * NaN, então sem essa guarda uma medição "vazia" viraria
 * silenciosamente zero grau em vez de continuar ausente.
 */
export function paraNumero(valor) {
  if (valor === null || valor === undefined || valor === "") return null;
  return Number(valor);
}

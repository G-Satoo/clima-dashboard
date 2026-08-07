// ============================================================
// Validação de parâmetros de entrada (query string e corpo)
//
// A mesma forma de parâmetro aparece em rotas diferentes: "dias"
// em /api/medicoes, /api/medicoes/diario, /api/cidades/resumo e
// /api/importar; "cidade" em /api/medicoes e /api/medicoes/diario.
// Extraído aqui para não reescrever (e não desalinhar) a mesma
// validação três ou quatro vezes.
// ============================================================

/**
 * Lê um inteiro com valor padrão e limites.
 *
 * "Abaixo do mínimo" (ou não numérico) cai no padrão: normalmente é
 * erro de digitação ou campo ausente, e queremos um valor são em vez
 * de recusar a requisição. "Acima do máximo" é diferente — é um
 * pedido válido, só que exagerado — por isso é limitado ao teto em
 * vez de cair no padrão: a pessoa pediu o máximo que dava pra pedir,
 * e é isso que ela recebe.
 */
export function lerInteiro(valor, { padrao, minimo = 1, maximo = Infinity } = {}) {
  const numero = parseInt(valor, 10);

  if (Number.isNaN(numero) || numero < minimo) return padrao;
  if (numero > maximo) return maximo;
  return numero;
}

/**
 * Lê um id opcional (o "cidade" de ?cidade=3): ausente vira null,
 * sem filtro nenhum. Presente mas inválido não tem padrão que
 * salve — quem chamou decide se isso vira um 400.
 */
export function lerIdOpcional(valor) {
  if (valor === undefined || valor === null || valor === "") {
    return { valor: null, valido: true };
  }

  const numero = parseInt(valor, 10);
  return { valor: numero, valido: !Number.isNaN(numero) };
}

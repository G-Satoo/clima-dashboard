// ============================================================
// Formatação de coordenadas
// ============================================================

/**
 * -23.55 vira "23.55 S"; 46.63 vira "46.63 L".
 *
 * Zero conta como positivo (usa >=, não >): 0° de latitude vira N,
 * 0° de longitude vira L. É uma escolha, não um descuido — zero
 * precisa de ALGUM lado, e não faz sentido inventar um terceiro
 * símbolo só para o equador/meridiano de Greenwich.
 */
export function formatarCoordenadas(latitude, longitude) {
  if (latitude === null || longitude === null) return "coordenadas indisponíveis";

  const norteSul = latitude >= 0 ? "N" : "S";
  const lesteOeste = longitude >= 0 ? "L" : "O";

  return `${Math.abs(latitude).toFixed(2)} ${norteSul}  ${Math.abs(longitude).toFixed(2)} ${lesteOeste}`;
}

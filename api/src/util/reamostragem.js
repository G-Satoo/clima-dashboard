// ============================================================
// Reamostragem de séries horárias
//
// A Open-Meteo devolve uma leitura por hora; gravar 90 dias × 24h
// de todas as cidades seria uma tabela enorme para o que este
// projeto precisa. O importador pega só 1 leitura a cada N horas —
// esta função decide QUAIS índices sobrevivem, sem saber nada de
// Postgres, INSERT ou Open-Meteo.
// ============================================================

/**
 * Pega 1 item a cada `intervalo` posições de `leituras` (objetos
 * com um campo `.temperatura`) e descarta os que vieram sem
 * temperatura — a Open-Meteo devolve null nos buracos, e não dá pra
 * gravar uma leitura sem o campo que é NOT NULL na tabela.
 *
 * O passo NUNCA desliza pra compensar um buraco: um índice com
 * temperatura null é pulado, mas o próximo índice visitado continua
 * sendo i + intervalo a partir do ORIGINAL, não do último válido.
 *
 * Devolve `visitadas` (quantas posições o passo alcançou, buracos
 * incluídos) separado de `selecionadas` (as que sobraram) porque o
 * relatório da importação mostra os dois números.
 */
export function reamostrar(leituras, intervalo) {
  const selecionadas = [];
  let visitadas = 0;

  for (let i = 0; i < leituras.length; i += intervalo) {
    visitadas++;

    const leitura = leituras[i];
    if (leitura.temperatura === null || leitura.temperatura === undefined) continue;

    selecionadas.push(leitura);
  }

  return { selecionadas, visitadas };
}

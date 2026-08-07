// ============================================================
// Agendador
//
// Roda a coleta automaticamente: uma vez ao subir o servidor e
// depois a cada COLETA_INTERVALO_MIN minutos (padrão 30; 0
// desliga a coleta periódica). Usa a MESMA trava de
// estadoColeta.js que a rota manual, então uma coleta agendada
// nunca disputa com um clique no botão "Coletar agora" — se uma
// já está rodando, a outra só é pulada.
// ============================================================

import { coletar } from "./servicos/coletor.js";
import {
  iniciar,
  finalizar,
  falhou,
  definirProximaColeta,
} from "./servicos/estadoColeta.js";

async function executar(motivo) {
  if (!iniciar()) {
    console.log(`[agendador] coleta (${motivo}) pulada: já havia uma em andamento`);
    return;
  }

  console.log(`[agendador] iniciando coleta (${motivo})…`);

  try {
    const resultado = await coletar();
    finalizar(resultado);
    console.log(
      `[agendador] coleta (${motivo}) concluída: ` +
      `${resultado.novas} novas, ${resultado.repetidas} repetidas, ${resultado.falhas} falhas`
    );
  } catch (erro) {
    falhou();
    console.error(`[agendador] falha na coleta (${motivo}):`, erro.message);
  }
}

export function iniciarAgendador() {
  const bruto = process.env.COLETA_INTERVALO_MIN;
  const minutos = bruto === undefined || bruto === "" ? 30 : Number(bruto);

  executar("inicial");

  if (!minutos || minutos <= 0) {
    console.log("[agendador] COLETA_INTERVALO_MIN=0 — coleta periódica desligada");
    return;
  }

  const intervaloMs = minutos * 60_000;
  definirProximaColeta(new Date(Date.now() + intervaloMs));

  setInterval(() => {
    executar("agendada");
    definirProximaColeta(new Date(Date.now() + intervaloMs));
  }, intervaloMs);

  console.log(`[agendador] coleta automática a cada ${minutos} min`);
}

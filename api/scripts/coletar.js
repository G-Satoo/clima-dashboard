// ============================================================
// CLI da coleta
//
// A lógica mora em src/servicos/coletor.js — este script só
// chama e imprime o resultado. É a mesma função usada pela rota
// manual (POST /api/coletar) e pelo agendador.
//
// Rode com:  npm run coletar
// ============================================================

import { pool } from "../db/pool.js";
import { coletar } from "../src/servicos/coletor.js";

console.log("Iniciando coleta…\n");

coletar()
  .then((resultado) => {
    console.log(
      `\n${resultado.novas} novas, ${resultado.repetidas} repetidas, ${resultado.falhas} falhas.`
    );
  })
  .catch((erro) => {
    console.error("\nFalha geral na coleta:", erro.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());

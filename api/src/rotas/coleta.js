// ============================================================
// Rotas de coleta manual
// Prefixo: /api/coletar
//
// Fica exposto para quem estiver com o dashboard aberto clicar
// e ver dado novo na hora. Mas é uma chamada de rede para a
// Open-Meteo por cidade cadastrada — sem trava, um clique
// nervoso vira um martelo na API deles.
// ============================================================

import { Router } from "express";
import { coletar } from "../servicos/coletor.js";
import {
  estaEmAndamento,
  iniciar,
  finalizar,
  falhou,
  obterUltimaColeta,
  obterProximaColeta,
  segundosDesdeUltimaColeta,
  INTERVALO_MINIMO_MANUAL_SEGUNDOS,
} from "../servicos/estadoColeta.js";

const router = Router();

/**
 * POST /api/coletar
 *
 * Dispara a coleta na hora e devolve o resumo. Duas travas antes
 * de sair chamando a Open-Meteo:
 *   - já tem coleta rodando (agendada ou manual)? 409, não enfileira.
 *   - a última coleta (de qualquer origem) foi há menos de 60s? 429.
 */
router.post("/", async (req, res, next) => {
  if (estaEmAndamento()) {
    return res.status(409).json({ erro: "Coleta já em andamento" });
  }

  const segundosDesde = segundosDesdeUltimaColeta();

  if (segundosDesde < INTERVALO_MINIMO_MANUAL_SEGUNDOS) {
    return res.status(429).json({
      erro: "Aguarde antes de coletar de novo",
      aguardarSegundos: Math.ceil(INTERVALO_MINIMO_MANUAL_SEGUNDOS - segundosDesde),
    });
  }

  iniciar();

  try {
    const resultado = await coletar();
    finalizar(resultado);
    res.json(resultado);
  } catch (erro) {
    falhou();
    next(erro);
  }
});

/**
 * GET /api/coletar/status
 *
 * Estado atual da coleta, para o frontend saber se deve
 * desabilitar o botão e o que mostrar como "última coleta".
 */
router.get("/status", (req, res) => {
  res.json({
    emAndamento: estaEmAndamento(),
    ultimaColeta: obterUltimaColeta(),
    proximaColeta: obterProximaColeta(),
  });
});

export default router;

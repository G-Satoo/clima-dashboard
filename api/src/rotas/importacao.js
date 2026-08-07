// ============================================================
// Rotas de importação de histórico
// POST /api/importar · GET /api/importacao/status
// ============================================================

import { Router } from "express";
import { pool } from "../../db/pool.js";
import { importarHistorico } from "../servicos/importador.js";
import * as estadoImportacao from "../servicos/estadoImportacao.js";
import { lerInteiro } from "../util/parametros.js";

const router = Router();

/**
 * POST /api/importar
 * body opcional: { dias, intervalo }
 *
 * Importa histórico para as localidades ATIVAS que tenham menos de
 * `dias` dias de dados — quem já está em dia não é reimportado.
 * Útil para rodar manualmente se uma importação automática (a que
 * dispara ao ativar uma localidade nova) falhou no meio: um 429 que
 * estourou as 3 tentativas, o servidor reiniciou, etc.
 *
 * Mesma trava do PATCH /ativas: só uma importação por vez.
 */
router.post("/importar", async (req, res, next) => {
  try {
    const corpo = req.body || {};
    const dias = lerInteiro(corpo.dias, { padrao: 90, maximo: 365 });
    const intervalo = lerInteiro(corpo.intervalo, { padrao: 6 });

    if (estadoImportacao.estaEmAndamento()) {
      return res.status(409).json({ erro: "Importação já em andamento" });
    }

    // "menos de N dias de dados": a leitura mais antiga de cada
    // cidade ativa precisa ser de N dias atrás ou mais velha. Uma
    // cidade sem NENHUMA leitura também entra (MIN vem NULL).
    const { rows: cidades } = await pool.query(
      `
      SELECT c.id
      FROM cidades c
      LEFT JOIN medicoes m ON m.cidade_id = c.id
      WHERE c.ativa = true
      GROUP BY c.id
      HAVING MIN(m.medida_em) IS NULL
          OR MIN(m.medida_em) > now() - make_interval(days => $1::int)
      `,
      [dias]
    );

    const ids = cidades.map((c) => c.id);

    if (ids.length === 0 || !estadoImportacao.iniciar(ids.length)) {
      return res.json({ importando: [] });
    }

    // Não aguardamos: dezenas de chamadas à Open-Meteo estourariam
    // o tempo limite da requisição. Roda sozinha; o frontend (ou
    // quem chamou) acompanha via GET /api/importacao/status.
    importarHistorico({
      cidadeIds: ids,
      dias,
      intervalo,
      aoProgredir: ({ cidadeAtual, concluidas }) => estadoImportacao.progredir(cidadeAtual, concluidas),
    })
      .then((resultado) => estadoImportacao.finalizar(resultado))
      .catch((erro) => estadoImportacao.falhou(erro));

    res.json({ importando: ids });

  } catch (erro) {
    next(erro);
  }
});

/**
 * GET /api/importacao/status
 *
 * Estado atual da importação, para o frontend saber se deve
 * mostrar "importando histórico · N de M" e quando parar de
 * perguntar.
 */
router.get("/importacao/status", (req, res) => {
  res.json(estadoImportacao.obterStatus());
});

export default router;

// ============================================================
// Rotas de cidades
// Prefixo: /api/cidades
// ============================================================

import { Router } from "express";
import { pool } from "../../db/pool.js";

const router = Router();

/**
 * GET /api/cidades
 *
 * Lista as cidades com a medição mais recente de cada uma.
 * É a consulta nº 3 do consultas.sql — o DISTINCT ON pega a
 * primeira linha de cada grupo, seguindo o ORDER BY.
 *
 * LEFT JOIN em vez de JOIN: assim uma cidade recém-cadastrada,
 * que ainda não tem medição, aparece na lista com valores nulos
 * em vez de sumir.
 */
router.get("/", async (req, res, next) => {
  try {
    const sql = `
      SELECT DISTINCT ON (c.id)
        c.id,
        c.nome,
        c.estado,
        c.pais,
        c.latitude,
        c.longitude,
        m.temperatura,
        m.sensacao,
        m.umidade,
        m.vento,
        m.codigo_tempo,
        m.eh_dia,
        m.medida_em
      FROM cidades c
      LEFT JOIN medicoes m ON m.cidade_id = c.id
      ORDER BY c.id, m.medida_em DESC
    `;

    const { rows } = await pool.query(sql);
    res.json(rows);

  } catch (erro) {
    next(erro); // manda para o middleware de erro do server.js
  }
});

/**
 * GET /api/cidades/resumo
 *
 * Média, mínima e máxima de cada cidade num período.
 * Query string opcional: ?dias=30
 *
 * IMPORTANTE: esta rota vem ANTES de /:id no arquivo. O Express
 * testa na ordem em que foram declaradas, e "/resumo" bateria
 * com "/:id" (id = "resumo") se a ordem fosse inversa.
 */
router.get("/resumo", async (req, res, next) => {
  try {
    // Nunca confie no que vem da query string. Convertemos para
    // número e limitamos entre 1 e 365.
    let dias = parseInt(req.query.dias, 10);
    if (isNaN(dias) || dias < 1) dias = 30;
    if (dias > 365) dias = 365;

    const sql = `
      SELECT
        c.id,
        c.nome,
        c.pais,
        COUNT(m.id)::int              AS leituras,
        ROUND(AVG(m.temperatura), 1)  AS media,
        MIN(m.temperatura)            AS minima,
        MAX(m.temperatura)            AS maxima,
        ROUND(AVG(m.umidade), 0)      AS umidade_media
      FROM cidades c
      JOIN medicoes m ON m.cidade_id = c.id
      WHERE m.medida_em >= now() - make_interval(days => $1::int)
      GROUP BY c.id, c.nome, c.pais
      ORDER BY media DESC
    `;

    const { rows } = await pool.query(sql, [dias]);
    res.json({ dias, cidades: rows });

  } catch (erro) {
    next(erro);
  }
});

/**
 * GET /api/cidades/:id
 *
 * Uma cidade específica com sua última medição.
 */
router.get("/:id", async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);

    if (isNaN(id)) {
      return res.status(400).json({ erro: "O id precisa ser um número" });
    }

    const sql = `
      SELECT DISTINCT ON (c.id)
        c.id, c.nome, c.estado, c.pais, c.latitude, c.longitude,
        m.temperatura, m.sensacao, m.umidade, m.vento,
        m.codigo_tempo, m.eh_dia, m.medida_em
      FROM cidades c
      LEFT JOIN medicoes m ON m.cidade_id = c.id
      WHERE c.id = $1
      ORDER BY c.id, m.medida_em DESC
    `;

    const { rows } = await pool.query(sql, [id]);

    if (rows.length === 0) {
      return res.status(404).json({ erro: "Cidade não encontrada" });
    }

    res.json(rows[0]);

  } catch (erro) {
    next(erro);
  }
});

export default router;

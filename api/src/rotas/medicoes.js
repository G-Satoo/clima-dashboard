// ============================================================
// Rotas de medições
// Prefixo: /api/medicoes
// ============================================================

import { Router } from "express";
import { pool } from "../../db/pool.js";

const router = Router();

/**
 * Lê o parâmetro ?dias= da URL com um valor padrão e limites.
 * Como as duas rotas precisam disso, vale uma função só.
 */
function lerDias(valor, padrao = 30) {
  const dias = parseInt(valor, 10);
  if (isNaN(dias) || dias < 1) return padrao;
  if (dias > 365) return 365;
  return dias;
}

/**
 * GET /api/medicoes?cidade=1&dias=7
 *
 * Histórico bruto: cada leitura individual.
 * Bom para tabela e para gráfico de poucas horas.
 */
router.get("/", async (req, res, next) => {
  try {
    const dias = lerDias(req.query.dias, 7);
    const cidadeId = req.query.cidade ? parseInt(req.query.cidade, 10) : null;

    if (req.query.cidade && isNaN(cidadeId)) {
      return res.status(400).json({ erro: "cidade precisa ser um número" });
    }

    // Filtro opcional: se veio cidade, filtra; se não, traz todas.
    // O truque do "($2::int IS NULL OR ...)" evita ter que montar
    // duas versões do SQL.
    const sql = `
      SELECT
        m.id,
        m.cidade_id,
        c.nome AS cidade,
        m.medida_em,
        m.temperatura,
        m.sensacao,
        m.umidade,
        m.vento,
        m.codigo_tempo,
        m.eh_dia
      FROM medicoes m
      JOIN cidades c ON c.id = m.cidade_id
      WHERE m.medida_em >= now() - make_interval(days => $1::int)
        AND ($2::int IS NULL OR m.cidade_id = $2)
      ORDER BY m.medida_em DESC
      LIMIT 500
    `;

    const { rows } = await pool.query(sql, [dias, cidadeId]);
    res.json(rows);

  } catch (erro) {
    next(erro);
  }
});

/**
 * GET /api/medicoes/diario?cidade=1&dias=30
 *
 * Média, mínima e máxima agrupadas por dia.
 * Esta é a rota que vai alimentar o gráfico de linha do dashboard.
 *
 * DATE_TRUNC('day', ...) corta o horário e deixa só a data,
 * juntando todas as leituras do mesmo dia num ponto só.
 */
router.get("/diario", async (req, res, next) => {
  try {
    const dias = lerDias(req.query.dias, 30);
    const cidadeId = req.query.cidade ? parseInt(req.query.cidade, 10) : null;

    if (req.query.cidade && isNaN(cidadeId)) {
      return res.status(400).json({ erro: "cidade precisa ser um número" });
    }

    const sql = `
      SELECT
        DATE_TRUNC('day', m.medida_em)::date AS dia,
        c.id                                 AS cidade_id,
        c.nome                               AS cidade,
        COUNT(*)::int                        AS leituras,
        ROUND(AVG(m.temperatura), 1)         AS media,
        MIN(m.temperatura)                   AS minima,
        MAX(m.temperatura)                   AS maxima
      FROM medicoes m
      JOIN cidades c ON c.id = m.cidade_id
      WHERE m.medida_em >= now() - make_interval(days => $1::int)
        AND ($2::int IS NULL OR m.cidade_id = $2)
      GROUP BY dia, c.id, c.nome
      ORDER BY dia ASC, c.nome ASC
    `;

    const { rows } = await pool.query(sql, [dias, cidadeId]);
    res.json(rows);

  } catch (erro) {
    next(erro);
  }
});

export default router;

// ============================================================
// Rotas de cidades
// Prefixo: /api/cidades
// ============================================================

import { Router } from "express";
import { pool } from "../../db/pool.js";
import { importarHistorico } from "../servicos/importador.js";
import * as estadoImportacao from "../servicos/estadoImportacao.js";
import { lerInteiro } from "../util/parametros.js";

const router = Router();

/**
 * GET /api/cidades
 * GET /api/cidades?todas=true
 *
 * Lista as cidades com a medição mais recente de cada uma.
 * É a consulta nº 3 do consultas.sql — o DISTINCT ON pega a
 * primeira linha de cada grupo, seguindo o ORDER BY.
 *
 * Sem "todas", só as ativas — é o que a tela principal mostra.
 * Com "todas=true", as 27 capitais inteiras — é o que alimenta o
 * painel de seleção, que precisa saber o que NÃO está ativo.
 *
 * LEFT JOIN em vez de JOIN: assim uma cidade recém-cadastrada,
 * que ainda não tem medição, aparece na lista com valores nulos
 * em vez de sumir.
 */
router.get("/", async (req, res, next) => {
  try {
    const mostrarTodas = req.query.todas === "true";

    // DISTINCT ON (c.id) pega uma linha por cidade — a mais recente,
    // seguindo o ORDER BY interno "c.id, m.medida_em DESC". Por isso
    // a ordenação de exibição (c.ordem, c.nome) precisa vir de fora,
    // envolvendo essa consulta numa subquery — e o filtro de "só
    // ativas" também, senão o DISTINCT ON já teria descartado a
    // linha errada antes do WHERE entrar em cena.
    const sql = `
      SELECT * FROM (
        SELECT DISTINCT ON (c.id)
          c.id,
          c.nome,
          c.estado,
          c.pais,
          c.uf,
          c.regiao,
          c.ordem,
          c.ativa,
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
      ) cidades_recentes
      WHERE $1::boolean OR ativa = true
      ORDER BY ordem, nome
    `;

    const { rows } = await pool.query(sql, [mostrarTodas]);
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
    const dias = lerInteiro(req.query.dias, { padrao: 30, maximo: 365 });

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
        c.id, c.nome, c.estado, c.pais, c.uf, c.regiao, c.ordem, c.ativa,
        c.latitude, c.longitude,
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

/**
 * PATCH /api/cidades/ativas
 * body: { ids: number[] }
 *
 * Substitui de uma vez só QUAIS localidades estão ativas: os ids do
 * corpo viram ativa=true, todos os outros viram ativa=false — numa
 * única transação, para nunca deixar a tela ver um estado parcial
 * (metade aplicado) se algo falhar no meio de 27 linhas.
 *
 * Precisa vir ANTES de "/:id" no arquivo — mesma razão do
 * "/resumo" lá em cima: Express testa na ordem declarada, e
 * "/ativas" bateria com "/:id" (id = "ativas") se a ordem fosse
 * inversa.
 *
 * Depois de aplicar, localidades que acabaram de ser ligadas E
 * ainda não têm NENHUMA medição ganham uma importação de histórico
 * em segundo plano — senão elas nasceriam com só a leitura atual
 * (do coletor) e o gráfico ficaria vazio até a próxima coleta.
 */
router.patch("/ativas", async (req, res, next) => {
  const { ids } = req.body;

  const idsValidos =
    Array.isArray(ids) && ids.every((id) => typeof id === "number" && Number.isFinite(id));

  if (!idsValidos) {
    return res.status(400).json({ erro: "ids precisa ser um array de números" });
  }

  if (ids.length === 0) {
    return res.status(400).json({ erro: "Selecione ao menos uma localidade" });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await client.query("UPDATE cidades SET ativa = false");
    await client.query("UPDATE cidades SET ativa = true WHERE id = ANY($1::int[])", [ids]);
    await client.query("COMMIT");
  } catch (erro) {
    await client.query("ROLLBACK");
    return next(erro);
  } finally {
    client.release();
  }

  try {
    const { rows } = await pool.query(
      "SELECT id, nome, estado, pais, uf, regiao, ordem, ativa, latitude, longitude FROM cidades ORDER BY ordem, nome"
    );

    // LEFT JOIN sem casar (m.id IS NULL) é exatamente "essa cidade
    // não tem nenhuma medição" — sem precisar de COUNT nem GROUP BY.
    const { rows: semHistorico } = await pool.query(
      `
      SELECT c.id
      FROM cidades c
      LEFT JOIN medicoes m ON m.cidade_id = c.id
      WHERE c.id = ANY($1::int[]) AND m.id IS NULL
      `,
      [ids]
    );
    const idsParaImportar = semHistorico.map((r) => r.id);

    let importando = [];

    if (idsParaImportar.length > 0 && estadoImportacao.iniciar(idsParaImportar.length)) {
      importando = idsParaImportar;

      importarHistorico({
        cidadeIds: idsParaImportar,
        aoProgredir: ({ cidadeAtual, concluidas }) => estadoImportacao.progredir(cidadeAtual, concluidas),
      })
        .then((resultado) => estadoImportacao.finalizar(resultado))
        .catch((erro) => estadoImportacao.falhou(erro));
    }
    // Se idsParaImportar não está vazio mas a trava já estava presa
    // (outra importação em andamento), simplesmente não disparamos
    // outra — o POST /api/importar manual pega essas cidades depois.

    res.json({ cidades: rows, importando });
  } catch (erro) {
    next(erro);
  }
});

/**
 * PATCH /api/cidades/:id
 * body: { ativa: boolean }
 *
 * Liga/desliga uma localidade para o coletor. "ativa" precisa chegar
 * como boolean de verdade — a string "true" é rejeitada, senão
 * qualquer valor truthy ("false" incluído!) passaria batido.
 */
router.patch("/:id", async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);

    if (isNaN(id)) {
      return res.status(400).json({ erro: "O id precisa ser um número" });
    }

    if (typeof req.body.ativa !== "boolean") {
      return res.status(400).json({ erro: "O campo ativa precisa ser um boolean" });
    }

    const sql = `
      UPDATE cidades SET ativa = $1
      WHERE id = $2
      RETURNING id, nome, estado, pais, uf, regiao, ordem, ativa, latitude, longitude
    `;

    const { rows } = await pool.query(sql, [req.body.ativa, id]);

    if (rows.length === 0) {
      return res.status(404).json({ erro: "Cidade não encontrada" });
    }

    res.json(rows[0]);

  } catch (erro) {
    next(erro);
  }
});

export default router;

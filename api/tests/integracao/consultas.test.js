// ============================================================
// Testes de integração: as consultas por trás de GET /api/cidades
// e GET /api/medicoes/diario — mesma SQL das rotas, batida direto
// no banco para checar os números com precisão.
// ============================================================

import { test, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import {
  criarPool,
  aplicarSchema,
  limpar,
  temBancoDeTeste,
  inserirCidade,
  inserirMedicao,
} from "../ajuda/banco.js";

if (!temBancoDeTeste()) {
  test("testes de integração pulados: DATABASE_URL_TESTE não está definida", { skip: true }, () => {});
} else {
  let pool;

  before(async () => {
    pool = criarPool();
    await aplicarSchema(pool);
  });

  beforeEach(() => limpar(pool));
  after(() => pool.end());

  // Mesma consulta de GET /api/cidades (rotas/cidades.js): DISTINCT
  // ON pega a medição mais recente de cada cidade, LEFT JOIN não
  // some com quem não tem nenhuma.
  async function buscarUltimaPorCidade() {
    const { rows } = await pool.query(`
      SELECT c.id, c.nome, c.temperatura
      FROM (
        SELECT DISTINCT ON (c.id) c.id, c.nome, m.temperatura, m.medida_em
        FROM cidades c
        LEFT JOIN medicoes m ON m.cidade_id = c.id
        ORDER BY c.id, m.medida_em DESC
      ) c
      ORDER BY c.id
    `);
    return rows;
  }

  test("DISTINCT ON devolve a medição mais recente de cada cidade, não a mais antiga", async () => {
    const cidadeId = await inserirCidade(pool, { uf: "AA" });

    await inserirMedicao(pool, cidadeId, {
      medidaEm: new Date("2026-01-01T00:00:00Z"),
      temperatura: 18,
    });
    await inserirMedicao(pool, cidadeId, {
      medidaEm: new Date("2026-01-02T00:00:00Z"),
      temperatura: 25,
    });

    const [linha] = await buscarUltimaPorCidade();
    assert.strictEqual(Number(linha.temperatura), 25);
  });

  test("cidade sem nenhuma medição aparece na lista com temperatura null, não some", async () => {
    await inserirCidade(pool, { uf: "BB" });

    const linhas = await buscarUltimaPorCidade();

    assert.strictEqual(linhas.length, 1);
    assert.strictEqual(linhas[0].temperatura, null);
  });

  test("agregação diária calcula média, mínima e máxima corretas por dia", async () => {
    const cidadeId = await inserirCidade(pool, { uf: "CC" });
    const dia = "2026-01-01";

    await inserirMedicao(pool, cidadeId, { medidaEm: new Date(`${dia}T09:00:00Z`), temperatura: 20 });
    await inserirMedicao(pool, cidadeId, { medidaEm: new Date(`${dia}T15:00:00Z`), temperatura: 26 });

    const { rows } = await pool.query(
      `
      SELECT
        DATE_TRUNC('day', m.medida_em)::date AS dia,
        ROUND(AVG(m.temperatura), 1) AS media,
        MIN(m.temperatura) AS minima,
        MAX(m.temperatura) AS maxima
      FROM medicoes m
      WHERE m.cidade_id = $1
      GROUP BY dia
      `,
      [cidadeId]
    );

    assert.strictEqual(Number(rows[0].media), 23);
    assert.strictEqual(Number(rows[0].minima), 20);
    assert.strictEqual(Number(rows[0].maxima), 26);
  });

  test("dois dias distintos viram duas linhas separadas na agregação", async () => {
    const cidadeId = await inserirCidade(pool, { uf: "DD" });

    await inserirMedicao(pool, cidadeId, { medidaEm: new Date("2026-01-01T12:00:00Z"), temperatura: 20 });
    await inserirMedicao(pool, cidadeId, { medidaEm: new Date("2026-01-02T12:00:00Z"), temperatura: 30 });

    const { rows } = await pool.query(
      `
      SELECT DATE_TRUNC('day', m.medida_em)::date AS dia, AVG(m.temperatura) AS media
      FROM medicoes m
      WHERE m.cidade_id = $1
      GROUP BY dia
      ORDER BY dia
      `,
      [cidadeId]
    );

    assert.strictEqual(rows.length, 2);
  });

  test("make_interval(days => 30) não traz uma medição de 40 dias atrás", async () => {
    const cidadeId = await inserirCidade(pool, { uf: "EE" });
    const quarentaDiasAtras = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000);
    await inserirMedicao(pool, cidadeId, { medidaEm: quarentaDiasAtras });

    const { rows } = await pool.query(
      `
      SELECT COUNT(*)::int AS total
      FROM medicoes m
      WHERE m.cidade_id = $1 AND m.medida_em >= now() - make_interval(days => $2::int)
      `,
      [cidadeId, 30]
    );

    assert.strictEqual(rows[0].total, 0);
  });

  test("make_interval(days => 30) traz normalmente uma medição de 10 dias atrás", async () => {
    const cidadeId = await inserirCidade(pool, { uf: "FF" });
    const dezDiasAtras = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
    await inserirMedicao(pool, cidadeId, { medidaEm: dezDiasAtras });

    const { rows } = await pool.query(
      `
      SELECT COUNT(*)::int AS total
      FROM medicoes m
      WHERE m.cidade_id = $1 AND m.medida_em >= now() - make_interval(days => $2::int)
      `,
      [cidadeId, 30]
    );

    assert.strictEqual(rows[0].total, 1);
  });

  test("filtro opcional de cidade ausente ($1::int IS NULL) devolve medições de todas as cidades", async () => {
    const cidadeA = await inserirCidade(pool, { uf: "GG" });
    const cidadeB = await inserirCidade(pool, { uf: "HH" });
    await inserirMedicao(pool, cidadeA);
    await inserirMedicao(pool, cidadeB);

    const { rows } = await pool.query(
      "SELECT cidade_id FROM medicoes WHERE ($1::int IS NULL OR cidade_id = $1)",
      [null]
    );

    assert.strictEqual(rows.length, 2);
  });

  test("filtro opcional de cidade presente devolve só as medições daquela cidade", async () => {
    const cidadeA = await inserirCidade(pool, { uf: "II" });
    const cidadeB = await inserirCidade(pool, { uf: "JJ" });
    await inserirMedicao(pool, cidadeA);
    await inserirMedicao(pool, cidadeB);

    const { rows } = await pool.query(
      "SELECT cidade_id FROM medicoes WHERE ($1::int IS NULL OR cidade_id = $1)",
      [cidadeA]
    );

    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].cidade_id, cidadeA);
  });
}

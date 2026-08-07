// ============================================================
// Testes de integração: constraints da tabela medicoes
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

  test("inserir a mesma (cidade_id, medida_em) duas vezes deixa só 1 linha", async () => {
    const cidadeId = await inserirCidade(pool);
    const medidaEm = new Date("2026-01-01T12:00:00Z");

    await inserirMedicao(pool, cidadeId, { medidaEm });
    await inserirMedicao(pool, cidadeId, { medidaEm });

    const { rows } = await pool.query(
      "SELECT COUNT(*)::int AS total FROM medicoes WHERE cidade_id = $1",
      [cidadeId]
    );
    assert.strictEqual(rows[0].total, 1);
  });

  test("a segunda inserção da mesma (cidade_id, medida_em) não afeta nenhuma linha", async () => {
    const cidadeId = await inserirCidade(pool);
    const medidaEm = new Date("2026-01-01T12:00:00Z");

    await inserirMedicao(pool, cidadeId, { medidaEm });
    const idDaSegunda = await inserirMedicao(pool, cidadeId, { medidaEm });

    // null é o sinal (definido em ajuda/banco.js) de que o
    // ON CONFLICT DO NOTHING descartou a linha — RETURNING não
    // devolveu nada porque nada foi afetado.
    assert.strictEqual(idDaSegunda, null);
  });

  test("medições em horários diferentes da mesma cidade são inseridas normalmente", async () => {
    const cidadeId = await inserirCidade(pool);

    await inserirMedicao(pool, cidadeId, { medidaEm: new Date("2026-01-01T12:00:00Z") });
    await inserirMedicao(pool, cidadeId, { medidaEm: new Date("2026-01-01T13:00:00Z") });

    const { rows } = await pool.query(
      "SELECT COUNT(*)::int AS total FROM medicoes WHERE cidade_id = $1",
      [cidadeId]
    );
    assert.strictEqual(rows[0].total, 2);
  });

  test("apagar uma cidade apaga as medições dela (ON DELETE CASCADE)", async () => {
    const cidadeId = await inserirCidade(pool);
    await inserirMedicao(pool, cidadeId);

    await pool.query("DELETE FROM cidades WHERE id = $1", [cidadeId]);

    const { rows } = await pool.query(
      "SELECT COUNT(*)::int AS total FROM medicoes WHERE cidade_id = $1",
      [cidadeId]
    );
    assert.strictEqual(rows[0].total, 0);
  });

  test("apagar uma cidade não afeta as medições de outra", async () => {
    const cidadeA = await inserirCidade(pool, { uf: "AA" });
    const cidadeB = await inserirCidade(pool, { uf: "BB" });
    await inserirMedicao(pool, cidadeA);
    await inserirMedicao(pool, cidadeB);

    await pool.query("DELETE FROM cidades WHERE id = $1", [cidadeA]);

    const { rows } = await pool.query(
      "SELECT COUNT(*)::int AS total FROM medicoes WHERE cidade_id = $1",
      [cidadeB]
    );
    assert.strictEqual(rows[0].total, 1);
  });
}

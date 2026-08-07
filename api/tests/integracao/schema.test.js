// ============================================================
// Testes de integração: schema.sql + migrações
// ============================================================

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { criarPool, aplicarSchema, temBancoDeTeste } from "../ajuda/banco.js";

if (!temBancoDeTeste()) {
  test("testes de integração pulados: DATABASE_URL_TESTE não está definida", { skip: true }, () => {});
} else {
  let pool;

  before(async () => {
    pool = criarPool();
    await aplicarSchema(pool);
  });

  after(() => pool.end());

  test("schema.sql e as migrações aplicam do zero e criam as tabelas cidades e medicoes", async () => {
    const { rows } = await pool.query(`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name IN ('cidades', 'medicoes')
      ORDER BY table_name
    `);

    assert.deepStrictEqual(rows.map((r) => r.table_name), ["cidades", "medicoes"]);
  });

  test("UNIQUE (cidade_id, medida_em) existe em medicoes", async () => {
    const { rows } = await pool.query(`
      SELECT kcu.column_name
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
      WHERE tc.table_name = 'medicoes' AND tc.constraint_type = 'UNIQUE'
      ORDER BY kcu.ordinal_position
    `);

    assert.deepStrictEqual(rows.map((r) => r.column_name), ["cidade_id", "medida_em"]);
  });

  test("UNIQUE (uf) existe em cidades", async () => {
    const { rows } = await pool.query(`
      SELECT kcu.column_name
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
      WHERE tc.table_name = 'cidades' AND tc.constraint_name = 'cidades_uf_unica'
    `);

    assert.deepStrictEqual(rows.map((r) => r.column_name), ["uf"]);
  });

  test("regiao é NOT NULL em cidades", async () => {
    const { rows } = await pool.query(`
      SELECT is_nullable FROM information_schema.columns
      WHERE table_name = 'cidades' AND column_name = 'regiao'
    `);

    assert.strictEqual(rows[0].is_nullable, "NO");
  });
}

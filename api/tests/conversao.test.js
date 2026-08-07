// ============================================================
// Testes de api/src/util/conversao.js
// ============================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { paraNumero } from "../src/util/conversao.js";

test('"20.40" (string do NUMERIC do Postgres) vira o número 20.4, não a string', () => {
  const resultado = paraNumero("20.40");

  assert.strictEqual(typeof resultado, "number");
  assert.strictEqual(resultado, 20.4);
});

test("null continua null", () => {
  assert.strictEqual(paraNumero(null), null);
});

test("undefined vira null", () => {
  assert.strictEqual(paraNumero(undefined), null);
});

test('string vazia vira null, NÃO 0 — Number("") é 0, essa é a armadilha', () => {
  assert.strictEqual(paraNumero(""), null);
});

test('"0.00" (zero de verdade, vindo como string) continua sendo o número 0', () => {
  assert.strictEqual(paraNumero("0.00"), 0);
});

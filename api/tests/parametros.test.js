// ============================================================
// Testes de api/src/util/parametros.js
// ============================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { lerInteiro, lerIdOpcional } from "../src/util/parametros.js";

test('lerInteiro: "30" vira o número 30', () => {
  assert.strictEqual(lerInteiro("30", { padrao: 7, maximo: 365 }), 30);
});

test("lerInteiro: valor não numérico cai no padrão", () => {
  assert.strictEqual(lerInteiro("abc", { padrao: 7, maximo: 365 }), 7);
});

test("lerInteiro: zero cai no padrão", () => {
  assert.strictEqual(lerInteiro("0", { padrao: 7, maximo: 365 }), 7);
});

test("lerInteiro: negativo cai no padrão", () => {
  assert.strictEqual(lerInteiro("-5", { padrao: 7, maximo: 365 }), 7);
});

test("lerInteiro: valor acima do teto é limitado ao teto, não cai no padrão", () => {
  assert.strictEqual(lerInteiro("9999", { padrao: 7, maximo: 365 }), 365);
});

test("lerInteiro: undefined (parâmetro ausente) cai no padrão", () => {
  assert.strictEqual(lerInteiro(undefined, { padrao: 7, maximo: 365 }), 7);
});

test("lerInteiro: valor dentro do intervalo passa direto, sem arredondar nem alterar", () => {
  assert.strictEqual(lerInteiro("42", { padrao: 7, maximo: 365 }), 42);
});

test("lerIdOpcional: parâmetro ausente vira null e é considerado válido", () => {
  assert.deepStrictEqual(lerIdOpcional(undefined), { valor: null, valido: true });
});

test("lerIdOpcional: string vazia é tratada como ausente", () => {
  assert.deepStrictEqual(lerIdOpcional(""), { valor: null, valido: true });
});

test("lerIdOpcional: string numérica vira o número correspondente", () => {
  assert.deepStrictEqual(lerIdOpcional("3"), { valor: 3, valido: true });
});

test("lerIdOpcional: valor não numérico é reportado como inválido", () => {
  assert.strictEqual(lerIdOpcional("abc").valido, false);
});

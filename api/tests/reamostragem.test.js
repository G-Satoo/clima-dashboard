// ============================================================
// Testes de api/src/util/reamostragem.js
// ============================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { reamostrar } from "../src/util/reamostragem.js";

/**
 * `n` leituras com temperatura válida, cada uma marcada com a
 * própria POSIÇÃO no array (não confundir com um id arbitrário —
 * é a posição de verdade, a que reamostrar() enxerga).
 */
function leituras(n) {
  return Array.from({ length: n }, (_, posicao) => ({ posicao, temperatura: 20 + posicao }));
}

test("24 horários com intervalo 6 devolve 4 itens", () => {
  const { selecionadas } = reamostrar(leituras(24), 6);
  assert.strictEqual(selecionadas.length, 4);
});

test("24 horários com intervalo 6 pega as posições 0, 6, 12 e 18", () => {
  const { selecionadas } = reamostrar(leituras(24), 6);
  assert.deepStrictEqual(selecionadas.map((l) => l.posicao), [0, 6, 12, 18]);
});

test("intervalo 1 devolve todas as leituras", () => {
  const { selecionadas } = reamostrar(leituras(24), 1);
  assert.strictEqual(selecionadas.length, 24);
});

test("intervalo maior que o array devolve só 1 item (o primeiro)", () => {
  const { selecionadas } = reamostrar(leituras(24), 100);
  assert.deepStrictEqual(selecionadas.map((l) => l.posicao), [0]);
});

test("array vazio devolve lista vazia, sem lançar erro", () => {
  const { selecionadas, visitadas } = reamostrar([], 6);
  assert.deepStrictEqual(selecionadas, []);
  assert.strictEqual(visitadas, 0);
});

test("entrada com temperatura null é descartada da seleção", () => {
  const dados = leituras(12);
  dados[6].temperatura = null; // posição 6 é uma das visitadas com intervalo 3 (0,3,6,9)

  const { selecionadas } = reamostrar(dados, 3);
  assert.deepStrictEqual(selecionadas.map((l) => l.posicao), [0, 3, 9]);
});

test("um buraco não desloca o passo — a posição seguinte continua sendo i + intervalo original", () => {
  const dados = leituras(12);
  dados[3].temperatura = null; // buraco na 2ª posição visitada (0,3,6,9)

  const { selecionadas, visitadas } = reamostrar(dados, 3);

  // visitou 0, 3, 6 e 9 — 4 posições — mesmo com um buraco no meio
  assert.strictEqual(visitadas, 4);
  // a posição 6 continua sendo 6, não "desliza" pra 4 ou 5 pra compensar o buraco em 3
  assert.deepStrictEqual(selecionadas.map((l) => l.posicao), [0, 6, 9]);
});

// ============================================================
// Testes de web/src/util/coordenadas.js
//
// Testado a partir de api/tests/ mesmo — é JS puro, sem JSX e sem
// nada específico do Vite, então o runner do Node importa o
// arquivo do outro pacote direto, sem precisar de build nem de
// duplicar o arquivo.
// ============================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { formatarCoordenadas } from "../../web/src/util/coordenadas.js";

test("latitude negativa vira S", () => {
  assert.strictEqual(formatarCoordenadas(-23.5505, 0).startsWith("23.55 S"), true);
});

test("latitude positiva vira N", () => {
  assert.strictEqual(formatarCoordenadas(23.5505, 0).startsWith("23.55 N"), true);
});

test("longitude negativa vira O", () => {
  assert.strictEqual(formatarCoordenadas(0, -46.6333).endsWith("46.63 O"), true);
});

test("longitude positiva vira L", () => {
  assert.strictEqual(formatarCoordenadas(0, 46.6333).endsWith("46.63 L"), true);
});

test("latitude zero conta como N (código usa >=, não >)", () => {
  assert.strictEqual(formatarCoordenadas(0, -46.6333), "0.00 N  46.63 O");
});

test("longitude zero conta como L (mesma convenção)", () => {
  assert.strictEqual(formatarCoordenadas(-23.5505, 0), "23.55 S  0.00 L");
});

test("latitude null devolve mensagem de coordenadas indisponíveis", () => {
  assert.strictEqual(formatarCoordenadas(null, -46.6333), "coordenadas indisponíveis");
});

test("longitude null devolve mensagem de coordenadas indisponíveis", () => {
  assert.strictEqual(formatarCoordenadas(-23.5505, null), "coordenadas indisponíveis");
});

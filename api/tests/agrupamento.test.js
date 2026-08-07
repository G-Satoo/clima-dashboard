// ============================================================
// Testes de web/src/util/agrupamento.js
// ============================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { agruparPorRegiao } from "../../web/src/util/agrupamento.js";

test("cidades da mesma região caem no mesmo grupo", () => {
  const cidades = [
    { id: 1, regiao: "Sul", nome: "Curitiba" },
    { id: 2, regiao: "Sul", nome: "Porto Alegre" },
  ];

  const grupos = agruparPorRegiao(cidades);

  assert.strictEqual(grupos.length, 1);
  assert.deepStrictEqual(grupos[0].cidades.map((c) => c.nome), ["Curitiba", "Porto Alegre"]);
});

test("respeita a ordem de chegada das regiões — nunca reordena alfabeticamente", () => {
  const cidades = [
    { id: 1, regiao: "Sul", nome: "Curitiba" },
    { id: 2, regiao: "Norte", nome: "Belém" },
  ];

  const grupos = agruparPorRegiao(cidades);

  // "Sul" vem depois de "Norte" no alfabeto, mas chegou primeiro na
  // lista — se o resultado saísse ["Norte", "Sul"], seria porque a
  // função reordenou por conta própria.
  assert.deepStrictEqual(grupos.map((g) => g.regiao), ["Sul", "Norte"]);
});

test("uma região sem nenhuma cidade não aparece no resultado", () => {
  const cidades = [{ id: 1, regiao: "Sul", nome: "Curitiba" }];

  const grupos = agruparPorRegiao(cidades);

  assert.strictEqual(grupos.length, 1);
});

test("lista vazia devolve lista de grupos vazia, sem lançar erro", () => {
  assert.deepStrictEqual(agruparPorRegiao([]), []);
});

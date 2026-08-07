// ============================================================
// Testes de integração: rotas HTTP de /api/cidades
//
// Sobe o app Express de verdade (app.listen(0), porta efêmera) e
// bate com fetch — exercita Express + validação + SQL juntos, do
// jeito que um cliente real bateria.
// ============================================================

import "../ajuda/ambiente-teste.js";
import { test, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { app } from "../../src/server.js";
import { iniciarServidorDeTeste, pararServidorDeTeste } from "../ajuda/servidor.js";
import { criarPool, aplicarSchema, limpar, temBancoDeTeste, inserirCidade } from "../ajuda/banco.js";

if (!temBancoDeTeste()) {
  test("testes de integração pulados: DATABASE_URL_TESTE não está definida", { skip: true }, () => {});
} else {
  let pool, servidor, url;

  before(async () => {
    pool = criarPool();
    await aplicarSchema(pool);
    ({ servidor, url } = await iniciarServidorDeTeste(app));
  });

  beforeEach(() => limpar(pool));

  after(async () => {
    await pararServidorDeTeste(servidor);
    await pool.end();
  });

  test("GET /api/cidades devolve 200 e uma lista no formato esperado", async () => {
    await inserirCidade(pool, { uf: "AA", nome: "Cidade Um" });

    const resposta = await fetch(`${url}/api/cidades`);
    const corpo = await resposta.json();

    assert.strictEqual(resposta.status, 200);
    assert.strictEqual(Array.isArray(corpo), true);
    assert.strictEqual(corpo.length, 1);
    assert.strictEqual(corpo[0].nome, "Cidade Um");
    assert.ok("ativa" in corpo[0]);
    assert.ok("uf" in corpo[0]);
  });

  test("GET /api/cidades/9999 (id inexistente) devolve 404", async () => {
    const resposta = await fetch(`${url}/api/cidades/9999`);
    assert.strictEqual(resposta.status, 404);
  });

  test("GET /api/cidades/abc (id não numérico) devolve 400", async () => {
    const resposta = await fetch(`${url}/api/cidades/abc`);
    assert.strictEqual(resposta.status, 400);
  });

  test('GET /api/cidades/resumo não é capturado pela rota "/:id"', async () => {
    // Se "/resumo" fosse interpretado como :id, a rota tentaria
    // parseInt("resumo"), que é NaN, e devolveria 400. 200 só é
    // possível se a rota "/resumo" (declarada antes) respondeu.
    const resposta = await fetch(`${url}/api/cidades/resumo`);
    assert.strictEqual(resposta.status, 200);
  });

  test("PATCH /api/cidades/ativas com ids não sendo um array devolve 400", async () => {
    const resposta = await fetch(`${url}/api/cidades/ativas`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: "não é um array" }),
    });

    assert.strictEqual(resposta.status, 400);
  });
}

// ============================================================
// Testes de integração: PATCH /api/cidades/ativas
//
// Dois testes sobem o app de verdade e batem com fetch — são
// seguros porque toda cidade envolvida já tem medição, então a
// rota nunca encontra ninguém pra importar histórico e não chama
// a Open-Meteo. Os outros dois testam a query de detecção
// (LEFT JOIN ... WHERE m.id IS NULL) direto no banco, sem passar
// pela rota — são justamente os casos em que a rota DISPARARIA a
// importação de verdade, e nada aqui pode tocar rede externa.
// ============================================================

import "../ajuda/ambiente-teste.js";
import { test, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { app } from "../../src/server.js";
import { iniciarServidorDeTeste, pararServidorDeTeste } from "../ajuda/servidor.js";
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

  test("PATCH /api/cidades/ativas ativa as da lista e desativa todas as outras, numa transação", async () => {
    const a = await inserirCidade(pool, { uf: "AA", ativa: true });
    const b = await inserirCidade(pool, { uf: "BB", ativa: false });
    const c = await inserirCidade(pool, { uf: "CC", ativa: true });

    // todas já têm medição — a rota não acha ninguém pra importar
    // histórico, então não dispara nada em segundo plano
    await inserirMedicao(pool, a);
    await inserirMedicao(pool, b);
    await inserirMedicao(pool, c);

    const resposta = await fetch(`${url}/api/cidades/ativas`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: [b] }),
    });

    assert.strictEqual(resposta.status, 200);

    const { rows } = await pool.query("SELECT id, ativa FROM cidades ORDER BY id");
    const porId = Object.fromEntries(rows.map((r) => [r.id, r.ativa]));

    assert.strictEqual(porId[a], false);
    assert.strictEqual(porId[b], true);
    assert.strictEqual(porId[c], false);
  });

  test("quando ninguém precisa de histórico, a resposta traz importando vazio", async () => {
    const a = await inserirCidade(pool, { uf: "AA" });
    await inserirMedicao(pool, a);

    const resposta = await fetch(`${url}/api/cidades/ativas`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: [a] }),
    });

    const corpo = await resposta.json();
    assert.deepStrictEqual(corpo.importando, []);
  });

  test("PATCH /api/cidades/ativas com array vazio devolve 400 e não altera nada no banco", async () => {
    const cidadeId = await inserirCidade(pool, { uf: "AA", ativa: true });

    const resposta = await fetch(`${url}/api/cidades/ativas`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: [] }),
    });

    assert.strictEqual(resposta.status, 400);

    const { rows } = await pool.query("SELECT ativa FROM cidades WHERE id = $1", [cidadeId]);
    assert.strictEqual(rows[0].ativa, true);
  });

  // A partir daqui: SQL direto, sem passar pela rota — são
  // exatamente os cenários em que a rota de verdade dispararia
  // importarHistorico() (chamada real à Open-Meteo).

  test("LEFT JOIN ... WHERE m.id IS NULL detecta corretamente quem não tem nenhuma medição", async () => {
    const semHistorico = await inserirCidade(pool, { uf: "AA" });
    const comHistorico = await inserirCidade(pool, { uf: "BB" });
    await inserirMedicao(pool, comHistorico);

    const { rows } = await pool.query(
      `
      SELECT c.id
      FROM cidades c
      LEFT JOIN medicoes m ON m.cidade_id = c.id
      WHERE c.id = ANY($1::int[]) AND m.id IS NULL
      `,
      [[semHistorico, comHistorico]]
    );

    assert.deepStrictEqual(rows.map((r) => r.id), [semHistorico]);
  });

  test("caso capcioso: uma cidade ativada que já tinha medições NÃO entra na lista de importação", async () => {
    const cidadeId = await inserirCidade(pool, { uf: "AA" });
    await inserirMedicao(pool, cidadeId);

    const { rows } = await pool.query(
      `
      SELECT c.id
      FROM cidades c
      LEFT JOIN medicoes m ON m.cidade_id = c.id
      WHERE c.id = ANY($1::int[]) AND m.id IS NULL
      `,
      [[cidadeId]]
    );

    assert.strictEqual(rows.length, 0);
  });
}

// ============================================================
// Testes da trava de concorrência da coleta
// (api/src/servicos/estadoColeta.js)
//
// Cada teste cria sua PRÓPRIA trava com criarTravaColeta() — não
// disputa o singleton que o servidor de verdade usa, então a ordem
// dos testes não importa e um teste não pode "vazar" estado pro
// próximo.
// ============================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { criarTravaColeta, INTERVALO_MINIMO_MANUAL_SEGUNDOS } from "../src/servicos/estadoColeta.js";

test("uma trava nova aceita a primeira coleta", () => {
  const trava = criarTravaColeta();
  assert.strictEqual(trava.iniciar(), true);
});

test("segunda chamada enquanto a primeira ainda está rodando é rejeitada", () => {
  const trava = criarTravaColeta();
  trava.iniciar();

  assert.strictEqual(trava.iniciar(), false);
});

test("depois de terminar com sucesso, a trava aceita uma nova coleta", () => {
  const trava = criarTravaColeta();
  trava.iniciar();
  trava.finalizar({ executadaEm: new Date() });

  assert.strictEqual(trava.iniciar(), true);
});

test("se a coleta lançar erro, falhou() libera a trava mesmo assim", () => {
  const trava = criarTravaColeta();
  trava.iniciar();
  trava.falhou();

  assert.strictEqual(trava.estaEmAndamento(), false);
});

test("depois de liberada por falha, a trava aceita uma nova coleta", () => {
  const trava = criarTravaColeta();
  trava.iniciar();
  trava.falhou();

  assert.strictEqual(trava.iniciar(), true);
});

test("sem nenhuma coleta ainda, o tempo decorrido é Infinity (não bloqueia a primeira)", () => {
  const trava = criarTravaColeta();
  assert.strictEqual(trava.segundosDesdeUltimaColeta(), Infinity);
});

test("logo depois de uma coleta, o tempo decorrido fica abaixo do intervalo mínimo", () => {
  const trava = criarTravaColeta();
  trava.iniciar();
  trava.finalizar({ executadaEm: new Date() });

  assert.ok(trava.segundosDesdeUltimaColeta() < INTERVALO_MINIMO_MANUAL_SEGUNDOS);
});

test("passado o intervalo mínimo, o tempo decorrido já não bloqueia mais", () => {
  const trava = criarTravaColeta();
  trava.iniciar();
  // simula uma coleta que terminou há 61s, sem esperar 61s de verdade
  trava.finalizar({ executadaEm: new Date(Date.now() - 61_000) });

  assert.ok(trava.segundosDesdeUltimaColeta() >= INTERVALO_MINIMO_MANUAL_SEGUNDOS);
});

test("falhou() não atualiza a última coleta (não conta como coleta bem-sucedida)", () => {
  const trava = criarTravaColeta();
  trava.iniciar();
  trava.falhou();

  assert.strictEqual(trava.obterUltimaColeta(), null);
});

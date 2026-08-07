// ============================================================
// Efeito colateral: aponta process.env.DATABASE_URL para o banco
// de teste ANTES de qualquer outro módulo (como db/pool.js) ler
// essa variável.
//
// Import ESM estático é avaliado na ordem em que aparece no
// arquivo — por isso basta importar isto ANTES de importar
// server.js/app.js num teste: este arquivo termina de rodar
// primeiro, e só depois o pool é construído com a URL certa.
//
// Não faz nada (nem lança erro) se DATABASE_URL_TESTE não estiver
// definida — esse é o estado "sem banco de teste configurado", e
// quem importa isto decide se pula os testes checando
// temBancoDeTeste() separadamente. Só lança erro no caso perigoso:
// URL definida apontando para a porta do banco de desenvolvimento.
// ============================================================

import { temBancoDeTeste, validarUrlDeTeste } from "./banco.js";

if (temBancoDeTeste()) {
  validarUrlDeTeste(process.env.DATABASE_URL_TESTE);
  process.env.DATABASE_URL = process.env.DATABASE_URL_TESTE;
}

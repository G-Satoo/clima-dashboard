// ============================================================
// Servidor da API
//
// Rode com:  npm run dev
// Abre em:   http://localhost:3001
//
// `app` é exportado separado do `.listen()` — os testes de
// integração importam `app` e sobem um servidor efêmero numa
// porta aleatória (app.listen(0)) contra o banco de teste, sem
// disputar a porta 3001 nem depender do processo de dev.
// ============================================================

import express from "express";
import cors from "cors";
import "dotenv/config";
import { fileURLToPath } from "node:url";

import { pool } from "../db/pool.js";
import rotasCidades from "./rotas/cidades.js";
import rotasMedicoes from "./rotas/medicoes.js";
import rotasColeta from "./rotas/coleta.js";
import rotasImportacao from "./rotas/importacao.js";
import { iniciarAgendador } from "./agendador.js";

export const app = express();

// ----- Middlewares -----
// Middleware é uma função que roda ANTES das rotas, em toda
// requisição. Serve para preparar coisas que todas precisam.

// Permite que o React (que vai rodar em outra porta) chame esta API.
// Sem isso o navegador bloqueia por política de mesma origem.
app.use(cors());

// Lê corpo de requisição em JSON e coloca em req.body.
app.use(express.json());

// Log simples de cada requisição, para você ver o que chega.
app.use((req, res, next) => {
  console.log(`${req.method} ${req.url}`);
  next(); // sem o next(), a requisição trava aqui
});

// ----- Rotas -----

// Verifica se a API e o banco estão de pé. Endpoint padrão em
// qualquer serviço; serviços de deploy usam para monitorar.
app.get("/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", banco: "conectado" });
  } catch (erro) {
    res.status(503).json({ status: "erro", banco: "indisponível" });
  }
});

app.use("/api/cidades", rotasCidades);
app.use("/api/medicoes", rotasMedicoes);
app.use("/api/coletar", rotasColeta);
app.use("/api", rotasImportacao);

// Nenhuma rota bateu: 404
app.use((req, res) => {
  res.status(404).json({ erro: "Rota não encontrada" });
});

// ----- Tratamento de erro -----
// Middleware de erro tem 4 parâmetros. É assim que o Express o
// reconhece. Qualquer erro lançado nas rotas cai aqui.
app.use((erro, req, res, next) => {
  console.error("Erro não tratado:", erro);
  res.status(500).json({ erro: "Erro interno do servidor" });
});

// Só sobe o servidor de verdade (porta fixa, agendador rodando)
// quando este arquivo é executado diretamente (node src/server.js).
// Um teste que só quer importar `app` não deve abrir a porta 3001
// nem disparar coleta automática contra a Open-Meteo.
const executadoDiretamente = process.argv[1] === fileURLToPath(import.meta.url);

if (executadoDiretamente) {
  const PORTA = process.env.PORT || 3001;

  app.listen(PORTA, () => {
    console.log(`\nAPI rodando em http://localhost:${PORTA}`);
    console.log(`Teste: http://localhost:${PORTA}/health\n`);
  });

  iniciarAgendador();
}

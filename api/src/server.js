// ============================================================
// Servidor da API
//
// Rode com:  npm run dev
// Abre em:   http://localhost:3001
// ============================================================

import express from "express";
import cors from "cors";
import "dotenv/config";

import { pool } from "../db/pool.js";
import rotasCidades from "./rotas/cidades.js";
import rotasMedicoes from "./rotas/medicoes.js";

const app = express();
const PORTA = process.env.PORT || 3001;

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

app.listen(PORTA, () => {
  console.log(`\nAPI rodando em http://localhost:${PORTA}`);
  console.log(`Teste: http://localhost:${PORTA}/health\n`);
});

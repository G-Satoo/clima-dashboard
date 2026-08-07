// ============================================================
// Ajuda para os testes de integração: banco de teste
//
// Todo teste de integração fala com um Postgres de verdade — este
// arquivo é o único lugar que sabe como conectar nele, aplicar o
// schema e limpar as tabelas entre testes.
// ============================================================

import "dotenv/config"; // garante que .env já foi lido antes de qualquer coisa checar DATABASE_URL_TESTE
import pg from "pg";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RAIZ_API = path.resolve(__dirname, "../..");

export function temBancoDeTeste() {
  return Boolean(process.env.DATABASE_URL_TESTE);
}

/**
 * Trava de segurança: NUNCA rodar os testes de integração contra o
 * banco de desenvolvimento. A porta 5433 é do serviço "db" do
 * docker-compose.yml — se DATABASE_URL_TESTE apontar pra lá, os
 * TRUNCATEs desse arquivo apagariam dado de verdade.
 *
 * Não reclama de URL ausente — isso é "sem banco de teste
 * configurado", um estado normal que temBancoDeTeste() já cobre.
 * Só lança erro para o caso perigoso: URL presente e apontando pro
 * lugar errado.
 */
export function validarUrlDeTeste(url) {
  if (!url) return;

  if (url.includes(":5433")) {
    throw new Error(
      "DATABASE_URL_TESTE aponta para a porta 5433 — essa é a porta do banco de " +
      "DESENVOLVIMENTO (docker-compose.yml, serviço \"db\"). Os testes de integração " +
      "fazem TRUNCATE nas tabelas; isso apagaria dado de verdade. Aponte para a porta " +
      "5434 (serviço \"db-teste\") em vez disso."
    );
  }
}

export function criarPool() {
  const url = process.env.DATABASE_URL_TESTE;

  if (!url) {
    throw new Error(
      "DATABASE_URL_TESTE não está definida. Chame temBancoDeTeste() antes de " +
      "criarPool() para decidir se os testes devem rodar ou pular."
    );
  }

  validarUrlDeTeste(url);

  return new pg.Pool({ connectionString: url });
}

/**
 * Aplica o schema do zero e depois as migrações em ordem — os
 * MESMOS arquivos que rodam num clone novo do projeto (schema.sql)
 * e numa atualização de um banco já existente (migrações). Isso
 * também é o teste de "schema e migrações aplicam sem erro": se
 * algum arquivo tiver SQL inválido, esta chamada rejeita.
 */
export async function aplicarSchema(pool) {
  const schema = readFileSync(path.join(RAIZ_API, "db/schema.sql"), "utf8");
  await pool.query(schema);

  const pastaMigracoes = path.join(RAIZ_API, "db/migracoes");
  const arquivos = readdirSync(pastaMigracoes)
    .filter((nome) => nome.endsWith(".sql"))
    .sort();

  for (const arquivo of arquivos) {
    const sql = readFileSync(path.join(pastaMigracoes, arquivo), "utf8");
    await pool.query(sql);
  }
}

/**
 * Limpa todas as tabelas entre testes. RESTART IDENTITY zera os
 * SERIAL (senão os ids só crescem de teste pra teste, dificultando
 * comparar valores fixos); CASCADE arrasta medicoes junto quando
 * trunca cidades, por causa da FK.
 */
export async function limpar(pool) {
  await pool.query("TRUNCATE TABLE medicoes, cidades RESTART IDENTITY CASCADE");
}

/**
 * Insere uma cidade de teste e devolve o id. Sobrescreva só o que
 * precisar — mas repare que "nome" tem UNIQUE (nome, pais): o
 * padrão usa o "uf" pra ficar distinto sozinho, então basta variar
 * o uf entre cidades no mesmo teste (não precisa repetir o nome).
 */
export async function inserirCidade(pool, dados = {}) {
  const uf = dados.uf ?? "ZZ";

  const cidade = {
    nome: `Cidade ${uf}`,
    estado: "Estado Teste",
    pais: "Brasil",
    uf,
    latitude: -10,
    longitude: -40,
    regiao: "Nordeste",
    ordem: 1,
    ativa: true,
    ...dados,
  };

  const { rows } = await pool.query(
    `
    INSERT INTO cidades (nome, estado, pais, uf, latitude, longitude, regiao, ordem, ativa)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    RETURNING id
    `,
    [
      cidade.nome,
      cidade.estado,
      cidade.pais,
      cidade.uf,
      cidade.latitude,
      cidade.longitude,
      cidade.regiao,
      cidade.ordem,
      cidade.ativa,
    ]
  );

  return rows[0].id;
}

/**
 * Insere uma medição de teste. Devolve o id inserido, ou null
 * quando o ON CONFLICT (cidade_id, medida_em) descartou a linha —
 * é assim que os testes de duplicidade enxergam "não inseriu".
 */
export async function inserirMedicao(pool, cidadeId, dados = {}) {
  const medicao = {
    medidaEm: new Date(),
    temperatura: 25,
    sensacao: 25,
    umidade: 60,
    vento: 10,
    codigoTempo: 0,
    ehDia: true,
    ...dados,
  };

  const { rows } = await pool.query(
    `
    INSERT INTO medicoes (cidade_id, medida_em, temperatura, sensacao, umidade, vento, codigo_tempo, eh_dia)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    ON CONFLICT (cidade_id, medida_em) DO NOTHING
    RETURNING id
    `,
    [
      cidadeId,
      medicao.medidaEm,
      medicao.temperatura,
      medicao.sensacao,
      medicao.umidade,
      medicao.vento,
      medicao.codigoTempo,
      medicao.ehDia,
    ]
  );

  return rows[0]?.id ?? null;
}

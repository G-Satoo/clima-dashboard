# Clima Dashboard

Dashboard de clima: coleta e importa dados da Open-Meteo, guarda em
Postgres, mostra num painel React estilo "barógrafo".

- `api/` — Express + Postgres (coleta, importação de histórico, rotas)
- `web/` — React + Vite (o painel)

## Rodando o projeto

```bash
docker compose up -d          # sobe o Postgres de desenvolvimento (porta 5433) e o Adminer
cd api && npm install && npm run dev     # API em http://localhost:3001
cd web && npm install && npm run dev     # painel em http://localhost:5173
```

Copie `api/.env.example` para `api/.env` antes de rodar a API.

## Testes

Dois conjuntos, propositalmente separados: os de **unidade** são
funções puras, rodam em milissegundos e não tocam banco nem rede; os
de **integração** batem num Postgres de verdade e existem porque
muito bug (constraint errada, JOIN que troca `NULL` por linha
sumida, transação que não é atômica) só aparece com o banco de
verdade no meio.

### Testes de unidade

```bash
cd api
npm test
```

Não precisam de nada rodando além do Node. Cobrem validação de
parâmetros (`src/util/parametros.js`), conversão de NUMERIC do
Postgres (`src/util/conversao.js`), a reamostragem do importador
(`src/util/reamostragem.js`), a trava de concorrência da coleta
(`src/servicos/estadoColeta.js`) e dois utilitários do frontend
(`web/src/util/coordenadas.js` e `agrupamento.js` — testados a
partir daqui mesmo, são JS puro sem JSX).

### Testes de integração

Precisam de um Postgres à parte — **nunca** o de desenvolvimento.
Suba o banco de teste (efêmero, sem volume, porta 5434):

```bash
docker compose --profile teste up -d db-teste
```

Espere ficar saudável (`docker compose ps` mostra `healthy`) e rode:

```bash
cd api
npm run test:integracao
```

Isso aplica `db/schema.sql` e as migrações de `db/migracoes/` do
zero no banco de teste — é o próprio teste validando que elas
rodam sem erro — e depois limpa as tabelas (`TRUNCATE ... RESTART
IDENTITY CASCADE`) antes de cada teste, então a ordem entre eles
não importa.

Cobrem: as constraints do schema, `ON CONFLICT` e `ON DELETE
CASCADE` em `medicoes`, as consultas por trás de `GET /api/cidades`
e `GET /api/medicoes/diario` (`DISTINCT ON`, `LEFT JOIN`,
`make_interval`, filtro opcional) número por número, a transação de
`PATCH /api/cidades/ativas` e a detecção de quem precisa de
histórico, e as rotas HTTP (`GET`/`PATCH` em `/api/cidades`, os
códigos 400/404, a armadilha da ordem de rotas em `/resumo` vs
`/:id`).

Sem `DATABASE_URL_TESTE` configurada (veja `api/.env.example`), os
testes de integração **pulam** com uma mensagem clara — não
quebram, e nunca inventam sozinhos apontar para o banco de dev.

**Trava de segurança:** se `DATABASE_URL_TESTE` apontar para a porta
5433 (a do banco de desenvolvimento), os testes abortam na hora com
um erro explícito, antes de rodar qualquer `TRUNCATE`. O banco de
teste roda numa porta separada (5434) e sem volume nomeado — cai
tudo quando o container é recriado.

Quando terminar:

```bash
docker compose --profile teste down
```

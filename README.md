# Clima Dashboard

Coleta o clima atual e o histórico de capitais brasileiras na
Open-Meteo, guarda em Postgres e mostra num painel React com cara de
barógrafo — o instrumento de estação meteorológica que registra a
curva de temperatura em papel.

`Node 22` · `React 18` · `PostgreSQL 16` · `Docker Compose` · `71 testes (44 unidade + 27 integração)`

![Captura do dashboard](captura.png)

## O que é

Um painel para acompanhar temperatura, sensação térmica, umidade e
vento de localidades escolhidas entre as 27 capitais do Brasil, com
histórico diário (média/mínima/máxima) em gráfico. A coleta roda
sozinha a cada 30 minutos; ativar uma localidade nova importa 90
dias de histórico automaticamente, em vez de nascer com o gráfico vazio.

Não é um produto — é um projeto de estudo sobre escrever a própria
camada de SQL, testar contra banco de verdade e desenhar uma
interface sem depender de biblioteca de componentes. O banco de
desenvolvimento hoje tem 27 localidades e mais de 10 mil medições acumuladas.

## Arquitetura

```
 Open-Meteo  -->  coletor.js (30/30min)  -->  Postgres :5433 [Docker, volume]
 (previsão)       importador.js (sob demanda)        ^
                                                      | SQL na mão, $1/$2
                                              API REST :3001 [Express]
                                                      ^
                                                      | fetch (web/src/api.js)
                                              React + Vite :5173

 Adminer :8080 [Docker] --> Postgres :5433 (interface web pra rodar SQL)
 Postgres de teste :5434 [Docker, tmpfs, efêmero] --> só com --profile teste
```

## Stack

- **API**: Node.js + Express, `pg` (node-postgres), `cors`, `dotenv`
- **Painel**: React 18 + Vite + Recharts
- **Banco**: PostgreSQL 16, via Docker Compose
- **Testes**: `node:test` (nativo)

O que não usei, de propósito:

- **Sem ORM** — SQL à mão com `$1`/`$2`. Queria controlar a query
  (`DISTINCT ON`, `LEFT JOIN`, `make_interval`) e entender o plano,
  não traduzir isso pra API de um ORM.
- **Sem Jest/Vitest** — `node:test` já cobre o que este projeto
  precisa, sem dependência nova.
- **Sem Tailwind** — CSS à mão (`estilos.css`). A estética "papel
  milimetrado" (grade fina, tinta, sem cantos arredondados) é
  específica demais pra ganhar algo de um framework utilitário.

## Como rodar

Pré-requisitos: Node 18+ (testado com 22.20), Docker Desktop aberto.
Precisa de 2 terminais abertos ao mesmo tempo (API e painel); um
terceiro qualquer serve só pro setup e pode fechar depois.

1. Clonar:
   ```
   git clone https://github.com/G-Satoo/clima-dashboard.git && cd clima-dashboard
   ```
2. Subir Postgres de desenvolvimento + Adminer (fica em segundo plano):
   ```
   docker compose up -d
   ```
3. Configurar e instalar a API:
   ```
   cd api && cp .env.example .env && npm install
   ```
4. Popular o histórico (chama a Open-Meteo de verdade; num banco
   novo só as 10 capitais que já nascem ativas, ~35s):
   ```
   npm run importar
   ```
5. Subir a API — **deixe este terminal aberto**:
   ```
   npm run dev
   ```
6. Em outro terminal, configurar e subir o painel — **deixe aberto também**:
   ```
   cd web && npm install && npm run dev
   ```
7. Abrir:
   - http://localhost:5173 — o painel
   - http://localhost:3001/health — confirma que a API está de pé
   - http://localhost:8080 — Adminer (servidor `db`, usuário `clima`, senha `clima123`, banco `clima`)

## Aviso sobre a porta 5433

O Postgres do Docker usa a porta **5433**, não 5432. Se você já tem
um Postgres nativo instalado, ele ocupa a 5432 e **responde
primeiro** — a API autentica no banco errado e o erro parece senha
incorreta, quando na verdade é porta errada. Se a API não conectar,
confira a porta em `api/.env` antes de desconfiar da senha.

## Endpoints

| Método | Rota | Parâmetros | Devolve |
|---|---|---|---|
| GET | `/api/cidades` | `?todas=true` opcional | localidades com última medição — só ativas por padrão |
| GET | `/api/cidades/:id` | — | uma localidade |
| GET | `/api/cidades/resumo` | `?dias=30` | média/mín/máx por localidade no período |
| PATCH | `/api/cidades/:id` | body `{ ativa }` | liga/desliga a coleta de uma localidade |
| PATCH | `/api/cidades/ativas` | body `{ ids: number[] }` | substitui em lote quais localidades estão ativas |
| GET | `/api/medicoes` | `?cidade=&dias=7` | leituras brutas, até 500 |
| GET | `/api/medicoes/diario` | `?cidade=&dias=30` | média/mín/máx por dia |
| POST | `/api/coletar` | — | dispara coleta manual (leitura atual) |
| GET | `/api/coletar/status` | — | estado da coleta em andamento |
| POST | `/api/importar` | body `{ dias?, intervalo? }` | importa histórico de quem está desatualizado |
| GET | `/api/importacao/status` | — | progresso da importação em andamento |
| GET | `/health` | — | status da API e do banco |

Exemplo real de `GET /api/cidades` (um item, resumido):

```json
{
  "id": 18, "nome": "Belém", "uf": "PA", "regiao": "Norte",
  "ativa": true, "latitude": "-1.4558", "temperatura": "30.70",
  "umidade": 65, "medida_em": "2026-08-07T20:00:00.000Z"
}
```

`latitude` e `temperatura` chegam como **string** — ver "Decisões
técnicas" abaixo.

## Banco

Duas tabelas. `cidades`: nome, UF (único), latitude/longitude,
região e um `ativa` que decide quem o coletor consulta. `medicoes`:
uma leitura por linha, ligada por `cidade_id` (`ON DELETE CASCADE`),
com `UNIQUE (cidade_id, medida_em)` pro coletor rodar de novo sem duplicar.

Mudança de estrutura entra em `db/migracoes/`, nunca em
`db/schema.sql`: o schema só roda quando o volume do Postgres nasce
**vazio** — editá-lo não afeta um banco que já tem dado, e recriar o
volume pra forçar apagaria o histórico. `schema.sql` fica só pra
descrever o estado final, pra quem clona do zero.

## Testes

```
cd api
npm test                  # unidade — 44 testes, sem Docker, ~0,1s
npm run test:integracao   # integração — 27 testes, precisa do banco de teste
```

Integração precisa de um Postgres à parte, nunca o de
desenvolvimento — suba antes com `docker compose --profile teste up
-d db-teste`. Sobe na porta **5434** em `tmpfs`: sem volume, cada
reinício nasce vazio e os próprios testes aplicam `schema.sql` e as
migrações, validando que rodam sem erro. Sem `DATABASE_URL_TESTE`
configurada, os testes **pulam** com mensagem clara; se ela apontar
pra porta 5433 (o banco de dev), eles abortam antes de qualquer `TRUNCATE`.

Unidade cobre validação de parâmetros, conversão de `NUMERIC`,
reamostragem do importador, trava de concorrência da coleta e dois
utilitários do frontend. Integração cobre constraints do schema,
`ON CONFLICT`/`ON DELETE CASCADE`, as consultas do dashboard
(`DISTINCT ON`, `LEFT JOIN`, `make_interval`) número por número, a
transação de `PATCH /api/cidades/ativas` e as rotas HTTP reais.

## Decisões técnicas

- **SQL na mão com `$1`/`$2`, não ORM** → controle direto da query;
  um ORM esconderia a parte que eu queria escrever.
- **Reamostragem de 6 em 6h no importador, não de hora em hora** →
  hora em hora seriam ~60 mil linhas em 90 dias × 27 cidades; de 6
  em 6h a curva diária ainda fica clara.
- **Trava em memória, não fila** → um processo Node só, um usuário
  local; fila resolveria uma disputa que não existe aqui.
- **`NUMERIC` do Postgres chega como string no JS** → o driver `pg`
  faz isso pra não perder precisão; API e frontend convertem com
  `Number()` explicitamente, nunca supõem que já veio número.
- **Interface diz "localidade", banco diz "cidade"** → a tabela
  nasceu só com capitais brasileiras; renomear a coluna seria
  migração sem ganho real, e "localidade" descreve melhor o conceito
  atual pra quem usa a tela.

## O que os testes encontraram

- **`paraNumero("")` devolvia `0`, não `null`.** `Number("")` é `0`
  em JS, não `NaN` — passa batido porque o Postgres nunca manda `""`
  pra essas colunas nos dados reais.
- **A proteção contra rodar integração no banco de dev estava
  inoperante.** O código checava `DATABASE_URL_TESTE` antes do
  `dotenv` carregar o `.env`, então a troca de URL nunca acontecia e
  o pool real ficava apontado pro banco errado — só apareceu rodando
  os dois bancos ao mesmo tempo.

## Próximos passos

- [ ] Página de detalhe por localidade (hoje o gráfico só mostra o período selecionado)
- [ ] Paginação em `GET /api/medicoes` (hoje corta em 500 sem avisar)
- [ ] Autenticação, antes de expor a API fora da rede local
- [ ] CI rodando os testes de unidade a cada push
- [ ] Deploy real (hoje só roda localmente via Docker Compose)

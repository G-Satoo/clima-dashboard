-- ============================================================
-- Estrutura do banco — Clima Dashboard
--
-- Rode este arquivo UMA VEZ para criar as tabelas.
-- Ele apaga tudo antes de recriar, então cuidado ao rodar de
-- novo depois que já tiver dados que você queira manter.
-- ============================================================

DROP TABLE IF EXISTS medicoes;
DROP TABLE IF EXISTS cidades;

-- ------------------------------------------------------------
-- Cidades que estamos monitorando
-- ------------------------------------------------------------
CREATE TABLE cidades (
  id         SERIAL PRIMARY KEY,
  nome       TEXT NOT NULL,
  estado     TEXT,
  pais       TEXT NOT NULL,
  latitude   NUMERIC(8, 4) NOT NULL,
  longitude  NUMERIC(8, 4) NOT NULL,
  criada_em  TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Impede cadastrar a mesma cidade duas vezes
  UNIQUE (nome, pais)
);

-- ------------------------------------------------------------
-- Cada leitura do tempo, gravada pelo coletor
-- ------------------------------------------------------------
CREATE TABLE medicoes (
  id            BIGSERIAL PRIMARY KEY,

  -- Liga a medição à cidade. Se a cidade for apagada,
  -- as medições dela vão junto (ON DELETE CASCADE).
  cidade_id     INTEGER NOT NULL REFERENCES cidades(id) ON DELETE CASCADE,

  medida_em     TIMESTAMPTZ NOT NULL,
  temperatura   NUMERIC(5, 2) NOT NULL,
  sensacao      NUMERIC(5, 2),
  umidade       SMALLINT,
  vento         NUMERIC(5, 2),
  codigo_tempo  SMALLINT,
  eh_dia        BOOLEAN,

  -- Se o coletor rodar duas vezes no mesmo horário, a segunda
  -- inserção é descartada em vez de duplicar o dado.
  UNIQUE (cidade_id, medida_em)
);

-- Índice para as consultas do dashboard, que sempre filtram por
-- cidade e ordenam por data. Sem ele o banco varre a tabela toda.
CREATE INDEX idx_medicoes_cidade_data
  ON medicoes (cidade_id, medida_em DESC);

-- ------------------------------------------------------------
-- Cidades iniciais
-- Escolhidas para dar variedade: fusos diferentes, hemisférios
-- diferentes e climas diferentes. Isso deixa os gráficos
-- interessantes desde o começo.
-- ------------------------------------------------------------
INSERT INTO cidades (nome, estado, pais, latitude, longitude) VALUES
  ('São Paulo',   'São Paulo',        'Brasil',        -23.5505,  -46.6333),
  ('Manaus',      'Amazonas',         'Brasil',         -3.1190,  -60.0217),
  ('Porto Alegre','Rio Grande do Sul','Brasil',        -30.0346,  -51.2177),
  ('Lisboa',       NULL,              'Portugal',       38.7223,   -9.1393),
  ('Tóquio',       NULL,              'Japão',          35.6762,  139.6503),
  ('Reykjavík',    NULL,              'Islândia',       64.1466,  -21.9426);

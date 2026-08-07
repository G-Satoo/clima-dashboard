-- ============================================================
-- Estrutura do banco — Clima Dashboard
--
-- Rode este arquivo UMA VEZ para criar as tabelas do zero.
-- Ele apaga tudo antes de recriar, então cuidado ao rodar de
-- novo depois que já tiver dados que você queira manter — nesse
-- caso o que você quer é uma migração em db/migracoes/, não
-- mexer aqui.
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
  uf         CHAR(2),
  latitude   NUMERIC(8, 4) NOT NULL,
  longitude  NUMERIC(8, 4) NOT NULL,
  regiao     TEXT NOT NULL,
  ordem      SMALLINT,
  ativa      BOOLEAN NOT NULL DEFAULT true,
  criada_em  TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Impede cadastrar a mesma cidade duas vezes
  UNIQUE (nome, pais),
  -- Uma capital por UF — é a chave que o painel de seleção usa
  CONSTRAINT cidades_uf_unica UNIQUE (uf)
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
-- As 27 capitais do Brasil. "ordem" é a ordem de exibição das
-- regiões (Norte primeiro, Sul por último) — sem ela a lista
-- ficaria em ordem alfabética. As 10 originais nascem ativas; as
-- outras 17 nascem desligadas — quem decide o que monitorar é o
-- painel de seleção, não o cadastro inicial.
-- ------------------------------------------------------------
INSERT INTO cidades (nome, estado, pais, uf, latitude, longitude, regiao, ordem, ativa) VALUES
  ('Rio Branco',     'Acre',                 'Brasil', 'AC',  -9.9754, -67.8249, 'Norte',        1, false),
  ('Macapá',         'Amapá',                'Brasil', 'AP',   0.0356, -51.0705, 'Norte',        1, false),
  ('Manaus',         'Amazonas',             'Brasil', 'AM',  -3.1190, -60.0217, 'Norte',        1, true),
  ('Belém',          'Pará',                 'Brasil', 'PA',  -1.4558, -48.5044, 'Norte',        1, true),
  ('Porto Velho',    'Rondônia',             'Brasil', 'RO',  -8.7612, -63.9004, 'Norte',        1, false),
  ('Boa Vista',      'Roraima',              'Brasil', 'RR',   2.8235, -60.6758, 'Norte',        1, false),
  ('Palmas',         'Tocantins',            'Brasil', 'TO', -10.1689, -48.3317, 'Norte',        1, false),

  ('Maceió',         'Alagoas',              'Brasil', 'AL',  -9.6658, -35.7353, 'Nordeste',     2, false),
  ('Salvador',       'Bahia',                'Brasil', 'BA', -12.9777, -38.5016, 'Nordeste',     2, true),
  ('Fortaleza',      'Ceará',                'Brasil', 'CE',  -3.7319, -38.5267, 'Nordeste',     2, false),
  ('São Luís',       'Maranhão',             'Brasil', 'MA',  -2.5297, -44.3028, 'Nordeste',     2, false),
  ('João Pessoa',    'Paraíba',              'Brasil', 'PB',  -7.1195, -34.8450, 'Nordeste',     2, false),
  ('Recife',         'Pernambuco',           'Brasil', 'PE',  -8.0476, -34.8770, 'Nordeste',     2, true),
  ('Teresina',       'Piauí',                'Brasil', 'PI',  -5.0892, -42.8019, 'Nordeste',     2, false),
  ('Natal',          'Rio Grande do Norte',  'Brasil', 'RN',  -5.7945, -35.2110, 'Nordeste',     2, false),
  ('Aracaju',        'Sergipe',              'Brasil', 'SE', -10.9472, -37.0731, 'Nordeste',     2, false),

  ('Brasília',       'Distrito Federal',     'Brasil', 'DF', -15.7939, -47.8828, 'Centro-Oeste', 3, true),
  ('Goiânia',        'Goiás',                'Brasil', 'GO', -16.6869, -49.2648, 'Centro-Oeste', 3, false),
  ('Cuiabá',         'Mato Grosso',          'Brasil', 'MT', -15.6014, -56.0979, 'Centro-Oeste', 3, true),
  ('Campo Grande',   'Mato Grosso do Sul',   'Brasil', 'MS', -20.4697, -54.6201, 'Centro-Oeste', 3, false),

  ('Vitória',        'Espírito Santo',       'Brasil', 'ES', -20.3155, -40.3128, 'Sudeste',      4, false),
  ('Belo Horizonte', 'Minas Gerais',         'Brasil', 'MG', -19.9167, -43.9345, 'Sudeste',      4, false),
  ('Rio de Janeiro', 'Rio de Janeiro',       'Brasil', 'RJ', -22.9068, -43.1729, 'Sudeste',      4, true),
  ('São Paulo',      'São Paulo',            'Brasil', 'SP', -23.5505, -46.6333, 'Sudeste',      4, true),

  ('Curitiba',       'Paraná',               'Brasil', 'PR', -25.4284, -49.2733, 'Sul',          5, true),
  ('Porto Alegre',   'Rio Grande do Sul',    'Brasil', 'RS', -30.0346, -51.2177, 'Sul',          5, true),
  ('Florianópolis',  'Santa Catarina',       'Brasil', 'SC', -27.5954, -48.5480, 'Sul',          5, false);

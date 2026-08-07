-- ============================================================
-- Migração 001 — Regiões
--
-- O banco já tem medições coletadas, então rodar o schema.sql de
-- novo não é opção — ele começa com DROP TABLE e apagaria tudo.
-- Esta migração faz a mesma mudança sem destruir o que já existe.
--
-- Segura para rodar mais de uma vez: ADD COLUMN IF NOT EXISTS,
-- DELETE por nome/país (não sobra nada pra apagar na segunda
-- vez), e ON CONFLICT (nome, pais) DO UPDATE em vez de duplicar.
--
-- Rode com:
--   Get-Content .\api\db\migracoes\001-regioes.sql -Raw |
--     docker compose exec -T db psql -U clima -d clima
-- ============================================================

ALTER TABLE cidades ADD COLUMN IF NOT EXISTS regiao TEXT;
ALTER TABLE cidades ADD COLUMN IF NOT EXISTS ordem SMALLINT;

-- Tira as cidades fora do Brasil. ON DELETE CASCADE na FK de
-- medicoes.cidade_id já leva as medições delas junto.
DELETE FROM cidades WHERE (nome, pais) IN (
  ('Lisboa',    'Portugal'),
  ('Tóquio',    'Japão'),
  ('Reykjavík', 'Islândia')
);

-- As 3 cidades que já existiam ganham regiao/ordem; as 7 novas
-- entram completas. ON CONFLICT cobre as duas situações com o
-- mesmo INSERT e deixa o arquivo idempotente.
INSERT INTO cidades (nome, estado, pais, latitude, longitude, regiao, ordem) VALUES
  ('Manaus',         'Amazonas',          'Brasil', -3.1190,  -60.0217, 'Norte',        1),
  ('Belém',          'Pará',              'Brasil', -1.4558,  -48.5044, 'Norte',        1),
  ('Recife',         'Pernambuco',        'Brasil', -8.0476,  -34.8770, 'Nordeste',     2),
  ('Salvador',       'Bahia',             'Brasil', -12.9777, -38.5016, 'Nordeste',     2),
  ('Brasília',       'Distrito Federal',  'Brasil', -15.7939, -47.8828, 'Centro-Oeste', 3),
  ('Cuiabá',         'Mato Grosso',       'Brasil', -15.6014, -56.0979, 'Centro-Oeste', 3),
  ('São Paulo',      'São Paulo',         'Brasil', -23.5505, -46.6333, 'Sudeste',      4),
  ('Rio de Janeiro', 'Rio de Janeiro',    'Brasil', -22.9068, -43.1729, 'Sudeste',      4),
  ('Porto Alegre',   'Rio Grande do Sul', 'Brasil', -30.0346, -51.2177, 'Sul',          5),
  ('Curitiba',       'Paraná',            'Brasil', -25.4284, -49.2733, 'Sul',          5)
ON CONFLICT (nome, pais) DO UPDATE SET
  estado    = EXCLUDED.estado,
  latitude  = EXCLUDED.latitude,
  longitude = EXCLUDED.longitude,
  regiao    = EXCLUDED.regiao,
  ordem     = EXCLUDED.ordem;

ALTER TABLE cidades ALTER COLUMN regiao SET NOT NULL;

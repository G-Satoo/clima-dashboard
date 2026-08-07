-- ============================================================
-- Migração 003 — Capitais
--
-- Passa de 10 cidades fixas para as 27 capitais do Brasil, com um
-- "uf" por linha para o painel de seleção usar como chave. As 10
-- que já existem NÃO são recriadas — perderiam o histórico de
-- medições — só ganham a coluna uf preenchida. As 17 que faltam
-- entram desativadas (ativa=false): quem decide o que monitorar
-- é o painel de seleção, não a migração.
--
-- Ordem importa aqui: a UNIQUE(uf) só pode nascer depois que as
-- 10 linhas existentes já têm uf preenchido (senão colidem em NULL
-- não é problema — NULL nunca colide em UNIQUE — mas o ON CONFLICT
-- (uf) do INSERT logo abaixo exige que a constraint já exista).
-- ============================================================

ALTER TABLE cidades ADD COLUMN IF NOT EXISTS uf CHAR(2);

-- As 10 cidades que já existem, identificadas por nome (é a chave
-- que tínhamos antes do uf existir).
UPDATE cidades SET uf = 'AM' WHERE nome = 'Manaus';
UPDATE cidades SET uf = 'PA' WHERE nome = 'Belém';
UPDATE cidades SET uf = 'PE' WHERE nome = 'Recife';
UPDATE cidades SET uf = 'BA' WHERE nome = 'Salvador';
UPDATE cidades SET uf = 'DF' WHERE nome = 'Brasília';
UPDATE cidades SET uf = 'MT' WHERE nome = 'Cuiabá';
UPDATE cidades SET uf = 'SP' WHERE nome = 'São Paulo';
UPDATE cidades SET uf = 'RJ' WHERE nome = 'Rio de Janeiro';
UPDATE cidades SET uf = 'RS' WHERE nome = 'Porto Alegre';
UPDATE cidades SET uf = 'PR' WHERE nome = 'Curitiba';

-- ALTER TABLE ... ADD CONSTRAINT não tem "IF NOT EXISTS" no
-- Postgres — o DO block é o jeito de deixar isso idempotente.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'cidades_uf_unica'
  ) THEN
    ALTER TABLE cidades ADD CONSTRAINT cidades_uf_unica UNIQUE (uf);
  END IF;
END $$;

-- As 17 capitais que faltam. ON CONFLICT (uf) DO NOTHING: se este
-- arquivo rodar de novo, essas linhas já existem e são só puladas.
INSERT INTO cidades (nome, estado, pais, uf, latitude, longitude, regiao, ordem, ativa) VALUES
  ('Rio Branco',     'Acre',                 'Brasil', 'AC',  -9.9754, -67.8249, 'Norte',        1, false),
  ('Macapá',         'Amapá',                'Brasil', 'AP',   0.0356, -51.0705, 'Norte',        1, false),
  ('Porto Velho',    'Rondônia',             'Brasil', 'RO',  -8.7612, -63.9004, 'Norte',        1, false),
  ('Boa Vista',      'Roraima',              'Brasil', 'RR',   2.8235, -60.6758, 'Norte',        1, false),
  ('Palmas',         'Tocantins',            'Brasil', 'TO', -10.1689, -48.3317, 'Norte',        1, false),

  ('Maceió',         'Alagoas',              'Brasil', 'AL',  -9.6658, -35.7353, 'Nordeste',     2, false),
  ('Fortaleza',      'Ceará',                'Brasil', 'CE',  -3.7319, -38.5267, 'Nordeste',     2, false),
  ('São Luís',       'Maranhão',             'Brasil', 'MA',  -2.5297, -44.3028, 'Nordeste',     2, false),
  ('João Pessoa',    'Paraíba',              'Brasil', 'PB',  -7.1195, -34.8450, 'Nordeste',     2, false),
  ('Teresina',       'Piauí',                'Brasil', 'PI',  -5.0892, -42.8019, 'Nordeste',     2, false),
  ('Natal',          'Rio Grande do Norte',  'Brasil', 'RN',  -5.7945, -35.2110, 'Nordeste',     2, false),
  ('Aracaju',        'Sergipe',              'Brasil', 'SE', -10.9472, -37.0731, 'Nordeste',     2, false),

  ('Goiânia',        'Goiás',                'Brasil', 'GO', -16.6869, -49.2648, 'Centro-Oeste', 3, false),
  ('Campo Grande',   'Mato Grosso do Sul',   'Brasil', 'MS', -20.4697, -54.6201, 'Centro-Oeste', 3, false),

  ('Vitória',        'Espírito Santo',       'Brasil', 'ES', -20.3155, -40.3128, 'Sudeste',      4, false),
  ('Belo Horizonte', 'Minas Gerais',         'Brasil', 'MG', -19.9167, -43.9345, 'Sudeste',      4, false),

  ('Florianópolis',  'Santa Catarina',       'Brasil', 'SC', -27.5954, -48.5480, 'Sul',          5, false)
ON CONFLICT (uf) DO NOTHING;

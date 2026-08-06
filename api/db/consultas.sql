-- ============================================================
-- Consultas de treino
--
-- Estas são as consultas que vão virar os endpoints da API na
-- próxima camada. Rode uma por uma no editor SQL e entenda o
-- que cada uma faz antes de seguir.
-- ============================================================


-- 1. O básico: quantas medições já temos?
SELECT COUNT(*) AS total FROM medicoes;


-- 2. As 10 medições mais recentes, com o nome da cidade.
--    O JOIN é o que traz o nome: a tabela medicoes só guarda
--    o cidade_id, o nome mora na tabela cidades.
SELECT
  c.nome,
  m.medida_em,
  m.temperatura
FROM medicoes m
JOIN cidades c ON c.id = m.cidade_id
ORDER BY m.medida_em DESC
LIMIT 10;


-- 3. A última medição de CADA cidade.
--    DISTINCT ON é um recurso específico do Postgres: ele pega
--    a primeira linha de cada grupo, seguindo o ORDER BY.
SELECT DISTINCT ON (c.id)
  c.nome,
  c.pais,
  m.temperatura,
  m.umidade,
  m.medida_em
FROM cidades c
JOIN medicoes m ON m.cidade_id = c.id
ORDER BY c.id, m.medida_em DESC;


-- 4. Média, mínima e máxima por cidade.
--    Quando você usa função de agregação (AVG, MIN, MAX), todas
--    as outras colunas do SELECT precisam estar no GROUP BY.
SELECT
  c.nome,
  COUNT(*)                        AS leituras,
  ROUND(AVG(m.temperatura), 1)    AS media,
  MIN(m.temperatura)              AS minima,
  MAX(m.temperatura)              AS maxima
FROM cidades c
JOIN medicoes m ON m.cidade_id = c.id
GROUP BY c.nome
ORDER BY media DESC;


-- 5. Média por dia de uma cidade — esta vira o gráfico de linha.
--    DATE_TRUNC corta o horário e deixa só a data, agrupando
--    todas as leituras do mesmo dia.
SELECT
  DATE_TRUNC('day', m.medida_em)::date AS dia,
  ROUND(AVG(m.temperatura), 1)         AS media,
  MIN(m.temperatura)                   AS minima,
  MAX(m.temperatura)                   AS maxima
FROM medicoes m
JOIN cidades c ON c.id = m.cidade_id
WHERE c.nome = 'São Paulo'
GROUP BY dia
ORDER BY dia;


-- 6. Só os últimos 7 dias.
--    INTERVAL faz contas com data de um jeito legível.
SELECT
  c.nome,
  ROUND(AVG(m.temperatura), 1) AS media_semana
FROM medicoes m
JOIN cidades c ON c.id = m.cidade_id
WHERE m.medida_em >= now() - INTERVAL '7 days'
GROUP BY c.nome
ORDER BY media_semana DESC;


-- 7. Desafio: quantas leituras de cada condição do tempo?
--    (codigo_tempo 0 é céu limpo, 3 é nublado, 61 é chuva…)
SELECT
  codigo_tempo,
  COUNT(*) AS vezes
FROM medicoes
GROUP BY codigo_tempo
ORDER BY vezes DESC;

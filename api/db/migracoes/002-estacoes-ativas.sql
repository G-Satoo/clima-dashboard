-- ============================================================
-- Migração 002 — Estações ativas
--
-- Adiciona um interruptor por cidade: só estações com ativa=true
-- entram na coleta. Não precisa de UPDATE nas linhas existentes —
-- o DEFAULT true do ALTER já preenche as 10 cidades atuais, então
-- rodar isto não muda o comportamento de ninguém até alguém
-- desativar uma estação pela tela.
--
-- IF NOT EXISTS deixa o arquivo seguro para rodar mais de uma vez.
-- ============================================================

ALTER TABLE cidades ADD COLUMN IF NOT EXISTS ativa BOOLEAN NOT NULL DEFAULT true;

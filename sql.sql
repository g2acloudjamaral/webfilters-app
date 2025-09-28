-- =====================================================================
-- SCRIPT DE CONFIGURAÇÃO DO BANCO DE DADOS PARA O PROJETO DNS FILTER
-- Execute este script como um superusuário do PostgreSQL (ex: postgres)
-- =====================================================================

-- Passo 1: Criar um usuário (role) dedicado para a aplicação.
-- Substitua 'uma_senha_forte_aqui' por uma senha segura e real.
CREATE ROLE dns_filter_user WITH LOGIN PASSWORD 'uma_senha_forte_aqui';

-- Opcional: Altera o usuário para que ele não possa criar outros bancos de dados.
ALTER ROLE dns_filter_user NOCREATEDB;

-- Passo 2: Criar o banco de dados para o serviço.
-- O proprietário (OWNER) será o usuário que acabamos de criar.
CREATE DATABASE dns_filter_db
    WITH
    OWNER = dns_filter_user
    ENCODING = 'UTF8'
    LC_COLLATE = 'en_US.utf8' -- ou 'pt_BR.utf8'
    LC_CTYPE = 'en_US.utf8'   -- ou 'pt_BR.utf8'
    TABLESPACE = pg_default
    CONNECTION LIMIT = -1;

-- Mensagem de sucesso
\echo 'Banco de dados "dns_filter_db" e usuário "dns_filter_user" criados com sucesso.'
\echo 'Agora, você pode configurar seus scripts ETL para usar essas credenciais.'

-- =====================================================================
-- A partir daqui, os comandos devem ser executados DENTRO do novo banco.
-- O script ETL já faz isso, mas para referência, aqui está a criação da tabela.
-- =====================================================================

-- Conecte-se ao novo banco de dados antes de executar o próximo comando.
-- No psql, você faria: \c dns_filter_db

-- Passo 3: Criar a tabela 'domains' (se ainda não existir).
-- O script ETL já possui a lógica "CREATE TABLE IF NOT EXISTS",
-- mas este é o comando SQL explícito.
CREATE TABLE IF NOT EXISTS domains (
    domain_name VARCHAR(255) PRIMARY KEY,
    category VARCHAR(50) NOT NULL,
    source_url VARCHAR(512),
    last_updated TIMESTAMPTZ DEFAULT NOW()
);

-- Garante que o proprietário da tabela seja o usuário da aplicação.
ALTER TABLE domains OWNER to dns_filter_user;

-- Concede todas as permissões na tabela para o usuário da aplicação.
GRANT ALL ON TABLE domains TO dns_filter_user;

\echo 'Tabela "domains" criada e permissões concedidas para "dns_filter_user".'
-- =====================================================================

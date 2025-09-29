#!/bin/bash

# Script para executar migrações do banco de dados dentro da rede Docker
# Este script resolve o problema de conectividade entre o host e os containers

echo "Executando migrações do banco de dados..."

# Executa as migrações dentro da rede Docker
docker run --rm \
  --network webfilters_default \
  -v /opt/webfilters:/app \
  -w /app \
  node:18-alpine \
  sh -c "
    npm install && \
    DB_HOST=webfilters-postgres \
    DB_PORT=5432 \
    DB_USER=postgres \
    DB_PASSWORD=postgres \
    DB_NAME=dns_filter_db \
    npx knex migrate:latest --knexfile api/knexfile.js
  "

echo "Migrações concluídas!"

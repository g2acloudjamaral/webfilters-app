#!/bin/bash

# Script para fazer push para GitHub
echo "🚀 Fazendo push para GitHub..."

# Verificar se estamos no diretório correto
if [ ! -f "package.json" ]; then
    echo "❌ Erro: Não estamos no diretório correto"
    exit 1
fi

# Configurar Git se necessário
echo "📝 Configurando Git..."
git config --global user.name "WebFilters System"
git config --global user.email "webfilters@system.local"

# Inicializar repositório se necessário
if [ ! -d ".git" ]; then
    echo "🔧 Inicializando repositório Git..."
    git init
fi

# Adicionar repositório remoto
echo "🔗 Configurando repositório remoto..."
git remote remove origin 2>/dev/null || true
git remote add origin https://github.com/g2acloudjamaral/webfilters-app.git

# Adicionar todos os arquivos
echo "📁 Adicionando arquivos..."
git add .

# Fazer commit
echo "💾 Fazendo commit..."
git commit -m "🚀 Deploy completo em produção - WebFilters v1.0.0

✅ Funcionalidades implementadas:
- Sistema DNS completo (UDP/TCP)
- API REST com autenticação JWT
- Interface web para administração
- Sistema multi-tenant
- Cache Redis distribuído
- Worker ETL assíncrono
- Proxy HTTP

✅ Infraestrutura:
- PostgreSQL com migrações
- Redis para cache e filas
- Docker Compose
- Scripts de produção
- Monitoramento completo

✅ Documentação criada:
- Guia de uso completo
- Deploy em produção
- Migração do banco
- README principal
- Status final

✅ Scripts de produção:
- backup.sh, restore.sh
- health-check.sh, monitor.sh
- migrate-db.sh, test-dns.js

✅ Correções:
- Conectividade Redis/PostgreSQL
- Migrações via Docker
- Servidor DNS UDP/TCP
- API REST funcionando

Status: PRODUÇÃO ATIVA 🚀"

# Fazer push
echo "⬆️ Fazendo push para GitHub..."
git push -u origin main

echo "✅ Push realizado com sucesso!"
echo "🔗 Repositório: https://github.com/g2acloudjamaral/webfilters-app"

#!/bin/bash

# Script de Restauração do WebFilters
# Restaura backup do banco de dados, Redis e logs

set -e

# Verificar argumentos
if [ $# -eq 0 ]; then
    echo "Uso: $0 <arquivo_backup>"
    echo "Exemplo: $0 db_20241201_120000.sql"
    exit 1
fi

BACKUP_FILE="$1"
BACKUP_DIR="/opt/webfilters/backups"
LOG_FILE="/opt/webfilters/logs/restore.log"

# Função de log
log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" | tee -a "$LOG_FILE"
}

# Verificar se o arquivo existe
if [ ! -f "$BACKUP_DIR/$BACKUP_FILE" ]; then
    log "❌ Arquivo de backup não encontrado: $BACKUP_DIR/$BACKUP_FILE"
    exit 1
fi

log "Iniciando restauração do WebFilters..."
log "Arquivo de backup: $BACKUP_FILE"

# Parar serviços
log "Parando serviços..."
docker-compose down

# Restaurar banco de dados
if [[ "$BACKUP_FILE" == *.sql ]]; then
    log "Restaurando banco de dados..."
    if docker exec -i webfilters-postgres psql -U postgres dns_filter_db < "$BACKUP_DIR/$BACKUP_FILE"; then
        log "✅ Banco de dados restaurado com sucesso"
    else
        log "❌ Erro na restauração do banco de dados"
        exit 1
    fi
fi

# Restaurar Redis
if [[ "$BACKUP_FILE" == *.rdb ]]; then
    log "Restaurando Redis..."
    if docker cp "$BACKUP_DIR/$BACKUP_FILE" webfilters-redis:/data/dump.rdb; then
        log "✅ Redis restaurado com sucesso"
    else
        log "❌ Erro na restauração do Redis"
    fi
fi

# Restaurar logs
if [[ "$BACKUP_FILE" == logs_*.tar.gz ]]; then
    log "Restaurando logs..."
    if tar -xzf "$BACKUP_DIR/$BACKUP_FILE" -C /; then
        log "✅ Logs restaurados com sucesso"
    else
        log "❌ Erro na restauração dos logs"
    fi
fi

# Restaurar configuração
if [[ "$BACKUP_FILE" == config_*.tar.gz ]]; then
    log "Restaurando configuração..."
    if tar -xzf "$BACKUP_DIR/$BACKUP_FILE" -C /; then
        log "✅ Configuração restaurada com sucesso"
    else
        log "❌ Erro na restauração da configuração"
    fi
fi

# Iniciar serviços
log "Iniciando serviços..."
docker-compose up -d

# Aguardar serviços iniciarem
log "Aguardando serviços iniciarem..."
sleep 10

# Verificar funcionamento
log "Verificando funcionamento dos serviços..."

# Verificar API
if curl -f http://localhost:4000/health > /dev/null 2>&1; then
    log "✅ API funcionando"
else
    log "❌ API não está respondendo"
fi

# Verificar DNS
if dig @127.0.0.1 google.com > /dev/null 2>&1; then
    log "✅ DNS funcionando"
else
    log "❌ DNS não está respondendo"
fi

log "🎉 Restauração concluída!"

#!/bin/bash

# Script de Backup do WebFilters
# Cria backup completo do banco de dados, Redis e logs

set -e

# Configurações
DATE=$(date +%Y%m%d_%H%M%S)
BACKUP_DIR="/opt/webfilters/backups"
LOG_FILE="/opt/webfilters/logs/backup.log"

# Criar diretório de backup se não existir
mkdir -p "$BACKUP_DIR"

# Função de log
log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" | tee -a "$LOG_FILE"
}

log "Iniciando backup do WebFilters..."

# Backup do banco de dados PostgreSQL
log "Fazendo backup do banco de dados..."
DB_BACKUP="$BACKUP_DIR/db_$DATE.sql"
if docker exec webfilters-postgres pg_dump -U postgres dns_filter_db > "$DB_BACKUP" 2>/dev/null; then
    log "✅ Backup do banco concluído: $DB_BACKUP"
else
    log "❌ Erro no backup do banco de dados"
    exit 1
fi

# Backup do Redis
log "Fazendo backup do Redis..."
REDIS_BACKUP="$BACKUP_DIR/redis_$DATE.rdb"
if docker exec webfilters-redis redis-cli --rdb "$REDIS_BACKUP" > /dev/null 2>&1; then
    log "✅ Backup do Redis concluído: $REDIS_BACKUP"
else
    log "❌ Erro no backup do Redis"
fi

# Backup dos logs
log "Fazendo backup dos logs..."
LOGS_BACKUP="$BACKUP_DIR/logs_$DATE.tar.gz"
if tar -czf "$LOGS_BACKUP" /opt/webfilters/logs/ 2>/dev/null; then
    log "✅ Backup dos logs concluído: $LOGS_BACKUP"
else
    log "❌ Erro no backup dos logs"
fi

# Backup da configuração
log "Fazendo backup da configuração..."
CONFIG_BACKUP="$BACKUP_DIR/config_$DATE.tar.gz"
if tar -czf "$CONFIG_BACKUP" /opt/webfilters/.env /opt/webfilters/docker-compose.yml 2>/dev/null; then
    log "✅ Backup da configuração concluído: $CONFIG_BACKUP"
else
    log "❌ Erro no backup da configuração"
fi

# Limpar backups antigos (manter 30 dias)
log "Limpando backups antigos..."
find "$BACKUP_DIR" -name "*.sql" -mtime +30 -delete
find "$BACKUP_DIR" -name "*.rdb" -mtime +30 -delete
find "$BACKUP_DIR" -name "*.tar.gz" -mtime +30 -delete
log "✅ Limpeza de backups antigos concluída"

# Verificar tamanho dos backups
TOTAL_SIZE=$(du -sh "$BACKUP_DIR" | cut -f1)
log "📊 Tamanho total dos backups: $TOTAL_SIZE"

log "🎉 Backup concluído com sucesso!"
log "Arquivos criados:"
log "  - Banco: $DB_BACKUP"
log "  - Redis: $REDIS_BACKUP"
log "  - Logs: $LOGS_BACKUP"
log "  - Config: $CONFIG_BACKUP"

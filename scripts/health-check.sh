#!/bin/bash

# Script de Health Check do WebFilters
# Verifica se todos os serviços estão funcionando corretamente

set -e

LOG_FILE="/opt/webfilters/logs/health-check.log"
ERRORS=0

# Função de log
log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" | tee -a "$LOG_FILE"
}

# Função para verificar serviço
check_service() {
    local service_name="$1"
    local check_command="$2"
    
    if eval "$check_command" > /dev/null 2>&1; then
        log "✅ $service_name: OK"
        return 0
    else
        log "❌ $service_name: ERRO"
        ERRORS=$((ERRORS + 1))
        return 1
    fi
}

log "🔍 Iniciando health check do WebFilters..."

# Verificar containers Docker
log "Verificando containers Docker..."
if docker compose ps | grep -q "Up"; then
    log "✅ Containers Docker: OK"
else
    log "❌ Containers Docker: ERRO"
    ERRORS=$((ERRORS + 1))
fi

# Verificar API
log "Verificando API..."
check_service "API" "curl -f http://localhost:4000/health"

# Verificar DNS
log "Verificando DNS..."
check_service "DNS" "dig @127.0.0.1 google.com"

# Verificar banco de dados
log "Verificando banco de dados..."
check_service "PostgreSQL" "docker exec webfilters-postgres pg_isready -U postgres"

# Verificar Redis
log "Verificando Redis..."
check_service "Redis" "docker exec webfilters-redis redis-cli ping"

# Verificar Proxy
log "Verificando Proxy..."
check_service "Proxy" "curl -f http://localhost:3128"

# Verificar espaço em disco
log "Verificando espaço em disco..."
DISK_USAGE=$(df /opt/webfilters | awk 'NR==2 {print $5}' | sed 's/%//')
if [ "$DISK_USAGE" -lt 80 ]; then
    log "✅ Espaço em disco: OK ($DISK_USAGE% usado)"
else
    log "⚠️  Espaço em disco: ATENÇÃO ($DISK_USAGE% usado)"
fi

# Verificar memória
log "Verificando memória..."
MEMORY_USAGE=$(free | awk 'NR==2{printf "%.0f", $3*100/$2}')
if [ "$MEMORY_USAGE" -lt 90 ]; then
    log "✅ Memória: OK ($MEMORY_USAGE% usado)"
else
    log "⚠️  Memória: ATENÇÃO ($MEMORY_USAGE% usado)"
fi

# Verificar CPU
log "Verificando CPU..."
CPU_USAGE=$(top -bn1 | grep "Cpu(s)" | awk '{print $2}' | awk -F'%' '{print $1}')
if (( $(echo "$CPU_USAGE < 90" | bc -l) )); then
    log "✅ CPU: OK ($CPU_USAGE% usado)"
else
    log "⚠️  CPU: ATENÇÃO ($CPU_USAGE% usado)"
fi

# Verificar logs de erro
log "Verificando logs de erro..."
ERROR_COUNT=$(grep -c "ERROR" /opt/webfilters/logs/app.log 2>/dev/null || echo "0")
if [ "$ERROR_COUNT" -eq 0 ]; then
    log "✅ Logs: OK (sem erros)"
else
    log "⚠️  Logs: ATENÇÃO ($ERROR_COUNT erros encontrados)"
fi

# Resumo
log "📊 Resumo do Health Check:"
if [ $ERRORS -eq 0 ]; then
    log "🎉 Todos os serviços estão funcionando corretamente!"
    exit 0
else
    log "❌ $ERRORS serviço(s) com problema(s)"
    exit 1
fi

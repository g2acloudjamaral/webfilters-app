#!/bin/bash

# Script de Monitoramento do WebFilters
# Monitora serviços e envia alertas em caso de problemas

set -e

LOG_FILE="/opt/webfilters/logs/monitor.log"
ALERT_EMAIL="admin@empresa.com"
ALERT_THRESHOLD=3
ERROR_COUNT_FILE="/tmp/webfilters_errors"

# Função de log
log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" | tee -a "$LOG_FILE"
}

# Função para enviar alerta
send_alert() {
    local message="$1"
    local subject="WebFilters Alert - $(date '+%Y-%m-%d %H:%M:%S')"
    
    log "🚨 ALERTA: $message"
    
    # Enviar email (se configurado)
    if command -v mail > /dev/null 2>&1; then
        echo "$message" | mail -s "$subject" "$ALERT_EMAIL"
        log "📧 Alerta enviado por email"
    fi
    
    # Log do alerta
    echo "$(date '+%Y-%m-%d %H:%M:%S') - $message" >> "/opt/webfilters/logs/alerts.log"
}

# Função para verificar serviço
check_service() {
    local service_name="$1"
    local check_command="$2"
    local error_key="$3"
    
    if eval "$check_command" > /dev/null 2>&1; then
        # Serviço funcionando, resetar contador de erros
        if [ -f "$ERROR_COUNT_FILE" ]; then
            sed -i "/^$error_key:/d" "$ERROR_COUNT_FILE"
        fi
        return 0
    else
        # Serviço com problema
        local error_count=1
        if [ -f "$ERROR_COUNT_FILE" ]; then
            local existing_count=$(grep "^$error_key:" "$ERROR_COUNT_FILE" | cut -d: -f2)
            if [ -n "$existing_count" ]; then
                error_count=$((existing_count + 1))
            fi
        fi
        
        echo "$error_key:$error_count" >> "$ERROR_COUNT_FILE"
        
        if [ $error_count -ge $ALERT_THRESHOLD ]; then
            send_alert "$service_name não está funcionando há $error_count verificações consecutivas"
        fi
        
        return 1
    fi
}

log "🔍 Iniciando monitoramento do WebFilters..."

# Verificar API
check_service "API" "curl -f http://localhost:4000/health" "api_error"

# Verificar DNS
check_service "DNS" "dig @127.0.0.1 google.com" "dns_error"

# Verificar banco de dados
check_service "PostgreSQL" "docker exec webfilters-postgres pg_isready -U postgres" "db_error"

# Verificar Redis
check_service "Redis" "docker exec webfilters-redis redis-cli ping" "redis_error"

# Verificar espaço em disco
DISK_USAGE=$(df /opt/webfilters | awk 'NR==2 {print $5}' | sed 's/%//')
if [ "$DISK_USAGE" -gt 90 ]; then
    send_alert "Espaço em disco crítico: $DISK_USAGE% usado"
elif [ "$DISK_USAGE" -gt 80 ]; then
    log "⚠️  Espaço em disco: $DISK_USAGE% usado"
fi

# Verificar memória
MEMORY_USAGE=$(free | awk 'NR==2{printf "%.0f", $3*100/$2}')
if [ "$MEMORY_USAGE" -gt 95 ]; then
    send_alert "Uso de memória crítico: $MEMORY_USAGE%"
elif [ "$MEMORY_USAGE" -gt 85 ]; then
    log "⚠️  Uso de memória: $MEMORY_USAGE%"
fi

# Verificar CPU
CPU_USAGE=$(top -bn1 | grep "Cpu(s)" | awk '{print $2}' | awk -F'%' '{print $1}')
if (( $(echo "$CPU_USAGE > 95" | bc -l) )); then
    send_alert "Uso de CPU crítico: $CPU_USAGE%"
elif (( $(echo "$CPU_USAGE > 85" | bc -l) )); then
    log "⚠️  Uso de CPU: $CPU_USAGE%"
fi

# Verificar logs de erro
ERROR_COUNT=$(grep -c "ERROR" /opt/webfilters/logs/app.log 2>/dev/null || echo "0")
if [ "$ERROR_COUNT" -gt 10 ]; then
    send_alert "Muitos erros nos logs: $ERROR_COUNT erros encontrados"
fi

# Verificar conectividade de rede
if ! ping -c 1 8.8.8.8 > /dev/null 2>&1; then
    send_alert "Problema de conectividade de rede"
fi

# Verificar processos
PROCESS_COUNT=$(ps aux | grep -c "node.*webfilters" || echo "0")
if [ "$PROCESS_COUNT" -lt 3 ]; then
    send_alert "Número insuficiente de processos WebFilters: $PROCESS_COUNT"
fi

# Verificar portas
PORTS=(53 4000 3128)
for port in "${PORTS[@]}"; do
    if ! ss -tlnp | grep -q ":$port "; then
        send_alert "Porta $port não está sendo usada"
    fi
done

# Limpeza de logs antigos
find /opt/webfilters/logs -name "*.log" -mtime +30 -delete 2>/dev/null || true

log "✅ Monitoramento concluído"

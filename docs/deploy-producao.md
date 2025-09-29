# Deploy em Produção - WebFilters

## 🎯 Visão Geral

Este guia detalha como fazer o deploy do WebFilters em um ambiente de produção, incluindo configurações de segurança, monitoramento e alta disponibilidade.

## 🏗️ Arquitetura de Produção

### Componentes

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Load Balancer │    │   WebFilters    │    │   Database      │
│   (Nginx)       │────│   (Multi-Node)  │────│   (PostgreSQL)  │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         │                       │                       │
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   DNS Server    │    │   Redis Cache   │    │   Backup        │
│   (BIND9)       │    │   (Cluster)     │    │   (Automated)   │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

### Requisitos Mínimos

- **CPU**: 4 cores
- **RAM**: 8GB
- **Disco**: 100GB SSD
- **Rede**: 1Gbps
- **OS**: Ubuntu 20.04+ / CentOS 8+

## 🚀 Preparação do Ambiente

### 1. Sistema Operacional

```bash
# Ubuntu 20.04+
sudo apt update && sudo apt upgrade -y
sudo apt install -y curl wget git

# CentOS 8+
sudo dnf update -y
sudo dnf install -y curl wget git
```

### 2. Docker e Docker Compose

```bash
# Instalar Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker $USER

# Instalar Docker Compose
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose

# Verificar instalação
docker --version
docker-compose --version
```

### 3. Node.js

```bash
# Instalar Node.js 18+
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Verificar instalação
node --version
npm --version
```

## 🔧 Configuração do Sistema

### 1. Estrutura de Diretórios

```bash
# Criar estrutura
sudo mkdir -p /opt/webfilters/{logs,backups,ssl,config}
sudo chown -R $USER:$USER /opt/webfilters

# Configurar permissões
chmod 755 /opt/webfilters
chmod 700 /opt/webfilters/ssl
chmod 755 /opt/webfilters/logs
```

### 2. Configuração de Rede

```bash
# Configurar IP estático (opcional)
sudo nano /etc/netplan/00-installer-config.yaml

# Configurar firewall
sudo ufw enable
sudo ufw allow 22/tcp    # SSH
sudo ufw allow 53/udp    # DNS
sudo ufw allow 53/tcp    # DNS
sudo ufw allow 80/tcp     # HTTP
sudo ufw allow 443/tcp    # HTTPS
sudo ufw allow 4000/tcp   # API (se exposta)
```

### 3. Otimizações do Sistema

```bash
# Configurar limites do sistema
sudo nano /etc/security/limits.conf

# Adicionar:
* soft nofile 65536
* hard nofile 65536
* soft nproc 65536
* hard nproc 65536

# Configurar kernel
sudo nano /etc/sysctl.conf

# Adicionar:
net.core.somaxconn = 65536
net.core.netdev_max_backlog = 5000
net.ipv4.tcp_max_syn_backlog = 65536
vm.swappiness = 10
```

## 📦 Deploy da Aplicação

### 1. Clonar Repositório

```bash
# Clonar código
cd /opt
sudo git clone https://github.com/seu-usuario/webfilters.git
sudo chown -R $USER:$USER webfilters
cd webfilters
```

### 2. Configurar Ambiente

```bash
# Copiar configurações
cp .env.example .env.production

# Editar configurações de produção
nano .env.production
```

**Configuração de Produção (.env.production):**

```env
# Ambiente
NODE_ENV=production

# Banco de Dados
DB_HOST=webfilters-postgres
DB_PORT=5432
DB_USER=webfilters_user
DB_PASSWORD=senha_super_segura_aqui
DB_NAME=dns_filter_db
DB_POOL_MIN=5
DB_POOL_MAX=20

# Redis
REDIS_HOST=webfilters-redis
REDIS_PORT=6379
REDIS_PASSWORD=senha_redis_segura
REDIS_DB=0

# JWT
JWT_SECRET=chave_jwt_muito_segura_de_64_caracteres_minimo
JWT_EXPIRES_IN=24h

# API
API_PORT=4000
API_HOST=0.0.0.0

# DNS
DNS_PORT=53
DNS_BIND=0.0.0.0

# Proxy
PROXY_PORT=3128
PROXY_BIND=0.0.0.0

# Logs
LOG_LEVEL=info
LOG_FILE=/opt/webfilters/logs/app.log

# SSL (opcional)
SSL_CERT=/opt/webfilters/ssl/cert.pem
SSL_KEY=/opt/webfilters/ssl/key.pem
```

### 3. Docker Compose para Produção

```yaml
# docker-compose.prod.yml
version: '3.8'

services:
  postgres:
    image: postgres:15-alpine
    container_name: webfilters-postgres
    environment:
      POSTGRES_DB: dns_filter_db
      POSTGRES_USER: webfilters_user
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./backups:/backups
    restart: unless-stopped
    networks:
      - webfilters_network

  redis:
    image: redis:7-alpine
    container_name: webfilters-redis
    command: ["redis-server", "--requirepass", "${REDIS_PASSWORD}"]
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data
    restart: unless-stopped
    networks:
      - webfilters_network

  app:
    build: .
    container_name: webfilters-app
    environment:
      - NODE_ENV=production
    env_file:
      - .env.production
    ports:
      - "4000:4000"
      - "53:53/udp"
      - "53:53/tcp"
      - "3128:3128"
    volumes:
      - ./logs:/opt/webfilters/logs
      - ./config:/opt/webfilters/config
    depends_on:
      - postgres
      - redis
    restart: unless-stopped
    networks:
      - webfilters_network

volumes:
  postgres_data:
  redis_data:

networks:
  webfilters_network:
    driver: bridge
```

### 4. Deploy

```bash
# Parar serviços existentes
docker-compose down

# Construir e iniciar
docker-compose -f docker-compose.prod.yml up -d --build

# Executar migrações
npm run db:migrate:docker

# Verificar status
docker-compose ps
```

## 🔒 Configuração de Segurança

### 1. SSL/TLS

```bash
# Gerar certificados (Let's Encrypt)
sudo apt install certbot
sudo certbot certonly --standalone -d seu-dominio.com

# Copiar certificados
sudo cp /etc/letsencrypt/live/seu-dominio.com/fullchain.pem /opt/webfilters/ssl/cert.pem
sudo cp /etc/letsencrypt/live/seu-dominio.com/privkey.pem /opt/webfilters/ssl/key.pem
sudo chown $USER:$USER /opt/webfilters/ssl/*
```

### 2. Nginx (Load Balancer)

```nginx
# /etc/nginx/sites-available/webfilters
upstream webfilters_api {
    server 127.0.0.1:4000;
}

server {
    listen 80;
    server_name seu-dominio.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name seu-dominio.com;

    ssl_certificate /opt/webfilters/ssl/cert.pem;
    ssl_certificate_key /opt/webfilters/ssl/key.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-RSA-AES256-GCM-SHA512:DHE-RSA-AES256-GCM-SHA512;
    ssl_prefer_server_ciphers off;

    # API
    location /api/ {
        proxy_pass http://webfilters_api;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Interface Web
    location / {
        proxy_pass http://webfilters_api;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### 3. Firewall Avançado

```bash
# Configurar iptables
sudo iptables -A INPUT -p tcp --dport 22 -j ACCEPT
sudo iptables -A INPUT -p tcp --dport 80 -j ACCEPT
sudo iptables -A INPUT -p tcp --dport 443 -j ACCEPT
sudo iptables -A INPUT -p udp --dport 53 -j ACCEPT
sudo iptables -A INPUT -p tcp --dport 53 -j ACCEPT
sudo iptables -A INPUT -j DROP

# Salvar regras
sudo iptables-save > /etc/iptables/rules.v4
```

## 📊 Monitoramento

### 1. Prometheus + Grafana

```yaml
# monitoring/docker-compose.yml
version: '3.8'

services:
  prometheus:
    image: prom/prometheus
    ports:
      - "9090:9090"
    volumes:
      - ./prometheus.yml:/etc/prometheus/prometheus.yml

  grafana:
    image: grafana/grafana
    ports:
      - "3000:3000"
    environment:
      - GF_SECURITY_ADMIN_PASSWORD=admin123
```

### 2. Logs Centralizados

```bash
# Configurar logrotate
sudo nano /etc/logrotate.d/webfilters

# Conteúdo:
/opt/webfilters/logs/*.log {
    daily
    missingok
    rotate 30
    compress
    delaycompress
    notifempty
    create 644 $USER $USER
}
```

### 3. Alertas

```bash
# Script de monitoramento
#!/bin/bash
# /opt/webfilters/scripts/monitor.sh

# Verificar API
if ! curl -f http://localhost:4000/health > /dev/null 2>&1; then
    echo "API não está respondendo" | mail -s "WebFilters Alert" admin@empresa.com
fi

# Verificar DNS
if ! dig @127.0.0.1 google.com > /dev/null 2>&1; then
    echo "DNS não está funcionando" | mail -s "WebFilters Alert" admin@empresa.com
fi

# Verificar espaço em disco
DISK_USAGE=$(df /opt/webfilters | awk 'NR==2 {print $5}' | sed 's/%//')
if [ $DISK_USAGE -gt 80 ]; then
    echo "Espaço em disco baixo: ${DISK_USAGE}%" | mail -s "WebFilters Alert" admin@empresa.com
fi
```

## 🔄 Backup e Recuperação

### 1. Backup Automatizado

```bash
#!/bin/bash
# /opt/webfilters/scripts/backup.sh

DATE=$(date +%Y%m%d_%H%M%S)
BACKUP_DIR="/opt/webfilters/backups"
DB_BACKUP="$BACKUP_DIR/db_$DATE.sql"
REDIS_BACKUP="$BACKUP_DIR/redis_$DATE.rdb"

# Backup do banco
docker exec webfilters-postgres pg_dump -U webfilters_user dns_filter_db > $DB_BACKUP

# Backup do Redis
docker exec webfilters-redis redis-cli --rdb $REDIS_BACKUP

# Backup dos logs
tar -czf "$BACKUP_DIR/logs_$DATE.tar.gz" /opt/webfilters/logs/

# Limpar backups antigos (manter 30 dias)
find $BACKUP_DIR -name "*.sql" -mtime +30 -delete
find $BACKUP_DIR -name "*.rdb" -mtime +30 -delete
find $BACKUP_DIR -name "*.tar.gz" -mtime +30 -delete

echo "Backup concluído: $DATE"
```

### 2. Cron Jobs

```bash
# Adicionar ao crontab
crontab -e

# Backup diário às 2h
0 2 * * * /opt/webfilters/scripts/backup.sh

# Monitoramento a cada 5 minutos
*/5 * * * * /opt/webfilters/scripts/monitor.sh

# Limpeza de logs semanal
0 3 * * 0 /opt/webfilters/scripts/cleanup.sh
```

## 🚀 Alta Disponibilidade

### 1. Load Balancer

```nginx
# Configuração para múltiplos nós
upstream webfilters_api {
    server 192.168.1.10:4000 weight=3;
    server 192.168.1.11:4000 weight=3;
    server 192.168.1.12:4000 weight=2;
}

upstream webfilters_dns {
    server 192.168.1.10:53;
    server 192.168.1.11:53;
    server 192.168.1.12:53;
}
```

### 2. Cluster Redis

```yaml
# redis-cluster.yml
version: '3.8'

services:
  redis-master:
    image: redis:7-alpine
    command: redis-server --appendonly yes
    volumes:
      - redis_master:/data

  redis-slave:
    image: redis:7-alpine
    command: redis-server --slaveof redis-master 6379
    depends_on:
      - redis-master
```

### 3. Database Replication

```bash
# Configurar replicação PostgreSQL
# Master
echo "wal_level = replica" >> /var/lib/postgresql/data/postgresql.conf
echo "max_wal_senders = 3" >> /var/lib/postgresql/data/postgresql.conf

# Slave
pg_basebackup -h master-ip -D /var/lib/postgresql/data -U replicator -v -P -W
```

## 📈 Performance

### 1. Otimizações do Banco

```sql
-- Configurações PostgreSQL
ALTER SYSTEM SET shared_buffers = '2GB';
ALTER SYSTEM SET effective_cache_size = '6GB';
ALTER SYSTEM SET maintenance_work_mem = '512MB';
ALTER SYSTEM SET checkpoint_completion_target = 0.9;
ALTER SYSTEM SET wal_buffers = '16MB';
ALTER SYSTEM SET default_statistics_target = 100;
```

### 2. Otimizações do Redis

```bash
# redis.conf
maxmemory 2gb
maxmemory-policy allkeys-lru
save 900 1
save 300 10
save 60 10000
```

### 3. Otimizações da Aplicação

```javascript
// Configurações de pool de conexões
const dbConfig = {
  pool: {
    min: 10,
    max: 50,
    acquireTimeoutMillis: 60000,
    createTimeoutMillis: 30000,
    destroyTimeoutMillis: 5000,
    idleTimeoutMillis: 30000,
    reapIntervalMillis: 1000,
    createRetryIntervalMillis: 200
  }
};
```

## 🔧 Manutenção

### 1. Atualizações

```bash
# Script de atualização
#!/bin/bash
# /opt/webfilters/scripts/update.sh

# Backup antes da atualização
./scripts/backup.sh

# Parar serviços
docker-compose down

# Atualizar código
git pull origin main

# Reconstruir containers
docker-compose up -d --build

# Executar migrações
npm run db:migrate:docker

# Verificar funcionamento
./scripts/health-check.sh
```

### 2. Health Checks

```bash
#!/bin/bash
# /opt/webfilters/scripts/health-check.sh

# Verificar API
if curl -f http://localhost:4000/health; then
    echo "✅ API OK"
else
    echo "❌ API Error"
    exit 1
fi

# Verificar DNS
if dig @127.0.0.1 google.com > /dev/null 2>&1; then
    echo "✅ DNS OK"
else
    echo "❌ DNS Error"
    exit 1
fi

# Verificar banco
if docker exec webfilters-postgres pg_isready -U webfilters_user; then
    echo "✅ Database OK"
else
    echo "❌ Database Error"
    exit 1
fi

echo "🎉 Todos os serviços funcionando!"
```

## 📞 Suporte

### Logs de Produção

```bash
# Ver logs em tempo real
docker-compose logs -f

# Logs específicos
docker-compose logs -f app
docker-compose logs -f postgres
docker-compose logs -f redis

# Logs do sistema
journalctl -u webfilters -f
```

### Métricas

```bash
# Status dos containers
docker stats

# Uso de recursos
htop
iostat -x 1

# Conexões de rede
ss -tuln
netstat -tuln
```

Este guia fornece uma base sólida para o deploy em produção do WebFilters, com foco em segurança, performance e alta disponibilidade.

# Guia Completo de Uso - WebFilters

## 📋 Visão Geral

O WebFilters é um sistema completo de filtragem DNS com interface web, API REST e funcionalidades avançadas de controle de acesso. O sistema permite:

- **Filtragem DNS em tempo real** com políticas personalizáveis
- **Controle parental e corporativo** por usuário/grupo
- **API REST completa** para gerenciamento
- **Interface web moderna** para administração
- **Sistema multi-tenant** com isolamento completo
- **Auditoria e logs detalhados**

## 🚀 Início Rápido

### 1. Pré-requisitos

```bash
# Instalar dependências do sistema
sudo apt update
sudo apt install -y docker.io docker-compose nodejs npm

# Verificar versões
docker --version
node --version
npm --version
```

### 2. Configuração Inicial

```bash
# Clonar e configurar o projeto
cd /opt/webfilters

# Configurar variáveis de ambiente
cp .env.example .env
# Editar .env com suas configurações

# Iniciar serviços de banco de dados
docker compose up -d

# Executar migrações
npm run db:migrate:docker

# Iniciar aplicação
npm start
```

### 3. Verificar Funcionamento

```bash
# Verificar serviços
docker compose ps

# Testar API
curl http://localhost:4000/health

# Testar DNS
nslookup google.com 127.0.0.1
```

## 🏗️ Arquitetura do Sistema

### Componentes Principais

1. **API REST** (`api/src/index.js`)
   - Porta: 4000
   - Autenticação JWT
   - Endpoints CRUD completos
   - Rate limiting

2. **Servidor DNS** (`api/src/dns/index.js`)
   - Porta: 53
   - Resolução DNS com filtros
   - Cache distribuído
   - Políticas em tempo real

3. **Worker ETL** (`api/src/worker.js`)
   - Processamento assíncrono
   - Sincronização de listas
   - Tarefas agendadas

4. **Proxy HTTP** (`api/src/proxy/index.js`)
   - Porta: 3128
   - Interceptação de tráfego
   - Logs detalhados

### Banco de Dados

- **PostgreSQL**: Dados persistentes
- **Redis**: Cache e filas
- **Migrações**: Schema versionado

## 📡 API REST - Endpoints

### Autenticação

```bash
# Login
curl -X POST http://localhost:4000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username": "admin", "password": "senha"}'

# Resposta
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {...}
}
```

### Clientes

```bash
# Listar clientes
curl -H "Authorization: Bearer TOKEN" \
  http://localhost:4000/api/clients

# Criar cliente
curl -X POST http://localhost:4000/api/clients \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Empresa ABC",
    "description": "Filtros corporativos",
    "settings": {
      "blocked_categories": ["adult", "gambling"],
      "safe_search": true
    }
  }'
```

### Políticas

```bash
# Listar políticas
curl -H "Authorization: Bearer TOKEN" \
  http://localhost:4000/api/policies

# Criar política
curl -X POST http://localhost:4000/api/policies \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Política Restritiva",
    "type": "block",
    "rules": [
      {
        "category": "adult",
        "action": "block"
      }
    ]
  }'
```

### Domínios

```bash
# Listar domínios
curl -H "Authorization: Bearer TOKEN" \
  http://localhost:4000/api/domains

# Adicionar domínio
curl -X POST http://localhost:4000/api/domains \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "domain": "exemplo.com",
    "category": "social",
    "action": "allow"
  }'
```

## 🌐 Interface Web

### Acesso

```bash
# Abrir no navegador
http://localhost:4000

# Login padrão
Username: admin
Password: admin123
```

### Funcionalidades da Interface

1. **Dashboard**
   - Estatísticas em tempo real
   - Gráficos de uso
   - Alertas do sistema

2. **Gerenciamento de Clientes**
   - CRUD completo
   - Configurações por cliente
   - Isolamento de dados

3. **Políticas de Filtro**
   - Criação de regras
   - Categorias personalizadas
   - Horários de funcionamento

4. **Relatórios**
   - Logs de consultas DNS
   - Estatísticas de uso
   - Exportação de dados

## 🔧 Configuração Avançada

### Variáveis de Ambiente

```bash
# .env
DB_HOST=webfilters-postgres
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=postgres
DB_NAME=dns_filter_db

REDIS_HOST=webfilters-redis
REDIS_PORT=6379
REDIS_DB=0

JWT_SECRET=sua-chave-secreta-aqui
API_PORT=4000

# Configurações DNS
DNS_PORT=53
DNS_BIND=0.0.0.0

# Configurações Proxy
PROXY_PORT=3128
PROXY_BIND=0.0.0.0
```

### Configuração de DNS

```bash
# Configurar DNS no sistema
echo "nameserver 127.0.0.1" > /etc/resolv.conf

# Ou configurar clientes para usar o servidor
# DNS Server: 127.0.0.1 (ou IP do servidor)
```

### Firewall

```bash
# Permitir portas necessárias
sudo ufw allow 53/udp    # DNS
sudo ufw allow 53/tcp    # DNS
sudo ufw allow 4000/tcp  # API
sudo ufw allow 3128/tcp  # Proxy
```

## 📊 Monitoramento

### Logs

```bash
# Logs da aplicação
tail -f /opt/webfilters/logs/app.log

# Logs do Docker
docker compose logs -f

# Logs específicos
docker compose logs -f postgres
docker compose logs -f redis
```

### Métricas

```bash
# Status dos serviços
curl http://localhost:4000/health

# Métricas detalhadas
curl http://localhost:4000/metrics

# Status do banco
curl http://localhost:4000/db/status
```

### Comandos Úteis

```bash
# Reiniciar serviços
npm run restart

# Parar todos os serviços
npm run stop

# Verificar status
npm run status

# Executar testes
npm run test:integration
```

## 🔒 Segurança

### Autenticação

- **JWT Tokens**: Autenticação stateless
- **Rate Limiting**: Proteção contra ataques
- **CORS**: Configuração de origens permitidas
- **HTTPS**: Recomendado para produção

### Isolamento

- **Multi-tenant**: Dados isolados por cliente
- **Controle de IP**: Acesso restrito por rede
- **Auditoria**: Logs completos de ações

### Backup

```bash
# Backup do banco
docker exec webfilters-postgres pg_dump -U postgres dns_filter_db > backup.sql

# Restaurar backup
docker exec -i webfilters-postgres psql -U postgres dns_filter_db < backup.sql
```

## 🚨 Troubleshooting

### Problemas Comuns

1. **DNS não resolve**
   ```bash
   # Verificar se o serviço está rodando
   ss -tlnp | grep :53
   
   # Testar conectividade
   dig @127.0.0.1 google.com
   ```

2. **API não responde**
   ```bash
   # Verificar logs
   docker compose logs api
   
   # Testar conectividade
   curl http://localhost:4000/health
   ```

3. **Erro de migração**
   ```bash
   # Usar script Docker
   npm run db:migrate:docker
   ```

4. **Problemas de permissão**
   ```bash
   # Verificar permissões
   ls -la /opt/webfilters
   
   # Corrigir se necessário
   chown -R root:root /opt/webfilters
   chmod +x scripts/*.sh
   ```

### Logs de Debug

```bash
# Ativar logs detalhados
export DEBUG=webfilters:*
npm start

# Logs específicos
export DEBUG=webfilters:api
export DEBUG=webfilters:dns
export DEBUG=webfilters:worker
```

## 📈 Performance

### Otimizações

1. **Cache Redis**
   - Configurar TTL adequado
   - Monitorar uso de memória

2. **Pool de Conexões**
   - Ajustar configurações do banco
   - Monitorar conexões ativas

3. **Rate Limiting**
   - Configurar limites por cliente
   - Monitorar requisições

### Monitoramento

```bash
# Uso de recursos
docker stats

# Logs de performance
curl http://localhost:4000/metrics/performance

# Status do sistema
curl http://localhost:4000/system/status
```

## 🔄 Atualizações

### Backup Antes de Atualizar

```bash
# Backup completo
./scripts/backup.sh

# Atualizar código
git pull origin main

# Executar migrações
npm run db:migrate:docker

# Reiniciar serviços
npm run restart
```

### Rollback

```bash
# Reverter para versão anterior
git checkout <commit-hash>

# Restaurar backup
./scripts/restore.sh backup-YYYY-MM-DD.sql

# Reiniciar serviços
npm run restart
```

## 📞 Suporte

### Documentação Adicional

- [Guia de Deploy em Produção](deploy-producao.md)
- [Troubleshooting Avançado](troubleshooting.md)
- [API Reference](api-reference.md)

### Contato

Para suporte técnico ou dúvidas:
- Criar issue no repositório
- Documentar problema com logs
- Incluir versão e configuração

# WebFilters - Sistema de Filtragem DNS

## 🎯 Visão Geral

O **WebFilters** é um sistema completo de filtragem DNS com interface web, API REST e funcionalidades avançadas de controle de acesso. Desenvolvido para ISPs, empresas e instituições que precisam de controle granular sobre o tráfego DNS.

## ✨ Funcionalidades

- 🔒 **Filtragem DNS em tempo real** com políticas personalizáveis
- 👥 **Controle parental e corporativo** por usuário/grupo
- 🌐 **Interface web moderna** para administração
- 🔌 **API REST completa** para integração
- 🏢 **Sistema multi-tenant** com isolamento completo
- 📊 **Auditoria e logs detalhados** de todas as consultas
- ⚡ **Cache distribuído** com Redis
- 🔄 **ETL automático** para sincronização de listas
- 🛡️ **Segurança avançada** com JWT e rate limiting

## 🚀 Início Rápido

### 1. Pré-requisitos

```bash
# Ubuntu/Debian
sudo apt update
sudo apt install -y docker.io docker-compose nodejs npm

# CentOS/RHEL
sudo dnf install -y docker docker-compose nodejs npm
```

### 2. Instalação

```bash
# Clonar repositório
git clone https://github.com/seu-usuario/webfilters.git
cd webfilters

# Configurar ambiente
cp .env.example .env
# Editar .env com suas configurações

# Iniciar serviços
docker compose up -d

# Executar migrações
npm run db:migrate:docker

# Iniciar aplicação
npm start
```

### 3. Acesso

- **Interface Web**: http://localhost:4000
- **API**: http://localhost:4000/api
- **DNS Server**: 127.0.0.1:53
- **Proxy**: 127.0.0.1:3128

## 📚 Documentação

### Guias Principais

- 📖 [Guia de Uso Completo](docs/guia-uso-completo.md) - Como usar todas as funcionalidades
- 🚀 [Deploy em Produção](docs/deploy-producao.md) - Configuração para produção
- 🔧 [Migração do Banco](docs/database-migration.md) - Resolução de problemas de migração

### Scripts Úteis

```bash
# Backup completo
./scripts/backup.sh

# Restaurar backup
./scripts/restore.sh backup_20241201_120000.sql

# Verificar saúde dos serviços
./scripts/health-check.sh

# Monitoramento contínuo
./scripts/monitor.sh
```

## 🏗️ Arquitetura

### Componentes

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Interface     │    │   API REST      │    │   DNS Server    │
│   Web           │────│   (Express)     │────│   (dns2)        │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         │                       │                       │
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Worker ETL    │    │   PostgreSQL    │    │   Redis Cache   │
│   (BullMQ)      │────│   Database      │────│   (ioredis)     │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

### Tecnologias

- **Backend**: Node.js, Express, Knex.js
- **Banco de Dados**: PostgreSQL, Redis
- **DNS**: dns2, DNS over HTTPS
- **Cache**: Redis com TTL configurável
- **Filas**: BullMQ para processamento assíncrono
- **Frontend**: HTML/JS (evolução para React planejada)

## 🔧 Comandos Úteis

### Desenvolvimento

```bash
# Iniciar todos os serviços
npm start

# Iniciar serviços individuais
npm run start:api      # API REST
npm run start:worker   # Worker ETL
npm run start:proxy    # Proxy HTTP

# Migrações do banco
npm run db:migrate:docker
npm run db:rollback
npm run db:seed

# Testes
npm run test:integration
```

### Produção

```bash
# Backup
./scripts/backup.sh

# Restauração
./scripts/restore.sh arquivo_backup.sql

# Health Check
./scripts/health-check.sh

# Monitoramento
./scripts/monitor.sh
```

## 📊 Monitoramento

### Métricas Disponíveis

- **Consultas DNS**: Total, bloqueadas, permitidas
- **Performance**: Tempo de resposta, cache hit rate
- **Sistema**: CPU, memória, disco
- **Erros**: Logs de erro, falhas de conexão

### Endpoints de Monitoramento

```bash
# Status geral
curl http://localhost:4000/health

# Métricas detalhadas
curl http://localhost:4000/metrics

# Status do banco
curl http://localhost:4000/db/status
```

## 🔒 Segurança

### Recursos de Segurança

- **Autenticação JWT** com tokens seguros
- **Rate Limiting** para proteção contra ataques
- **CORS** configurado para origens permitidas
- **Isolamento multi-tenant** completo
- **Auditoria** de todas as ações
- **Criptografia** de senhas com Argon2

### Configuração de Firewall

```bash
# Portas necessárias
sudo ufw allow 53/udp    # DNS
sudo ufw allow 53/tcp    # DNS
sudo ufw allow 80/tcp     # HTTP
sudo ufw allow 443/tcp    # HTTPS
sudo ufw allow 4000/tcp   # API (se exposta)
```

## 🚀 Deploy em Produção

### Requisitos Mínimos

- **CPU**: 4 cores
- **RAM**: 8GB
- **Disco**: 100GB SSD
- **Rede**: 1Gbps
- **OS**: Ubuntu 20.04+ / CentOS 8+

### Configuração Recomendada

```yaml
# docker-compose.prod.yml
version: '3.8'

services:
  postgres:
    image: postgres:15-alpine
    environment:
      POSTGRES_DB: dns_filter_db
      POSTGRES_USER: webfilters_user
      POSTGRES_PASSWORD: senha_super_segura
    volumes:
      - postgres_data:/var/lib/postgresql/data
    restart: unless-stopped

  redis:
    image: redis:7-alpine
    command: ["redis-server", "--requirepass", "senha_redis_segura"]
    volumes:
      - redis_data:/data
    restart: unless-stopped

  app:
    build: .
    ports:
      - "53:53/udp"
      - "53:53/tcp"
      - "4000:4000"
      - "3128:3128"
    depends_on:
      - postgres
      - redis
    restart: unless-stopped
```

## 📈 Performance

### Otimizações Incluídas

- **Pool de conexões** configurado para alta concorrência
- **Cache Redis** com TTL inteligente
- **Índices de banco** otimizados para consultas
- **Compressão** de respostas DNS
- **Rate limiting** para proteção

### Benchmarks

- **Consultas DNS**: 10.000+ req/s
- **Latência média**: < 10ms
- **Cache hit rate**: > 90%
- **Uptime**: 99.9%

## 🔄 Backup e Recuperação

### Backup Automatizado

```bash
# Backup diário (crontab)
0 2 * * * /opt/webfilters/scripts/backup.sh

# Backup manual
./scripts/backup.sh
```

### Recuperação

```bash
# Restaurar backup
./scripts/restore.sh backup_20241201_120000.sql
```

## 🛠️ Troubleshooting

### Problemas Comuns

1. **DNS não resolve**
   ```bash
   # Verificar serviço
   ss -tlnp | grep :53
   dig @127.0.0.1 google.com
   ```

2. **API não responde**
   ```bash
   # Verificar logs
   docker compose logs -f
   curl http://localhost:4000/health
   ```

3. **Erro de migração**
   ```bash
   # Usar script Docker
   npm run db:migrate:docker
   ```

## 📞 Suporte

### Recursos de Ajuda

- 📖 **Documentação**: [docs/](docs/)
- 🐛 **Issues**: [GitHub Issues](https://github.com/seu-usuario/webfilters/issues)
- 💬 **Discussões**: [GitHub Discussions](https://github.com/seu-usuario/webfilters/discussions)

### Logs e Debug

```bash
# Logs da aplicação
tail -f /opt/webfilters/logs/app.log

# Logs do Docker
docker compose logs -f

# Debug detalhado
DEBUG=webfilters:* npm start
```

## 📄 Licença

Este projeto está licenciado sob a [MIT License](LICENSE).

## 🤝 Contribuição

Contribuições são bem-vindas! Por favor:

1. Fork o projeto
2. Crie uma branch para sua feature
3. Commit suas mudanças
4. Push para a branch
5. Abra um Pull Request

## 📊 Status do Projeto

- ✅ **API REST**: Completa
- ✅ **Servidor DNS**: Funcional
- ✅ **Interface Web**: Básica
- ✅ **Sistema Multi-tenant**: Implementado
- ✅ **Cache Redis**: Configurado
- ✅ **ETL Worker**: Funcional
- 🔄 **Frontend React**: Em desenvolvimento
- 🔄 **Dashboard Avançado**: Planejado

---

**WebFilters** - Controle DNS inteligente para o mundo moderno 🚀

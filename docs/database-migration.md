# Migração do Banco de Dados

## Problema

O comando `npm run db:migrate` pode falhar com erro `ECONNREFUSED` quando executado no host, mesmo com os containers Docker rodando. Isso acontece porque:

1. O host não consegue resolver os nomes dos containers (`webfilters-postgres`, `webfilters-redis`)
2. Os containers estão em uma rede Docker isolada
3. O Node.js no host não consegue conectar diretamente aos containers

## Solução

### Opção 1: Usar o script Docker (Recomendado)

```bash
npm run db:migrate:docker
```

Este comando executa as migrações dentro da rede Docker, garantindo conectividade.

### Opção 2: Executar manualmente

```bash
./scripts/migrate-db.sh
```

### Opção 3: Comando Docker direto

```bash
docker run --rm \
  --network webfilters_default \
  -v /opt/webfilters:/app \
  -w /app \
  node:18-alpine \
  sh -c "npm install && DB_HOST=webfilters-postgres DB_PORT=5432 DB_USER=postgres DB_PASSWORD=postgres DB_NAME=dns_filter_db npx knex migrate:latest --knexfile api/knexfile.js"
```

## Verificar Status das Migrações

```bash
docker run --rm \
  --network webfilters_default \
  -v /opt/webfilters:/app \
  -w /app \
  node:18-alpine \
  sh -c "npm install && DB_HOST=webfilters-postgres DB_PORT=5432 DB_USER=postgres DB_PASSWORD=postgres DB_NAME=dns_filter_db npx knex migrate:status --knexfile api/knexfile.js"
```

## Configuração do Ambiente

O arquivo `.env` deve estar configurado com:

```env
DB_HOST=webfilters-postgres
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=postgres
DB_NAME=dns_filter_db
REDIS_HOST=webfilters-redis
REDIS_PORT=6379
REDIS_DB=0
```

## Troubleshooting

### Erro: "type already exists"

Se você receber erro sobre tipo já existir, marque a migração como executada:

```bash
docker exec webfilters-postgres psql -U postgres -d dns_filter_db -c "INSERT INTO knex_migrations (name, batch, migration_time) VALUES ('20241201090000_guardian_extension.js', 2, NOW());"
```

### Verificar Conexão com o Banco

```bash
docker exec webfilters-postgres psql -U postgres -d dns_filter_db -c "SELECT 1;"
```

### Verificar Status dos Containers

```bash
docker compose ps
```

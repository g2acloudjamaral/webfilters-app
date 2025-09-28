# Arquitetura Proposta

## Visao Geral
- App multi-tenant com foco em registro de clientes, IPs autorizados e politicas de filtragem DNS.
- Camadas principais: API (Node.js/Express), ETL de categorias (script existente), worker BullMQ para orquestrar ETL, servidor DNS Node.js (dns2) com integrações Redis, Postgres (persistencia) e Redis (consulta em tempo real).
- Frontend leve em HTML/JS servido pela propria API, direcionado a administradores e clientes finais.
- Separacao entre dados globais (listas de categorias) e configuracoes por cliente (perfis, overrides e IPs aceitos).

## Componentes
1. API/Worker (Node.js)
   - Endpoints REST para gestao de clientes, IPs e overrides.
   - Jobs de sincronizacao: publica politicas por cliente no Redis, agenda execucao do ETL para atualizar dominios.
   - Autenticacao: JWT para usuarios administrativos internos + tokens por cliente para automacao.
2. Worker BullMQ (`npm run start:worker`)
   - Consome fila `etl-jobs` no Redis e dispara `etl-node-project/main.js` via processo filho.
   - Emite logs basicos e devolve resultado/erros para o job no Redis.
3. Frontend estatico (HTML/JS simples)
   - `index.html`: tela de login que armazena o JWT e redireciona para o dashboard ou admin conforme escopo.
   - `dashboard.html`: painel do cliente com cadastro de IPs, visualizacao de logs e estado do cliente.
   - `admin.html`: lista e cria clientes, permitindo alternar visualizacao para o dashboard de um cliente especifico.
4. Servidor DNS Node.js
   - Serviço `api/src/dns` baseado em `dns2`, respondendo consultas DNS diretamente com regras no Redis.
   - Fluxo: valida IP origem, aplica allowlists/denylists, avalia políticas de categoria e, se permitido, encaminha para resolvedores públicos (9.9.9.9, 8.8.8.8).
   - Registra auditoria em PostgreSQL (tabela `query_audit`).
   - Persistencia duravel: clientes, IPs, categorias, dominios globais, overrides, auditoria.
6. Redis
   - Cache e plano de controle em tempo real.
   - Estruturas de dados otimizadas para consultas por IP (SETS e HASHES) e fila BullMQ (`etl-jobs`).
7. ETL atual (`etl-node-project/main.js`)
   - Continua responsavel por baixar listas externas e inserir/atualizar tabela `domains`.
   - Ao finalizar `syncPostgresToRedis`, publica evento `domains.sync.completed` no stream `events:policy` do Redis para o worker reconstruir caches por cliente.

## Esquema Postgres (novo)
```
clients
  id uuid PK
  name text not null
  status text default 'active'
  created_at timestamptz default now()
  updated_at timestamptz default now()

client_users
  id uuid PK
  client_id uuid FK -> clients
  email text unique not null
  password_hash text not null
  role text check in ('owner','admin','viewer')
  last_login timestamptz

client_ips
  id uuid PK
  client_id uuid FK -> clients
  ip_cidr inet not null
  description text
  enabled boolean default true
  created_at timestamptz default now()

categories
  slug text PK
  name text not null
  description text
  default_action text check in ('allow','block') default 'block'

domains
  domain_name text PK
  category_slug text FK -> categories
  source_url text
  last_updated timestamptz

client_category_policy
  id uuid PK
  client_id uuid FK -> clients
  category_slug text FK -> categories
  scope text check in ('global','ip') default 'global'
  client_ip_id uuid null FK -> client_ips
  action text check in ('allow','block') not null
  updated_at timestamptz default now()

client_domain_override
  id uuid PK
  client_id uuid FK -> clients
  client_ip_id uuid null FK -> client_ips
  domain_name text not null
  action text check in ('allow','block') not null
  notes text
  updated_at timestamptz default now()

api_keys
  id uuid PK
  client_id uuid FK -> clients
  name text
  token_hash text not null
  scopes text[]
  expires_at timestamptz

query_audit
  id bigserial PK
  client_id uuid
  client_ip inet
  domain_name text
  action text check in ('allow','block')
  reason text -- categoria, override, nao cadastrado
  resolved_by text check in ('allowlist','denylist','category','fallback','unauthorized')
  logged_at timestamptz default now()
```

## Redis (keys)
- `dns_filter:domains` (HASH) -> { domain: category_slug } [global]
- `clients:{id}:ips` (SET) -> IPs autorizados por cliente
- `client_by_ip` (HASH) -> { ip: client_id } para lookup rapido
- `allowlist:{ip}` (SET) -> dominios liberados manualmente por IP
- `denylist:{ip}` (SET) -> dominios bloqueados manualmente por IP
- `categories:{client_id}` (HASH) -> { category_slug: action }
- `categories:{client_id}:{ip}` (HASH) -> overrides especificas para IP
- `events:policy` (STREAM) -> notificacoes do ETL
- `bull:etl-jobs:*` -> chaves internas da fila BullMQ
- `metrics:queries:{client_id}` (COUNTER) -> agregado para dashboard

## Fluxos Principais
1. Cadastro Cliente
   - Admin chama POST `/clients` na API -> cria registro em `clients`, usuario master e opcionalmente gera `api_key`.
   - API chama job `SyncClientPolicies` para enviar IPs autorizados (inicialmente vazio) ao Redis.
2. Cadastro IP
   - POST `/clients/:id/ips` com IP ou intervalo CIDR.
   - API valida formato, salva em `client_ips`, publica no Redis (`clients:{client_id}:ips`, `client_by_ip`).
3. Configuracao de categorias
   - PATCH `/clients/:id/categories` define acoes `allow/block` por categoria (global).
   - Opcional: `scope=ip` para personalizar por IP.
   - API reconstrui respectivos HASHes no Redis.
4. Overrides de dominio
   - POST `/clients/:id/overrides` com `{domain, action, client_ip_id?}`.
   - Gravacao em Postgres + atualizacao imediata do SET correspondente em Redis.
5. ETL
   - Job agenda (cron) executa `main.js`.
   - Ao concluir `syncPostgresToRedis`, publica evento `domains.sync.completed`, que deve ser consumido pelo worker de politicas.
   - Rotas de admin podem disparar `/jobs/etl`, que apenas enfileira o trabalho na BullMQ; o worker executa o script e devolve status.
6. Consulta DNS via servidor Node.js
   - O serviço DNS lê o IP de origem, busca  `client_by_ip` no Redis e recusa consultas de IPs não autorizados. 
   - Aplica allowlists/denylists específicas por IP ( `allowlist:{ip}`, `denylist:{ip}`). 
   - Determina a categoria do domínio ( `dns_filter:domains`) e consulta políticas em `categories:{client}` e `categories:{client}:{ip}`. 
   - Bloqueia devolvendo A  `192.0.2.100` quando a política for `block`; caso contrário, resolve via upstreams públicos (9.9.9.9, 8.8.8.8) e repassa a resposta ao cliente. 
   - Cada decisão é registrada em  `query_audit` (allow/block + razão). 

## Consideracoes de Seguranca
- Servidor DNS Node.js ouvindo nas portas 53 TCP/UDP; garanta firewall restringindo consultas a IPs confiáveis.
- API exposta via HTTPS com rate limiting e auditoria.
- Hashes de API keys e senhas com Argon2.
- Processos isolados em containers (Docker Compose) para facilitar deploy.

## Backlog Inicial
1. Criar API (Express + Prisma/Knex) com endpoints descritos.
2. Ajustar ETL para usar novas colunas `category_slug` e sincronizar novas categorias.
3. Escrever worker `syncPolicies.ts` que rebuilda Redis a partir do Postgres.
4. Atualizar `Corefile` para validar IP autorizado antes dos demais checks.
5. Automacao DevOps: docker-compose com services (api, coredns, postgres, redis, etl cron).
6. Painel web futuro (React ou Next.js) para clientes gerirem politicas e consultar relatorios.

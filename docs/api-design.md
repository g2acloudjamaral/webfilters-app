# API Design

## Autenticacao
- POST `/auth/login` -> retorna JWT para usuarios internos.
- POST `/auth/token` -> troca api_key por token de sessao client-side (para automatizacao).
- Middleware valida escopos (`clients:read`, `clients:write`, `policy:write`, `audit:read`).

## Clientes
- POST `/clients` -> cria cliente (nome, status opcional).
- GET `/clients` -> lista com filtro por status.
- GET `/clients/{id}` -> detalhes incluindo IPs e contagem de overrides.
- PATCH `/clients/{id}` -> atualiza nome/status.
- DELETE `/clients/{id}` -> marca como `disabled` e remove chaves do Redis.

## Usuarios do Cliente
- POST `/clients/{id}/users` -> cria usuario (email, senha inicial, role).
- POST `/clients/{id}/users/{userId}/reset-password` -> envia reset via email (integra Mailgun/SMTP).
- DELETE `/clients/{id}/users/{userId}` -> desativa usuario.

## IPs
- POST `/clients/{id}/ips` -> payload `{ ip_cidr, description }`.
- GET `/clients/{id}/ips` -> lista IPs.
- PATCH `/clients/{id}/ips/{ipId}` -> alterar descricao ou `enabled`.
- DELETE `/clients/{id}/ips/{ipId}` -> soft delete (enabled=false).
- POST `/clients/{id}/ips/{ipId}:sync` -> repopular Redis manualmente (fallback).

## Categorias
- GET `/categories` -> lista global com contagem de dominios.
- PATCH `/clients/{id}/categories` -> payload `{ overrides: [{ category_slug, action, scope, client_ip_id? }] }`.
- GET `/clients/{id}/categories` -> retorna politicas do cliente (herdadas + custom).

## Overrides de Dominio
- POST `/clients/{id}/overrides` -> cria override; aceita lista em lote, ate 100 dominios.
- GET `/clients/{id}/overrides` -> suporte a filtro por `action` e `client_ip_id`.
- DELETE `/clients/{id}/overrides/{overrideId}` -> remove override (e sincroniza Redis).

## Auditoria
- GET `/clients/{id}/audit` -> query params `ip`, `domain`, `action`, `since`, `until`.
- GET `/metrics/top-blocked` -> ranking por categoria/dominio.

## Admin Ferramentas
- POST `/jobs/etl` -> agenda execucao manual do ETL.
- GET `/jobs/status` -> status recente de execucoes ETL/Sync.

## Eventos de Sincronizacao
- API publica eventos em Redis Stream `events:policy` com body `{ client_id, type, payload }`.
- Worker consome e atualiza hashes/sets para garantir eventual consistency.

## Webhooks (opcional)
- POST `/webhooks/dns-logs` -> CoreDNS pode postar logs agregados caso nao use syslog.

## Validacoes Importantes
- IPs aceitos: IPv4/IPv6 + blocos CIDR /32 ate /24 (padrao); allowed range configuravel.
- Dominios: normalizar com mesma funcao `normalizeDomain` do ETL.
- Rate Limits diferenciados por role: 100 req/min para admins internos, 30 req/min por cliente.
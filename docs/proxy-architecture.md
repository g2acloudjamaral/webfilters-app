# Arquitetura Proxy HTTP/HTTPS

## Visão Geral

O sistema WebFilter agora funciona como um **Proxy HTTP/HTTPS** similar ao Squid, mantendo todas as funcionalidades de filtragem multi-tenant existentes.

## Componentes

### 1. Servidor Proxy (`api/src/proxy/`)
- **Porta**: 3128 (padrão Squid)
- **Protocolos**: HTTP/HTTPS
- **Funcionalidades**:
  - Filtragem por categoria
  - Allowlist/Denylist por IP
  - Autenticação por IP
  - Auditoria completa
  - Multi-tenant

### 2. Fluxo de Filtragem

```
Cliente → Proxy (3128) → Verificações → Destino
```

**Verificações em ordem:**
1. **IP Autorizado** - Verifica se IP está cadastrado
2. **Allowlist** - Domínios liberados manualmente
3. **Denylist** - Domínios bloqueados manualmente  
4. **Política de Categoria** - Baseada em categorias
5. **Proxy** - Encaminha requisição se permitido

### 3. Páginas de Bloqueio

- **IP não autorizado**: Página personalizada
- **Domínio bloqueado**: Página com motivo
- **Categoria bloqueada**: Página com categoria

## Configuração do Cliente

### Navegador
```
Proxy HTTP: 172.100.0.119:3128
Proxy HTTPS: 172.100.0.119:3128
```

### Sistema (Linux)
```bash
export http_proxy=http://172.100.0.119:3128
export https_proxy=http://172.100.0.119:3128
```

### Windows
```
Configurações de Internet → Conexões → Configurações de LAN
Proxy: 172.100.0.119:3128
```

## Vantagens do Proxy vs DNS

### ✅ **Proxy HTTP/HTTPS**
- **Filtragem completa** - HTTP/HTTPS
- **Controle granular** - Por URL, método, header
- **Logs detalhados** - Requisições completas
- **Páginas de bloqueio** - Personalizáveis
- **Compatibilidade** - Funciona com qualquer aplicação

### ❌ **DNS apenas**
- **Limitado** - Apenas resolução de nomes
- **Bypass fácil** - DNS alternativos
- **Sem controle** - Não filtra conteúdo
- **Logs limitados** - Apenas consultas DNS

## Integração com Sistema Existente

### Redis (mantido)
- `client_by_ip` - IPs autorizados
- `allowlist:{ip}` - Domínios liberados
- `denylist:{ip}` - Domínios bloqueados
- `categories:{client}` - Políticas por categoria
- `dns_filter:domains` - Categorização de domínios

### PostgreSQL (mantido)
- `query_audit` - Logs de requisições
- `clients` - Dados dos clientes
- `client_ips` - IPs autorizados
- `categories` - Categorias disponíveis

### API (mantida)
- Endpoints existentes funcionam
- Dashboard do cliente atualizado
- Admin panel mantido

## Scripts Disponíveis

```bash
# Iniciar apenas o proxy
npm run start:proxy

# Iniciar todos os serviços (DNS + API + Worker + Proxy)
npm start

# Iniciar serviços individuais
npm run start:api
npm run start:worker
npm run start:proxy
```

## Monitoramento

### Logs do Proxy
```bash
# Ver logs em tempo real
tail -f /var/log/webfilter-proxy.log

# Ver requisições bloqueadas
grep "blocked" /var/log/webfilter-proxy.log
```

### Dashboard
- Acesse: `http://172.100.0.119:4000`
- Login com credenciais do cliente
- Visualize logs e estatísticas

## Segurança

### Firewall
```bash
# Permitir apenas IPs autorizados
iptables -A INPUT -p tcp --dport 3128 -s 172.100.0.0/24 -j ACCEPT
iptables -A INPUT -p tcp --dport 3128 -j DROP
```

### Autenticação
- **Por IP**: Apenas IPs cadastrados
- **Por cliente**: Isolamento completo
- **Auditoria**: Todas as requisições logadas

## Migração do DNS para Proxy

### 1. Configurar clientes
- Adicionar IPs autorizados no admin
- Configurar políticas de categoria
- Testar conectividade

### 2. Configurar proxy nos clientes
- Navegador: Configurar proxy HTTP/HTTPS
- Sistema: Configurar variáveis de ambiente
- Aplicações: Configurar proxy se necessário

### 3. Monitorar
- Verificar logs de auditoria
- Ajustar políticas conforme necessário
- Treinar usuários finais

## Próximos Passos

1. **Testar proxy** com clientes reais
2. **Configurar SSL/TLS** para HTTPS
3. **Implementar cache** para performance
4. **Adicionar relatórios** avançados
5. **Integrar com Active Directory** (opcional)




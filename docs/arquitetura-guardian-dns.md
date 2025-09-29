# GuardianDNS - Arquitetura Proposta

## Visão Geral
GuardianDNS é uma solução de filtragem DNS multiplataforma focada em controle granular de acesso a conteúdo, autenticação flexível de usuários e relatórios detalhados para redes corporativas e ambientes educacionais. O sistema é composto por serviços independentes que se comunicam por eventos e APIs REST, com persistência em PostgreSQL e Redis para garantir resiliência, alta disponibilidade e possibilidade de expansão tanto on-premises quanto em nuvem.

## Componentes Centrais
- **Resolver DNS Híbrido**: processa requisições TCP/UDP e HTTPS (DoH), aplica políticas de filtragem em tempo real e mantém um cache local para acelerar respostas.
- **Motor de Políticas**: avalia regras por usuário, grupo, horário e categoria, com suporte a limites de dados e tempo de tela.
- **Serviço de Identidade**: gerencia usuários e grupos, autenticação por credencial, IP ou faixa, integrações com Active Directory (local e nuvem) e 802.1X.
- **Coletor de Telemetria**: armazena logs detalhados com nomes de usuário, gera relatórios, exporta via Syslog e alimenta dashboards.
- **Painel Administrativo**: interface web para configuração de políticas, cadastro de usuários e monitoramento em tempo real.
- **Conectores Remotos**: clientes leves para filtrar tráfego de dispositivos externos ou redes remotas por DNS sobre HTTPS, com suporte multiplataforma e multitenancy.
- **Armazenamento Persistente**: PostgreSQL guarda grupos, usuários, políticas, categorias e relatórios; Redis concentra chaves de sessão, listas de permissão, cache distribuído e contadores de uso diário.

## Fluxo de Requisição DNS
1. O `listener` recebe o pacote DNS (UDP/TCP ou HTTPS). 
2. O `UserContextResolver` identifica o usuário pelo token, IP ou associação MAC/hostname.
3. O `policy-engine` carrega políticas relevantes (usuário, grupos, políticas globais e categoria).
4. O `category-service` classifica o domínio (cache local, categorias dinâmicas e listas personalizadas).
5. O motor decide: permitir, bloquear, redirecionar para página de bloqueio ou aplicar SafeSearch.
6. A resposta é armazenada no `LocalCache` com TTL inteligente e enviada ao cliente.
7. O `telemetry-service` grava o evento e atualiza contadores de uso.

## Funcionalidades Chave
- **Bloqueio por Categoria**: banco de dados de categorias com atualização incremental e classificação dinâmica via IA opcional. Permite categorias personalizadas e listas de exceção.
- **Cache DNS Local**: cache de respostas com invalidação baseada em TTL original, além de pré-busca de domínios populares.
- **Autenticação Flexível**: combina credenciais, tokens JWT, IP ranges, MAC, 802.1X e integrações AD (LDAP, Azure AD).
- **Políticas Granulares**: múltiplos perfis por usuário/grupo, com regras por horário, limites de dados, tempo de uso e SafeSearch forçado.
- **Clustering & Alta Disponibilidade**: sincronização de cache e políticas via Redis/etcd, balanceamento de carga e failover automático.
- **Relatórios & Auditoria**: consultas filtradas por usuário, domínio, categoria, exportação Syslog, dashboards e notificações.
- **Serviço de Retransmissão (Relay)**: agentes locais relatam tráfego individual quando múltiplos usuários compartilham NAT ou roteadores.
- **Multitenancy & Marca Própria**: isolamento lógico por tenant, com marcas/branded portals diferentes.

## Integrações Externas
- **Active Directory**: sincronização incremental, mapeamento de grupos, login único (Kerberos/NTLM), suporte a Azure AD via OAuth/OpenID Connect.
- **802.1X**: servidor RADIUS integrado para autenticação de dispositivos Wi-Fi.
- **Syslog**: exportação em formatos RFC5424 e CEF para ferramentas SIEM.
- **API REST**: CRUD de usuários, grupos, políticas, consulta de relatórios e integração com sistemas de terceiros.

## Modelo de Dados (resumo)
- `users`: credenciais, identificação, limites de dados/tempo, associação AD.
- `groups`: políticas herdadas, categorias bloqueadas/liberadas, limites e horários.
- `policies`: regras específicas, priorização e ações.
- `domains`: cache de classificações, fonte de categorização e reputação.
- `sessions`: tokens ativos, dispositivos e método de autenticação.
- `logs`: eventos DNS completos, contadores e marcadores de auditoria.

## Evolução Planejada
1. MVP com filtragem por categoria estática, cache e relatórios básicos.
2. Persistência completa em PostgreSQL/Redis e API pública de gestão.
3. Adição de autenticação avançada, Active Directory e limites de consumo.
4. Suporte completo a DoH, multitenancy e clustering.
5. Introdução de classificação dinâmica com machine learning e automação de políticas.

Esta proposta serve como base para implementar um produto original que entrega funcionalidades comparáveis a soluções comerciais, mantendo flexibilidade tecnológica e possibilidade de expansão.

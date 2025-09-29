# GuardianDNS - Guia de Uso

## Funcionalidades Disponíveis
- Bloqueio de sites por categorias (incluindo categorias personalizadas)
- Cache DNS local com TTL inteligente e limite de tamanho
- Autenticação por IP, faixa de IP, MAC ou hostname
- Políticas diferenciadas por usuário e grupo
- Aplicação de SafeSearch em provedores populares
- Quotas de dados e tempo de tela (estimadas por uso de DNS)
- Telemetria com identificação de usuário, grupos, política e categoria
- Persistência em PostgreSQL e Redis para listas dinâmicas e contadores diários
- API de gestão para criar grupos, usuários, políticas e categorias customizadas
- Pontos de integração previstos para Active Directory, RADIUS 802.1X, Syslog e agentes remotos

## Estrutura dos Componentes
- `simple-dns-server.js`: servidor principal que aplica políticas e integra com o cache
- `config/guardian-config.json`: configurações de DNS, categorias, usuários, grupos e políticas
- `lib/`: camada de serviços
  - `config-loader.js`: carrega e valida o arquivo de configuração
  - `cache.js`: implementação de cache TTL
  - `user-directory.js`: resolve contexto do usuário
  - `category-service.js`: classifica domínios em categorias
  - `policy-engine.js`: decide se o domínio será bloqueado, liberado ou reescrito
  - `quota-evaluator.js`: verifica limites de dados e tempo de tela
  - `telemetry.js`: coleta eventos para relatórios
  - `domain-utils.js` e `network-utils.js`: utilidades auxiliares

## Pré-requisitos
- PostgreSQL com as migrações aplicadas (`npm run db:migrate`).
- Redis acessível pelo endereço configurado nas variáveis de ambiente.
- Arquivo `.env` contendo `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `REDIS_HOST`, `REDIS_PORT`, `REDIS_DB`.

## Como Executar
1. Ajuste o arquivo `config/guardian-config.json` apenas para parâmetros de rede (DNS e telemetria). Grupos, usuários, políticas e categorias passam a ser carregados do banco automaticamente.
2. Defina variáveis de ambiente opcionais:
   - `DNS_ADDRESS`: endereço IP para escutar (padrão `0.0.0.0`)
   - `DNS_PORT`: porta para escutar (padrão `config.dns.listenPort` ou `53`)
3. Execute `node simple-dns-server.js` para iniciar o resolver GuardianDNS.
4. Levante a API de gestão (`npm run start:api`) para administrar os dados via REST.
5. Configure clientes DNS para apontar para o IP/porta definidos.

## Personalização
- **Categorias**: use `POST /guardian/custom-categories` e `PATCH /guardian/custom-categories/:slug` para manter domínios customizados.
- **Grupos**: gerencie via `POST /guardian/groups` e `PATCH /guardian/groups/:id` definindo bloqueios, quotas e SafeSearch.
- **Usuários**: associe IPs, faixas, MACs e aliases com `POST /guardian/users`.
- **Políticas Avançadas**: crie regras de bloqueio/liberação com `POST /guardian/policies` e vincule a grupos específicos.
- **Relatórios**: consulte `GET /guardian/logs` filtrando por usuário, ação ou intervalo de datas.

## Próximos Passos Sugeridos
- Implementar persistência em banco de dados para usuários e logs.
- Criar API e interface web para gerenciamento.
- Adicionar suportes reais a Active Directory, RADIUS e Syslog.
- Desenvolver cliente de filtragem remota com DNS sobre HTTPS.
- Introduzir clusterização com sincronização via Redis ou etcd.

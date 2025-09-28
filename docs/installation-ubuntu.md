# Guia de Instalação (Ubuntu 22.04+)

Este guia descreve como preparar um servidor Ubuntu limpo para executar a plataforma de Webfilter (API + ETL + CoreDNS + banco/cache). Ajuste caminhos/conexões conforme o seu ambiente.

## 1. Atualizar o sistema

```bash
sudo apt update && sudo apt upgrade -y
```

## 2. Instalar pré-requisitos principais

```bash
sudo apt install -y build-essential curl git unzip
```

### Node.js

Instale a versão LTS mais recente do Node via [NodeSource](https://github.com/nodesource/distributions):

```bash
curl -fsSL https://deb.nodesource.com/setup_lts.x | sudo -E bash -
sudo apt install -y nodejs
node -v
npm -v
```

### Docker + Docker Compose

```bash
sudo apt install -y ca-certificates curl gnupg
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg
echo \
  "deb [arch="$(dpkg --print-architecture)" signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker "$USER"
newgrp docker
```

### CoreDNS

Baixe o binário mais recente (ajuste a versão conforme necessário):

```bash
wget https://github.com/coredns/coredns/releases/download/v1.11.1/coredns_1.11.1_linux_amd64.tgz
sudo tar -xzf coredns_1.11.1_linux_amd64.tgz -C /usr/local/bin coredns
sudo chmod +x /usr/local/bin/coredns
coredns -version
```

## 3. Clonar o repositório

```bash
cd /opt
sudo git clone https://seu-repositorio/webfilters.git
sudo chown -R $USER:$USER webfilters
cd webfilters
```

## 4. Configurar variáveis de ambiente (opcional)

Crie um arquivo `.env` na raiz para sobrescrever credenciais padrão se desejar:

```bash
cat <<'EOF' > .env
DB_HOST=127.0.0.1
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=postgres
DB_NAME=dns_filter_db
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
REDIS_DB=0
JWT_SECRET=minha-chave-secreta
API_PORT=4000
EOF
```

## 5. Provisionar Postgres + Redis com Docker

O repositório inclui um `docker-compose.yml`:

```bash
docker compose up -d
```

Verifique os contêineres:

```bash
docker compose ps
```

## 6. Instalar dependências do projeto

```bash
npm install
```

## 7. Executar migrações e seeds

Crie o schema e dados iniciais (categorias + usuário admin@admin / 123456):

```bash
npm run db:migrate
npm run db:seed
```

## 8. Iniciar a plataforma (CoreDNS + API + Worker)

O script padrão sobe todos os componentes. Garante que o binário do CoreDNS esteja no PATH (ou defina `COREDNS_BIN=/usr/local/bin/coredns`).

```bash
npm start
```

Saída esperada (trecho):

```
Iniciando CoreDNS...
Iniciando API...
Iniciando worker ETL...
API listening on port 4000
Worker listening on queue etl-jobs
```

Mantenha o processo em primeiro plano (use `screen`/`tmux` ou um serviço systemd para produção).

## 9. Abrir portas necessárias

### Firewall UFW (exemplo)

```bash
sudo ufw allow 22/tcp
sudo ufw allow 4000/tcp          # API/Frontend
sudo ufw allow 53/tcp
sudo ufw allow 53/udp            # CoreDNS
sudo ufw enable
```

Garanta que a camada de rede (SGs, ACLs) também permita acesso à porta 53 de onde os clientes DNS vão consultar.

## 10. Login inicial e configuração

1. Acesse `http://<IP_SERVIDOR>:4000/` e faça login com `admin@admin` / `123456`.
2. Na página Admin cadastre clientes adicionais e gere IPs autorizados.
3. Cadastre IPs/CIDRs do cliente no Dashboard.
4. Aponte o DNS das máquinas do cliente para o IP do servidor (porta 53).

## 11. Logs e monitoramento

- API/worker/ETL: saem no console do `npm start`.
- CoreDNS: logs habilitados no `Corefile` (mostram IP, domínio, ação).
- Redis: `docker exec webfilters-redis redis-cli ...`
- Postgres: `docker exec -it webfilters-postgres psql -U postgres dns_filter_db`

## 12. Atualizações futuras

1. Pare os serviços (`Ctrl+C` no `npm start`).
2. `git pull`
3. `npm install`
4. `npm run db:migrate`
5. `npm start`

## 13. Troubleshooting rápido

- **CoreDNS não sobe**: verifique permissão na porta 53 (`sudo lsof -i :53`).
- **Consultas retornam NXDOMAIN**: confirme cadastro do IP (`redis-cli HGET client_by_ip <IP>`).
- **API 404 na raiz**: o frontend está em `index.html`; use `http://IP:4000/index.html`.
- **ETL não roda**: veja filas (`docker exec webfilters-redis redis-cli XLEN events:policy`) ou logs do worker.

Pronto! O ambiente Ubuntu está preparado para atender as requisições DNS dos clientes com o painel web integrado.
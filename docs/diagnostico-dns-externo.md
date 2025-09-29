# Diagnóstico DNS Externo - WebFilters

## 🔍 **Problema Identificado**

O servidor DNS não está acessível externamente no IP `172.100.0.119` para consultas do IP `172.100.0.101`.

### 📊 **Status Atual**

| Componente | Status | Observação |
|------------|--------|------------|
| **Servidor DNS** | ❌ | Não está rodando na porta 53 |
| **Porta 53 UDP** | ❌ | Não escutando |
| **Porta 53 TCP** | ❌ | Não escutando |
| **Conectividade Externa** | ❌ | Timeout nas consultas |

### 🧪 **Testes Realizados**

#### ❌ **Teste Externo (Windows)**
```powershell
nslookup globo.com 172.100.0.119
# Resultado: DNS request timed out
# Timeout: 2 seconds
```

#### ❌ **Teste Local**
```bash
ss -tlnp | grep :53
# Resultado: Nenhuma porta 53 ativa

ss -ulnp | grep :53  
# Resultado: Nenhuma porta 53 ativa
```

### 🔧 **Possíveis Causas**

1. **Servidor DNS não está rodando**
   - Processo não iniciado
   - Erro na inicialização
   - Permissões insuficientes

2. **Problema de rede**
   - Firewall bloqueando porta 53
   - IP não configurado corretamente
   - Roteamento de rede

3. **Problema de configuração**
   - Servidor não escutando em 0.0.0.0
   - Porta 53 ocupada por outro serviço
   - Erro no código DNS

### 🛠️ **Soluções Implementadas**

#### 1. **Script de Teste DNS**
```bash
# Criado: scripts/test-dns.js
# Função: Testar servidor DNS isoladamente
sudo node scripts/test-dns.js
```

#### 2. **Verificação de Permissões**
```bash
# Porta 53 requer privilégios de root
sudo node api/src/dns/index.js
```

#### 3. **Teste com Porta Alternativa**
```bash
# Testar com porta 5353 primeiro
DNS_PORT=5353 node api/src/dns/index.js
```

### 📋 **Próximos Passos**

#### 1. **Verificar Status do Sistema**
```bash
# Verificar se há processos DNS rodando
ps aux | grep dns

# Verificar portas em uso
ss -tlnp | grep :53
ss -ulnp | grep :53
```

#### 2. **Iniciar Servidor DNS**
```bash
# Iniciar com privilégios de root
sudo node api/src/dns/index.js

# Verificar se está escutando
ss -tlnp | grep :53
```

#### 3. **Configurar Firewall**
```bash
# Permitir porta 53 UDP/TCP
sudo ufw allow 53/udp
sudo ufw allow 53/tcp

# Verificar regras
sudo ufw status
```

#### 4. **Testar Conectividade**
```bash
# Teste local
dig @127.0.0.1 google.com

# Teste externo (do Windows)
nslookup google.com 172.100.0.119
```

### 🔧 **Comandos de Diagnóstico**

#### Verificar Status
```bash
# Status dos serviços
./scripts/health-check.sh

# Verificar portas
ss -tlnp | grep :53
ss -ulnp | grep :53

# Verificar processos
ps aux | grep dns
```

#### Iniciar Serviços
```bash
# Iniciar DNS com sudo
sudo node api/src/dns/index.js

# Iniciar todos os serviços
npm start
```

#### Testar Conectividade
```bash
# Teste local UDP
dig @127.0.0.1 google.com +notcp

# Teste local TCP  
dig @127.0.0.1 google.com +tcp

# Teste externo (do cliente)
nslookup google.com 172.100.0.119
```

### 📊 **Status Esperado**

Após correção, o servidor deve estar:

```bash
# Porta 53 UDP ativa
ss -ulnp | grep :53
# Resultado esperado: UNCONN 0 0 0.0.0.0:53

# Porta 53 TCP ativa  
ss -tlnp | grep :53
# Resultado esperado: LISTEN 0 511 0.0.0.0:53
```

### 🎯 **Objetivo**

O servidor DNS deve estar acessível externamente no IP `172.100.0.119` para receber consultas DNS de clientes na rede.

**Status Atual**: ❌ **DNS EXTERNO NÃO FUNCIONANDO**
**Próximo Passo**: Iniciar servidor DNS com privilégios de root

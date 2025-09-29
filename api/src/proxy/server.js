const http = require('http');
const https = require('https');
const url = require('url');
const { createProxyMiddleware } = require('http-proxy-middleware');
const Redis = require('ioredis');
const { Pool } = require('pg');

// Configurações
const config = {
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: process.env.REDIS_PORT || 6379,
  },
  postgres: {
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    database: process.env.DB_NAME || 'dns_filter_db',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
  },
  proxy: {
    port: process.env.PROXY_PORT || 3128,
    host: process.env.PROXY_HOST || '0.0.0.0',
  }
};

// Conexões
const redis = new Redis(config.redis);
const pool = new Pool(config.postgres);

// IPs de bloqueio (similar ao Squid)
const BLOCK_IP = '192.0.2.100';
const BLOCK_PAGE = `
<!DOCTYPE html>
<html>
<head>
    <title>Acesso Bloqueado</title>
    <style>
        body { font-family: Arial, sans-serif; text-align: center; padding: 50px; }
        .blocked { color: #d32f2f; }
    </style>
</head>
<body>
    <h1 class="blocked">🚫 Acesso Bloqueado</h1>
    <p>Este site foi bloqueado pela política de filtragem.</p>
    <p><strong>Motivo:</strong> <span id="reason">Categoria bloqueada</span></p>
    <p><strong>Cliente:</strong> <span id="client">Sistema de Filtragem</span></p>
</body>
</html>
`;

/**
 * Verifica se o IP está autorizado
 */
async function isAuthorizedIP(clientIp) {
  try {
    const clientId = await redis.hget('client_by_ip', clientIp);
    return clientId !== null;
  } catch (error) {
    console.error('Erro ao verificar IP autorizado:', error);
    return false;
  }
}

/**
 * Verifica se o domínio está na allowlist
 */
async function isInAllowlist(clientIp, domain) {
  try {
    const allowlistKey = `allowlist:${clientIp}`;
    return await redis.sismember(allowlistKey, domain);
  } catch (error) {
    console.error('Erro ao verificar allowlist:', error);
    return false;
  }
}

/**
 * Verifica se o domínio está na denylist
 */
async function isInDenylist(clientIp, domain) {
  try {
    const denylistKey = `denylist:${clientIp}`;
    return await redis.sismember(denylistKey, domain);
  } catch (error) {
    console.error('Erro ao verificar denylist:', error);
    return false;
  }
}

/**
 * Verifica política de categoria
 */
async function checkCategoryPolicy(clientId, clientIp, domain) {
  try {
    // Buscar categoria do domínio
    const category = await redis.hget('dns_filter:domains', domain);
    if (!category) {
      return { action: 'allow', reason: 'não categorizado' };
    }

    // Verificar política por IP específico
    const ipPolicyKey = `categories:${clientId}:${clientIp}`;
    const ipPolicy = await redis.hget(ipPolicyKey, category);
    
    if (ipPolicy) {
      return { action: ipPolicy, reason: `categoria:${category} (IP específico)` };
    }

    // Verificar política global do cliente
    const globalPolicyKey = `categories:${clientId}`;
    const globalPolicy = await redis.hget(globalPolicyKey, category);
    
    if (globalPolicy) {
      return { action: globalPolicy, reason: `categoria:${category} (global)` };
    }

    // Política padrão da categoria
    const categoryDefault = await redis.hget('category_defaults', category);
    return { 
      action: categoryDefault || 'allow', 
      reason: `categoria:${category} (padrão)` 
    };
  } catch (error) {
    console.error('Erro ao verificar política de categoria:', error);
    return { action: 'allow', reason: 'erro na verificação' };
  }
}

/**
 * Registra auditoria da requisição
 */
async function recordAudit(clientId, clientIp, domain, action, reason, method = 'GET') {
  try {
    const query = `
      INSERT INTO query_audit (client_id, client_ip, domain_name, action, reason, resolved_by, logged_at)
      VALUES ($1, $2, $3, $4, $5, $6, NOW())
    `;
    
    await pool.query(query, [
      clientId,
      clientIp,
      domain,
      action,
      reason,
      'fallback'
    ]);
  } catch (error) {
    console.error('Erro ao registrar auditoria:', error);
  }
}

/**
 * Cria página de bloqueio personalizada
 */
function createBlockPage(reason, clientName = 'Sistema de Filtragem') {
  return BLOCK_PAGE
    .replace('Categoria bloqueada', reason)
    .replace('Sistema de Filtragem', clientName);
}

/**
 * Servidor Proxy HTTP/HTTPS
 */
class ProxyServer {
  constructor() {
    this.server = null;
  }

  async start() {
    console.log('🚀 Iniciando servidor proxy HTTP/HTTPS...');
    
    this.server = http.createServer(async (req, res) => {
      await this.handleRequest(req, res);
    });

    this.server.listen(config.proxy.port, config.proxy.host, () => {
      console.log(`✅ Servidor proxy rodando em ${config.proxy.host}:${config.proxy.port}`);
    });

    this.server.on('error', (error) => {
      console.error('❌ Erro no servidor proxy:', error);
    });
  }

  async handleRequest(req, res) {
    const clientIp = req.connection.remoteAddress;
    const targetUrl = req.url;
    
    console.log(`📥 Requisição: ${req.method} ${targetUrl} de ${clientIp}`);

    try {
      // 1. Verificar se IP está autorizado
      const clientId = await redis.hget('client_by_ip', clientIp);
      if (!clientId) {
        console.log(`🚫 IP não autorizado: ${clientIp}`);
        res.writeHead(403, { 'Content-Type': 'text/html' });
        res.end(createBlockPage('IP não autorizado'));
        await recordAudit(null, clientIp, targetUrl, 'block', 'IP não autorizado', req.method);
        return;
      }

      // 2. Extrair domínio da URL
      const parsedUrl = url.parse(targetUrl);
      const domain = parsedUrl.hostname;
      
      if (!domain) {
        res.writeHead(400, { 'Content-Type': 'text/plain' });
        res.end('URL inválida');
        return;
      }

      // 3. Verificar allowlist
      if (await isInAllowlist(clientIp, domain)) {
        console.log(`✅ Domínio na allowlist: ${domain}`);
        await this.proxyRequest(req, res, targetUrl);
        await recordAudit(clientId, clientIp, domain, 'allow', 'allowlist', req.method);
        return;
      }

      // 4. Verificar denylist
      if (await isInDenylist(clientIp, domain)) {
        console.log(`🚫 Domínio na denylist: ${domain}`);
        res.writeHead(403, { 'Content-Type': 'text/html' });
        res.end(createBlockPage('Domínio bloqueado manualmente'));
        await recordAudit(clientId, clientIp, domain, 'block', 'denylist', req.method);
        return;
      }

      // 5. Verificar política de categoria
      const policy = await checkCategoryPolicy(clientId, clientIp, domain);
      
      if (policy.action === 'block') {
        console.log(`🚫 Domínio bloqueado por categoria: ${domain} (${policy.reason})`);
        res.writeHead(403, { 'Content-Type': 'text/html' });
        res.end(createBlockPage(policy.reason));
        await recordAudit(clientId, clientIp, domain, 'block', policy.reason, req.method);
        return;
      }

      // 6. Permitir acesso
      console.log(`✅ Acesso permitido: ${domain}`);
      await this.proxyRequest(req, res, targetUrl);
      await recordAudit(clientId, clientIp, domain, 'allow', policy.reason, req.method);

    } catch (error) {
      console.error('❌ Erro ao processar requisição:', error);
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('Erro interno do servidor');
    }
  }

  async proxyRequest(req, res, targetUrl) {
    try {
      const parsedUrl = url.parse(targetUrl);
      const isHttps = parsedUrl.protocol === 'https:';
      const httpModule = isHttps ? https : http;

      const options = {
        hostname: parsedUrl.hostname,
        port: parsedUrl.port || (isHttps ? 443 : 80),
        path: parsedUrl.path,
        method: req.method,
        headers: {
          ...req.headers,
          host: parsedUrl.hostname
        }
      };

      const proxyReq = httpModule.request(options, (proxyRes) => {
        res.writeHead(proxyRes.statusCode, proxyRes.headers);
        proxyRes.pipe(res);
      });

      proxyReq.on('error', (error) => {
        console.error('❌ Erro no proxy:', error);
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end('Erro ao conectar com o servidor de destino');
      });

      req.pipe(proxyReq);
    } catch (error) {
      console.error('❌ Erro ao fazer proxy da requisição:', error);
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('Erro interno do servidor');
    }
  }

  stop() {
    if (this.server) {
      this.server.close();
      console.log('🛑 Servidor proxy parado');
    }
  }
}

// Inicializar servidor
if (require.main === module) {
  const proxyServer = new ProxyServer();
  proxyServer.start();

  // Graceful shutdown
  process.on('SIGTERM', () => {
    console.log('🛑 Recebido SIGTERM, parando servidor...');
    proxyServer.stop();
    process.exit(0);
  });

  process.on('SIGINT', () => {
    console.log('🛑 Recebido SIGINT, parando servidor...');
    proxyServer.stop();
    process.exit(0);
  });
}

module.exports = ProxyServer;


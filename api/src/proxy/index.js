#!/usr/bin/env node

/**
 * Servidor Proxy HTTP/HTTPS
 * Funciona como um Squid Proxy com filtragem baseada em categorias
 */

const ProxyServer = require('./server');

console.log('🌐 Iniciando WebFilter Proxy Server...');
console.log('📋 Funcionalidades:');
console.log('   ✅ Filtragem por categoria');
console.log('   ✅ Allowlist/Denylist por IP');
console.log('   ✅ Autenticação por IP');
console.log('   ✅ Auditoria completa');
console.log('   ✅ Multi-tenant');

const proxyServer = new ProxyServer();
proxyServer.start();




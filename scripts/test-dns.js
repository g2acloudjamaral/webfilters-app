#!/usr/bin/env node

// Script de teste do servidor DNS
const dns = require('dns2');
const { Packet } = dns;

console.log('🔍 Testando servidor DNS...');

try {
  // Criar servidor DNS simples
  const server = dns.createServer({ udp: true, tcp: true });
  
  server.on('request', (request, send, client) => {
    console.log(`📨 Requisição DNS de ${client.address}: ${request.questions[0]?.name}`);
    
    const response = Packet.createResponseFromRequest(request);
    response.answers.push({
      name: request.questions[0].name,
      type: Packet.TYPE.A,
      class: Packet.CLASS.IN,
      ttl: 60,
      address: '127.0.0.1'
    });
    
    send(response);
  });
  
  server.on('listening', () => {
    console.log('✅ Servidor DNS iniciado com sucesso!');
    console.log('📡 Escutando em 0.0.0.0:53 (UDP e TCP)');
  });
  
  server.on('error', (err) => {
    console.error('❌ Erro no servidor DNS:', err);
  });
  
  // Tentar iniciar na porta 53
  const port = 53;
  const address = '0.0.0.0';
  
  console.log(`🚀 Iniciando servidor DNS em ${address}:${port}...`);
  
  server.listen({ 
    udp: { port, address }, 
    tcp: { port, address } 
  }).then(() => {
    console.log('🎉 Servidor DNS funcionando!');
    console.log('📊 Status:');
    console.log(`   - UDP: ${address}:${port}`);
    console.log(`   - TCP: ${address}:${port}`);
  }).catch(err => {
    console.error('❌ Falha ao iniciar servidor DNS:', err);
    process.exit(1);
  });
  
} catch (error) {
  console.error('❌ Erro ao criar servidor DNS:', error);
  process.exit(1);
}

const dns = require('dns2');

console.log('Testando biblioteca dns2...');
console.log('dns2:', typeof dns);
console.log('createServer:', typeof dns.createServer);

const server = dns.createServer({ udp: true, tcp: true });

server.on('request', (request, send, client) => {
  console.log('Requisição DNS recebida:', request.questions[0]?.name);
  const response = dns.Packet.createResponseFromRequest(request);
  response.answers.push({
    name: request.questions[0].name,
    type: 1,
    class: 1,
    ttl: 60,
    address: '8.8.8.8'
  });
  send(response);
});

server.on('listening', () => {
  console.log('Servidor DNS de teste ouvindo na porta 53');
});

server.on('error', (err) => {
  console.error('Erro no servidor DNS:', err);
});

server.listen({ udp: { port: 53, address: '0.0.0.0' }, tcp: { port: 53, address: '0.0.0.0' } })
  .then(() => {
    console.log('Servidor DNS iniciado com sucesso!');
  })
  .catch(err => {
    console.error('Erro ao iniciar servidor DNS:', err);
  });







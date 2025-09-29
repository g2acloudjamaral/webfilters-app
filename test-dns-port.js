const dns = require('dns2');

console.log('Iniciando DNS na porta 5353...');

const server = dns.createServer({ udp: true, tcp: true });

server.on('request', (request, send, client) => {
  console.log(`DNS Request: ${request.questions[0]?.name} from ${client.address}`);
  
  const response = dns.Packet.createResponseFromRequest(request);
  response.answers.push({
    name: request.questions[0].name,
    type: 1,
    class: 1,
    ttl: 60,
    address: '8.8.8.8'
  });
  
  console.log('Enviando resposta DNS...');
  send(response);
});

server.on('listening', () => {
  console.log('DNS Server listening on port 5353');
});

server.on('error', (err) => {
  console.error('DNS Server error:', err);
});

const port = 5353;
const address = '0.0.0.0';

server.listen({ udp: { port, address }, tcp: { port, address } })
  .then(() => {
    console.log(`DNS Server started on ${address}:${port}`);
  })
  .catch(err => {
    console.error('Failed to start DNS server:', err);
  });





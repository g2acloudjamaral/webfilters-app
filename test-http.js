const http = require('http');

console.log('Iniciando servidor HTTP de teste...');

const server = http.createServer((req, res) => {
  console.log(`HTTP Request: ${req.method} ${req.url} from ${req.connection.remoteAddress}`);
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ 
    status: 'ok', 
    message: 'HTTP server working',
    timestamp: new Date().toISOString()
  }));
});

server.listen(8080, '0.0.0.0', () => {
  console.log('HTTP Server listening on port 8080');
});

server.on('error', (err) => {
  console.error('HTTP Server error:', err);
});





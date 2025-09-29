const { spawn } = require('child_process');

function startProcess(command, args, options = {}) {
  const child = spawn(command, args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    ...options
  });
  child.on('error', error => {
    console.error(`Erro ao iniciar ${command}:`, error.message);
    shutdown('SIGTERM');
  });
  child.on('exit', code => {
    if (code !== 0) {
      console.error(`Processo ${command} saiu com código ${code}`);
    }
  });
  return child;
}

const processes = [];

function shutdown(signal) {
  console.log(`Recebido ${signal}. Encerrando processos...`);
  while (processes.length) {
    const child = processes.pop();
    if (child && !child.killed) {
      child.kill(signal === 'SIGINT' ? undefined : 'SIGTERM');
    }
  }
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

(function bootstrap() {
  console.log('Iniciando servidor DNS...');
  const dnsServer = startProcess(process.execPath, ['api/src/dns/index.js']);
  dnsServer.once('exit', code => {
    if (code !== 0) {
      console.error('Servidor DNS finalizou inesperadamente. Encerrando os demais serviços.');
      shutdown('SIGTERM');
    }
  });
  processes.push(dnsServer);

  console.log('Iniciando API...');
  const api = startProcess(process.execPath, ['api/src/index.js']);
  processes.push(api);

  console.log('Iniciando worker ETL...');
  const worker = startProcess(process.execPath, ['api/src/worker.js']);
  processes.push(worker);

  console.log('Iniciando servidor Proxy...');
  const proxy = startProcess(process.execPath, ['api/src/proxy/index.js']);
  processes.push(proxy);

  console.log('Todos os serviços iniciados!');
  console.log('DNS Server: porta 53');
  console.log('API: porta 4000');
  console.log('Proxy: porta 3128');
  console.log('Worker: processando filas ETL');
})();
const { spawn } = require('child_process');
const path = require('path');

function resolveBinary() {
  if (process.env.COREDNS_BIN) {
    return process.env.COREDNS_BIN;
  }
  if (process.platform === 'win32') {
    return 'coredns.exe';
  }
  return 'coredns';
}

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
  const corefileDir = path.resolve(__dirname, '../etl-node-project/CoreDNS');
  const corednsBin = resolveBinary();
  console.log(`Iniciando CoreDNS com ${corednsBin} (conf: ${corefileDir}/Corefile)...`);
  const coredns = startProcess(corednsBin, ['-conf', 'Corefile'], { cwd: corefileDir });
  coredns.once('exit', code => {
    if (code !== 0) {
      console.error('CoreDNS finalizou inesperadamente. Encerrando os demais serviços.');
      shutdown('SIGTERM');
    }
  });
  processes.push(coredns);

  console.log('Iniciando API...');
  const api = startProcess(process.execPath, ['api/src/index.js']);
  processes.push(api);

  console.log('Iniciando worker ETL...');
  const worker = startProcess(process.execPath, ['api/src/worker.js']);
  processes.push(worker);
})();
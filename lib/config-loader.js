const fs = require('fs');
const path = require('path');

const DEFAULT_CONFIG_PATH = path.join(__dirname, '..', 'config', 'guardian-config.json');

function deepFreeze(obj) {
  if (!obj || typeof obj !== 'object') {
    return obj;
  }

  Object.getOwnPropertyNames(obj).forEach((name) => {
    deepFreeze(obj[name]);
  });

  return Object.freeze(obj);
}

function loadConfig(configPath = DEFAULT_CONFIG_PATH) {
  const resolvedPath = path.resolve(configPath);

  if (!fs.existsSync(resolvedPath)) {
    throw new Error(`Configuração não encontrada em ${resolvedPath}`);
  }

  const raw = fs.readFileSync(resolvedPath, 'utf8');
  const data = JSON.parse(raw);

  return deepFreeze(data);
}

module.exports = {
  loadConfig,
  DEFAULT_CONFIG_PATH
};

function toBytes(mb) {
  return mb * 1024 * 1024;
}

async function checkQuotas({ userContext, telemetry, groupConfigs, responseSizeBytes }) {
  const decisions = [];

  for (const group of groupConfigs) {
    if (group.dataQuota?.dailyMb) {
      const usage = await telemetry.getUsage(userContext.id);
      if (usage.bytes + responseSizeBytes > toBytes(group.dataQuota.dailyMb)) {
        decisions.push({
          action: 'block',
          reason: `Limite diário de dados excedido (${group.dataQuota.dailyMb} MB)`,
          categoryId: 'quota-data'
        });
      }
    }

    if (group.screenTime?.dailyMinutes) {
      const usage = await telemetry.getUsage(userContext.id);
      const estimatedMinutes = Math.ceil(usage.hits / 60);
      if (estimatedMinutes >= group.screenTime.dailyMinutes) {
        decisions.push({
          action: 'block',
          reason: `Tempo de tela diário excedido (${group.screenTime.dailyMinutes} minutos)`,
          categoryId: 'quota-screen-time'
        });
      }
    }
  }

  if (!decisions.length) {
    return null;
  }

  // Retorna a decisão mais restritiva (bloqueio) se houver múltiplas
  return decisions.find((item) => item.action === 'block') || decisions[0];
}

module.exports = {
  checkQuotas
};

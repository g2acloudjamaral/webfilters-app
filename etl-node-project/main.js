// main.js

const axios = require('axios');
const { SOURCES, CATEGORY_MAP } = require('./config');
const { setupDatabase, updateDatabase, syncPostgresToRedis, emitPolicySyncEvent, pool, redisClient } = require('./dbManager');

function normalizeDomain(domain) {
    if (!domain) return '';
    let value = domain.trim().toLowerCase();
    if (!value) return '';
    if (value.includes(' ')) {
        value = value.split(' ').pop();
    }
    if (value.startsWith('www.')) {
        value = value.substring(4);
    }
    return value;
}

async function extractDomains() {
    const allDomains = new Map();
    const categoryTally = {};
    const sortedSources = [...SOURCES].sort((a, b) => a.priority - b.priority);

    for (const source of sortedSources) {
        const { url, categorySlug, commentChar } = source;
        const categoryMeta = CATEGORY_MAP[categorySlug] || {
            name: categorySlug,
            defaultAction: 'block'
        };
        console.log(`Extraindo de: ${url} | Categoria: ${categorySlug}`);
        try {
            const response = await axios.get(url, { timeout: 30000 });
            const lines = response.data.split('\n');
            for (const rawLine of lines) {
                const line = rawLine.trim();
                if (!line || (commentChar && line.startsWith(commentChar))) {
                    continue;
                }
                const domain = normalizeDomain(line);
                if (domain && !allDomains.has(domain)) {
                    allDomains.set(domain, {
                        categorySlug,
                        categoryName: categoryMeta.name,
                        defaultAction: categoryMeta.defaultAction,
                        source: url
                    });
                    categoryTally[categorySlug] = (categoryTally[categorySlug] || 0) + 1;
                }
            }
        } catch (error) {
            console.error(`ERRO: Falha ao baixar ${url}. Erro: ${error.message}`);
        }
    }
    console.log(`Extracao concluida. Total de dominios unicos: ${allDomains.size}`);
    return { domains: allDomains, stats: { total: allDomains.size, perCategory: categoryTally } };
}

function transformData(domainsMap) {
    const transformedList = [];
    for (const [domain, data] of domainsMap.entries()) {
        transformedList.push({
            domain_name: domain,
            category_slug: data.categorySlug,
            category_name: data.categoryName,
            default_action: data.defaultAction,
            source_url: data.source
        });
    }
    return transformedList;
}

async function main() {
    const startTime = Date.now();
    console.log('Iniciando processo ETL...');

    try {
        await setupDatabase();

        const { domains, stats } = await extractDomains();
        const domainsToLoad = transformData(domains);

        if (domainsToLoad.length > 0) {
            await updateDatabase(domainsToLoad);
            await syncPostgresToRedis();
        } else {
            console.log('Nenhum dominio novo para carregar. Executando sincronizacao para limpar orfaos.');
            await syncPostgresToRedis();
        }

        await emitPolicySyncEvent('domains.sync.completed', {
            total_domains: domainsToLoad.length,
            per_category: stats.perCategory || {},
            completed_at: new Date().toISOString()
        });
    } catch (error) {
        console.error('O processo ETL falhou:', error);
    } finally {
        await pool.end();
        await redisClient.quit();

        const endTime = Date.now();
        console.log(`Processo ETL concluido em ${((endTime - startTime) / 1000).toFixed(2)} segundos.`);
    }
}

main();
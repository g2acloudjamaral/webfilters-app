// config.js

// Configurações do Banco de Dados (usando variáveis de ambiente é recomendado para produção)
const DB_CONFIG = {
    user: process.env.DB_USER || 'postgres',
    host: process.env.DB_HOST || 'localhost',
    database: process.env.DB_NAME || 'dns_filter_db',
    password: process.env.DB_PASSWORD || 'your_password',
    port: process.env.DB_PORT || 5432,
};

const CATEGORIES = [
    {
        slug: 'malware',
        name: 'Malware & Botnets',
        description: 'Malware, botnets e hosts comprometidos',
        defaultAction: 'block'
    },
    {
        slug: 'ads_tracking',
        name: 'Ads & Tracking',
        description: 'Publicidade abusiva e rastreadores',
        defaultAction: 'block'
    },
    {
        slug: 'adult',
        name: 'Adult / Porn',
        description: 'Conteúdo adulto ou pornográfico',
        defaultAction: 'block'
    }
];

const CATEGORY_MAP = CATEGORIES.reduce((acc, category) => {
    acc[category.slug] = category;
    return acc;
}, {});

// Definição das fontes das listas com prioridade (0 = mais alta)
const SOURCES = [
    {
        url: "https://raw.githubusercontent.com/URLhaus/URLhaus/master/data/domains.txt",
        categorySlug: "malware",
        priority: 0,
        commentChar: "#"
    },
    {
        url: "https://raw.githubusercontent.com/hagezi/dns-blocklists/main/domains/pro.txt",
        categorySlug: "ads_tracking",
        priority: 1,
        commentChar: "#"
    },
    {
        url: "https://raw.githubusercontent.com/ITRoasters/Web-Filter-Categories/main/adult",
        categorySlug: "adult",
        priority: 2,
        commentChar: null
    }
];

module.exports = { DB_CONFIG, SOURCES, CATEGORIES, CATEGORY_MAP };
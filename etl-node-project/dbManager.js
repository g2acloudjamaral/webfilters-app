// dbManager.js

const { Pool } = require('pg');
const format = require('pg-format');
const { DB_CONFIG, CATEGORIES, CATEGORY_MAP } = require('./config');

const pool = new Pool(DB_CONFIG);

async function setupDatabase() {
    const client = await pool.connect();
    try {
        await client.query(`
            CREATE TABLE IF NOT EXISTS categories (
                slug VARCHAR(50) PRIMARY KEY,
                name VARCHAR(100) NOT NULL,
                description TEXT,
                default_action VARCHAR(10) NOT NULL DEFAULT 'block',
                created_at TIMESTAMPTZ DEFAULT NOW(),
                updated_at TIMESTAMPTZ DEFAULT NOW()
            );
        `);

        await client.query(`
            CREATE TABLE IF NOT EXISTS domains (
                domain_name VARCHAR(255) PRIMARY KEY,
                category_slug VARCHAR(50),
                source_url VARCHAR(512),
                last_updated TIMESTAMPTZ DEFAULT NOW()
            );
        `);

        await client.query(`
            ALTER TABLE domains
            ADD COLUMN IF NOT EXISTS category_slug VARCHAR(50);
        `);

        await client.query(`
            DO $$
            BEGIN
                IF EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_name = 'domains' AND column_name = 'category'
                ) THEN
                    UPDATE domains SET category_slug = category
                    WHERE category_slug IS NULL;
                END IF;
            END $$;
        `);

        await client.query(`
            DO $$
            BEGIN
                IF NOT EXISTS (
                    SELECT 1 FROM information_schema.table_constraints
                    WHERE constraint_name = 'domains_category_slug_fkey'
                        AND table_name = 'domains'
                ) THEN
                    ALTER TABLE domains
                    ADD CONSTRAINT domains_category_slug_fkey
                    FOREIGN KEY (category_slug)
                    REFERENCES categories (slug)
                    ON DELETE SET NULL;
                END IF;
            END $$;
        `);

        await client.query(`
            CREATE INDEX IF NOT EXISTS idx_domains_category_slug
            ON domains (category_slug);
        `);

        console.log('Banco de dados configurado com sucesso.');
    } finally {
        client.release();
    }
}

function buildCategoryRecord(slug, fallback = {}) {
    const base = CATEGORY_MAP[slug] || {};
    return {
        slug,
        name: fallback.name || base.name || slug,
        description: fallback.description || base.description || null,
        defaultAction: fallback.defaultAction || base.defaultAction || 'block'
    };
}

async function updateDatabase(domainsToLoad) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        const categoriesToUpsert = new Map();
        CATEGORIES.forEach(category => categoriesToUpsert.set(category.slug, buildCategoryRecord(category.slug, category)));

        domainsToLoad.forEach(item => {
            if (!item.category_slug) {
                return;
            }
            categoriesToUpsert.set(
                item.category_slug,
                buildCategoryRecord(item.category_slug, {
                    name: item.category_name,
                    defaultAction: item.default_action
                })
            );
        });

        if (categoriesToUpsert.size > 0) {
            const categoryValues = Array.from(categoriesToUpsert.values()).map(category => [
                category.slug,
                category.name,
                category.description,
                category.defaultAction
            ]);
            const insertCategoriesQuery = format(
                'INSERT INTO categories (slug, name, description, default_action) VALUES %L ' +
                'ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, ' +
                'default_action = EXCLUDED.default_action, updated_at = NOW()',
                categoryValues
            );
            await client.query(insertCategoriesQuery);
        }

        await client.query(`
            CREATE TEMP TABLE temp_domains (
                domain_name VARCHAR(255) PRIMARY KEY,
                category_slug VARCHAR(50),
                source_url VARCHAR(512)
            ) ON COMMIT DROP;
        `);

        if (domainsToLoad.length > 0) {
            const values = domainsToLoad.map(d => [d.domain_name, d.category_slug, d.source_url]);
            const insertQuery = format(
                'INSERT INTO temp_domains (domain_name, category_slug, source_url) VALUES %L',
                values
            );
            await client.query(insertQuery);
        }

        await client.query(`
            INSERT INTO domains (domain_name, category_slug, source_url, last_updated)
            SELECT domain_name, category_slug, source_url, NOW() FROM temp_domains
            ON CONFLICT (domain_name) DO UPDATE SET
                category_slug = EXCLUDED.category_slug,
                source_url = EXCLUDED.source_url,
                last_updated = NOW()
            WHERE domains.category_slug IS DISTINCT FROM EXCLUDED.category_slug
               OR domains.source_url IS DISTINCT FROM EXCLUDED.source_url;
        `);

        const deleteResult = await client.query(`
            DELETE FROM domains
            WHERE NOT EXISTS (
                SELECT 1 FROM temp_domains WHERE temp_domains.domain_name = domains.domain_name
            );
        `);

        await client.query('COMMIT');

        console.log(`Banco de dados atualizado. ${deleteResult.rowCount} dominios orfaos removidos.`);

    } catch (e) {
        await client.query('ROLLBACK');
        throw e;
    } finally {
        client.release();
    }
}

const Redis = require('ioredis');

const redisClient = new Redis({
    host: 'localhost',
    port: 6379
});

async function syncPostgresToRedis() {
    console.log('Iniciando sincronizacao do PostgreSQL para o Redis...');
    const client = await pool.connect();
    try {
        const BATCH_SIZE = 10000;
        let offset = 0;
        let domainsProcessed = 0;

        await redisClient.del('dns_filter:domains');

        while (true) {
            const res = await client.query(
                'SELECT domain_name, category_slug FROM domains ORDER BY domain_name LIMIT $1 OFFSET $2',
                [BATCH_SIZE, offset]
            );

            if (res.rows.length === 0) {
                break;
            }

            const pipeline = redisClient.pipeline();
            const domainsBatch = {};
            res.rows.forEach(row => {
                const value = row.category_slug || 'uncategorized';
                domainsBatch[row.domain_name] = value;
            });

            pipeline.hset('dns_filter:domains', domainsBatch);
            await pipeline.exec();

            offset += BATCH_SIZE;
            domainsProcessed += res.rows.length;
            console.log(`- Lote processado. Total de dominios sincronizados: ${domainsProcessed}`);
        }

        console.log(`Sincronizacao com Redis concluida. Total: ${domainsProcessed} dominios.`);

    } finally {
        client.release();
    }
}

function serializeEventPayload(payload) {
    const entries = [];
    Object.entries(payload).forEach(([key, value]) => {
        const normalized = typeof value === 'string' ? value : JSON.stringify(value);
        entries.push(key, normalized);
    });
    return entries;
}

async function emitPolicySyncEvent(eventType, payload = {}) {
    const eventPayload = {
        event: eventType,
        emitted_at: new Date().toISOString(),
        ...payload
    };
    const entries = serializeEventPayload(eventPayload);
    if (entries.length === 0) {
        return;
    }
    await redisClient.xadd('events:policy', '*', ...entries);
}

module.exports = { setupDatabase, updateDatabase, syncPostgresToRedis, emitPolicySyncEvent, pool, redisClient };
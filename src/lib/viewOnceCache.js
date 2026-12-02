const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { downloadMediaMessage } = require('@rexxhayanasi/elaina-baileys');

const CACHE_DIR = path.join(process.cwd(), 'storage', 'viewonce');
const TTL_MS = Math.max(60000, Number(process.env.RVO_CACHE_TTL_MS) || 7 * 24 * 60 * 60 * 1000);
const MAX_FILE_BYTES = Math.max(1, Number(process.env.RVO_CACHE_MAX_MB) || 100) * 1024 * 1024;
const MAX_TOTAL_BYTES = Math.max(1, Number(process.env.RVO_CACHE_TOTAL_MB) || 256) * 1024 * 1024;
const PRUNE_INTERVAL_MS = 60000;

let lastPrune = 0;
let pruning = null;

function cacheHash(id, chat) {
    return crypto.createHash('sha256').update(`${chat || ''}|${id || ''}`).digest('hex');
}

function cachePaths(id, chat) {
    const base = path.join(CACHE_DIR, cacheHash(id, chat));
    return {
        meta: `${base}.json`,
        bin: `${base}.bin`
    };
}

async function removeEntry(id, chat) {
    const { meta, bin } = cachePaths(id, chat);
    await Promise.allSettled([fs.promises.unlink(meta), fs.promises.unlink(bin)]);
}

async function getCachedViewOnce(id, chat) {
    if (!id || !chat) return null;

    const { meta, bin } = cachePaths(id, chat);
    try {
        const data = JSON.parse(await fs.promises.readFile(meta, 'utf8'));
        if (!data.createdAt || Date.now() - data.createdAt > TTL_MS) {
            await removeEntry(id, chat);
            return null;
        }

        const buffer = await fs.promises.readFile(bin);
        if (!buffer.length) {
            await removeEntry(id, chat);
            return null;
        }

        return { ...data, buffer };
    } catch {
        return null;
    }
}

async function saveViewOnce(m, buffer) {
    if (!m?.id || !m?.chat || !buffer?.length) return null;
    if (buffer.length > MAX_FILE_BYTES) return null;

    await fs.promises.mkdir(CACHE_DIR, { recursive: true });

    const data = {
        id: m.id,
        chat: m.chat,
        sender: m.sender || '',
        type: m.type || '',
        mimetype: m.mimetype || '',
        fileName: m.fileName || '',
        ptt: Boolean(m.ptt),
        isAnimated: Boolean(m.isAnimated),
        body: m.body || '',
        createdAt: Date.now(),
        size: buffer.length
    };

    const { meta, bin } = cachePaths(m.id, m.chat);
    const suffix = `${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}`;
    const tmpMeta = `${meta}.${suffix}.tmp`;
    const tmpBin = `${bin}.${suffix}.tmp`;

    await fs.promises.writeFile(tmpBin, buffer);
    await fs.promises.writeFile(tmpMeta, JSON.stringify(data));
    await fs.promises.rename(tmpBin, bin);
    await fs.promises.rename(tmpMeta, meta);

    if (!pruning && Date.now() - lastPrune > PRUNE_INTERVAL_MS) {
        lastPrune = Date.now();
        pruning = pruneCache()
            .catch(() => {})
            .finally(() => {
                pruning = null;
            });
    }

    return { ...data, buffer };
}

async function pruneCache() {
    let names;
    try {
        names = await fs.promises.readdir(CACHE_DIR);
    } catch {
        return;
    }

    const entries = [];
    for (const name of names) {
        if (!name.endsWith('.json')) continue;

        const metaPath = path.join(CACHE_DIR, name);
        try {
            const data = JSON.parse(await fs.promises.readFile(metaPath, 'utf8'));
            const binPath = metaPath.replace(/\.json$/, '.bin');
            const stat = await fs.promises.stat(binPath);
            const expired = !data.createdAt || Date.now() - data.createdAt > TTL_MS;
            if (expired) {
                await Promise.allSettled([fs.promises.unlink(metaPath), fs.promises.unlink(binPath)]);
                continue;
            }
            entries.push({ metaPath, binPath, createdAt: data.createdAt, size: stat.size });
        } catch {
            const binPath = metaPath.replace(/\.json$/, '.bin');
            await Promise.allSettled([fs.promises.unlink(metaPath), fs.promises.unlink(binPath)]);
        }
    }

    let total = entries.reduce((sum, entry) => sum + entry.size, 0);
    if (total <= MAX_TOTAL_BYTES) return;

    entries.sort((a, b) => a.createdAt - b.createdAt);
    for (const entry of entries) {
        if (total <= MAX_TOTAL_BYTES) break;
        await Promise.allSettled([fs.promises.unlink(entry.metaPath), fs.promises.unlink(entry.binPath)]);
        total -= entry.size;
    }
}

async function cacheIncomingViewOnce(m, sock) {
    if (!m?.isViewOnce || !m?.isMedia || !m?.raw || !m.id || !m.chat) return null;

    const cached = await getCachedViewOnce(m.id, m.chat);
    if (cached) return cached;

    const declaredSize = Number(m.fileLength || m.message?.[m.type]?.fileLength || 0);
    if (declaredSize > MAX_FILE_BYTES) return null;

    const buffer = await downloadMediaMessage(
        m.raw,
        'buffer',
        {},
        {
            logger: console,
            reuploadRequest: sock.updateMediaMessage
        }
    );

    if (!buffer?.length || buffer.length > MAX_FILE_BYTES) return null;
    return saveViewOnce(m, buffer);
}

module.exports = {
    cacheIncomingViewOnce,
    getCachedViewOnce,
    removeEntry
};

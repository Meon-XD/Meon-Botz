const axios = require('axios');
const { logger } = require('./colors');
const { getDatabase } = require('./database');
const { getCocState, prettyCard, prettySection } = require('./coc');
const { resolveTargets } = require('./cocMonitor');

const SETTING_KEY = 'cocNews';
const DEFAULT_URL = process.env.COC_NEWS_URL || 'https://supercell.com/en/games/clashofclans/id/blog/';
const DEFAULT_INTERVAL = Math.max(5, Number(process.env.COC_NEWS_INTERVAL_MINUTES) || 30);
const MAX_ITEMS = 10;
const MAX_SEEN = 100;
const MAX_SEND = 5;

const DEFAULT_STATE = {
    initialized: false,
    lastLink: '',
    seen: {},
    lastCheckAt: null,
    lastError: null
};

let newsTimer = null;
let newsInFlight = false;
let newsSock = null;
let newsConfig = null;

function isObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function mergeState(base, override) {
    if (!isObject(base)) return override === undefined ? base : override;
    const result = {};
    for (const [key, value] of Object.entries(base)) {
        result[key] = mergeState(value, isObject(override) ? override[key] : undefined);
    }
    if (isObject(override)) {
        for (const [key, value] of Object.entries(override)) {
            if (!(key in result)) result[key] = value;
        }
    }
    return result;
}

function getNewsState() {
    const db = getDatabase();
    return mergeState(DEFAULT_STATE, db.setting(SETTING_KEY) || {});
}

function saveNewsState(state) {
    const db = getDatabase();
    state.updatedAt = new Date().toISOString();
    db.setting(SETTING_KEY, state);
    return state;
}

function decodeEntities(text) {
    return String(text || '')
        .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
        .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16)))
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'")
        .replace(/&nbsp;/g, ' ');
}

function stripHtml(text) {
    return decodeEntities(String(text || '').replace(/<[^>]+>/g, ' '))
        .replace(/\s+/g, ' ')
        .trim();
}

function truncate(text, max = 300) {
    const clean = String(text || '').trim();
    if (clean.length <= max) return clean;
    return `${clean.slice(0, max - 1).trim()}…`;
}

function absoluteUrl(href, baseUrl) {
    try {
        return new URL(decodeEntities(href), baseUrl).toString();
    } catch {
        return href;
    }
}

function parseRss(xml, baseUrl) {
    const items = [];
    const blocks = String(xml).match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) || [];

    for (const block of blocks) {
        const title = block.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '';
        const linkTag = block.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1];
        const linkHref = block.match(/<link[^>]*href="([^"]+)"/i)?.[1];
        const guid = block.match(/<guid[^>]*>([\s\S]*?)<\/guid>/i)?.[1] || '';
        const pubDate = block.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1]
            || block.match(/<updated[^>]*>([\s\S]*?)<\/updated>/i)?.[1]
            || block.match(/<published[^>]*>([\s\S]*?)<\/published>/i)?.[1]
            || '';
        const description = block.match(/<description[^>]*>([\s\S]*?)<\/description>/i)?.[1]
            || block.match(/<summary[^>]*>([\s\S]*?)<\/summary>/i)?.[1]
            || block.match(/<content[^>]*>([\s\S]*?)<\/content>/i)?.[1]
            || '';

        const rawLink = (linkTag && !linkTag.includes('<') ? linkTag : '') || linkHref || guid;
        const link = absoluteUrl(stripHtml(rawLink) || stripHtml(guid), baseUrl);
        if (!link) continue;

        items.push({
            id: link,
            title: stripHtml(title),
            link,
            date: stripHtml(pubDate),
            summary: truncate(stripHtml(description))
        });
    }

    return items;
}

function parseBlogHtml(html, baseUrl) {
    const items = [];
    const pattern = /data-test-id="publish-date-text"[^>]*>([^<]*)<\/p>[\s\S]*?<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let match;

    while ((match = pattern.exec(html)) !== null) {
        const date = stripHtml(match[1]);
        const link = absoluteUrl(match[2], baseUrl);
        const title = stripHtml(match[3]);
        if (!link || !title) continue;
        items.push({ id: link, title, link, date, summary: '' });
    }

    return items;
}

async function fetchLatestNews(limit = MAX_ITEMS) {
    const url = String(process.env.COC_NEWS_URL || DEFAULT_URL).trim();
    const response = await axios.get(url, {
        headers: {
            'User-Agent': 'Mozilla/5.0 (Linux; Android 14) MeonBot/2.0',
            Accept: 'text/html,application/xhtml+xml,application/xml,application/rss+xml;q=0.9,*/*;q=0.8'
        },
        timeout: 20000
    });

    const contentType = String(response.headers?.['content-type'] || '').toLowerCase();
    const body = typeof response.data === 'string' ? response.data : JSON.stringify(response.data);
    const isFeed = contentType.includes('xml') || /\.(xml|rss|atom)$/i.test(url) || /<rss[\s>]|<feed[\s>]/i.test(body.slice(0, 500));
    const items = isFeed ? parseRss(body, url) : parseBlogHtml(body, url);

    return items.slice(0, limit);
}

async function fetchArticleSummary(url) {
    try {
        const response = await axios.get(url, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) MeonBot/2.0' },
            timeout: 15000
        });
        const html = typeof response.data === 'string' ? response.data : '';
        const meta = html.match(/<meta[^>]+(?:name|property)=["'](?:description|og:description)["'][^>]+content=["']([^"']+)["']/i)
            || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:name|property)=["'](?:description|og:description)["']/i);
        return truncate(stripHtml(meta?.[1] || ''));
    } catch {
        return '';
    }
}

function formatNews(item, index = null) {
    const title = index === null ? 'Info Clash of Clans' : `Info Clash of Clans #${index + 1}`;
    const lines = [];
    if (item.date) lines.push(`🗓️ Tanggal: ${item.date}`);
    lines.push(`📢 *${item.title}*`);
    if (item.summary) lines.push('', truncate(item.summary));
    lines.push('', prettySection('🔗', 'Sumber'));
    lines.push(item.link);
    return prettyCard('📰', title, lines);
}

function formatNewsList(items) {
    if (!items.length) {
        return prettyCard('📰', 'Info Terbaru Clash of Clans', ['ℹ️ Belum ada berita yang bisa diambil.']);
    }

    const lines = [];
    for (const [index, item] of items.entries()) {
        lines.push(`▸ ${index + 1}. ${item.title}`);
        if (item.date) lines.push(`   🗓️ ${item.date}`);
        lines.push(`   🔗 ${item.link}`);
        if (index < items.length - 1) lines.push('');
    }
    return prettyCard('📰', 'Info Terbaru Clash of Clans', lines);
}

async function broadcastNews(sock, state, config, items) {
    if (!sock || !items.length) return 0;
    const targets = resolveTargets(state, config);
    if (!targets.length) {
        logger.warn('CoC News', 'Tidak ada target notifikasi. Atur group/owner.');
        return 0;
    }

    let sent = 0;
    for (const item of items) {
        const text = formatNews(item);
        for (const jid of targets) {
            try {
                await sock.sendMessage(jid, { text });
                sent++;
            } catch (error) {
                logger.error('CoC News', `Gagal kirim ke ${jid}: ${error.message}`);
            }
        }
    }
    return sent;
}

async function pollCocNews(options = {}) {
    const { sock = newsSock, config = newsConfig, notify = true, force = false } = options;
    const state = getNewsState();
    const cocState = getCocState();

    if (!force && !cocState.enabled) {
        return { skipped: true, reason: 'disabled', items: [] };
    }
    if (!force && cocState.notify?.news === false) {
        return { skipped: true, reason: 'news-disabled', items: [] };
    }

    try {
        const items = await fetchLatestNews();

        if (!state.initialized) {
            state.initialized = true;
            state.lastLink = items[0]?.link || '';
            for (const item of items) state.seen[item.id] = Date.now();
            state.lastCheckAt = new Date().toISOString();
            state.lastError = null;
            saveNewsState(state);
            return { skipped: false, initialized: true, items, newItems: [], sent: 0 };
        }

        const newItems = [];
        for (const item of [...items].reverse()) {
            if (state.seen[item.id]) continue;
            newItems.push(item);
        }

        for (const item of items) state.seen[item.id] = Date.now();
        state.lastLink = items[0]?.link || state.lastLink;
        state.lastCheckAt = new Date().toISOString();
        state.lastError = null;

        const seenEntries = Object.entries(state.seen);
        if (seenEntries.length > MAX_SEEN) {
            state.seen = Object.fromEntries(seenEntries.slice(-MAX_SEEN));
        }

        const toSend = newItems.slice(-MAX_SEND);
        if (notify && toSend.length) {
            for (const item of toSend) {
                if (!item.summary) item.summary = await fetchArticleSummary(item.link);
            }
        }

        saveNewsState(state);

        let sent = 0;
        if (notify && toSend.length) {
            sent = await broadcastNews(sock, cocState, config, toSend);
        }

        return { skipped: false, initialized: false, items, newItems: toSend, sent };
    } catch (error) {
        state.lastCheckAt = new Date().toISOString();
        state.lastError = error.message;
        saveNewsState(state);
        throw error;
    }
}

function getNewsDelay() {
    try {
        const state = getCocState();
        const minutes = Math.max(5, Number(state.newsIntervalMinutes) || DEFAULT_INTERVAL);
        return minutes * 60_000;
    } catch {
        return DEFAULT_INTERVAL * 60_000;
    }
}

async function runNewsPoll() {
    if (newsInFlight) return;
    newsInFlight = true;
    try {
        const result = await pollCocNews({ sock: newsSock, config: newsConfig, notify: true });
        if (!result.skipped && result.newItems?.length) {
            logger.info('CoC News', `${result.newItems.length} berita baru dikirim`);
        }
    } catch (error) {
        logger.warn('CoC News', error.message);
    } finally {
        newsInFlight = false;
        scheduleNextNews();
    }
}

function scheduleNextNews(delay = null) {
    if (newsTimer) clearTimeout(newsTimer);
    const wait = delay === null ? getNewsDelay() : Math.max(0, delay);
    newsTimer = setTimeout(runNewsPoll, wait);
    newsTimer.unref?.();
}

function startCocNewsMonitor(sock, config) {
    newsSock = sock;
    newsConfig = config;
    scheduleNextNews(5000);
    logger.info('CoC News', 'Monitor berita aktif');
}

function stopCocNewsMonitor() {
    if (newsTimer) clearTimeout(newsTimer);
    newsTimer = null;
}

function wakeCocNewsMonitor(delay = 1000) {
    if (!newsSock || !newsConfig) return;
    scheduleNextNews(delay);
}

module.exports = {
    DEFAULT_URL,
    DEFAULT_INTERVAL,
    SETTING_KEY,
    getNewsState,
    saveNewsState,
    fetchLatestNews,
    fetchArticleSummary,
    formatNews,
    formatNewsList,
    pollCocNews,
    startCocNewsMonitor,
    stopCocNewsMonitor,
    wakeCocNewsMonitor
};

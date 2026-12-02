const axios = require('axios');
const { logger } = require('./colors');
const { getDatabase } = require('./database');
const { getCocState, prettyCard, prettySection } = require('./coc');

const SETTING_KEY = 'mcNews';
const DEFAULT_URL = process.env.MC_NEWS_URL || 'https://launchercontent.mojang.com/v2/news.json';
const DEFAULT_INTERVAL = Math.max(5, Number(process.env.MC_NEWS_INTERVAL_MINUTES) || 30);
const MAX_ITEMS = 10;
const MAX_SEEN = 150;
const MAX_SEND = 5;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const USER_AGENT = 'Mozilla/5.0 (Linux; Android 14) MeonBot/2.0';

const DEFAULT_STATE = {
    notify: false,
    groupJid: process.env.MC_GROUP_JID || '',
    intervalMinutes: DEFAULT_INTERVAL,
    initialized: false,
    lastId: '',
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

function getMcState() {
    const db = getDatabase();
    return mergeState(DEFAULT_STATE, db.setting(SETTING_KEY) || {});
}

function saveMcState(state) {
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

function truncate(text, max = 500) {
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

function formatArticleDate(value) {
    const text = String(value || '').trim();
    if (!text) return '';
    const date = new Date(text.length === 10 ? `${text}T00:00:00Z` : text);
    if (Number.isNaN(date.getTime())) return text;
    return date.toLocaleDateString('id-ID', {
        timeZone: 'UTC',
        day: '2-digit',
        month: 'long',
        year: 'numeric'
    });
}

function formatCheckTime(value) {
    if (!value) return 'belum pernah';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleString('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

function hostnameOf(link) {
    try {
        return new URL(link).hostname.replace(/^www\./, '');
    } catch {
        return 'minecraft.net';
    }
}

function imageFromBlock(block, baseUrl) {
    const direct = block.match(/<imageURL[^>]*>([\s\S]*?)<\/imageURL>/i)?.[1]
        || block.match(/<media:content[^>]+url="([^"]+)"/i)?.[1]
        || block.match(/<media:thumbnail[^>]+url="([^"]+)"/i)?.[1]
        || block.match(/<enclosure[^>]+url="([^"]+)"/i)?.[1]
        || block.match(/<img[^>]+src="([^"]+)"/i)?.[1]
        || '';

    const raw = stripHtml(direct);
    if (!raw) return '';
    if (raw.startsWith('data:')) return '';
    return absoluteUrl(raw, baseUrl);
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
        const category = block.match(/<category[^>]*>([\s\S]*?)<\/category>/i)?.[1]
            || block.match(/<primaryTag[^>]*>([\s\S]*?)<\/primaryTag>/i)?.[1]
            || '';

        const rawLink = (linkTag && !linkTag.includes('<') ? linkTag : '') || linkHref || guid;
        const link = absoluteUrl(stripHtml(rawLink) || stripHtml(guid), baseUrl);
        if (!link) continue;

        items.push({
            id: link,
            title: stripHtml(title),
            link,
            date: formatArticleDate(stripHtml(pubDate)),
            summary: truncate(stripHtml(description)),
            category: stripHtml(category),
            image: imageFromBlock(block, baseUrl)
        });
    }

    return items;
}

function parseJsonNews(data, baseUrl) {
    const entries = Array.isArray(data?.entries) ? data.entries : [];
    const base = baseUrl.replace(/\/[^/]*$/, '');

    return entries.map((entry) => {
        const link = entry.readMoreLink || entry.link || entry.url || '';
        const image = entry.newsPageImage?.url
            || entry.playPageImage?.url
            || entry.image?.url
            || entry.imageURL
            || '';
        const summary = entry.text || entry.articleBody || entry.description || '';

        return {
            id: entry.id || link || entry.title || '',
            title: stripHtml(entry.title || ''),
            link: link ? absoluteUrl(link, 'https://www.minecraft.net') : '',
            date: formatArticleDate(entry.date || entry.pubDate || ''),
            summary: truncate(stripHtml(summary)),
            category: stripHtml(entry.category || entry.tag || ''),
            image: image ? absoluteUrl(image, base) : ''
        };
    }).filter((item) => item.title && item.link);
}

async function fetchLatestNews(limit = MAX_ITEMS) {
    const url = String(process.env.MC_NEWS_URL || DEFAULT_URL).trim();
    const response = await axios.get(url, {
        headers: {
            'User-Agent': USER_AGENT,
            Accept: 'application/json,application/rss+xml,application/xml,text/xml,text/html;q=0.9,*/*;q=0.8'
        },
        timeout: 25000
    });

    const contentType = String(response.headers?.['content-type'] || '').toLowerCase();
    const body = typeof response.data === 'string' ? response.data : '';
    const isJson = contentType.includes('json') || /\.json(\?|$)/i.test(url);
    const isFeed = contentType.includes('xml') || /\.(xml|rss|atom)(\?|$)/i.test(url) || /<rss[\s>]|<feed[\s>]/i.test(body.slice(0, 600));
    const items = isJson
        ? parseJsonNews(response.data, url)
        : isFeed
            ? parseRss(body, url)
            : [];

    return items.slice(0, limit);
}

function formatNews(item, index = null) {
    const title = index === null ? 'Update Minecraft Terbaru' : `Update Minecraft #${index + 1}`;
    const lines = [];
    if (item.date) lines.push(`🗓️ Tanggal: ${item.date}`);
    if (item.category) lines.push(`🏷️ Kategori: ${item.category}`);
    lines.push('', `📰 *${item.title}*`);
    if (item.summary) lines.push('', item.summary);
    lines.push('', prettySection('🔗', 'Sumber'));
    lines.push(`🌐 ${hostnameOf(item.link)}`);
    lines.push(item.link);
    return prettyCard('⛏️', title, lines);
}

function formatNewsList(items) {
    if (!items.length) {
        return prettyCard('⛏️', 'Berita Minecraft', ['ℹ️ Belum ada berita yang bisa diambil.']);
    }

    const lines = [];
    for (const [index, item] of items.entries()) {
        lines.push(`▸ ${index + 1}. ${item.title}`);
        if (item.date) lines.push(`   🗓️ ${item.date}`);
        if (item.category) lines.push(`   🏷️ ${item.category}`);
        lines.push(`   🔗 ${item.link}`);
        if (index < items.length - 1) lines.push('');
    }
    return prettyCard('⛏️', 'Berita Terbaru Minecraft', lines);
}

function resolveGroupJid(state) {
    if (state.groupJid) return state.groupJid;
    if (process.env.MC_GROUP_JID) return process.env.MC_GROUP_JID;
    try {
        return getCocState().groupJid || '';
    } catch {
        return '';
    }
}

async function sendNewsItem(sock, jid, item) {
    const caption = formatNews(item);

    if (item.image) {
        try {
            const response = await axios.get(item.image, {
                responseType: 'arraybuffer',
                timeout: 20000,
                headers: { 'User-Agent': USER_AGENT },
                maxContentLength: MAX_IMAGE_BYTES
            });
            const buffer = Buffer.from(response.data);
            if (buffer.length > 0 && buffer.length <= MAX_IMAGE_BYTES) {
                await sock.sendMessage(jid, {
                    image: buffer,
                    caption,
                    mimetype: response.headers?.['content-type'] || 'image/jpeg'
                });
                return;
            }
        } catch (error) {
            logger.warn('MC News', `Gagal memuat gambar: ${error.message}`);
        }
    }

    await sock.sendMessage(jid, { text: caption });
}

async function broadcastNews(sock, state, items) {
    if (!sock || !items.length) return 0;
    const groupJid = resolveGroupJid(state);
    if (!groupJid) {
        logger.warn('MC News', 'Target grup belum diatur. Gunakan .mc set group here');
        return 0;
    }

    let sent = 0;
    for (const item of items) {
        try {
            await sendNewsItem(sock, groupJid, item);
            sent++;
        } catch (error) {
            logger.error('MC News', `Gagal kirim ke ${groupJid}: ${error.message}`);
        }
    }
    return sent;
}

async function pollMcNews(options = {}) {
    const { sock = newsSock, notify = true, force = false } = options;
    const state = getMcState();

    if (!force && !state.notify) {
        return { skipped: true, reason: 'disabled', items: [], newItems: [], sent: 0 };
    }

    try {
        const items = await fetchLatestNews();

        if (!state.initialized) {
            state.initialized = true;
            state.lastId = items[0]?.id || '';
            for (const item of items) state.seen[item.id] = Date.now();
            state.lastCheckAt = new Date().toISOString();
            state.lastError = null;
            saveMcState(state);
            return { skipped: false, initialized: true, items, newItems: [], sent: 0 };
        }

        const newItems = [];
        for (const item of [...items].reverse()) {
            if (!item.id || state.seen[item.id]) continue;
            newItems.push(item);
        }

        for (const item of items) state.seen[item.id] = Date.now();
        state.lastId = items[0]?.id || state.lastId;
        state.lastCheckAt = new Date().toISOString();
        state.lastError = null;

        const seenEntries = Object.entries(state.seen);
        if (seenEntries.length > MAX_SEEN) {
            state.seen = Object.fromEntries(seenEntries.slice(-MAX_SEEN));
        }

        const toSend = newItems.slice(-MAX_SEND);
        saveMcState(state);

        let sent = 0;
        if (notify && toSend.length) {
            sent = await broadcastNews(sock, state, toSend);
        }

        return { skipped: false, initialized: false, items, newItems: toSend, sent };
    } catch (error) {
        state.lastCheckAt = new Date().toISOString();
        state.lastError = error.message;
        saveMcState(state);
        throw error;
    }
}

function getNewsDelay() {
    try {
        const state = getMcState();
        const minutes = Math.max(5, Number(state.intervalMinutes) || DEFAULT_INTERVAL);
        return minutes * 60_000;
    } catch {
        return DEFAULT_INTERVAL * 60_000;
    }
}

async function runNewsPoll() {
    if (newsInFlight) return;
    newsInFlight = true;
    try {
        const result = await pollMcNews({ sock: newsSock, notify: true });
        if (!result.skipped && result.newItems?.length) {
            logger.info('MC News', `${result.newItems.length} berita baru dikirim`);
        }
    } catch (error) {
        logger.warn('MC News', error.message);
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

function startMcNewsMonitor(sock, config) {
    newsSock = sock;
    newsConfig = config;
    scheduleNextNews(5000);
    logger.info('MC News', 'Monitor berita aktif');
}

function stopMcNewsMonitor() {
    if (newsTimer) clearTimeout(newsTimer);
    newsTimer = null;
}

function wakeMcNewsMonitor(delay = 1000) {
    if (!newsSock) return;
    scheduleNextNews(delay);
}

module.exports = {
    DEFAULT_URL,
    DEFAULT_INTERVAL,
    SETTING_KEY,
    getMcState,
    saveMcState,
    fetchLatestNews,
    formatNews,
    formatNewsList,
    formatArticleDate,
    formatCheckTime,
    resolveGroupJid,
    sendNewsItem,
    pollMcNews,
    startMcNewsMonitor,
    stopMcNewsMonitor,
    wakeMcNewsMonitor
};

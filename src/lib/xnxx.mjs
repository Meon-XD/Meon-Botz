const BASE = (process.env.XNXX_BASE_URL || 'https://www.xnxx.com').replace(/\/+$/, '');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const TIMEOUT_MS = Math.max(5000, Number(process.env.XNXX_TIMEOUT_MS) || 30000);
const MAX_MB = Math.max(1, Number(process.env.XNXX_MAX_MB) || 64);
const MAX_BYTES = MAX_MB * 1024 * 1024;

function decodeEntities(text = '') {
    const map = {
        '&amp;': '&',
        '&quot;': '"',
        '&#039;': "'",
        '&#39;': "'",
        '&apos;': "'",
        '&lt;': '<',
        '&gt;': '>',
        '&nbsp;': ' ',
        '&period;': '.',
        '&comma;': ',',
        '&excl;': '!',
        '&quest;': '?',
        '&colon;': ':',
        '&semi;': ';',
        '&sol;': '/',
        '&lpar;': '(',
        '&rpar;': ')',
        '&lsquo;': "'",
        '&rsquo;': "'",
        '&ldquo;': '"',
        '&rdquo;': '"',
        '&hellip;': '…'
    };
    return String(text)
        .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
        .replace(/&#(\d+);/g, (_, num) => String.fromCodePoint(Number(num)))
        .replace(/&[a-z#0-9]+;/gi, (entity) => map[entity.toLowerCase()] ?? entity);
}

function cleanText(text = '') {
    return decodeEntities(String(text).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function firstMatch(text, regex) {
    const match = String(text).match(regex);
    return match ? decodeEntities(match[1]).trim() : '';
}

function parseIsoDuration(value) {
    const match = String(value || '').match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i);
    if (!match) return 0;
    const [, days, hours, minutes, seconds] = match;
    return (Number(days) || 0) * 86400
        + (Number(hours) || 0) * 3600
        + (Number(minutes) || 0) * 60
        + Number(seconds || 0);
}

function absoluteUrl(url = '') {
    if (!url) return '';
    if (/^https?:\/\//i.test(url)) return url;
    if (url.startsWith('//')) return `https:${url}`;
    return `${BASE}${url.startsWith('/') ? '' : '/'}${url}`;
}

function normalizeVideoUrl(input = '') {
    const raw = String(input).trim();
    const match = raw.match(/https?:\/\/[^\s"'<>]+\/video-[a-z0-9]+[^\s"'<>]*/i);
    if (!match) throw new Error('URL video XNXX tidak valid.');

    const url = new URL(match[0]);
    const allowedHosts = new Set(['xnxx.com', 'www.xnxx.com', new URL(BASE).hostname]);
    if (!allowedHosts.has(url.hostname.toLowerCase())) {
        throw new Error('URL harus dari domain XNXX.');
    }
    url.search = '';
    url.hash = '';
    return url.toString();
}

async function fetchText(url, referer = `${BASE}/`) {
    const res = await fetch(url, {
        headers: {
            'user-agent': UA,
            accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'accept-language': 'en-US,en;q=0.9,id;q=0.8',
            referer
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    if (!res.ok) throw new Error(`XNXX membalas ${res.status}.`);
    return res.text();
}

async function fetchBuffer(url, referer, maxBytes = MAX_BYTES) {
    const res = await fetch(url, {
        headers: {
            'user-agent': UA,
            accept: '*/*',
            referer
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(Math.max(TIMEOUT_MS, 120000))
    });
    if (!res.ok) throw new Error(`Gagal mengunduh video (${res.status}).`);

    const length = Number(res.headers.get('content-length') || 0);
    if (length > maxBytes) throw new Error(`Video melebihi batas ${MAX_MB} MB.`);

    const chunks = [];
    let total = 0;
    for await (const chunk of res.body) {
        total += chunk.length;
        if (total > maxBytes) throw new Error(`Video melebihi batas ${MAX_MB} MB.`);
        chunks.push(Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
}

function parseJsonLd(html) {
    const scripts = [...String(html).matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
    for (const script of scripts) {
        try {
            const parsed = JSON.parse(script[1].trim());
            const items = Array.isArray(parsed) ? parsed : [parsed, ...(parsed['@graph'] || [])];
            const video = items.find((item) => item && /videoobject/i.test(String(item['@type'] || '')));
            if (video) return video;
        } catch {
            // lewati JSON-LD yang tidak valid
        }
    }
    return null;
}

function searchUrl(query, page) {
    const q = encodeURIComponent(String(query).trim()).replace(/%20/g, '+');
    const safePage = Math.max(0, Number(page) || 0);
    return `${BASE}/search/${q}/${safePage}`;
}

export function isXnxxVideoUrl(url = '') {
    try {
        normalizeVideoUrl(url);
        return true;
    } catch {
        return false;
    }
}

export async function searchXnxx(query, page = 0) {
    const keyword = String(query || '').trim();
    if (!keyword) throw new Error('Kata kunci kosong.');

    const html = await fetchText(searchUrl(keyword, page), `${BASE}/`);
    const blocks = html.split(/<div[^>]+class=["'][^"']*thumb-block[^"']*["'][^>]*>/i).slice(1);
    const results = [];

    for (const block of blocks) {
        const chunk = block.slice(0, 7000);
        const href = firstMatch(chunk, /<a[^>]+href=["'](\/video-[^"']+)["']/i);
        if (!href) continue;

        const title = firstMatch(chunk, /<a[^>]+title=["']([^"']+)["']/i)
            || firstMatch(chunk, /<p[^>]*>\s*<a[^>]*>([^<]+)<\/a>/i)
            || cleanText(chunk);
        const thumbnail = firstMatch(chunk, /data-src=["']([^"']+)["']/i)
            || firstMatch(chunk, /data-original=["']([^"']+)["']/i)
            || firstMatch(chunk, /<img[^>]+src=["'](https?:[^"']+\.(?:jpe?g|png|webp)[^"']*)["']/i);
        const duration = firstMatch(chunk, /class=["'][^"']*duration[^"']*["'][^>]*>([^<]+)</i);
        const quality = firstMatch(chunk, /class=["'][^"']*video-hd[^"']*["'][^>]*>([^<]+)</i);

        const url = absoluteUrl(href);
        if (results.some((item) => item.url === url)) continue;

        results.push({
            title: title || 'Tanpa judul',
            url,
            thumbnail: absoluteUrl(thumbnail),
            duration: duration || '',
            quality: quality || ''
        });
    }

    return results;
}

export async function getXnxxInfo(inputUrl) {
    const url = normalizeVideoUrl(inputUrl);
    const html = await fetchText(url, `${BASE}/`);
    const unescaped = html.replace(/\\\//g, '/');

    const jsonLd = parseJsonLd(html) || {};
    const high = firstMatch(unescaped, /setVideoUrlHigh\(["']([^"']+)["']\)/i);
    const low = firstMatch(unescaped, /setVideoUrlLow\(["']([^"']+)["']\)/i);
    const hls = firstMatch(unescaped, /setVideoUrlHLS\(["']([^"']+)["']\)/i)
        || firstMatch(unescaped, /setVideoHLS\(["']([^"']+)["']\)/i);
    const sourceUrl = typeof jsonLd.contentUrl === 'string'
        ? jsonLd.contentUrl
        : jsonLd.contentUrl?.url || '';

    const title = cleanText(jsonLd.name)
        || firstMatch(html, /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)
        || firstMatch(html, /<title>([^<]+)<\/title>/i)
        || 'XNXX Video';
    const thumbnail = firstMatch(html, /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)
        || (Array.isArray(jsonLd.thumbnailUrl) ? jsonLd.thumbnailUrl[0] : jsonLd.thumbnailUrl)
        || firstMatch(unescaped, /setThumbUrl\(["']([^"']+)["']\)/i);
    const durationSeconds = parseIsoDuration(jsonLd.duration)
        || Number(firstMatch(unescaped, /setVideoDuration\((\d+(?:\.\d+)?)\)/i))
        || Number(firstMatch(html, /<meta[^>]+property=["']og:duration["'][^>]+content=["'](\d+)["']/i))
        || 0;

    const videoUrl = absoluteUrl(high || low || sourceUrl);
    if (!videoUrl) throw new Error('Link video tidak ditemukan di halaman XNXX.');

    return {
        url,
        title: title.replace(/\s*-\s*XNXX\.COM.*$/i, '').trim(),
        thumbnail: absoluteUrl(thumbnail),
        hlsUrl: absoluteUrl(hls),
        videoUrl,
        durationSeconds
    };
}

export async function downloadXnxxVideo(inputUrl, options = {}) {
    const info = await getXnxxInfo(inputUrl);
    const maxBytes = Math.max(1, Number(options.maxMb) || MAX_MB) * 1024 * 1024;
    const buffer = await fetchBuffer(info.videoUrl, info.url, maxBytes);
    return { info, buffer, videoUrl: info.videoUrl };
}

export function formatXnxxResults(query, results) {
    if (!results.length) {
        return `🔞 *XNXX Search*\n\nTidak ada hasil untuk: _${query}_`;
    }

    const lines = [`🔞 *XNXX Search*`, `🔎 ${query}`, ''];
    results.slice(0, 10).forEach((item, index) => {
        const meta = [item.duration, item.quality].filter(Boolean).join(' • ');
        lines.push(`${index + 1}. ${item.title}`);
        if (meta) lines.push(`   ⏱️ ${meta}`);
        lines.push(`   🔗 ${item.url}`);
        lines.push('');
    });
    lines.push(`💎 Fitur premium`);
    return lines.join('\n');
}

export function formatDuration(seconds) {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    const minutes = Math.floor(total / 60);
    const rest = total % 60;
    return `${minutes}:${String(rest).padStart(2, '0')}`;
}

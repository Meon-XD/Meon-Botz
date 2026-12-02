import { youtubeSearch, ytdlpDump } from './downloader.mjs';

const UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36';
const searxHosts = (process.env.SEARX_URLS || 'https://search.rhscz.eu,https://opnxng.com,https://searxng.site')
    .split(',')
    .map((host) => host.trim().replace(/\/+$/, ''))
    .filter(Boolean);

export const PLATFORMS = {
    youtube: {
        label: 'YouTube', domain: 'youtube.com',
        search: (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`
    },
    tiktok: {
        label: 'TikTok', domain: 'tiktok.com',
        search: (q) => `https://www.tiktok.com/search?q=${encodeURIComponent(q)}`
    },
    instagram: {
        label: 'Instagram', domain: 'instagram.com',
        search: (q) => `https://www.instagram.com/explore/tags/${encodeURIComponent(q.replace(/[^\w]/g, '').toLowerCase())}/`
    },
    facebook: {
        label: 'Facebook', domain: 'facebook.com',
        search: (q) => `https://www.facebook.com/search/top?q=${encodeURIComponent(q)}`
    },
    x: {
        label: 'X', domain: 'x.com',
        search: (q) => `https://x.com/search?q=${encodeURIComponent(q)}&f=top`
    },
    github: {
        label: 'GitHub', domain: 'github.com',
        search: (q) => `https://github.com/search?q=${encodeURIComponent(q)}&type=repositories`
    },
    web: {
        label: 'Web', domain: '',
        search: (q) => `https://duckduckgo.com/?q=${encodeURIComponent(q)}`
    }
};

const ALIASES = {
    yt: 'youtube', youtube: 'youtube', youtub: 'youtube',
    tt: 'tiktok', tiktok: 'tiktok',
    ig: 'instagram', insta: 'instagram', instagram: 'instagram',
    fb: 'facebook', facebook: 'facebook',
    tw: 'x', twitter: 'x', x: 'x',
    gh: 'github', github: 'github', git: 'github',
    web: 'web', umum: 'web', google: 'web'
};

export const platformAliases = Object.keys(ALIASES);

export function parsePlatform(token) {
    return ALIASES[String(token || '').trim().toLowerCase()] || '';
}

const decode = (value) => String(value || '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, num) => String.fromCodePoint(Number(num)))
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ');

const strip = (value) => decode(String(value || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const truncate = (value, max = 200) => {
    const text = String(value || '').replace(/\s+/g, ' ').trim();
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};

const fmtNum = (value) => {
    if (value === undefined || value === null || value === '') return '-';
    if (typeof value === 'string') return value;
    const n = Number(value);
    if (!Number.isFinite(n)) return '-';
    return new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
};

const fmtDur = (seconds) => {
    const s = Math.max(0, Math.floor(Number(seconds) || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return h
        ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
        : `${m}:${String(sec).padStart(2, '0')}`;
};

const cleanUser = (input) => {
    let value = String(input || '').trim();
    if (/^https?:\/\//i.test(value)) {
        try {
            const parts = new URL(value).pathname.split('/').filter(Boolean);
            value = parts[parts.length - 1] || '';
        } catch { /* biarkan apa adanya */ }
    }
    return value.replace(/^@+/, '').replace(/[^\w.\-]/g, '');
};

async function fetchText(url, timeout = 15000, headers = {}) {
    const res = await fetch(url, {
        headers: { 'user-agent': UA, 'accept-language': 'en-US,en;q=0.9', ...headers },
        signal: AbortSignal.timeout(timeout),
        redirect: 'follow'
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
}

async function fetchJson(url, timeout = 15000, headers = {}) {
    const res = await fetch(url, {
        headers: { 'user-agent': UA, 'accept-language': 'en-US,en;q=0.9', accept: 'application/json', ...headers },
        signal: AbortSignal.timeout(timeout),
        redirect: 'follow'
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

function domainMatches(url, platform) {
    const domain = platform.domain;
    if (!domain) return true;
    try {
        const host = new URL(url).hostname.replace(/^www\./, '');
        const allowed = domain === 'x.com' ? ['x.com', 'twitter.com'] : domain === 'facebook.com' ? ['facebook.com', 'fb.com'] : [domain];
        return allowed.some((d) => host === d || host.endsWith(`.${d}`));
    } catch {
        return false;
    }
}

function parseSearx(html) {
    const results = [];
    for (const match of html.matchAll(/<article[^>]*>([\s\S]*?)<\/article>/g)) {
        const block = match[1];
        const url = block.match(/<a[^>]+href="(https?:\/\/[^"]+)"/)?.[1];
        if (!url) continue;
        results.push({
            title: strip(block.match(/<h3[^>]*>([\s\S]*?)<\/h3>/)?.[1] || ''),
            url,
            snippet: strip(block.match(/<p[^>]*class="content"[^>]*>([\s\S]*?)<\/p>/)?.[1] || '')
        });
    }
    return results;
}

function parseDdg(html) {
    const results = [];
    for (const match of html.matchAll(/<a[^>]+class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
        let url = match[1];
        if (url.startsWith('//')) url = `https:${url}`;
        try {
            const uddg = new URL(url).searchParams.get('uddg');
            if (uddg) url = uddg;
        } catch { /* biarkan */ }
        results.push({ title: strip(match[2]), url, snippet: '' });
    }
    const snippets = [...html.matchAll(/class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => strip(m[1]));
    results.forEach((result, i) => { result.snippet = snippets[i] || ''; });
    return results;
}

export async function searchPlatform(platformKey, query, limit = 5) {
    const platform = PLATFORMS[platformKey];
    if (!platform) throw new Error('Platform pencarian tidak dikenal.');

    const q = String(query || '').trim();
    if (!q) throw new Error('Kata kunci pencarian kosong.');

    const max = Math.min(Math.max(Number(limit) || 5, 1), 8);
    let results = [];

    if (platformKey === 'youtube') {
        try {
            results = (await youtubeSearch(q, max)).map((item) => ({
                title: item.title,
                url: item.url,
                snippet: [item.channel, item.duration ? fmtDur(item.duration) : '', item.views ? `${fmtNum(item.views)} views` : '']
                    .filter(Boolean).join(' • ')
            }));
        } catch { /* lanjut ke mesin pencari */ }
    }

    if (!results.length) {
        const searchQuery = platform.domain ? `site:${platform.domain} ${q}` : q;
        for (const host of searxHosts) {
            try {
                const html = await fetchText(`${host}/search?q=${encodeURIComponent(searchQuery)}&language=en&safesearch=1`, 12000);
                const parsed = parseSearx(html).filter((item) => domainMatches(item.url, platform));
                if (parsed.length) { results = parsed; break; }
            } catch { /* coba host berikutnya */ }
        }
    }

    if (!results.length) {
        try {
            const searchQuery = platform.domain ? `site:${platform.domain} ${q}` : q;
            const html = await fetchText(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(searchQuery)}`, 12000);
            results = parseDdg(html).filter((item) => domainMatches(item.url, platform));
        } catch { /* biarkan kosong */ }
    }

    return { platform, query: q, results: results.slice(0, max), source: platform.search(q) };
}

export function formatSearch(data) {
    const lines = [`🔎 *${data.platform.label.toUpperCase()} — "${data.query}"*`, ''];

    if (!data.results.length) {
        lines.push('Tidak ada hasil yang bisa diambil dari mesin pencari.', 'Buka tautan sumber di bawah untuk melihat hasil langsung.', '');
    } else {
        data.results.forEach((result, i) => {
            lines.push(`${i + 1}. ${result.title || '(tanpa judul)'}`);
            if (result.snippet) lines.push(`   ${truncate(result.snippet, 160)}`);
            lines.push(`   🔗 ${result.url}`, '');
        });
    }

    lines.push(`🔗 Sumber: ${data.source}`);
    return lines.join('\n').trim();
}

export async function stalkTikTok(username) {
    const user = cleanUser(username);
    if (!user) throw new Error('Username TikTok kosong.');
    const url = `https://www.tiktok.com/@${user}`;
    const html = await fetchText(url, 20000);
    const match = html.match(/<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application\/json">([\s\S]*?)<\/script>/);
    if (!match) throw new Error('Data publik TikTok tidak ditemukan (mungkin dibatasi).');

    const data = JSON.parse(match[1]);
    const info = data.__DEFAULT_SCOPE__?.['webapp.user-detail']?.userInfo;
    if (!info?.user) throw new Error('Akun TikTok tidak ditemukan.');

    const stats = info.stats || {};
    return {
        platform: 'TikTok',
        name: info.user.nickname,
        username: info.user.uniqueId,
        bio: info.user.signature,
        verified: !!info.user.verified,
        followers: stats.followerCount,
        following: stats.followingCount,
        likes: stats.heartCount,
        posts: stats.videoCount,
        avatar: info.user.avatarLarger,
        url
    };
}

export async function stalkYouTube(input) {
    const raw = String(input || '').trim();
    if (!raw) throw new Error('Username atau URL YouTube kosong.');

    let url;
    if (/^https?:\/\//i.test(raw)) url = raw;
    else if (raw.startsWith('@')) url = `https://www.youtube.com/${raw}`;
    else if (/^UC[\w-]{20,}$/.test(raw)) url = `https://www.youtube.com/channel/${raw}`;
    else url = `https://www.youtube.com/@${cleanUser(raw)}`;

    const info = await ytdlpDump(url, 70000);
    if (!info?.channel && !info?.uploader) throw new Error('Channel YouTube tidak ditemukan.');

    const thumbs = info.thumbnails || [];
    return {
        platform: 'YouTube',
        name: info.channel || info.uploader,
        username: info.uploader_id || info.channel_id || cleanUser(raw),
        bio: info.description,
        verified: !!info.channel_is_verified,
        followers: info.channel_follower_count,
        avatar: thumbs[0]?.url || '',
        url: info.uploader_url || info.channel_url || url
    };
}

export async function stalkX(username) {
    const user = cleanUser(username);
    if (!user) throw new Error('Username X kosong.');
    const data = await fetchJson(`https://api.fxtwitter.com/${encodeURIComponent(user)}`, 20000);
    if (!data.user) throw new Error('Akun X tidak ditemukan.');

    const u = data.user;
    return {
        platform: 'X',
        name: u.name,
        username: u.screen_name,
        bio: u.description,
        verified: !!u.verification?.verified,
        followers: u.followers,
        following: u.following,
        likes: u.likes,
        posts: u.tweets,
        joined: u.joined,
        avatar: u.avatar_url,
        url: u.url || `https://x.com/${user}`
    };
}

export async function stalkGitHub(username) {
    const user = cleanUser(username);
    if (!user) throw new Error('Username GitHub kosong.');
    const data = await fetchJson(`https://api.github.com/users/${encodeURIComponent(user)}`, 20000, { accept: 'application/vnd.github+json' });
    if (!data.login) throw new Error('Akun GitHub tidak ditemukan.');

    return {
        platform: 'GitHub',
        name: data.name || data.login,
        username: data.login,
        bio: data.bio,
        followers: data.followers,
        following: data.following,
        posts: data.public_repos,
        company: data.company,
        location: data.location,
        joined: data.created_at ? new Date(data.created_at).toLocaleDateString('id-ID') : '',
        avatar: data.avatar_url,
        url: data.html_url
    };
}

export async function stalkFacebook(username) {
    const user = cleanUser(username);
    if (!user) throw new Error('Username Facebook kosong.');
    const url = `https://www.facebook.com/${user}`;

    try {
        const text = await fetchText(`https://r.jina.ai/http://www.facebook.com/${user}`, 40000);
        const followerMatch = text.match(/\*\*([\d.,]+[KMB]?)\*\*\s*followers/i)
            || text.match(/([\d.,]+[KMB]?)\s*followers/i);
        if (followerMatch) {
            const name = text.match(/^#\s+(.+)$/m)?.[1]?.trim() || user;
            return { platform: 'Facebook', name, username: user, followers: followerMatch[1], url };
        }
    } catch { /* fallback di bawah */ }

    return {
        platform: 'Facebook',
        name: user,
        username: user,
        url,
        note: 'Data publik Facebook tidak dapat diambil tanpa login. Buka tautan sumber untuk melihat profil.'
    };
}

export function stalkInstagram(username) {
    const user = cleanUser(username);
    if (!user) throw new Error('Username Instagram kosong.');
    return {
        platform: 'Instagram',
        name: user,
        username: user,
        url: `https://www.instagram.com/${user}/`,
        note: 'Instagram membatasi data publik tanpa login. Buka tautan sumber untuk melihat profil.'
    };
}

export function formatProfile(profile) {
    const handle = String(profile.username || '').replace(/^@+/, '');
    const title = handle ? `@${handle}` : profile.name;
    const lines = [`🕵️ *${profile.platform.toUpperCase()} — ${title}*`, ''];

    if (profile.name && profile.name !== handle) lines.push(`Nama      : ${profile.name}`);
    if (profile.bio) lines.push(`Bio       : ${truncate(profile.bio, 300)}`);
    if (profile.followers !== undefined && profile.followers !== '') lines.push(`Follower  : ${fmtNum(profile.followers)}`);
    if (profile.following !== undefined) lines.push(`Following : ${fmtNum(profile.following)}`);
    if (profile.likes !== undefined) lines.push(`Likes     : ${fmtNum(profile.likes)}`);
    if (profile.posts !== undefined) lines.push(`${profile.platform === 'GitHub' ? 'Repo' : 'Post'}      : ${fmtNum(profile.posts)}`);
    if (profile.company) lines.push(`Company   : ${profile.company}`);
    if (profile.location) lines.push(`Lokasi    : ${profile.location}`);
    if (profile.joined) lines.push(`Gabung    : ${profile.joined}`);
    if (profile.verified !== undefined) lines.push(`Verified  : ${profile.verified ? 'Ya ✅' : 'Tidak'}`);
    if (profile.note) lines.push('', profile.note);

    lines.push('', `🔗 Sumber: ${profile.url}`);
    return lines.join('\n');
}

export async function stalkProfile(platformKey, username) {
    switch (platformKey) {
        case 'tiktok': return stalkTikTok(username);
        case 'youtube': return stalkYouTube(username);
        case 'x': return stalkX(username);
        case 'github': return stalkGitHub(username);
        case 'facebook': return stalkFacebook(username);
        case 'instagram': return stalkInstagram(username);
        default: throw new Error('Platform stalker tidak dikenal.');
    }
}

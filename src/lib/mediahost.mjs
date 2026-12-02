const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const MAX_MB = Math.max(1, Number(process.env.MEDIA_HOST_MAX_MB) || 200);
const MAX_BYTES = MAX_MB * 1024 * 1024;
const TIMEOUT_MS = Math.max(5000, Number(process.env.MEDIA_HOST_TIMEOUT_MS) || 120000);

const MIME_EXT = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'video/quicktime': 'mov',
    'video/x-matroska': 'mkv',
    'audio/mpeg': 'mp3',
    'audio/ogg': 'ogg',
    'audio/mp4': 'm4a'
};

export function mediaLimitBytes() {
    return MAX_BYTES;
}

export function guessExtension(contentType = '', filename = '') {
    const fromName = String(filename).split('.').pop();
    if (fromName && fromName !== filename && /^[a-z0-9]{2,5}$/i.test(fromName)) {
        return fromName.toLowerCase();
    }
    const clean = String(contentType).split(';')[0].trim().toLowerCase();
    return MIME_EXT[clean] || 'bin';
}

export function sanitizeFilename(filename, contentType) {
    const ext = guessExtension(contentType, filename);
    const base = String(filename || '')
        .replace(/\.[^.]+$/, '')
        .replace(/[^a-z0-9._-]+/gi, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 60) || `media_${Date.now()}`;
    return `${base}.${ext}`;
}

function assertBuffer(buffer) {
    if (!buffer || !buffer.length) throw new Error('Media kosong.');
    if (buffer.length > MAX_BYTES) {
        throw new Error(`Ukuran media melebihi batas ${MAX_MB} MB.`);
    }
}

async function readText(res) {
    const text = (await res.text()).trim();
    if (!res.ok) {
        throw new Error(`Host menolak upload (${res.status}): ${text.slice(0, 160)}`);
    }
    return text;
}

async function uploadCatbox({ buffer, filename, contentType, time }) {
    const form = new FormData();
    form.append('reqtype', 'fileupload');
    if (time) form.append('time', time);
    form.append('fileToUpload', new Blob([buffer], { type: contentType }), filename);

    const endpoint = time
        ? 'https://litterbox.catbox.moe/resources/internals/api.php'
        : 'https://catbox.moe/user/api.php';

    const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'user-agent': UA },
        body: form,
        signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    const text = await readText(res);
    if (!/^https?:\/\//i.test(text)) throw new Error(`Respons tidak valid: ${text.slice(0, 160)}`);
    return { url: text, host: time ? 'litterbox.catbox.moe' : 'catbox.moe', temporary: Boolean(time) };
}

async function uploadQuAx({ buffer, filename, contentType }) {
    const form = new FormData();
    form.append('files[]', new Blob([buffer], { type: contentType }), filename);

    const res = await fetch('https://qu.ax/upload.php', {
        method: 'POST',
        headers: { 'user-agent': UA },
        body: form,
        signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    const json = await res.json().catch(() => null);
    const url = json?.files?.[0]?.url;
    if (!res.ok || !url) throw new Error(`Host menolak upload (${res.status}).`);
    return { url, host: 'qu.ax', temporary: false };
}

async function uploadUguu({ buffer, filename, contentType }) {
    const form = new FormData();
    form.append('files[]', new Blob([buffer], { type: contentType }), filename);

    const res = await fetch('https://uguu.se/upload?output=text', {
        method: 'POST',
        headers: { 'user-agent': UA },
        body: form,
        signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    const text = await readText(res);
    if (!/^https?:\/\//i.test(text)) throw new Error(`Respons tidak valid: ${text.slice(0, 160)}`);
    return { url: text, host: 'uguu.se', temporary: true };
}

async function uploadTmpfiles({ buffer, filename, contentType }) {
    const form = new FormData();
    form.append('file', new Blob([buffer], { type: contentType }), filename);

    const res = await fetch('https://tmpfiles.org/api/v1/upload', {
        method: 'POST',
        headers: { 'user-agent': UA },
        body: form,
        signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    const json = await res.json().catch(() => null);
    const url = json?.data?.url;
    if (!res.ok || !url) throw new Error(`Host menolak upload (${res.status}).`);
    const direct = String(url).replace('https://tmpfiles.org/', 'https://tmpfiles.org/dl/');
    return { url: direct, host: 'tmpfiles.org', temporary: true };
}

const PROVIDERS = [
    (ctx) => uploadCatbox(ctx),
    (ctx) => uploadCatbox({ ...ctx, time: '72h' }),
    (ctx) => uploadQuAx(ctx),
    (ctx) => uploadUguu(ctx),
    (ctx) => uploadTmpfiles(ctx)
];

export async function uploadMedia(buffer, { filename, contentType = 'application/octet-stream' } = {}) {
    assertBuffer(buffer);
    const safeName = sanitizeFilename(filename, contentType);
    const errors = [];

    for (const provider of PROVIDERS) {
        try {
            return await provider({ buffer, filename: safeName, contentType });
        } catch (error) {
            errors.push(error.message);
        }
    }

    throw new Error(errors[0] || 'Semua host media gagal.');
}

export async function fetchMedia(url) {
    const target = new URL(String(url));
    if (!/^https?:$/.test(target.protocol)) throw new Error('URL harus http/https.');

    const res = await fetch(target, {
        headers: { 'user-agent': UA, accept: '*/*' },
        redirect: 'follow',
        signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    if (!res.ok) throw new Error(`Gagal mengunduh media (${res.status}).`);

    const length = Number(res.headers.get('content-length') || 0);
    if (length > MAX_BYTES) throw new Error(`Ukuran media melebihi batas ${MAX_MB} MB.`);

    const chunks = [];
    let total = 0;
    for await (const chunk of res.body) {
        total += chunk.length;
        if (total > MAX_BYTES) throw new Error(`Ukuran media melebihi batas ${MAX_MB} MB.`);
        chunks.push(Buffer.from(chunk));
    }

    return {
        buffer: Buffer.concat(chunks),
        contentType: res.headers.get('content-type') || 'application/octet-stream'
    };
}

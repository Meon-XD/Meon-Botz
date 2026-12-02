import { execFile } from 'child_process';
import { randomUUID } from 'crypto';
import fs from 'fs';
import fsp from 'fs/promises';
import http from 'http';
import https from 'https';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import runtime from './runtime.js';

const projectDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const maxMb = Math.max(1, Number(process.env.DOWNLOAD_MAX_MB) || 64);
const cookiesEnv = String(process.env.YTDLP_COOKIES || '').trim();
const cookiesBase64 = String(process.env.YTDLP_COOKIES_B64 || '').trim();
let cookiesFile = '';
const youtubeClients = String(process.env.YTDLP_YOUTUBE_CLIENT || 'tv_embedded,web_safari,web,android_vr,android')
    .split(',')
    .map((client) => client.trim())
    .filter(Boolean);
const youtubeClient = youtubeClients[0] || 'tv_embedded';
const scriptmindEndpoint = String(process.env.SCRIPTMIND_ENDPOINT || 'https://scriptmind.co/api/media/resolve/preview').trim();

const MIME = {
    mp4: 'video/mp4',
    webm: 'video/webm',
    mkv: 'video/x-matroska',
    mov: 'video/quicktime',
    m4a: 'audio/mp4',
    mp3: 'audio/mpeg',
    ogg: 'audio/ogg',
    opus: 'audio/ogg',
    wav: 'audio/wav',
    aac: 'audio/aac',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp'
};
const IMAGE_EXT = new Set(['jpg', 'jpeg', 'png', 'webp']);
const AUDIO_EXT = new Set(['m4a', 'mp3', 'ogg', 'opus', 'wav', 'aac']);
const URL_RE = /https?:\/\/[^\s<>"']+/i;
const YOUTUBE_URL_RE = /^https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)\//i;

let ytdlpVersion;

export function extractUrl(text = '') {
    const match = String(text).match(URL_RE);
    if (!match) return '';
    return match[0].replace(/[),.;]+$/, '');
}

export function hasFfmpeg() {
    return runtime.hasFfmpeg();
}

function ytdlpCommand() {
    return runtime.getYtdlpCommand();
}

function runYtdlp(args, timeout = 240000) {
    const command = ytdlpCommand();
    if (!command) {
        return Promise.reject(new Error(
            'yt-dlp tidak tersedia. Pasang yt-dlp, set YTDLP_PATH, '
            + 'atau gunakan Python agar bin/yt-dlp bisa dijalankan.'
        ));
    }
    const { cmd, prefix } = command;
    return new Promise((resolve, reject) => {
        execFile(cmd, [...prefix, ...args], { timeout, maxBuffer: 32 * 1024 * 1024 }, (error, stdout, stderr) => {
            if (error) {
                const detail = String(stderr || '')
                    .split('\n')
                    .map((line) => line.trim())
                    .filter(Boolean)
                    .slice(-1)[0];
                reject(new Error(detail || error.message || 'yt-dlp gagal'));
                return;
            }
            resolve(stdout);
        });
    });
}

function resolveCookiesFile() {
    if (cookiesFile) return cookiesFile;

    const candidates = [
        cookiesEnv,
        path.join(projectDir, 'data', 'cookies.txt'),
        '/app/data/cookies.txt',
        path.join(os.tmpdir(), 'meon-ytdlp-cookies.txt')
    ].filter(Boolean);

    if (cookiesBase64) {
        const target = path.join(os.tmpdir(), 'meon-ytdlp-cookies.txt');
        try {
            fs.writeFileSync(target, Buffer.from(cookiesBase64, 'base64'), { mode: 0o600 });
            candidates.unshift(target);
        } catch {
            // Abaikan; fallback ke kandidat lain.
        }
    } else if (cookiesEnv && (cookiesEnv.includes('\n') || cookiesEnv.startsWith('# Netscape'))) {
        const target = path.join(os.tmpdir(), 'meon-ytdlp-cookies.txt');
        try {
            fs.writeFileSync(target, cookiesEnv, { mode: 0o600 });
            candidates.unshift(target);
        } catch {
            // Abaikan; fallback ke kandidat lain.
        }
    }

    for (const candidate of candidates) {
        try {
            if (fs.statSync(candidate).isFile() && fs.statSync(candidate).size > 0) {
                cookiesFile = candidate;
                return cookiesFile;
            }
        } catch {
            // Lanjut ke kandidat berikutnya.
        }
    }
    return '';
}

function commonArgs(url = '', client = youtubeClient) {
    const args = [
        '--no-warnings',
        '--no-progress',
        '--no-playlist',
        '--playlist-items', '1',
        '--socket-timeout', '20',
        '--retries', '2'
    ];
    if (YOUTUBE_URL_RE.test(String(url))) {
        args.push('--extractor-args', `youtube:player_client=${client}`);
    }
    const cookiePath = resolveCookiesFile();
    if (cookiePath) args.push('--cookies', cookiePath);
    return args;
}

async function probe(url) {
    const out = await runYtdlp([...commonArgs(url), '--skip-download', '--dump-single-json', url], 60000);
    const data = JSON.parse(out);
    return data.entries?.[0] || data;
}

function safeName(value, fallback) {
    return String(value || fallback)
        .replace(/[\\/:*?"<>|\r\n]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 120) || fallback;
}

function extFromContentType(type = '') {
    const value = String(type).toLowerCase();
    if (value.includes('video/mp4')) return 'mp4';
    if (value.includes('audio/mp4') || value.includes('audio/x-m4a')) return 'm4a';
    if (value.includes('audio/mpeg')) return 'mp3';
    if (value.includes('audio/webm') || value.includes('video/webm')) return 'webm';
    if (value.includes('audio/ogg')) return 'ogg';
    if (value.includes('audio/wav')) return 'wav';
    return '';
}

function requestBuffer(url, { method = 'GET', headers = {}, body = null, timeout = 60000, redirects = 5 } = {}) {
    return new Promise((resolve, reject) => {
        let target;
        try {
            target = new URL(url);
        } catch (error) {
            reject(error);
            return;
        }

        const lib = target.protocol === 'http:' ? http : https;
        const requestHeaders = { Accept: '*/*', ...headers };
        if (body) requestHeaders['Content-Length'] = Buffer.byteLength(body);

        const req = lib.request(target, { method, headers: requestHeaders }, (res) => {
            const status = res.statusCode || 0;
            if ([301, 302, 303, 307, 308].includes(status) && res.headers.location && redirects > 0) {
                res.resume();
                const next = new URL(res.headers.location, target).toString();
                const nextMethod = status === 303 ? 'GET' : method;
                resolve(requestBuffer(next, {
                    method: nextMethod,
                    headers,
                    body: nextMethod === 'GET' ? null : body,
                    timeout,
                    redirects: redirects - 1
                }));
                return;
            }

            const chunks = [];
            res.on('data', (chunk) => chunks.push(chunk));
            res.on('end', () => resolve({ status, headers: res.headers, body: Buffer.concat(chunks) }));
            res.on('error', reject);
        });

        req.setTimeout(timeout, () => req.destroy(new Error('Request timeout')));
        req.on('error', reject);
        if (body) req.write(body);
        req.end();
    });
}

function downloadToFile(url, dir, baseName, { timeout = 180000, redirects = 5 } = {}) {
    return new Promise((resolve, reject) => {
        let target;
        try {
            target = new URL(url);
        } catch (error) {
            reject(error);
            return;
        }

        const lib = target.protocol === 'http:' ? http : https;
        const req = lib.request(target, { method: 'GET', headers: { Accept: '*/*' } }, (res) => {
            const status = res.statusCode || 0;
            if ([301, 302, 303, 307, 308].includes(status) && res.headers.location && redirects > 0) {
                res.resume();
                const next = new URL(res.headers.location, target).toString();
                resolve(downloadToFile(next, dir, baseName, { timeout, redirects: redirects - 1 }));
                return;
            }

            if (status !== 200) {
                res.resume();
                reject(new Error(`HTTP ${status}`));
                return;
            }

            const contentType = String(res.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
            const ext = extFromContentType(contentType) || 'bin';
            const file = path.join(dir, `${baseName}.${ext}`);
            const stream = fs.createWriteStream(file);
            const limit = maxMb * 1024 * 1024;
            let size = 0;
            let settled = false;

            const fail = (error) => {
                if (settled) return;
                settled = true;
                res.destroy();
                stream.destroy();
                reject(error);
            };

            const declared = Number(res.headers['content-length']) || 0;
            if (declared > limit) {
                fail(new Error(`Ukuran media melebihi batas ${maxMb} MB.`));
                return;
            }

            res.on('data', (chunk) => {
                size += chunk.length;
                if (size > limit) fail(new Error(`Ukuran media melebihi batas ${maxMb} MB.`));
            });
            res.on('error', fail);
            stream.on('error', fail);
            stream.on('finish', () => {
                if (settled) return;
                settled = true;
                resolve({
                    file,
                    ext,
                    size,
                    contentType,
                    mimetype: MIME[ext] || contentType || 'application/octet-stream'
                });
            });
            res.pipe(stream);
        });

        req.setTimeout(timeout, () => req.destroy(new Error('Download timeout')));
        req.on('error', reject);
        req.end();
    });
}

function runFfmpeg(args, timeout = 120000) {
    return new Promise((resolve, reject) => {
        let bin;
        try {
            bin = runtime.requireFfmpeg();
        } catch (error) {
            reject(error);
            return;
        }
        execFile(bin, args, { timeout, maxBuffer: 32 * 1024 * 1024 }, (error, stdout, stderr) => {
            if (error) {
                reject(new Error(String(stderr || error.message || 'ffmpeg gagal').split('\n')[0]));
                return;
            }
            resolve(stdout);
        });
    });
}

async function resolveScriptmind(url) {
    const payload = JSON.stringify({
        url,
        platform: 'youtube',
        pageType: 'video',
        guestId: randomUUID()
    });
    const response = await requestBuffer(scriptmindEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        timeout: 60000
    });

    if (response.status !== 200) throw new Error(`ScriptMind HTTP ${response.status}`);

    let data;
    try {
        data = JSON.parse(response.body.toString('utf8'));
    } catch {
        throw new Error('Respons ScriptMind tidak valid.');
    }
    if (!data?.success || !data?.result) {
        throw new Error(data?.message || 'ScriptMind gagal me-resolve video.');
    }

    let media = data.result.resolvedMediaJson;
    if (typeof media === 'string') {
        try {
            media = JSON.parse(media);
        } catch {
            media = null;
        }
    }

    const tunnels = Array.isArray(media?.tunnel)
        ? media.tunnel.filter((item) => typeof item === 'string' && item)
        : [];
    if (!tunnels.length && data.result.previewUrl) tunnels.push(data.result.previewUrl);
    if (!tunnels.length) throw new Error('URL media ScriptMind tidak tersedia.');

    return {
        title: data.result.title || media?.output?.metadata?.title || 'YouTube',
        duration: Number(data.result.duration || media?.duration) || 0,
        tunnels
    };
}

async function downloadWithScriptmind(url, { audio }) {
    const resolved = await resolveScriptmind(url);
    const target = audio
        ? (resolved.tunnels[1] || resolved.tunnels[0])
        : (resolved.tunnels[0] || resolved.tunnels[1]);
    if (!target) throw new Error('URL media ScriptMind tidak tersedia.');

    const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'meon-dl-'));
    try {
        let downloaded = await downloadToFile(target, dir, audio ? 'audio' : 'video');
        let { file, ext, mimetype } = downloaded;

        if (audio && hasFfmpeg() && ext !== 'mp3') {
            const mp3 = path.join(dir, 'media.mp3');
            await runFfmpeg([
                '-y', '-i', file, '-vn', '-map_metadata', '-1',
                '-ac', '2', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '192k', mp3
            ]);
            await fsp.rm(file, { force: true }).catch(() => {});
            file = mp3;
            ext = 'mp3';
            mimetype = 'audio/mpeg';
        }

        const size = (await fsp.stat(file)).size;
        if (size > maxMb * 1024 * 1024) {
            throw new Error(`Ukuran media melebihi batas ${maxMb} MB.`);
        }

        const title = safeName(
            String(resolved.title || '').replace(/\s*\(\d{3,4}p[^)]*\)\s*$/i, ''),
            'YouTube'
        );
        return {
            dir,
            file,
            size,
            ext,
            kind: audio ? 'audio' : 'video',
            mimetype,
            fileName: `${title}.${ext || 'bin'}`,
            title,
            extractor: 'scriptmind',
            duration: resolved.duration
        };
    } catch (error) {
        await fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
        throw error;
    }
}

export async function downloadMedia(url, { audio = false } = {}) {
    if (YOUTUBE_URL_RE.test(String(url))) {
        try {
            return await downloadWithScriptmind(url, { audio });
        } catch (error) {
            console.warn('[downloader] ScriptMind gagal:', String(error?.message || error).split('\n')[0]);
        }
    }

    let info = null;
    try {
        info = await probe(url);
    } catch {
        // Metadata opsional: tetap coba unduh walau probe gagal.
    }

    const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'meon-dl-'));
    const template = path.join(dir, 'media.%(ext)s');
    const canConvertAudio = audio && hasFfmpeg();
    const format = audio
        ? canConvertAudio
            ? 'ba[ext=m4a]/ba/18/b'
            : 'ba[ext=m4a]/ba'
        : hasFfmpeg()
            ? 'bv*[ext=mp4][vcodec^=avc1]+ba[ext=m4a]/b[ext=mp4]/bv*+ba/b'
            : 'b[ext=mp4]/b';
    const clients = YOUTUBE_URL_RE.test(String(url)) ? youtubeClients : [youtubeClient];

    const buildArgs = (client) => {
        const args = [...commonArgs(url, client), '--restrict-filenames', '--max-filesize', `${maxMb}M`, '-o', template];
        if (!audio && hasFfmpeg()) args.push('--merge-output-format', 'mp4');
        if (canConvertAudio) args.push('-x', '--audio-format', 'mp3', '--audio-quality', '0');
        args.push('-f', format, url);
        return args;
    };

    let lastError = null;
    for (const client of clients) {
        try {
            await runYtdlp(buildArgs(client), 240000);
            lastError = null;
            break;
        } catch (error) {
            lastError = error;
            await fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
            await fsp.mkdir(dir, { recursive: true }).catch(() => {});
        }
    }

    if (lastError) {
        await fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
        throw lastError;
    }

    const entries = await fsp.readdir(dir);
    const hasPartial = entries.some((name) => name.endsWith('.part') || name.endsWith('.ytdl'));
    const files = entries
        .filter((name) => !name.endsWith('.part') && !name.endsWith('.ytdl'))
        .map((name) => path.join(dir, name));

    if (!files.length) {
        await fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
        throw new Error(hasPartial
            ? `Media melebihi batas ${maxMb} MB.`
            : 'Media tidak ditemukan setelah diunduh.');
    }

    const stats = await Promise.all(files.map(async (file) => {
        const ext = path.extname(file).slice(1).toLowerCase();
        return { file, ext, size: (await fsp.stat(file)).size };
    }));

    // yt-dlp bisa meninggalkan file audio saja ketika stream video dibatalkan
    // karena melebihi --max-filesize. Jangan kirim audio sebagai video.
    const candidates = audio
        ? (stats.some((item) => AUDIO_EXT.has(item.ext)) ? stats.filter((item) => AUDIO_EXT.has(item.ext)) : stats)
        : stats.filter((item) => !AUDIO_EXT.has(item.ext));

    if (!candidates.length) {
        await fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
        throw new Error(hasPartial
            ? `Media video melebihi batas ${maxMb} MB.`
            : 'Media video tidak ditemukan setelah diunduh.');
    }

    const selected = candidates.sort((a, b) => b.size - a.size)[0];

    if (selected.size > maxMb * 1024 * 1024) {
        await fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
        throw new Error(`Ukuran media melebihi batas ${maxMb} MB.`);
    }

    const ext = path.extname(selected.file).slice(1).toLowerCase();
    const kind = audio || AUDIO_EXT.has(ext) ? 'audio' : IMAGE_EXT.has(ext) ? 'image' : 'video';
    const title = safeName(info?.title, path.basename(selected.file, path.extname(selected.file)));

    return {
        dir,
        file: selected.file,
        size: selected.size,
        ext,
        kind,
        mimetype: MIME[ext] || (kind === 'audio' ? 'audio/mpeg' : kind === 'image' ? 'image/jpeg' : 'video/mp4'),
        fileName: `${title}.${ext || 'bin'}`,
        title,
        extractor: info?.extractor_key || info?.extractor || '',
        duration: Number(info?.duration) || 0
    };
}

export async function ytdlpStatus() {
    if (ytdlpVersion !== undefined) return ytdlpVersion;
    try {
        const out = await runYtdlp(['--version'], 20000);
        ytdlpVersion = String(out).trim().split('\n')[0] || 'ok';
    } catch {
        ytdlpVersion = '';
    }
    return ytdlpVersion;
}

export async function youtubeSearch(query, limit = 5) {
    const q = String(query || '').trim();
    if (!q) return [];
    const n = Math.min(Math.max(Number(limit) || 5, 1), 10);
    let out = '';
    let lastError = null;
    for (const client of youtubeClients) {
        try {
            out = await runYtdlp([
                ...commonArgs('', client),
                '--flat-playlist',
                '--extractor-args', `youtube:player_client=${client}`,
                '--dump-json', `ytsearch${n}:${q}`
            ], 60000);
            lastError = null;
            break;
        } catch (error) {
            lastError = error;
        }
    }
    if (lastError) throw lastError;

    return String(out).split('\n').filter(Boolean).map((line) => {
        try { return JSON.parse(line); } catch { return null; }
    }).filter(Boolean).map((e) => ({
        title: e.title || '(tanpa judul)',
        url: e.webpage_url || e.url || (e.id ? `https://www.youtube.com/watch?v=${e.id}` : ''),
        channel: e.channel || e.uploader || '',
        duration: Number(e.duration) || 0,
        views: Number(e.view_count) || 0
    })).filter((e) => e.url);
}

export async function ytdlpDump(url, timeout = 60000) {
    const out = await runYtdlp([
        ...commonArgs(url),
        '--skip-download',
        '--dump-single-json',
        url
    ], timeout);
    const data = JSON.parse(out);
    return data.entries?.[0] || data;
}

export const downloadLimits = { maxMb, cookies: !!resolveCookiesFile() };

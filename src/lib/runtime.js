'use strict';

/**
 * @file src/lib/runtime.js
 * @description Resolusi binary eksternal agar bot bisa jalan di lingkungan mana pun.
 * Urutan: env var -> binary sistem -> paket npm opsional -> bin/ lokal.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const cache = new Map();

function works(cmd, args, timeout = 8000) {
    if (!cmd) return false;
    const key = `${cmd}\u0000${args.join(' ')}`;
    if (cache.has(key)) return cache.get(key);

    let ok = false;
    try {
        const result = spawnSync(cmd, args, {
            stdio: 'ignore',
            timeout,
            windowsHide: true
        });
        ok = result.status === 0;
    } catch {
        ok = false;
    }

    cache.set(key, ok);
    return ok;
}

function isExecutable(file) {
    try {
        fs.accessSync(file, fs.constants.X_OK);
        return true;
    } catch {
        return false;
    }
}

function optionalValue(name) {
    try {
        const mod = require(name);
        const value = typeof mod === 'string' ? mod : (mod && (mod.default || mod.path));
        return typeof value === 'string' ? value : '';
    } catch {
        return '';
    }
}

function envValue(name) {
    return String(process.env[name] || '').trim();
}

function localBin(name) {
    const suffix = process.platform === 'win32' ? '.exe' : '';
    return path.join(process.cwd(), 'bin', `${name}${suffix}`);
}

function getFfmpegPath() {
    const fromEnv = envValue('FFMPEG_PATH');
    if (fromEnv && works(fromEnv, ['-version'])) return fromEnv;

    if (works('ffmpeg', ['-version'])) return 'ffmpeg';

    const bundled = optionalValue('ffmpeg-static');
    if (bundled && works(bundled, ['-version'])) return bundled;

    const local = localBin('ffmpeg');
    if (fs.existsSync(local) && works(local, ['-version'])) return local;

    return '';
}

function getFfprobePath() {
    const fromEnv = envValue('FFPROBE_PATH');
    if (fromEnv && works(fromEnv, ['-version'])) return fromEnv;

    if (works('ffprobe', ['-version'])) return 'ffprobe';

    const bundled = optionalValue('ffprobe-static');
    if (bundled && works(bundled, ['-version'])) return bundled;

    const local = localBin('ffprobe');
    if (fs.existsSync(local) && works(local, ['-version'])) return local;

    return '';
}

function getPythonPath() {
    const fromEnv = envValue('PYTHON');
    if (fromEnv && works(fromEnv, ['--version'])) return fromEnv;

    for (const candidate of ['python3', 'python', 'py']) {
        if (works(candidate, ['--version'])) return candidate;
    }

    return '';
}

function getYtdlpCommand() {
    const fromEnv = envValue('YTDLP_PATH');
    if (fromEnv && works(fromEnv, ['--version'])) {
        return { cmd: fromEnv, prefix: [] };
    }

    if (works('yt-dlp', ['--version'])) {
        return { cmd: 'yt-dlp', prefix: [] };
    }

    const bundled = path.join(process.cwd(), 'bin', 'yt-dlp');
    if (fs.existsSync(bundled)) {
        if (isExecutable(bundled) && works(bundled, ['--version'])) {
            return { cmd: bundled, prefix: [] };
        }

        const python = getPythonPath();
        if (python && works(python, [bundled, '--version'])) {
            return { cmd: python, prefix: [bundled] };
        }
    }

    try {
        const ytdlpExec = require('youtube-dl-exec');
        const binary = ytdlpExec
            && ytdlpExec.constants
            && ytdlpExec.constants.YOUTUBE_DL_PATH;
        if (binary && works(binary, ['--version'])) {
            return { cmd: binary, prefix: [] };
        }
    } catch {
        // paket opsional tidak terpasang
    }

    return null;
}

function hasFfmpeg() {
    return Boolean(getFfmpegPath());
}

function hasFfprobe() {
    return Boolean(getFfprobePath());
}

function hasPython() {
    return Boolean(getPythonPath());
}

function hasYtDlp() {
    return Boolean(getYtdlpCommand());
}

function requireFfmpeg() {
    const bin = getFfmpegPath();
    if (bin) return bin;
    throw new Error(
        'ffmpeg tidak ditemukan. Pasang ffmpeg sistem, set FFMPEG_PATH, '
        + 'atau jalankan `npm install ffmpeg-static`.'
    );
}

function runtimeInfo() {
    const ytdlp = getYtdlpCommand();
    return {
        node: process.version,
        platform: process.platform,
        arch: process.arch,
        ffmpeg: getFfmpegPath() || null,
        ffprobe: getFfprobePath() || null,
        python: getPythonPath() || null,
        ytdlp: ytdlp ? [ytdlp.cmd, ...ytdlp.prefix].join(' ') : null
    };
}

function resetCache() {
    cache.clear();
}

module.exports = {
    getFfmpegPath,
    getFfprobePath,
    getPythonPath,
    getYtdlpCommand,
    hasFfmpeg,
    hasFfprobe,
    hasPython,
    hasYtDlp,
    requireFfmpeg,
    runtimeInfo,
    resetCache
};

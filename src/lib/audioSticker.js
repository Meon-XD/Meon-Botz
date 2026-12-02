'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const {
    prepareWAMessageMedia,
    generateWAMessageFromContent,
    generateMessageIDV2
} = require('@rexxhayanasi/elaina-baileys');
const { requireFfmpeg, getFfprobePath } = require('./runtime');
const { addExifToWebp, DEFAULT_METADATA } = require('./exif');

function getTempDir() {
    const dir = path.join(process.cwd(), 'tmp');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    return dir;
}

function tempPath(ext) {
    return path.join(getTempDir(), `sa_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`);
}

function cleanup(files) {
    for (const file of files) {
        try {
            if (file && fs.existsSync(file)) fs.unlinkSync(file);
        } catch {
            // abaikan gagal hapus file sementara
        }
    }
}

function exec(bin, args, timeout = 120000) {
    return new Promise((resolve, reject) => {
        execFile(bin, args, { maxBuffer: 64 * 1024 * 1024, timeout }, (error, stdout, stderr) => {
            if (error) reject(new Error(String(stderr || error.message).trim()));
            else resolve(String(stdout || ''));
        });
    });
}

function ffmpeg(args, timeout = 120000) {
    return exec(requireFfmpeg(), ['-y', '-loglevel', 'error', ...args], timeout);
}

function clamp(value, min, max) {
    const number = Number(value);
    if (!Number.isFinite(number)) return min;
    return Math.min(Math.max(number, min), max);
}

async function probeDuration(buffer, ext = 'bin') {
    const ffprobe = getFfprobePath();
    if (!ffprobe || !buffer?.length) return 0;
    const input = tempPath(ext);
    fs.writeFileSync(input, buffer);
    try {
        const out = await exec(ffprobe, [
            '-v', 'error',
            '-show_entries', 'format=duration',
            '-of', 'default=nw=1:nk=1',
            input
        ], 30000);
        const value = Number(out.trim());
        return Number.isFinite(value) && value > 0 ? value : 0;
    } catch {
        return 0;
    } finally {
        cleanup([input]);
    }
}

async function imageToAnimatedWebp(buffer, options = {}) {
    const duration = clamp(options.duration || 4, 1, 8);
    const fps = clamp(options.fps || 15, 8, 20);
    const input = tempPath('png');
    const output = tempPath('webp');
    fs.writeFileSync(input, buffer);
    try {
        await ffmpeg([
            '-loop', '1', '-framerate', String(fps), '-i', input,
            '-t', String(duration),
            '-vf', `scale=512:512:force_original_aspect_ratio=increase,crop=512:512,zoompan=z='min(1+0.0018*on,1.18)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=512x512:fps=${fps}`,
            '-vcodec', 'libwebp', '-lossless', '0', '-q:v', '60',
            '-loop', '0', '-an', output
        ]);
        return fs.readFileSync(output);
    } finally {
        cleanup([input, output]);
    }
}

async function videoToAnimatedWebp(buffer, options = {}) {
    const duration = clamp(options.duration || 5, 1, 10);
    const fps = clamp(options.fps || 15, 8, 20);
    const input = tempPath('mp4');
    const output = tempPath('webp');
    fs.writeFileSync(input, buffer);
    try {
        await ffmpeg([
            '-i', input,
            '-t', String(duration),
            '-an',
            '-vf', `fps=${fps},scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,setsar=1`,
            '-vcodec', 'libwebp', '-lossless', '0', '-q:v', '65',
            '-loop', '0', output
        ]);
        return fs.readFileSync(output);
    } finally {
        cleanup([input, output]);
    }
}

async function toVoiceNote(buffer, ext = 'ogg') {
    const input = tempPath(ext);
    const output = tempPath('ogg');
    fs.writeFileSync(input, buffer);
    try {
        await ffmpeg([
            '-i', input,
            '-vn',
            '-c:a', 'libopus', '-b:a', '64k', '-ar', '48000', '-ac', '1',
            '-f', 'ogg', output
        ]);
        return fs.readFileSync(output);
    } finally {
        cleanup([input, output]);
    }
}

async function extractAudio(buffer, options = {}) {
    return toVoiceNote(buffer, options.ext || 'mp4');
}

async function attachExif(webpBuffer, options = {}) {
    try {
        return await addExifToWebp(webpBuffer, {
            packname: options.packname || DEFAULT_METADATA.packname,
            author: options.author || DEFAULT_METADATA.author,
            emojis: options.emojis || DEFAULT_METADATA.emojis
        });
    } catch {
        return webpBuffer;
    }
}

async function sendAudioSticker(sock, jid, options = {}) {
    const { webp, audio, quoted, isAnimated = true } = options;

    if (!Buffer.isBuffer(webp) || !webp.length) throw new Error('Buffer sticker kosong');
    if (!Buffer.isBuffer(audio) || !audio.length) throw new Error('Buffer audio kosong');
    if (!sock || typeof sock.waUploadToServer !== 'function') {
        throw new Error('Socket tidak mendukung upload media (waUploadToServer tidak tersedia)');
    }
    if (typeof sock.relayMessage !== 'function') {
        throw new Error('Socket tidak mendukung relayMessage');
    }

    const baseOptions = {
        logger: sock.logger,
        upload: sock.waUploadToServer,
        jid
    };

    const stickerMedia = await prepareWAMessageMedia({ sticker: webp }, baseOptions);
    const audioMedia = await prepareWAMessageMedia({
        audio,
        mimetype: 'audio/ogg; codecs=opus'
    }, baseOptions);

    const stickerMessage = stickerMedia.stickerMessage;
    stickerMessage.isAnimated = Boolean(isAnimated);
    stickerMessage.stickerSentTs = Date.now();
    stickerMessage.audioMessage = audioMedia.audioMessage;

    const userJid = sock.user?.id;
    const messageId = typeof generateMessageIDV2 === 'function'
        ? generateMessageIDV2(userJid)
        : `${Date.now()}${crypto.randomBytes(6).toString('hex')}`;

    const waMessage = generateWAMessageFromContent(jid, { stickerMessage }, {
        userJid,
        quoted,
        messageId
    });

    await sock.relayMessage(jid, waMessage.message, { messageId: waMessage.key.id });

    return waMessage;
}

module.exports = {
    getTempDir,
    probeDuration,
    imageToAnimatedWebp,
    videoToAnimatedWebp,
    toVoiceNote,
    extractAudio,
    attachExif,
    sendAudioSticker
};

import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import runtime from './runtime.js';
import { randomBytes } from 'crypto';

const tmp = (ext) => path.join(os.tmpdir(), `wabot_${randomBytes(6).toString('hex')}.${ext}`);
const rm = (...files) => files.flat().forEach((f) => { try { fs.unlinkSync(f); } catch {} });

export function ffmpeg(args) {
    return new Promise((resolve, reject) => {
        let bin;
        try {
            bin = runtime.requireFfmpeg();
        } catch (error) {
            reject(error);
            return;
        }
        execFile(bin, ['-y', '-loglevel', 'error', ...args], { maxBuffer: 1024 * 1024 * 50 }, (err, _o, stderr) => {
            if (err) reject(new Error(stderr || err.message));
            else resolve();
        });
    });
}

export async function toMp3(buf) {
    const inp = tmp('bin'), out = tmp('mp3');
    fs.writeFileSync(inp, buf);
    try {
        await ffmpeg(['-i', inp, '-vn', '-acodec', 'libmp3lame', '-q:a', '3', out]);
        return fs.readFileSync(out);
    } finally { rm(inp, out); }
}

export async function toVoiceNote(buf) {
    const inp = tmp('bin'), out = tmp('ogg');
    fs.writeFileSync(inp, buf);
    try {
        await ffmpeg(['-i', inp, '-vn', '-c:a', 'libopus', '-b:a', '48k', '-ar', '48000', '-ac', '1', '-f', 'ogg', out]);
        return fs.readFileSync(out);
    } finally { rm(inp, out); }
}

export async function stickerToImage(buf) {
    const inp = tmp('webp'), out = tmp('png');
    fs.writeFileSync(inp, buf);
    try {
        await ffmpeg(['-i', inp, '-frames:v', '1', '-update', '1', out]);
        return fs.readFileSync(out);
    } finally { rm(inp, out); }
}

export async function stickerToVideo(buf) {
    const inp = tmp('webp'), out = tmp('mp4');
    fs.writeFileSync(inp, buf);
    try {
        await ffmpeg([
            '-i', inp,
            '-an',
            '-c:v', 'libx264',
            '-preset', 'veryfast',
            '-crf', '23',
            '-pix_fmt', 'yuv420p',
            '-movflags', '+faststart',
            '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
            out
        ]);
        return fs.readFileSync(out);
    } finally { rm(inp, out); }
}

export async function stickerToGif(buf) {
    return mediaToGif(buf, 'webp');
}

export async function videoToGif(buf) {
    return mediaToGif(buf, 'mp4');
}

export async function mediaToGif(buf, ext = 'bin') {
    const inp = tmp(ext), out = tmp('gif');
    fs.writeFileSync(inp, buf);
    try {
        await ffmpeg([
            '-i', inp,
            '-loop', '0',
            '-vf', 'fps=15,scale=512:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse=dither=bayer',
            out
        ]);
        return fs.readFileSync(out);
    } finally { rm(inp, out); }
}

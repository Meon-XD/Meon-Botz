import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import runtime from './runtime.js';
import { randomBytes } from 'crypto';

const tmp = (ext) => path.join(os.tmpdir(), `wabot_${randomBytes(6).toString('hex')}.${ext}`);
const esc = (p) => p.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");

function run(args) {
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

function wrap(text, perLine) {
    const lines = [];
    let cur = '';
    for (const w of text.split(/\s+/).filter(Boolean)) {
        if (!cur) cur = w;
        else if ((cur + ' ' + w).length <= perLine) cur += ' ' + w;
        else { lines.push(cur); cur = w; }
        while (cur.length > perLine) { lines.push(cur.slice(0, perLine)); cur = cur.slice(perLine); }
    }
    if (cur) lines.push(cur);
    return lines;
}

// pilih ukuran font terbesar agar teks muat di ~28% tinggi kanvas
function fit(text) {
    for (let size = 64; size >= 18; size -= 2) {
        const perLine = Math.max(1, Math.floor(450 / (size * 0.62)));
        const lines = wrap(text, perLine);
        if (lines.length * size * 1.15 <= 145) return { size, lines };
    }
    return { size: 18, lines: wrap(text, 40).slice(0, 6) };
}

// Stiker meme: foto + teks atas/bawah (putih, outline hitam) -> WebP 512x512
export async function memeSticker(buf, top, bottom, font) {
    const inp = tmp('bin'), out = tmp('webp');
    const textFiles = [];
    const filters = ['scale=512:512:force_original_aspect_ratio=decrease', 'format=rgba',
        'pad=512:512:-1:-1:color=black@0'];

    const addText = (text, where) => {
        if (!text) return;
        const { size, lines } = fit(text.toUpperCase());
        const lh = Math.round(size * 1.15);
        lines.forEach((line, i) => {
            const tf = tmp('txt');
            fs.writeFileSync(tf, line);
            textFiles.push(tf);
            const y = where === 'top'
                ? 10 + i * lh
                : `h-${10 + (lines.length - i) * lh}`;
            filters.push(
                `drawtext=fontfile='${esc(font)}':textfile='${esc(tf)}':fontsize=${size}:fontcolor=white` +
                `:borderw=${Math.max(2, Math.round(size / 12))}:bordercolor=black:x=(w-text_w)/2:y=${y}`
            );
        });
    };
    addText(top, 'top');
    addText(bottom, 'bottom');

    fs.writeFileSync(inp, buf);
    try {
        await run(['-i', inp, '-vf', filters.join(','), '-frames:v', '1',
            '-vcodec', 'libwebp', '-lossless', '0', '-q:v', '75', out]);
        return fs.readFileSync(out);
    } finally {
        [inp, out, ...textFiles].forEach((f) => { try { fs.unlinkSync(f); } catch {} });
    }
}

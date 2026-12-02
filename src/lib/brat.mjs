import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import runtime from './runtime.js';
import { randomBytes } from 'crypto';

// ------------------------------------------------------------------ font

const exists = (list) => list.filter(Boolean).find((f) => fs.existsSync(f));

export function findFont() {
    return exists([
        process.env.FONT_PATH, './font.ttf',
        '/system/fonts/Roboto-Regular.ttf', '/system/fonts/NotoSans-Regular.ttf', '/system/fonts/DroidSans.ttf',
        '/data/data/com.termux/files/usr/share/fonts/TTF/DejaVuSans.ttf',
        '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/TTF/DejaVuSans.ttf',
        '/Library/Fonts/Arial.ttf', 'C:/Windows/Fonts/arial.ttf'
    ]);
}

// font tebal; kalau tidak ada, pakai font biasa + garis tepi tipis (faux bold)
export function findBoldFont() {
    return exists([
        process.env.FONT_BOLD_PATH, './font-bold.ttf',
        '/system/fonts/Roboto-Bold.ttf', '/system/fonts/NotoSans-Bold.ttf', '/system/fonts/DroidSans-Bold.ttf',
        '/data/data/com.termux/files/usr/share/fonts/TTF/DejaVuSans-Bold.ttf',
        '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/TTF/DejaVuSans-Bold.ttf',
        '/Library/Fonts/Arial Bold.ttf', 'C:/Windows/Fonts/arialbd.ttf'
    ]);
}

// ------------------------------------------------------------------ warna & opsi

export const COLORS = {
    putih: 'FFFFFF', hitam: '000000', hijau: '8ACF00', lime: 'B6FF00', mint: '98F5D0', biru: '2F6BFF',
    langit: '7FD3FF', navy: '14213D', merah: 'FF3B30', pink: 'FF7BC5', ungu: '8E5BFF', lavender: 'C9B6FF',
    kuning: 'FFD60A', oranye: 'FF9500', coklat: '8B5E3C', abu: '9AA0A6', krem: 'FFF1D6'
};

const hexOf = (name) => {
    name = name.toLowerCase();
    if (COLORS[name]) return COLORS[name];
    const m = name.match(/^#?([0-9a-f]{6})$/);
    return m ? m[1].toUpperCase() : null;
};

const luminance = (hex) => {
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

// Opsi di awal teks, contoh: "-hijau -kiri halo dunia" / "-#ff66aa -teks=putih halo"
export function parseBratArgs(raw) {
    const opt = { bg: 'FFFFFF', fg: null, align: 'center', valign: 'middle' };
    const tokens = raw.trim().split(/\s+/);
    let i = 0;
    for (; i < tokens.length; i++) {
        const tk = tokens[i];
        if (!tk.startsWith('-') || tk.length < 2) break;
        const key = tk.slice(1).toLowerCase();
        if (key === 'kiri') opt.align = 'left';
        else if (key === 'kanan') opt.align = 'right';
        else if (key === 'tengah') opt.align = 'center';
        else if (key === 'atas') opt.valign = 'top';
        else if (key === 'bawah') opt.valign = 'bottom';
        else if (key === 'klasik') Object.assign(opt, { bg: COLORS.hijau, align: 'left', valign: 'top' });
        else if (key.startsWith('teks=') || key.startsWith('text=')) {
            const h = hexOf(key.split('=')[1] || '');
            if (!h) break;
            opt.fg = h;
        } else {
            const h = hexOf(key);
            if (!h) break;
            opt.bg = h;
        }
    }
    opt.text = tokens.slice(i).join(' ');
    if (!opt.fg) opt.fg = luminance(opt.bg) > 0.55 ? '000000' : 'FFFFFF';
    return opt;
}

// ------------------------------------------------------------------ util ffmpeg

const tmp = (ext) => path.join(os.tmpdir(), `wabot_${randomBytes(6).toString('hex')}.${ext}`);
const rm = (...files) => files.flat().forEach((f) => { try { fs.unlinkSync(f); } catch {} });
const esc = (p) => p.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");

function ffmpeg(args) {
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
    for (const word of text.split(/\s+/).filter(Boolean)) {
        if (!cur) cur = word;
        else if ((cur + ' ' + word).length <= perLine) cur += ' ' + word;
        else { lines.push(cur); cur = word; }
        while (cur.length > perLine) { lines.push(cur.slice(0, perLine)); cur = cur.slice(perLine); }
    }
    if (cur) lines.push(cur);
    return lines;
}

const PAD = 40;
const LH = 1.18;

// cari ukuran huruf terbesar yang masih muat (perkiraan lebar huruf dibuat aman)
function layout(text, charW) {
    const box = 512 - PAD * 2;
    const longest = Math.max(...text.split(/\s+/).map((w) => w.length));
    for (let size = 150; size >= 22; size -= 2) {
        const perLine = Math.max(1, Math.floor(box / (size * charW)));
        if (longest > perLine && size > 22) continue; // jangan potong satu kata di tengah
        const lines = wrap(text, perLine);
        if (lines.length * size * LH <= box) return { size, lines };
    }
    return { size: 22, lines: wrap(text, 24).slice(0, 14) };
}

// ------------------------------------------------------------------ pembuat stiker teks

// opts: { bg, fg, align, valign, animated, plain }
//  plain=true -> latar transparan, teks putih + outline hitam (untuk !stext)
export async function textSticker(rawText, opts = {}) {
    const bold = findBoldFont();
    const font = bold || findFont();
    if (!font) throw new Error('Font tidak ditemukan. Set FONT_PATH=/path/font.ttf atau taruh font.ttf di folder bot.');

    const o = { align: 'center', valign: 'middle', bg: 'FFFFFF', fg: '000000', ...opts };
    let text = o.plain ? rawText : rawText.toLowerCase();
    text = text.replace(/\s+/g, ' ').trim();
    if (!text) throw new Error('Teks kosong');

    const wide = /dejavu|verdana/i.test(font);
    const charW = (bold ? 0.6 : 0.55) * (wide ? 1.12 : 1);
    const { size, lines } = layout(text, charW);
    const lh = Math.round(size * LH);
    const blockH = lines.length * lh;
    const y0 = o.valign === 'top' ? PAD : o.valign === 'bottom' ? 512 - PAD - blockH : Math.round((512 - blockH) / 2);

    const fg = o.plain ? 'white' : `0x${o.fg}`;
    let stroke = '';
    if (o.plain) stroke = `:borderw=${Math.max(3, Math.round(size / 14))}:bordercolor=black`;
    else if (!bold) stroke = `:borderw=${Math.max(1, Math.round(size / 26))}:bordercolor=0x${o.fg}`; // faux bold

    // animasi: tampilkan kata demi kata, baris tetap stabil
    const words = lines.map((l) => l.split(' ').length);
    const totalWords = words.reduce((a, b) => a + b, 0);
    const steps = o.animated ? totalWords : 1;
    const per = 0.45, hold = 1.6;
    const total = o.animated ? (steps - 1) * per + hold + per : 1;

    const files = [];
    const filters = [];
    for (let step = 1; step <= steps; step++) {
        let left = o.animated ? step : totalWords;
        const start = (step - 1) * per;
        const end = step === steps ? total + 1 : step * per;
        lines.forEach((line, li) => {
            if (left <= 0) return;
            const w = line.split(' ');
            const shown = w.slice(0, left).join(' ');
            left -= w.length;
            const tf = tmp('txt');
            fs.writeFileSync(tf, shown);
            files.push(tf);
            const x = o.align === 'left' ? `${PAD}` : o.align === 'right' ? `w-text_w-${PAD}` : '(w-text_w)/2';
            const enable = o.animated ? `:enable='between(t,${start},${end})'` : '';
            filters.push(
                `drawtext=fontfile='${esc(font)}':textfile='${esc(tf)}':expansion=none:fontsize=${size}:fontcolor=${fg}` +
                `${stroke}:x=${x}:y=${y0 + li * lh}${enable}`
            );
        });
    }

    const src = o.plain
        ? `color=c=black@0:s=512x512:d=${total}:r=10,format=rgba`
        : `color=c=0x${o.bg}:s=512x512:d=${total}:r=10`;
    const out = tmp('webp');
    try {
        const args = ['-f', 'lavfi', '-i', src, '-vf', filters.join(',')];
        if (!o.animated) args.push('-frames:v', '1');
        args.push('-vcodec', 'libwebp', '-lossless', '0', '-q:v', o.animated ? '65' : '80');
        if (o.animated) args.push('-loop', '0');
        args.push(out);
        await ffmpeg(args);
        return fs.readFileSync(out);
    } finally { rm(out, files); }
}

#!/usr/bin/env node
'use strict';

/**
 * @file scripts/doctor.js
 * @description Cek kesiapan lingkungan: Node, ffmpeg, yt-dlp, python, folder tulis.
 */

const fs = require('fs');
const path = require('path');

try { process.loadEnvFile(); } catch { /* Node lama / .env tidak ada */ }

const runtime = require('../src/lib/runtime');

const root = path.resolve(__dirname, '..');
const ok = (value) => (value ? 'OK  ' : 'X   ');
const line = (label, value) => console.log(`  ${ok(value)} ${label.padEnd(14)} ${value || '-'}`);

function writable(dir) {
    try {
        fs.mkdirSync(dir, { recursive: true });
        fs.accessSync(dir, fs.constants.W_OK);
        return true;
    } catch {
        return false;
    }
}

function masked(value) {
    const text = String(value || '');
    if (!text) return '';
    return text.length <= 4 ? '****' : `${'*'.repeat(text.length - 4)}${text.slice(-4)}`;
}

const nodeMajor = Number(process.versions.node.split('.')[0]);
const info = runtime.runtimeInfo();

console.log('\nMeon Bot - doctor\n');
console.log(`  Node           ${process.version}`);
console.log(`  Platform       ${process.platform} ${process.arch}`);
console.log(`  Project        ${root}`);
console.log('');

line('node >= 20', nodeMajor >= 20 ? process.version : '');
line('ffmpeg', info.ffmpeg);
line('ffprobe', info.ffprobe);
line('python', info.python);
line('yt-dlp', info.ytdlp);

const dirs = {
    sesi: process.env.SESSION_PATH || path.join(root, 'sesi'),
    storage: path.join(root, 'storage'),
    tmp: path.join(root, 'tmp'),
    database: process.env.DATABASE_PATH || path.join(root, 'src', 'database')
};

console.log('');
for (const [name, dir] of Object.entries(dirs)) {
    line(`tulis ${name}`, writable(dir) ? dir : '');
}

console.log('');
line('BOT_NUMBER', masked(process.env.BOT_NUMBER));
line('OWNER_NUMBER', masked(process.env.OWNER_NUMBER));
line('.env', fs.existsSync(path.join(root, '.env')) ? 'ada' : 'tidak ada (pakai default)');

let registered = false;
try {
    const creds = JSON.parse(fs.readFileSync(path.join(dirs.sesi, 'creds.json'), 'utf8'));
    registered = Boolean(creds.registered);
} catch {
    registered = false;
}
line('sesi terdaftar', registered ? 'ya' : 'belum (siap pairing)');

const warnings = [];
if (nodeMajor < 20) warnings.push('Node.js minimal versi 20.');
if (!info.ffmpeg) warnings.push('ffmpeg tidak ada: stiker/audio/video tidak akan jalan. Pasang ffmpeg atau `npm i ffmpeg-static`.');
if (!info.ytdlp) warnings.push('yt-dlp tidak ada: fitur download YouTube nonaktif. Pasang yt-dlp atau `npm i youtube-dl-exec`.');
if (!process.env.BOT_NUMBER) warnings.push('BOT_NUMBER kosong: pairing akan meminta nomor manual.');

console.log('');
if (warnings.length) {
    console.log('Peringatan:');
    for (const warning of warnings) console.log(`  - ${warning}`);
} else {
    console.log('Semua kebutuhan dasar tersedia.');
}

process.exit(nodeMajor >= 20 ? 0 : 1);

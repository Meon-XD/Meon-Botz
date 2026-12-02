const fs = require('fs');

const file = 'node_modules/@rexxhayanasi/elaina-baileys/src/Voip/wasm-engine.js';
const from = 'const memory = new WebAssembly.Memory({ initial: 256, maximum: 32768, shared: true });';
const to = 'const memory = new WebAssembly.Memory({ initial: 256, maximum: 3072, shared: true });';

if (!fs.existsSync(file)) {
    console.error(`[patch] File tidak ditemukan: ${file}`);
    process.exit(1);
}

const source = fs.readFileSync(file, 'utf8');

if (source.includes(to)) {
    console.log('[patch] VoIP WASM memory sudah dipatch, dilewati');
    process.exit(0);
}

if (!source.includes(from)) {
    console.error('[patch] VoIP WASM memory pattern not found');
    process.exit(1);
}

fs.writeFileSync(file, source.replace(from, to));
console.log('[patch] VoIP WASM memory capped to 192MB');

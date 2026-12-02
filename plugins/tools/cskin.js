/**
 * @file plugins/tools/cskin.js
 * @description Fitur generate skinpack .mcpack otomatis dari foto skin yang dikirim
 * @author Ourin-AI Team
 * @version 1.0.0
 */

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { randomUUID } = require('crypto');
const { promisify } = require('util');
const { zipSync } = require('fflate');
const { requireFfmpeg } = require('../../src/lib/runtime');

const execFileAsync = promisify(execFile);

const pluginConfig = {
    name: 'cskin',
    alias: ['cs'],
    category: 'tools',
    description: 'Generate skinpack .mcpack otomatis dari foto skin yang dikirim',
    usage: 'Kirim foto skin dengan caption .cs <namaSkin>, lalu ketik .cs confirm untuk buat mcpack',
    example: '.cs namaSkin',
    cooldown: 3,
    limit: 0,
    isEnabled: true
};

const SKINS_DIR = path.join(process.cwd(), 'skinsGen');
const STAGING_DIR = path.join(process.cwd(), 'storage', 'skinsGen');
const PENDING_FILE = path.join(STAGING_DIR, 'pending.json');
const MAX_IMAGE_BYTES = 30 * 1024 * 1024;
const MAX_SKIN_NAME = 40;

const pendingStore = new Map();

function sanitizeName(rawName) {
    const cleaned = String(rawName || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_\-]/g, '_')
        .replace(/^\.+/, '')
        .slice(0, MAX_SKIN_NAME)
        .replace(/^_+|_+$/g, '');
    return cleaned || 'skin';
}

function loadPending(key) {
    if (pendingStore.has(key)) return pendingStore.get(key);
    try {
        const data = JSON.parse(fs.readFileSync(PENDING_FILE, 'utf8'));
        const state = data[key];
        if (state && state.skins && state.skins.length) {
            pendingStore.set(key, state);
            return state;
        }
    } catch {
        // belum ada pending file / belum pernah digunakan
    }
    return null;
}

function savePending(key, state) {
    if (state) {
        pendingStore.set(key, state);
    } else {
        pendingStore.delete(key);
    }

    try {
        fs.mkdirSync(STAGING_DIR, { recursive: true });
        fs.writeFileSync(
            PENDING_FILE,
            JSON.stringify(Object.fromEntries(pendingStore), null, 2)
        );
    } catch (error) {
        console.error('[cskin] Gagal simpan pending state:', error.message);
    }
}

function pickSkinName(existingNames, requested) {
    const used = new Set(existingNames);
    if (!used.has(requested)) return requested;
    let index = 2;
    while (used.has(`${requested}${index}`)) index++;
    return `${requested}${index}`;
}

async function convertToPng(buffer, outputPath) {
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    const inputPath = path.join(STAGING_DIR, `input-${randomUUID()}`);
    await fs.promises.writeFile(inputPath, buffer);

    try {
        const ffmpegBin = requireFfmpeg();
        await execFileAsync(ffmpegBin, [
            '-y',
            '-i', inputPath,
            '-frames:v', '1',
            '-loglevel', 'error',
            outputPath
        ], {
            timeout: 60000,
            maxBuffer: 1024 * 1024
        });
    } catch (error) {
        throw new Error(
            (error.stderr && String(error.stderr).trim())
            || error.message
            || 'Gagal convert foto ke PNG'
        );
    } finally {
        try { fs.unlinkSync(inputPath); } catch { /* ignore */ }
    }
}

function buildManifest(packName) {
    return {
        format_version: 1,
        header: {
            name: packName,
            version: [1, 0, 1],
            uuid: randomUUID()
        },
        modules: [
            {
                version: [1, 0, 1],
                type: 'skin_pack',
                uuid: randomUUID()
            }
        ],
        metadata: {
            authors: ['Meon XD']
        }
    };
}

function buildSkinsJson(packName, skins) {
    return {
        serialize_name: packName,
        localization_name: packName,
        skins: skins.map((skin) => ({
            localization_name: skin.name,
            geometry: 'geometry.humanoid.customSlim',
            texture: `${skin.name}.png`,
            type: 'free'
        }))
    };
}

async function generateMcpack(pending) {
    const packName = pending.name || (pending.skins[0] && pending.skins[0].name) || 'skinpack';
    const entries = {
        'manifest.json': new TextEncoder().encode(JSON.stringify(buildManifest(packName), null, 2)),
        'skins.json': new TextEncoder().encode(JSON.stringify(buildSkinsJson(packName, pending.skins), null, 2))
    };

    for (const skin of pending.skins) {
        entries[`${skin.name}.png`] = await fs.promises.readFile(skin.pngPath);
    }

    return Buffer.from(zipSync(entries));
}

async function handler(m) {
    const hasName = Boolean((m.fullArgs || '').trim());
    const rawName = sanitizeName(m.fullArgs || '');
    const key = m.sender;

    if (!hasName || !rawName) {
        await m.reply(
            `Cara pakai:\n` +
            `1. Kirim foto skin dengan caption *${m.prefix}cskin <namaSkin>*\n` +
            `2. Setelah cukup, ketik *${m.prefix}cs confirm* untuk buat mcpack.`
        );
        await m.react('❓');
        return;
    }

    // Confirm: buat mcpack dari semua skin yang sudah dikirim
    if (!m.isImage && rawName === 'confirm') {
        const pending = loadPending(key);
        if (!pending || !pending.skins.length) {
            await m.reply('Belum ada skin yang terkirim. Kirim foto dengan .cs <namaSkin> dulu.');
            return;
        }

        await m.react('⏳');
        try {
            const packName = pending.name || pending.skins[0].name;
            const mcpack = await generateMcpack(pending);

            fs.mkdirSync(SKINS_DIR, { recursive: true });
            const fileName = `${packName}.mcpack`;
            const outPath = path.join(SKINS_DIR, fileName);
            await fs.promises.writeFile(outPath, mcpack);

            await m.replyDocument(mcpack, fileName, 'application/octet-stream', {
                caption: `Skinpack *${packName}*`
            });

            for (const skin of pending.skins) {
                try { fs.unlinkSync(skin.pngPath); } catch { /* ignore */ }
            }
            savePending(key, null);

            await m.reply(
                `Skinpack "${packName}" berhasil dibuat. File disimpan di skinsGen/${fileName}.`
            );
            await m.react('✅');
        } catch (error) {
            console.error('[cskin]', error.message);
            await m.reply(`❌ Gagal membuat skinpack. ${error.message}`);
            await m.react('❌');
        }
        return;
    }

    // Add skin: foto + caption .cs <namaSkin>
    if (m.isImage) {
        const pending = loadPending(key);
        await m.react('⏳');
        try {
            const buffer = await m.download();
            if (!buffer || !buffer.length) throw new Error('Media tidak ditemukan.');
            if (buffer.length > MAX_IMAGE_BYTES) throw new Error('Foto terlalu besar.');

            const existingNames = (pending?.skins || []).map((skin) => skin.name);
            const skinName = pickSkinName(existingNames, rawName);
            const pngPath = path.join(STAGING_DIR, `${skinName}.png`);
            await convertToPng(buffer, pngPath);

            const skins = [...(pending?.skins || []), { name: skinName, pngPath }];
            savePending(key, { name: pending?.name || skinName, skins });

            await m.reply(
                `Skin "${skinName}" ditambahkan (total ${skins.length}).\n` +
                `Kirim foto lagi atau ketik *${m.prefix}cs confirm* untuk buat mcpack.`
            );
            await m.react('✅');
        } catch (error) {
            console.error('[cskin]', error.message);
            await m.reply(`❌ Gagal simpan skin. ${error.message}`);
            await m.react('❌');
        }
        return;
    }

    // .cs <namaSkin> tanpa foto
    await m.reply(
        `Kirim foto skin dengan caption *${m.prefix}cs ${rawName}* atau ketik *${m.prefix}cs confirm* untuk langsung membuat.`
    );
}

module.exports = {
    config: pluginConfig,
    handler
};

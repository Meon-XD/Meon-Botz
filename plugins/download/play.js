const fs = require('fs');

const pluginConfig = {
    name: 'play',
    alias: ['putar', 'playaudio'],
    category: 'download',
    description: 'Cari satu video YouTube lalu kirim audionya',
    usage: '.play <judul>',
    example: '.play lofi hip hop',
    cooldown: 15,
    limit: 0,
    isEnabled: true
};

let mod;
const load = async () => (mod ||= await import('../../src/lib/downloader.mjs'));

function fmtDuration(seconds) {
    const s = Math.max(0, Math.floor(Number(seconds) || 0));
    const m = Math.floor(s / 60);
    return `${m}:${String(s % 60).padStart(2, '0')}`;
}

function cleanError(error) {
    const text = String(error?.message || error || 'gagal mengunduh')
        .split('\n')[0]
        .slice(0, 180);
    if (/sign in to confirm|not a bot/i.test(text)) {
        return 'YouTube meminta verifikasi bot. Admin perlu memasang cookies YouTube di YTDLP_COOKIES.';
    }
    if (/video is not available|video unavailable|private video/i.test(text)) {
        return 'Video tidak tersedia, privat, atau dibatasi region.';
    }
    return text;
}

async function handler(m, { sock }) {
    const { extractUrl, youtubeSearch, downloadMedia } = await load();
    const query = String(m.text || '').trim();
    const url = extractUrl(query) || extractUrl(m.quoted?.body || '');

    if (!query && !url) {
        await m.reply(`Masukkan judul atau link YouTube.\nContoh: ${m.prefix}play lofi hip hop`);
        return;
    }

    await m.react('🔎');
    let result;
    try {
        let target = url;
        let foundTitle = '';

        if (!target) {
            const results = await youtubeSearch(query, 1);
            if (!results.length) {
                await m.react('❌');
                await m.reply('Video tidak ditemukan.');
                return;
            }
            target = results[0].url;
            foundTitle = results[0].title;
        }

        await m.react('🎧');
        result = await downloadMedia(target, { audio: true });

        const buffer = await fs.promises.readFile(result.file);
        const title = result.title || foundTitle || 'Audio';
        const info = [
            `🎧 *${title}*`,
            result.duration ? `⏱️ ${fmtDuration(result.duration)}` : '',
            result.extractor ? `🌐 ${result.extractor}` : ''
        ].filter(Boolean).join('\n');

        await m.reply(info);

        const audioMsg = {
            audio: buffer,
            ptt: false,
            mimetype: result.mimetype || 'audio/mpeg'
        };
        if (result.fileName) audioMsg.fileName = result.fileName;
        await sock.sendMessage(m.chat, audioMsg, { quoted: m.raw });
        await m.react('✅');
    } catch (error) {
        console.error('[play]', error.message);
        await m.react('❌');
        await m.reply(`Gagal memutar audio: ${cleanError(error)}`);
    } finally {
        if (result?.dir) {
            await fs.promises.rm(result.dir, { recursive: true, force: true }).catch(() => {});
        }
    }
}

module.exports = { config: pluginConfig, handler };

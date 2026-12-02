const fs = require('fs');

const pluginConfig = {
    name: 'download',
    alias: [
        'tiktok', 'tt', 'youtube', 'yt', 'ytmp4', 'instagram', 'ig',
        'facebook', 'fb', 'twitter', 'tw', 'x', 'dl', 'download',
        'ytmp3', 'yta', 'ytaudio'
    ],
    menuAliases: ['ytmp4', 'ytmp3'],
    category: 'download',
    description: 'Unduh media dari TikTok, YouTube, Instagram, Facebook, X, dan situs lain',
    usage: '!tiktok <url> | !ytmp4 <url> | !ytmp3 <url> | !dl <url>',
    example: '!ytmp3 https://youtu.be/xxxx',
    cooldown: 10,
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

async function handler(m, { sock }) {
    const { extractUrl, downloadMedia } = await load();
    const audio = ['ytmp3', 'yta', 'ytaudio'].includes(m.command);
    const url = extractUrl(m.text) || extractUrl(m.quoted?.body || '');

    if (!url) {
        await m.react('❓');
        await m.reply(`Masukkan link yang valid.\nContoh: ${m.prefix}${m.command} https://youtu.be/xxxx`);
        return;
    }

    await m.react(audio ? '🎧' : '⬇️');

    let result;
    try {
        result = await downloadMedia(url, { audio });
    } catch (error) {
        console.error('[download]', error.message);
        await m.react('❌');
        return;
    }

    try {
        const caption = [
            `${audio ? '🎧' : '🎬'} *${result.title}*`,
            result.extractor ? `🌐 ${result.extractor}` : '',
            result.duration ? `⏱️ ${fmtDuration(result.duration)}` : ''
        ].filter(Boolean).join('\n');
        const options = { quoted: m.raw };
        const buffer = await fs.promises.readFile(result.file);

        if (result.kind === 'audio') {
            await m.reply(caption);
            const audioMsg = { audio: buffer, ptt: false };
            if (result.mimetype) audioMsg.mimetype = result.mimetype;
            if (result.fileName) audioMsg.fileName = result.fileName;
            await sock.sendMessage(m.chat, audioMsg, options);
        } else if (result.kind === 'image') {
            await sock.sendMessage(m.chat, {
                image: buffer,
                caption
            }, options);
        } else {
            const videoMsg = { video: buffer, caption };
            if (result.mimetype) videoMsg.mimetype = result.mimetype;
            if (result.fileName) videoMsg.fileName = result.fileName;
            await sock.sendMessage(m.chat, videoMsg, options);
        }
        await m.react('✅');
    } catch (error) {
        console.error('[download send]', error.message);
        await m.react('❌');
    } finally {
        await fs.promises.rm(result.dir, { recursive: true, force: true }).catch(() => {});
    }
}

module.exports = { config: pluginConfig, handler };

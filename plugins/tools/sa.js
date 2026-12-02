'use strict';

const {
    probeDuration,
    imageToAnimatedWebp,
    videoToAnimatedWebp,
    toVoiceNote,
    extractAudio,
    attachExif,
    sendAudioSticker
} = require('../../src/lib/audioSticker');

const pluginConfig = {
    name: 'sa',
    alias: ['stickeraudio', 'audiosticker', 'asticker', 'saudio'],
    category: 'tools',
    description: 'Sticker animasi dengan audio tertanam dalam satu pesan (FITUR PREMIUM)',
    usage: '.sa (kirim/reply gambar atau video, lalu reply audio)',
    example: '.sa',
    isOwner: false,
    isPremium: true,
    premiumMessage:
        '💎 *FITUR PREMIUM*\n\n'
        + 'Fitur *.sa* (Sticker Audio) khusus pengguna *PREMIUM*.\n\n'
        + '🔥 Beli Premium *SEUMUR HIDUP* cuma *30K* hari ini!\n'
        + 'Mumpung diskon, jangan sampai kehabisan ya!\n\n'
        + 'Hubungi owner untuk upgrade ke premium.',
    isGroup: false,
    isPrivate: false,
    cooldown: 8,
    limit: 1,
    isEnabled: true
};

function isVisual(item) {
    return Boolean(item && (item.isImage || item.isVideo));
}

async function download(item) {
    if (!item || typeof item.download !== 'function') return null;
    const buffer = await item.download();
    return buffer && buffer.length ? buffer : null;
}

function audioExtOf(item) {
    const content = item?.message?.[item.type] || {};
    const mimetype = String(content.mimetype || item.mimetype || '').toLowerCase();
    if (mimetype.includes('ogg')) return 'ogg';
    if (mimetype.includes('wav')) return 'wav';
    if (mimetype.includes('m4a') || mimetype.includes('mp4')) return 'm4a';
    if (mimetype.includes('webm')) return 'webm';
    return 'mp3';
}

async function handler(m, { sock, config }) {
    const quoted = m.quoted;
    const currentVisual = isVisual(m);
    const quotedVisual = isVisual(quoted);
    const currentAudio = m.isAudio;
    const quotedAudio = Boolean(quoted?.isAudio);

    if (!currentVisual && !quotedVisual) {
        await m.reply(
            '🔊 *Sticker Audio* _(Fitur Premium)_\n\n'
            + 'Kirim atau reply *gambar/video*, lalu reply *audio/voice note* dengan caption:\n'
            + `${m.prefix}sa\n\n`
            + 'Cara lain:\n'
            + `• Reply audio, lalu kirim gambar/video dengan caption ${m.prefix}sa\n`
            + `• Kirim video yang ada suaranya dengan caption ${m.prefix}sa\n\n`
            + '_Audio ditanam di dalam stickerMessage (sticker animasi + audio Opus dalam satu pesan). Dukungan pemutaran audio tergantung client WhatsApp._'
        );
        return;
    }

    await m.react('⏳');

    try {
        let visualItem;
        let visualBuffer;
        let visualKind;

        if (currentVisual) {
            visualItem = m;
            visualBuffer = await download(m);
            visualKind = m.isVideo ? 'video' : 'image';
        } else {
            visualItem = quoted;
            visualBuffer = await download(quoted);
            visualKind = quoted.isVideo ? 'video' : 'image';
        }

        if (!visualBuffer) {
            await m.reply('❌ Gagal mendownload gambar/video.');
            await m.react('❌');
            return;
        }

        let audioItem = null;
        if (currentAudio) audioItem = m;
        else if (quotedAudio) audioItem = quoted;

        let audioBuffer = null;
        let audioExt = 'ogg';

        if (audioItem) {
            audioBuffer = await download(audioItem);
            audioExt = audioExtOf(audioItem);
        }

        if (!audioBuffer && visualKind === 'video') {
            try {
                audioBuffer = await extractAudio(visualBuffer, { ext: 'mp4' });
                audioExt = 'ogg';
            } catch {
                audioBuffer = null;
            }
        }

        if (!audioBuffer) {
            await m.reply(
                visualKind === 'image'
                    ? '❌ Audio tidak ditemukan. Reply gambar ini dengan audio/voice note, atau kirim audio lalu reply dengan gambar.'
                    : '❌ Video ini tidak punya audio. Reply video dengan audio/voice note terpisah.'
            );
            await m.react('❌');
            return;
        }

        const audioDuration = await probeDuration(audioBuffer, 'ogg');
        const stickerDuration = Math.min(Math.max(audioDuration || 4, 2), 5);

        const packname = m.args[0] || config.sticker?.packname || config.bot?.name || 'Ourin-AI';
        const author = m.args[1] || config.sticker?.author || config.owner?.name || 'Bot';

        let webp;
        if (visualKind === 'video') {
            webp = await videoToAnimatedWebp(visualBuffer, { duration: stickerDuration });
        } else {
            webp = await imageToAnimatedWebp(visualBuffer, { duration: stickerDuration });
        }

        webp = await attachExif(webp, { packname, author });

        const opus = await toVoiceNote(audioBuffer, audioExt);

        await sendAudioSticker(sock, m.chat, {
            webp,
            audio: opus,
            quoted: m.raw,
            isAnimated: true
        });

        await m.react('✅');
    } catch (error) {
        console.error('[sa]', error.message);
        await m.reply(`❌ Gagal membuat sticker audio.\n\n_${error.message}_`);
        await m.react('❌');
    }
}

module.exports = {
    config: pluginConfig,
    handler
};

const pluginConfig = {
    name: 'togif',
    alias: ['stickertogif', 'sticker2gif', 'gif'],
    category: 'tools',
    description: 'Stiker animasi atau video menjadi GIF',
    usage: 'Reply stiker animasi/video dengan !togif',
    example: '!togif',
    cooldown: 10,
    limit: 1,
    isEnabled: true
};

let mod;
const load = async () => (mod ||= await import('../../src/lib/convert.mjs'));

async function handler(m, { sock }) {
    const target = m.isSticker || m.isVideo
        ? m
        : (m.quoted?.isSticker || m.quoted?.isVideo ? m.quoted : null);

    if (!target) {
        await m.reply(`🎞️ Reply stiker animasi atau video dengan *${m.prefix}${m.command}* untuk mengubahnya menjadi GIF.`);
        await m.react('❓');
        return;
    }

    try {
        await m.react('⏳');
        const { stickerToGif, videoToGif } = await load();
        const buffer = await target.download();
        const gif = target.isSticker ? await stickerToGif(buffer) : await videoToGif(buffer);
        await sock.sendMessage(m.chat, {
            video: gif,
            mimetype: 'video/mp4',
            gifPlayback: true,
            caption: '🎞️ GIF'
        }, { quoted: m.raw });
        await m.react('✅');
    } catch (error) {
        console.error('[togif]', error.message);
        await m.reply(`❌ Gagal mengubah media ke GIF.\n\n_${error.message}_`);
        await m.react('❌');
    }
}

module.exports = { config: pluginConfig, handler };

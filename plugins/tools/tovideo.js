const pluginConfig = {
    name: 'tovideo',
    alias: ['tomp4', 'stickertovideo', 'sticker2video'],
    category: 'tools',
    description: 'Stiker animasi/GIF menjadi video MP4',
    usage: 'Reply stiker animasi dengan !tovideo',
    example: '!tovideo',
    cooldown: 8,
    limit: 1,
    isEnabled: true
};

let mod;
const load = async () => (mod ||= await import('../../src/lib/convert.mjs'));

async function handler(m, { sock }) {
    const target = m.isSticker ? m : (m.quoted?.isSticker ? m.quoted : null);
    if (!target) {
        await m.reply(`🎬 Reply stiker animasi dengan *${m.prefix}${m.command}* untuk mengubahnya menjadi video.`);
        await m.react('❓');
        return;
    }
    try {
        await m.react('⏳');
        const { stickerToVideo } = await load();
        const video = await stickerToVideo(await target.download());
        await sock.sendMessage(m.chat, { video, mimetype: 'video/mp4' }, { quoted: m.raw });
        await m.react('✅');
    } catch (error) {
        console.error('[tovideo]', error.message);
        await m.reply(`❌ Gagal mengubah stiker ke video.\n\n_${error.message}_`);
        await m.react('❌');
    }
}

module.exports = { config: pluginConfig, handler };

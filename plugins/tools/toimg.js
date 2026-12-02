const pluginConfig = {
    name: 'toimg',
    alias: ['toimage', 'stickertoimage', 'sticker2img'],
    category: 'tools',
    description: 'Stiker (termasuk animasi/GIF) menjadi gambar',
    usage: 'Reply stiker dengan !toimg',
    example: '!toimg',
    cooldown: 5,
    limit: 0,
    isEnabled: true
};

let mod;
const load = async () => (mod ||= await import('../../src/lib/convert.mjs'));

async function handler(m, { sock }) {
    const target = m.isSticker ? m : (m.quoted?.isSticker ? m.quoted : null);
    if (!target) {
        await m.reply(`🖼️ Reply stiker dengan *${m.prefix}${m.command}* untuk mengambil gambarnya.`);
        await m.react('❓');
        return;
    }
    try {
        await m.react('⏳');
        const { stickerToImage } = await load();
        const image = await stickerToImage(await target.download());
        await sock.sendMessage(m.chat, { image }, { quoted: m.raw });
        await m.react('✅');
    } catch (error) {
        console.error('[toimg]', error.message);
        await m.reply(`❌ Gagal mengubah stiker ke gambar.\n\n_${error.message}_`);
        await m.react('❌');
    }
}

module.exports = { config: pluginConfig, handler };

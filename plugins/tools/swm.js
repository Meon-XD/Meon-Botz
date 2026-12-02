const pluginConfig = {
    name: 'swm',
    alias: ['stikerwatermark', 'stickerwm', 'wm', 'take'],
    category: 'tools',
    description: 'Ubah watermark stiker',
    usage: 'Reply stiker dengan !swm pack|author',
    example: '!swm Meon Bot|MeonRDT',
    cooldown: 5,
    limit: 0,
    isEnabled: true
};

let mod;
const load = async () => (mod ||= await import('../../src/lib/exif.mjs'));

async function handler(m, { sock, config }) {
    const target = m.isSticker ? m : (m.quoted?.isSticker ? m.quoted : null);
    if (!target) {
        await m.react('❓');
        return;
    }
    try {
        const { addExif } = await load();
        const parts = m.text.split('|').map((x) => x.trim());
        const pack = parts[0] || config.sticker?.packname || 'Meon Bot';
        const author = parts.length > 1
            ? parts.slice(1).join('|')
            : (m.text ? config.sticker?.author : m.pushName || config.sticker?.author) || 'by MeonRDT';
        await sock.sendMessage(m.chat, {
            sticker: addExif(await target.download(), pack, author)
        }, { quoted: m.raw });
        await m.react('✅');
    } catch (error) {
        console.error('[swm]', error.message);
        await m.react('❌');
    }
}

module.exports = { config: pluginConfig, handler };

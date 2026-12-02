const pluginConfig = {
    name: 'stext',
    alias: ['teks'],
    category: 'tools',
    description: 'Teks menjadi stiker transparan',
    usage: '!stext <teks>',
    example: '!stext Halo Dunia',
    cooldown: 5,
    limit: 0,
    isEnabled: true
};

let mod;
const load = async () => {
    const brat = await import('../../src/lib/brat.mjs');
    const exif = await import('../../src/lib/exif.mjs');
    return { ...brat, ...exif };
};

async function handler(m, { sock, config }) {
    const text = m.text || m.quoted?.body || '';
    if (!text) {
        await m.react('❓');
        return;
    }
    try {
        const { textSticker, addExif } = await load();
        const webp = addExif(
            await textSticker(text, { plain: true }),
            config.sticker?.packname || 'Meon Bot',
            config.sticker?.author || 'by MeonRDT'
        );
        await sock.sendMessage(m.chat, { sticker: webp }, { quoted: m.raw });
        await m.react('✅');
    } catch (error) {
        console.error('[stext]', error.message);
        await m.react('❌');
    }
}

module.exports = { config: pluginConfig, handler };

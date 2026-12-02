const pluginConfig = {
    name: 'brat',
    alias: ['bratvid', 'bratgif'],
    category: 'tools',
    description: 'Stiker Brat statis/bergerak',
    usage: '!brat [-warna] <teks>',
    example: '!brat -hijau halo dunia',
    cooldown: 5,
    limit: 0,
    isEnabled: true
};

let bratMod, exifMod;
const load = async () => {
    bratMod ||= await import('../../src/lib/brat.mjs');
    exifMod ||= await import('../../src/lib/exif.mjs');
    return { ...bratMod, ...exifMod };
};

async function handler(m, { sock, config }) {
    const { parseBratArgs, textSticker, addExif } = await load();
    const animated = m.command !== 'brat';
    const opts = parseBratArgs(m.text);
    if (!opts.text) opts.text = m.quoted?.body || '';
    if (!opts.text) {
        await m.react('❓');
        return;
    }

    try {
        opts.animated = animated;
        const webp = addExif(
            await textSticker(opts.text, opts),
            config.sticker?.packname || 'Meon Bot',
            config.sticker?.author || 'by MeonRDT'
        );
        await sock.sendMessage(m.chat, { sticker: webp }, { quoted: m.raw });
        await m.react('✅');
    } catch (error) {
        console.error('[brat]', error.message);
        await m.react('❌');
    }
}

module.exports = { config: pluginConfig, handler };

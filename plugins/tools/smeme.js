const pluginConfig = {
    name: 'smeme',
    alias: ['stikermeme'],
    category: 'tools',
    description: 'Stiker meme dengan teks atas|bawah',
    usage: 'Reply gambar/stiker dengan !smeme atas|bawah',
    example: '!smeme kalau senin|tapi libur',
    cooldown: 5,
    limit: 0,
    isEnabled: true
};

let mod;
const load = async () => {
    const meme = await import('../../src/lib/meme.mjs');
    const brat = await import('../../src/lib/brat.mjs');
    const exif = await import('../../src/lib/exif.mjs');
    return { ...meme, ...brat, ...exif };
};

async function handler(m, { sock, config }) {
    if (!m.text) {
        await m.react('❓');
        return;
    }
    const target = m.isImage || m.isSticker ? m : (m.quoted?.isImage || m.quoted?.isSticker ? m.quoted : null);
    if (!target) {
        await m.react('❓');
        return;
    }

    try {
        const { memeSticker, findFont, addExif } = await load();
        const font = findFont();
        if (!font) throw new Error('Font tidak ditemukan');
        const parts = m.text.split('|').map((x) => x.trim());
        const [top, bottom] = parts.length > 1 ? [parts[0], parts.slice(1).join(' ')] : ['', parts[0]];
        const webp = addExif(
            await memeSticker(await target.download(), top, bottom, font),
            config.sticker?.packname || 'Meon Bot',
            config.sticker?.author || 'by MeonRDT'
        );
        await sock.sendMessage(m.chat, { sticker: webp }, { quoted: m.raw });
        await m.react('✅');
    } catch (error) {
        console.error('[smeme]', error.message);
        await m.react('❌');
    }
}

module.exports = { config: pluginConfig, handler };

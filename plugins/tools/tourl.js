const pluginConfig = {
    name: 'tourl',
    alias: ['uploadurl', 'mediaurl', 'imgtourl', 'vidtourl', 'hostmedia', 'fileurl'],
    category: 'tools',
    description: 'Upload gambar/video/file ke hosting gratis dan berikan URL',
    usage: 'Reply gambar/video/file dengan !tourl atau !tourl <url>',
    example: '!tourl',
    cooldown: 10,
    limit: 1,
    isEnabled: true
};

const URL_RE = /https?:\/\/[^\s<>"']+/i;
let mod;
const load = async () => (mod ||= await import('../../src/lib/mediahost.mjs'));

function mediaMeta(target) {
    const content = target?.message?.[target.type] || target?.raw?.message?.[target.type] || {};
    return {
        mimetype: target?.mimetype || content.mimetype || '',
        fileName: content.fileName || target?.fileName || ''
    };
}

async function handler(m) {
    const { uploadMedia, fetchMedia, mediaLimitBytes } = await load();
    const target = m.isMedia ? m : (m.quoted?.isMedia ? m.quoted : null);
    const url = (m.text.match(URL_RE) || [])[0];

    if (!target && !url) {
        await m.reply(`☁️ *Media Hosting*\n\nReply gambar/video/file dengan *${m.prefix}${m.command}*\natau kirim *${m.prefix}${m.command} <url>*`);
        await m.react('❓');
        return;
    }

    try {
        await m.react('⏳');
        let buffer;
        let contentType;
        let fileName;

        if (target) {
            const meta = mediaMeta(target);
            buffer = await target.download();
            contentType = meta.mimetype || 'application/octet-stream';
            fileName = meta.fileName;
        } else {
            const fetched = await fetchMedia(url);
            buffer = fetched.buffer;
            contentType = fetched.contentType;
            fileName = decodeURIComponent(new URL(url).pathname.split('/').pop() || '');
        }

        if (!buffer?.length) throw new Error('Media tidak ditemukan.');
        if (buffer.length > mediaLimitBytes()) throw new Error('Ukuran media terlalu besar.');

        const result = await uploadMedia(buffer, { filename: fileName, contentType });
        const sizeMb = (buffer.length / (1024 * 1024)).toFixed(2);
        const note = result.temporary ? '\n⏳ Link sementara' : '';

        await m.reply(`☁️ *Upload berhasil*\n\n🔗 ${result.url}\n🌐 ${result.host}\n📦 ${sizeMb} MB${note}`);
        await m.react('✅');
    } catch (error) {
        console.error('[tourl]', error.message);
        await m.reply(`❌ Gagal upload media.\n\n_${error.message}_`);
        await m.react('❌');
    }
}

module.exports = { config: pluginConfig, handler };

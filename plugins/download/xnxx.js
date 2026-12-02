const pluginConfig = {
    name: 'xnxx',
    alias: ['xnxxdl', 'xnxxdownload'],
    category: 'download',
    description: 'Unduh video XNXX (khusus premium)',
    usage: '!xnxx <url>',
    example: '!xnxx https://www.xnxx.com/video-xxxxx/judul',
    isPremium: true,
    cooldown: 20,
    limit: 2,
    isEnabled: true
};

let mod;
const load = async () => (mod ||= await import('../../src/lib/xnxx.mjs'));

async function handler(m, { sock }) {
    const { downloadXnxxVideo, isXnxxVideoUrl, formatDuration } = await load();
    const source = m.text || m.quoted?.body || '';
    const match = source.match(/https?:\/\/(?:www\.)?xnxx\.com\/video-[^\s"'<>]+/i);

    if (!match || !isXnxxVideoUrl(match[0])) {
        await m.reply(`🔞 *XNXX Downloader*\n\nKirim link video XNXX.\nContoh: *${m.prefix}xnxx https://www.xnxx.com/video-xxxxx/judul*`);
        await m.react('❓');
        return;
    }

    try {
        await m.react('⬇️');
        const { info, buffer } = await downloadXnxxVideo(match[0]);

        if (!buffer.length) throw new Error('File video kosong.');

        const caption = [
            `🔞 *${info.title}*`,
            info.durationSeconds ? `⏱️ ${formatDuration(info.durationSeconds)}` : '',
            `🌐 ${info.url}`
        ].filter(Boolean).join('\n');

        await sock.sendMessage(m.chat, {
            video: buffer,
            mimetype: 'video/mp4',
            caption
        }, { quoted: m.raw });

        await m.react('✅');
    } catch (error) {
        console.error('[xnxx]', error.message);
        await m.reply(`❌ Gagal mengunduh video XNXX.\n\n_${error.message}_`);
        await m.react('❌');
    }
}

module.exports = { config: pluginConfig, handler };

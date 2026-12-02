const pluginConfig = {
    name: 'tomp3',
    alias: ['mp3'],
    category: 'tools',
    description: 'Video/audio menjadi MP3',
    usage: 'Reply video/audio dengan !tomp3',
    example: '!tomp3',
    cooldown: 5,
    limit: 0,
    isEnabled: true
};

let mod;
const load = async () => (mod ||= await import('../../src/lib/convert.mjs'));

async function handler(m, { sock }) {
    const target = m.isVideo || m.isAudio ? m : (m.quoted?.isMedia ? m.quoted : null);
    if (!target || !(target.isVideo || target.isAudio)) {
        await m.react('❓');
        return;
    }
    try {
        const { toMp3 } = await load();
        const audio = await toMp3(await target.download());
        await sock.sendMessage(m.chat, { audio, mimetype: 'audio/mpeg' }, { quoted: m.raw });
        await m.react('✅');
    } catch (error) {
        console.error('[tomp3]', error.message);
        await m.react('❌');
    }
}

module.exports = { config: pluginConfig, handler };

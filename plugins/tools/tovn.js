const pluginConfig = {
    name: 'tovn',
    alias: ['vn'],
    category: 'tools',
    description: 'Audio/video menjadi voice note',
    usage: 'Reply audio/video dengan !tovn',
    example: '!tovn',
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
        const { toVoiceNote } = await load();
        const audio = await toVoiceNote(await target.download());
        await sock.sendMessage(m.chat, {
            audio,
            mimetype: 'audio/ogg; codecs=opus',
            ptt: true
        }, { quoted: m.raw });
        await m.react('✅');
    } catch (error) {
        console.error('[tovn]', error.message);
        await m.react('❌');
    }
}

module.exports = { config: pluginConfig, handler };

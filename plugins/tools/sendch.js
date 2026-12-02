/**
 * @file plugins/tools/sendch.js
 * @description Kirim audio/video ke channel tujuan secara otomatis
 */

const { sendMediaToTarget, formatTarget } = require('../../src/lib/channelSend');

const pluginConfig = {
    name: 'sendch',
    alias: ['sendchannel', 'kirimchannel'],
    category: 'tools',
    description: 'Kirim audio sebagai VN atau video ke channel tujuan',
    usage: 'Reply audio/video dengan .sendch <judul>',
    example: '.sendch Judul media',
    isOwner: true,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 5,
    limit: 0,
    isEnabled: true
};

/**
 * Handler command sendch
 * @param {Object} m - Serialized message
 * @param {Object} context - Handler context
 * @returns {Promise<void>}
 */
async function handler(m, { sock, db, config }) {
    const title = m.text.trim();

    try {
        const result = await sendMediaToTarget(sock, m, {
            db,
            config,
            mode: 'auto',
            title
        });

        if (!result.ok) {
            if (result.reason === 'no-media') {
                await m.reply(`❌ Reply audio atau video dengan *${m.prefix}sendch <judul>*`);
            } else if (result.reason === 'no-target') {
                await m.reply(`❌ Tujuan kirim belum diatur.\n\nGunakan *${m.prefix}setchforward <link/jid>* terlebih dahulu.`);
            } else {
                await m.reply('❌ Media tidak didukung.');
            }
            return;
        }

        const label = result.kind === 'vn' ? 'Voice note' : 'Video';
        let text = `✅ ${label} terkirim ke *${formatTarget(result.dest)}*`;
        if (title) text += `\n📝 Judul: ${title}`;
        await m.reply(text);
        await m.react('✅');
    } catch (error) {
        console.error('[sendch]', error.message);
        await m.react('❌');
        await m.reply(`❌ Gagal mengirim media: ${error.message}`);
    }
}

module.exports = {
    config: pluginConfig,
    handler
};

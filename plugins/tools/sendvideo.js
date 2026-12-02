/**
 * @file plugins/tools/sendvideo.js
 * @description Kirim video ke channel tujuan dengan judul
 */

const { sendMediaToTarget, formatTarget } = require('../../src/lib/channelSend');

const pluginConfig = {
    name: 'sendvideo',
    alias: ['svideo', 'sendvid', 'kirimvideo'],
    category: 'tools',
    description: 'Kirim video ke channel tujuan dengan caption/judul',
    usage: 'Reply video dengan .sendvideo <judul>',
    example: '.sendvideo Judul video',
    isOwner: true,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 5,
    limit: 0,
    isEnabled: true
};

/**
 * Handler command sendvideo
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
            mode: 'video',
            title
        });

        if (!result.ok) {
            if (result.reason === 'no-media' || result.reason === 'not-video') {
                await m.reply(`❌ Reply video dengan *${m.prefix}sendvideo <judul>*`);
            } else if (result.reason === 'no-target') {
                await m.reply(`❌ Tujuan kirim belum diatur.\n\nGunakan *${m.prefix}setchforward <link/jid>* terlebih dahulu.`);
            } else {
                await m.reply('❌ Video tidak didukung.');
            }
            return;
        }

        let text = `✅ Video terkirim ke *${formatTarget(result.dest)}*`;
        if (title) text += `\n📝 Judul: ${title}`;
        await m.reply(text);
        await m.react('✅');
    } catch (error) {
        console.error('[sendvideo]', error.message);
        await m.react('❌');
        await m.reply(`❌ Gagal mengirim video: ${error.message}`);
    }
}

module.exports = {
    config: pluginConfig,
    handler
};

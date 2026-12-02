/**
 * @file plugins/tools/sendvn.js
 * @description Kirim audio/video sebagai voice note ke channel tujuan
 */

const { sendMediaToTarget, formatTarget } = require('../../src/lib/channelSend');

const pluginConfig = {
    name: 'sendvn',
    alias: ['svn', 'sendvoice', 'kirimvn'],
    category: 'tools',
    description: 'Kirim audio/video sebagai voice note ke channel tujuan',
    usage: 'Reply audio/video dengan .sendvn <judul>',
    example: '.sendvn Judul voice note',
    isOwner: true,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 5,
    limit: 0,
    isEnabled: true
};

/**
 * Handler command sendvn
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
            mode: 'vn',
            title
        });

        if (!result.ok) {
            if (result.reason === 'no-media') {
                await m.reply(`❌ Reply audio atau video dengan *${m.prefix}sendvn <judul>*`);
            } else if (result.reason === 'no-target') {
                await m.reply(`❌ Tujuan kirim belum diatur.\n\nGunakan *${m.prefix}setchforward <link/jid>* terlebih dahulu.`);
            } else {
                await m.reply('❌ Media tidak didukung untuk dijadikan voice note.');
            }
            return;
        }

        let text = `✅ Voice note terkirim ke *${formatTarget(result.dest)}*`;
        if (title) text += `\n📝 Judul: ${title}`;
        await m.reply(text);
        await m.react('✅');
    } catch (error) {
        console.error('[sendvn]', error.message);
        await m.react('❌');
        await m.reply(`❌ Gagal mengirim voice note: ${error.message}`);
    }
}

module.exports = {
    config: pluginConfig,
    handler
};

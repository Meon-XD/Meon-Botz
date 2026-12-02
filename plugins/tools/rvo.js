/**
 * @file plugins/tools/rvo.js
 * @description Membuka / menyimpan media dari pesan view once
 */

const pluginConfig = {
    name: 'rvo',
    alias: ['readviewonce', 'readvo', 'readonce', 'vo'],
    category: 'tools',
    description: 'Buka media dari pesan view once (reply pesannya)',
    usage: '.rvo (reply pesan view once)',
    example: '.rvo',
    isOwner: false,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 3,
    limit: 0,
    isEnabled: true
};

/**
 * Handler command rvo
 * @param {Object} m - Serialized message
 * @param {Object} ctx - Context
 * @param {Object} ctx.sock - Socket connection
 * @returns {Promise<void>}
 */
async function handler(m, { sock }) {
    const quoted = m.quoted;

    if (!quoted) {
        await m.reply('👁️ Reply pesan *view once* yang ingin dibuka dengan command .rvo');
        return;
    }

    if (!quoted.isMedia) {
        await m.reply('❌ Pesan yang direply bukan media view once.');
        return;
    }

    let buffer;
    try {
        buffer = await quoted.download();
    } catch (error) {
        console.error('[rvo]', error.message);
        await m.reply('❌ Gagal membuka media. Mungkin media sudah kedaluwarsa atau sudah pernah dibuka.');
        return;
    }

    if (!buffer || !buffer.length) {
        await m.reply('❌ Media view once tidak tersedia atau sudah kedaluwarsa.');
        return;
    }

    const caption = quoted.body
        ? `👁️ *READ VIEW ONCE*\n\n${quoted.body}`
        : '👁️ *READ VIEW ONCE*';
    const options = { quoted: m.raw };
    const content = quoted.message?.[quoted.type] || {};

    try {
        if (quoted.isImage) {
            await sock.sendMessage(m.chat, { image: buffer, caption }, options);
        } else if (quoted.isVideo) {
            await sock.sendMessage(m.chat, { video: buffer, caption }, options);
        } else if (quoted.isAudio) {
            await sock.sendMessage(m.chat, {
                audio: buffer,
                mimetype: content.mimetype || 'audio/mpeg',
                ptt: content.ptt ?? false
            }, options);
        } else if (quoted.isSticker) {
            await sock.sendMessage(m.chat, { sticker: buffer }, options);
        } else if (quoted.isDocument) {
            await sock.sendMessage(m.chat, {
                document: buffer,
                fileName: content.fileName || 'file',
                mimetype: content.mimetype || 'application/octet-stream',
                caption
            }, options);
        } else {
            await m.reply('❌ Tipe media view once ini belum didukung.');
        }
    } catch (error) {
        console.error('[rvo] send', error.message);
        await m.reply('❌ Gagal mengirim ulang media view once.');
    }
}

module.exports = {
    config: pluginConfig,
    handler
};

/**
 * @file plugins/owner/getchforward.js
 * @description Menampilkan tujuan pengiriman media yang tersimpan
 */

const pluginConfig = {
    name: 'getchforward',
    alias: ['getchfwd', 'chforward'],
    category: 'owner',
    description: 'Menampilkan tujuan pengiriman media yang tersimpan',
    usage: '.getchforward',
    example: '.getchforward',
    isOwner: true,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 3,
    limit: 0,
    isEnabled: true
};

/**
 * Handler command getchforward
 * @param {Object} m - Serialized message
 * @param {Object} context - Handler context
 * @returns {Promise<void>}
 */
async function handler(m, { db, config }) {
    const stored = db.setting('chforward');
    const storedName = db.setting('chforwardName');
    const fallback = config.saluran?.id;

    if (!stored) {
        let text = 'ℹ️ *Tujuan pengiriman belum diset.*';
        if (fallback) {
            text += `\n\n📌 Default dari config:\n${config.saluran?.name || 'Channel'} (\`${fallback}\`)`;
        }
        text += `\n\nGunakan *${m.prefix}setchforward <link/jid>* untuk mengatur.`;
        await m.reply(text);
        return;
    }

    const type = stored.endsWith('@newsletter') ? 'Channel' : stored.endsWith('@g.us') ? 'Grup' : 'Pengguna';
    await m.reply(
        `🎯 *Tujuan pengiriman media*\n\n` +
        `📛 Nama: ${storedName || '-'}\n` +
        `🔗 JID: \`${stored}\`\n` +
        `📌 Tipe: ${type}`
    );
}

module.exports = {
    config: pluginConfig,
    handler
};

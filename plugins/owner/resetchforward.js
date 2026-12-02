/**
 * @file plugins/owner/resetchforward.js
 * @description Menghapus tujuan pengiriman media yang tersimpan
 */

const pluginConfig = {
    name: 'resetchforward',
    alias: ['resetchfwd', 'delchforward'],
    category: 'owner',
    description: 'Menghapus tujuan pengiriman media dan kembali ke default config',
    usage: '.resetchforward',
    example: '.resetchforward',
    isOwner: true,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 3,
    limit: 0,
    isEnabled: true
};

/**
 * Handler command resetchforward
 * @param {Object} m - Serialized message
 * @param {Object} context - Handler context
 * @returns {Promise<void>}
 */
async function handler(m, { db, config }) {
    const stored = db.setting('chforward');

    if (!stored) {
        await m.reply('ℹ️ Tujuan pengiriman memang belum diset.');
        return;
    }

    db.setting('chforward', null);
    db.setting('chforwardName', null);

    const fallback = config.saluran?.id;
    let text = '✅ Tujuan pengiriman berhasil dihapus.';
    if (fallback) {
        text += `\n\n📌 Kembali menggunakan default config:\n${config.saluran?.name || 'Channel'} (\`${fallback}\`)`;
    }

    await m.reply(text);
}

module.exports = {
    config: pluginConfig,
    handler
};

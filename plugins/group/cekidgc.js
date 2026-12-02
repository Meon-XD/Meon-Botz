/**
 * @file plugins/group/cekidgc.js
 * @description Menampilkan JID grup tempat command dijalankan
 */

const pluginConfig = {
    name: 'cekidgc',
    alias: ['idgc', 'idgrup'],
    category: 'group',
    description: 'Menampilkan JID grup saat ini',
    usage: '.cekidgc',
    example: '.cekidgc',
    isOwner: false,
    isPremium: false,
    isGroup: true,
    isPrivate: false,
    cooldown: 3,
    limit: 0,
    isEnabled: true
};

/**
 * Handler command cekidgc
 * @param {Object} m - Serialized message
 * @returns {Promise<void>}
 */
async function handler(m) {
    const name = m.groupMetadata?.subject || 'Grup ini';
    await m.reply(`🆔 *JID Grup*\n\n📛 Nama: ${name}\n🔗 JID: \`${m.chat}\``);
}

module.exports = {
    config: pluginConfig,
    handler
};

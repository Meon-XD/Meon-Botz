/**
 * @file plugins/owner/listmute.js
 * @description Menampilkan daftar grup yang dimatikan (mute)
 */

const { getDatabase } = require('../../src/lib/database');

/**
 * Konfigurasi plugin listmute
 * @type {import('../../src/lib/plugins').PluginConfig}
 */
const pluginConfig = {
    name: 'listmute',
    alias: ['mutedgroups', 'listmuted', 'daftarmute'],
    category: 'owner',
    description: 'Menampilkan daftar grup yang dimatikan',
    usage: '.listmute',
    example: '.listmute',
    isOwner: true,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 3,
    limit: 0,
    isEnabled: true
};

/**
 * Handler command listmute
 * @param {Object} m - Serialized message
 * @returns {Promise<void>}
 */
async function handler(m) {
    const db = getDatabase();
    const groups = Object.values(db.getAllGroups() || {})
        .filter(group => group?.mute)
        .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));

    if (!groups.length) {
        await m.reply('🔊 Tidak ada grup yang dimatikan.');
        return;
    }

    const lines = groups
        .map((group, index) => `${index + 1}. *${group.name || 'Grup'}*\n   ${group.jid}`)
        .join('\n');

    await m.reply(
        `🔇 *Daftar Grup Dimatikan* (${groups.length})\n\n`
        + `${lines}\n\n`
        + `Aktifkan: *${m.prefix}unmute <link/jid grup>*`
    );
}

module.exports = {
    config: pluginConfig,
    handler
};

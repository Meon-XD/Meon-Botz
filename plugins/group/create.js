/**
 * @file plugins/group/create.js
 * @description Membuat konfigurasi auto-join: .create join <nama>
 */

const { getDatabase } = require('../../src/lib/database');
const { saveJoinConfig } = require('./_joinConfig');

const pluginConfig = {
    name: 'create',
    alias: ['buat'],
    category: 'group',
    description: 'Membuat konfigurasi auto-join (.create join <nama>)',
    usage: '.create join <nama>',
    example: '.create join coc',
    isOwner: false,
    isPremium: false,
    isGroup: true,
    isPrivate: false,
    cooldown: 5,
    limit: 0,
    isEnabled: true
};

async function handler(m, { sock }) {
    const db = getDatabase();
    const subCommand = String(m.args[0] || '').toLowerCase();
    const name = m.args[1];

    if (subCommand !== 'join') {
        await m.reply('🔗 Gunakan: *.create join <nama>*\nContoh: *.create join coc');
        return;
    }

    if (!name) {
        await m.reply('🔗 Gunakan: *.create join <nama>*\nContoh: *.create join coc');
        return;
    }

    const result = await saveJoinConfig(m, sock, db, name);
    await m.reply(result.message);
}

module.exports = {
    config: pluginConfig,
    handler
};

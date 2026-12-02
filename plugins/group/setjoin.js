/**
 * @file plugins/group/setjoin.js
 * @description Menyimpan grup saat ini sebagai target auto-join
 */

const { getDatabase } = require('../../src/lib/database');
const { saveJoinConfig } = require('./_joinConfig');

const pluginConfig = {
    name: 'setjoin',
    alias: ['joinset', 'aturjoin'],
    category: 'group',
    description: 'Simpan grup ini sebagai target auto-join',
    usage: '.setjoin <nama>',
    example: '.setjoin coc',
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
    const name = m.args[0];

    if (!name) {
        await m.reply('🔗 Gunakan: *.setjoin <nama>*\nContoh: *.setjoin coc*');
        return;
    }

    const result = await saveJoinConfig(m, sock, db, name);
    await m.reply(result.message);
}

module.exports = {
    config: pluginConfig,
    handler
};

/**
 * @file plugins/group/listjoin.js
 * @description Menampilkan daftar konfigurasi auto-join
 */

const { getDatabase } = require('../../src/lib/database');
const { formatJoinList } = require('./_joinConfig');

const pluginConfig = {
    name: 'listjoin',
    alias: ['joinlist', 'daftarjoin'],
    category: 'group',
    description: 'Daftar grup auto-join bernomor',
    usage: '.listjoin',
    example: '.listjoin',
    isOwner: false,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 3,
    limit: 0,
    isEnabled: true
};

async function handler(m, { config }) {
    const db = getDatabase();
    const prefix = config.command?.prefix || '.';
    await m.reply(formatJoinList(db, prefix));
}

module.exports = {
    config: pluginConfig,
    handler
};

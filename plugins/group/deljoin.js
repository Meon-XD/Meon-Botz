/**
 * @file plugins/group/deljoin.js
 * @description Menghapus konfigurasi auto-join
 */

const { getDatabase } = require('../../src/lib/database');
const { canManageJoin, normalizeJoinName } = require('./_joinConfig');

const pluginConfig = {
    name: 'deljoin',
    alias: ['unsetjoin', 'hapusjoin', 'removejoin'],
    category: 'group',
    description: 'Hapus konfigurasi auto-join',
    usage: '.deljoin <nama>',
    example: '.deljoin coc',
    isOwner: false,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 5,
    limit: 0,
    isEnabled: true
};

async function handler(m) {
    const db = getDatabase();
    const name = normalizeJoinName(m.args[0]);

    if (!name) {
        await m.reply('🔗 Gunakan: *.deljoin <nama>*\nContoh: *.deljoin coc');
        return;
    }

    const joinConfig = db.getJoinGroup(name);
    if (!joinConfig) {
        await m.reply(`❌ Konfigurasi auto-join *${name}* tidak ditemukan.`);
        return;
    }

    const isManagerHere = m.isGroup && m.isAdmin && joinConfig.groupJid === m.chat;
    if (!m.isOwner && !m.isPremium && !isManagerHere) {
        await m.reply('🛡️ Hanya admin grup asal, owner, atau premium yang bisa menghapus konfigurasi ini.');
        return;
    }

    db.deleteJoinGroup(name);
    await m.reply(`✅ Konfigurasi auto-join *${name}* dihapus.`);
}

module.exports = {
    config: pluginConfig,
    handler
};

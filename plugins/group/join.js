/**
 * @file plugins/group/join.js
 * @description User masuk ke grup yang terdaftar lewat auto-join
 */

const { getDatabase } = require('../../src/lib/database');
const { resolveJoinSelection, addUserToJoinGroup, formatJoinList } = require('./_joinConfig');

const pluginConfig = {
    name: 'join',
    alias: ['gabung'],
    category: 'group',
    description: 'Masuk ke grup yang terdaftar di auto-join',
    usage: '.join <nomor|nama>',
    example: '.join 1',
    isOwner: false,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 5,
    limit: 0,
    isEnabled: true
};

/**
 * Ambil JID user yang paling mungkin berupa nomor telepon
 * @param {Object} m - Serialized message
 * @param {Object} sock - Socket connection
 * @returns {Promise<string>} JID user
 */
async function resolveUserJid(m, sock) {
    const candidates = [
        m.raw?.key?.participantAlt,
        m.raw?.key?.remoteJidAlt,
        m.sender
    ].filter(Boolean);

    const pn = candidates.find((jid) => String(jid).endsWith('@s.whatsapp.net'));
    if (pn) return pn;

    const lid = candidates.find((jid) => String(jid).endsWith('@lid')) || m.sender;
    if (String(lid).endsWith('@lid')) {
        try {
            const mapped = await sock.signalRepository?.lidMapping?.getPNForLID?.(lid);
            if (mapped) return mapped;
        } catch {
            // mapping tidak tersedia
        }
    }

    return lid;
}

async function handler(m, { sock, config }) {
    const db = getDatabase();
    const input = String(m.args[0] || '').trim();
    const prefix = config.command?.prefix || '.';

    if (!input) {
        await m.reply(`🔗 Gunakan: *${prefix}join <nomor|nama>*\n\n${formatJoinList(db, prefix)}`);
        return;
    }

    const selection = resolveJoinSelection(db, input);
    if (!selection) {
        const message = /^\d+$/.test(input)
            ? `❌ Nomor *${input}* tidak ada di daftar auto-join.`
            : `❌ Auto-join *${input}* belum diatur.`;
        await m.reply(`${message}\n\n${formatJoinList(db, prefix)}`);
        return;
    }

    const joinConfig = selection.entry;
    const name = joinConfig.name;

    if (joinConfig.groupJid === m.chat) {
        await m.reply(`ℹ️ Kamu sudah berada di grup *${joinConfig.groupName || name}*.`);
        return;
    }

    const userJid = await resolveUserJid(m, sock);
    const result = await addUserToJoinGroup(sock, db, joinConfig, userJid);

    if (result.ok) {
        await m.reply(result.already
            ? `ℹ️ Kamu sudah menjadi anggota *${joinConfig.groupName || name}*.`
            : `✅ Berhasil ditambahkan ke grup *${joinConfig.groupName || name}*.`);
        return;
    }

    if (result.invite) {
        await m.reply(
            `⚠️ Bot tidak bisa menambahkan otomatis (${result.reason || 'dibatasi privasi'}).\n\n` +
            `Silakan gabung manual lewat link berikut:\n${result.invite}`
        );
        return;
    }

    await m.reply(`❌ Gagal masuk ke *${joinConfig.groupName || name}*.\nAlasan: ${result.reason || 'tidak diketahui'}\n\nPastikan bot masih ada di grup tersebut.`);
}

module.exports = {
    config: pluginConfig,
    handler
};

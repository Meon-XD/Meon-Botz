/**
 * @file plugins/owner/mute.js
 * @description Mematikan bot pada grup tertentu (bot tidak merespon/mengirim pesan)
 */

const { getDatabase } = require('../../src/lib/database');
const { resolveForwardTarget, isGroupJid } = require('../../src/lib/channel');

/**
 * Konfigurasi plugin mute
 * @type {import('../../src/lib/plugins').PluginConfig}
 */
const pluginConfig = {
    name: 'mute',
    alias: ['mutebot', 'matikanbot', 'groupoff', 'offgroup'],
    category: 'owner',
    description: 'Mematikan bot pada grup tertentu (bot tidak merespon/mengirim pesan)',
    usage: '.mute (di grup) atau .mute <link/jid grup>',
    example: '.mute https://chat.whatsapp.com/xxxx',
    isOwner: true,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 3,
    limit: 0,
    isEnabled: true
};

/**
 * Tentukan grup target dari argumen atau grup saat ini
 * @param {Object} m - Serialized message
 * @param {Object} sock - Socket connection
 * @returns {Promise<{jid: string, name: string}|null>}
 */
async function resolveTargetGroup(m, sock) {
    const input = String(m.fullArgs || '').trim();

    if (!input) {
        if (m.isGroup) {
            return { jid: m.chat, name: m.groupName || 'Grup ini' };
        }
        return null;
    }

    const target = await resolveForwardTarget(sock, input);
    if (!target || target.kind !== 'group' || !isGroupJid(target.jid)) {
        throw new Error('Tujuan bukan grup yang valid.');
    }

    return { jid: target.jid, name: target.name || 'Grup' };
}

/**
 * Handler command mute
 * @param {Object} m - Serialized message
 * @param {Object} context - Handler context
 * @returns {Promise<void>}
 */
async function handler(m, { sock }) {
    const db = getDatabase();

    let group;
    try {
        group = await resolveTargetGroup(m, sock);
    } catch (error) {
        await m.reply(`❌ ${error.message}`);
        return;
    }

    if (!group) {
        await m.reply(
            '🔇 *Mute Grup*\n\n'
            + `Gunakan di dalam grup: *${m.prefix}mute*\n`
            + `Atau targetkan grup lain: *${m.prefix}mute <link/jid grup>*\n\n`
            + `Lihat daftar: *${m.prefix}listmute*`
        );
        return;
    }

    const existing = db.getGroup(group.jid);
    if (existing?.mute) {
        await m.reply(`⚠️ Bot sudah dimatikan di grup *${existing.name || group.name}*.`);
        return;
    }

    db.setGroup(group.jid, {
        mute: true,
        name: existing?.name || group.name
    });

    await m.reply(
        '🔇 *Bot dimatikan di grup ini*\n\n'
        + `Grup: *${existing?.name || group.name}*\n`
        + 'Bot tidak akan merespon atau mengirim pesan di grup tersebut.\n\n'
        + `Aktifkan lagi: *${m.prefix}unmute*`
    );
}

module.exports = {
    config: pluginConfig,
    handler
};

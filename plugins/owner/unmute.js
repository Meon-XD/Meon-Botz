/**
 * @file plugins/owner/unmute.js
 * @description Mengaktifkan kembali bot pada grup yang sebelumnya dimatikan
 */

const { getDatabase } = require('../../src/lib/database');
const { resolveForwardTarget, isGroupJid } = require('../../src/lib/channel');

/**
 * Konfigurasi plugin unmute
 * @type {import('../../src/lib/plugins').PluginConfig}
 */
const pluginConfig = {
    name: 'unmute',
    alias: ['unmutebot', 'nyalakanbot', 'groupon', 'ongroup'],
    category: 'owner',
    description: 'Mengaktifkan kembali bot pada grup yang dimatikan',
    usage: '.unmute (di grup) atau .unmute <link/jid grup>',
    example: '.unmute https://chat.whatsapp.com/xxxx',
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
 * Handler command unmute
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
            '🔊 *Unmute Grup*\n\n'
            + `Gunakan di dalam grup: *${m.prefix}unmute*\n`
            + `Atau targetkan grup lain: *${m.prefix}unmute <link/jid grup>*\n\n`
            + `Lihat daftar: *${m.prefix}listmute*`
        );
        return;
    }

    const existing = db.getGroup(group.jid);
    if (!existing?.mute) {
        await m.reply(`⚠️ Bot memang sedang aktif di grup *${existing?.name || group.name}*.`);
        return;
    }

    db.setGroup(group.jid, { mute: false });

    await m.reply(
        '🔊 *Bot diaktifkan kembali*\n\n'
        + `Grup: *${existing?.name || group.name}*\n`
        + 'Bot sekarang bisa merespon dan mengirim pesan lagi di grup tersebut.'
    );
}

module.exports = {
    config: pluginConfig,
    handler
};

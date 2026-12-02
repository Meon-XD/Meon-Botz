/**
 * @file plugins/tools/cekidch.js
 * @description Menampilkan JID channel dari input, reply, atau config
 */

const {
    resolveForwardTarget,
    extractForwardTargetFromMessage,
    getForwardTarget
} = require('../../src/lib/channel');

const pluginConfig = {
    name: 'cekidch',
    alias: ['idch', 'idchannel'],
    category: 'tools',
    description: 'Menampilkan JID channel dari link, JID, reply, atau config',
    usage: '.cekidch <link/jid>',
    example: '.cekidch https://whatsapp.com/channel/...',
    isOwner: false,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 3,
    limit: 0,
    isEnabled: true
};

/**
 * Handler command cekidch
 * @param {Object} m - Serialized message
 * @param {Object} context - Handler context
 * @returns {Promise<void>}
 */
async function handler(m, { sock, db, config }) {
    const input = m.text.trim();
    let target = null;
    let source = 'input';

    try {
        if (input) {
            target = await resolveForwardTarget(sock, input);
        } else {
            const extracted = extractForwardTargetFromMessage(m);
            if (extracted?.jid) {
                source = 'reply';
                target = await resolveForwardTarget(sock, extracted.jid);
                if (!target.name && extracted.name) target.name = extracted.name;
            } else {
                const fallback = getForwardTarget(db, config);
                if (fallback?.jid) {
                    source = fallback.source;
                    target = await resolveForwardTarget(sock, fallback.jid);
                    if (!target.name && fallback.name) target.name = fallback.name;
                }
            }
        }
    } catch (error) {
        const hint = /whatsapp\.com\/channel|wa\.me\/channel|chat\.whatsapp\.com/i.test(input)
            ? '\n\nPastikan link publik/valid. Alternatif: reply atau forward pesan dari channel, lalu ketik .cekidch tanpa link.'
            : '';
        await m.reply(`❌ ${error.message}${hint}`);
        return;
    }

    if (!target?.jid) {
        await m.reply(`❌ Channel tidak terdeteksi.\n\nGunakan *${m.prefix}cekidch <link/jid>* atau reply pesan channel.`);
        return;
    }

    const type = target.kind === 'newsletter' ? 'Channel' : target.kind === 'group' ? 'Grup' : 'Pengguna';
    const lines = [
        `🆔 *JID ${type}*`,
        '',
        `📛 Nama: ${target.name || '-'}`,
        `🔗 JID: \`${target.jid}\``,
        `📌 Sumber: ${source}`
    ];

    if (target.handle) {
        lines.push(`🌐 Username: ${target.handle}`);
    }

    await m.reply(lines.join('\n'));
}

module.exports = {
    config: pluginConfig,
    handler
};

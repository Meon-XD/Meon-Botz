/**
 * @file plugins/owner/setchforward.js
 * @description Mengatur tujuan pengiriman media ke channel/grup
 */

const {
    resolveForwardTarget,
    extractForwardTargetFromMessage
} = require('../../src/lib/channel');

const pluginConfig = {
    name: 'setchforward',
    alias: ['chfwd', 'setchfwd'],
    category: 'owner',
    description: 'Mengatur tujuan pengiriman media ke channel atau grup',
    usage: '.setchforward <link/jid> atau reply pesan channel',
    example: '.setchforward https://whatsapp.com/channel/...',
    isOwner: true,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 5,
    limit: 0,
    isEnabled: true
};

/**
 * Handler command setchforward
 * @param {Object} m - Serialized message
 * @param {Object} context - Handler context
 * @returns {Promise<void>}
 */
async function handler(m, { sock, db }) {
    const input = m.text.trim();

    try {
        let target = null;

        if (/^(here|sini)$/i.test(input)) {
            if (!m.isGroup) {
                await m.reply('❌ Opsi *here* hanya bisa digunakan di dalam grup.');
                return;
            }
            target = await resolveForwardTarget(sock, m.chat);
        } else if (input) {
            target = await resolveForwardTarget(sock, input);
        } else {
            const extracted = extractForwardTargetFromMessage(m);
            if (extracted?.jid) {
                target = await resolveForwardTarget(sock, extracted.jid);
                if (!target.name && extracted.name) target.name = extracted.name;
            }
        }

        if (!target?.jid) {
            await m.reply(
                `❌ Tujuan tidak valid.\n\n` +
                `*Cara pakai:*\n` +
                `• ${m.prefix}setchforward <link/jid>\n` +
                `• Reply pesan channel lalu ${m.prefix}setchforward\n` +
                `• ${m.prefix}setchforward here (di grup)`
            );
            return;
        }

        db.setting('chforward', target.jid);
        db.setting('chforwardName', target.name || '');

        const type = target.kind === 'newsletter' ? 'Channel' : target.kind === 'group' ? 'Grup' : 'Pengguna';
        await m.reply(
            `✅ *Tujuan pengiriman disimpan*\n\n` +
            `📛 Nama: ${target.name || '-'}\n` +
            `🔗 JID: \`${target.jid}\`\n` +
            `📌 Tipe: ${type}`
        );
    } catch (error) {
        console.error('[setchforward]', error.message);
        await m.reply(`❌ Gagal menyimpan tujuan: ${error.message}`);
    }
}

module.exports = {
    config: pluginConfig,
    handler
};

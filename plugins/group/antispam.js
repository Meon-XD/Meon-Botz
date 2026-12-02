/**
 * @file plugins/group/antispam.js
 * @description Pengaturan anti link, virus, virtext, dan hukuman pengirim
 */

const { getDatabase } = require('../../src/lib/database');
const { normalizeAction, actionLabel, ACTIONS } = require('../../src/lib/antispam');

const pluginConfig = {
    name: 'antispam',
    alias: ['antilink', 'antilinkgc', 'antivirus', 'antivirtext', 'antispamgc'],
    category: 'group',
    description: 'Atur anti link, virus, virtext, dan hukumannya',
    usage: '.antispam <on|off|status>',
    example: '.antispam action deletekick',
    isGroup: true,
    isAdmin: true,
    cooldown: 3,
    limit: 0,
    isEnabled: true
};

const ON_VALUES = new Set(['on', 'true', '1', 'aktif', 'enable', 'enabled']);
const OFF_VALUES = new Set(['off', 'false', '0', 'nonaktif', 'disable', 'disabled']);
const FIELD_BY_COMMAND = {
    antilink: 'antilink',
    antilinkgc: 'antilink',
    antivirus: 'antivirus',
    antivirtext: 'antivirtext'
};
const FIELD_LABEL = {
    antilink: '🔗 Anti Link',
    antivirus: '🦠 Anti Virus',
    antivirtext: '🌀 Anti Virtext'
};

/**
 * Ubah argumen on/off menjadi boolean
 * @param {string} value - Argumen
 * @returns {boolean|null} Nilai boolean atau null
 */
function parseToggle(value) {
    const key = String(value || '').toLowerCase();
    if (ON_VALUES.has(key)) return true;
    if (OFF_VALUES.has(key)) return false;
    return null;
}

/**
 * Teks status anti-spam
 * @param {Object} group - Data grup
 * @param {string} prefix - Prefix command
 * @returns {string} Teks status
 */
function statusText(group, prefix) {
    const mark = (value) => value ? '✅ ON' : '❌ OFF';
    return [
        '🛡️ *ANTI-SPAM GRUP*',
        '',
        '╭─「 📊 *STATUS* 」',
        `│ 🔗 Anti Link    : ${mark(group.antilink)}`,
        `│ 🦠 Anti Virus   : ${mark(group.antivirus)}`,
        `│ 🌀 Anti Virtext : ${mark(group.antivirtext)}`,
        `│ ⚖️ Hukuman      : ${actionLabel(group.antispamAction)}`,
        `│ 📩 Pesan pribadi: ${mark(group.antispamDm)}`,
        '╰────────────',
        '',
        '╭─「 ⚙️ *PENGATURAN* 」',
        `│ • ${prefix}antispam on/off`,
        `│ • ${prefix}antispam link on/off`,
        `│ • ${prefix}antispam virus on/off`,
        `│ • ${prefix}antispam virtext on/off`,
        `│ • ${prefix}antispam action delete|deletekick|kick`,
        `│ • ${prefix}antispam dm on/off`,
        '╰────────────'
    ].join('\n');
}

/**
 * Simpan nilai toggle
 * @param {Object} db - Database
 * @param {string} chat - JID grup
 * @param {string} field - Field yang diubah
 * @param {boolean} value - Nilai baru
 * @returns {Object|null} Data grup terbaru
 */
function setToggle(db, chat, field, value) {
    return db.updateGroup(chat, { [field]: value });
}

async function handler(m, { config }) {
    const db = getDatabase();
    const prefix = config.command?.prefix || '.';
    const group = db.getGroup(m.chat) || db.createGroup(m.chat);

    if (!m.isAdmin && !m.isOwner) {
        await m.reply('🛡️ Command ini khusus admin grup.');
        return;
    }

    const command = String(m.command || '').toLowerCase();
    const args = (m.args || []).map((arg) => String(arg).toLowerCase());
    const directField = FIELD_BY_COMMAND[command] || null;

    if (directField) {
        const toggle = parseToggle(args[0]);
        if (toggle === null) {
            await m.reply(statusText(group, prefix));
            return;
        }
        const updated = setToggle(db, m.chat, directField, toggle);
        await m.reply(`${toggle ? '✅' : '❌'} *${FIELD_LABEL[directField]}* ${toggle ? 'diaktifkan' : 'dinonaktifkan'}.\n\n${statusText(updated, prefix)}`);
        return;
    }

    const sub = args[0] || 'status';

    if (sub === 'status' || sub === 'help') {
        await m.reply(statusText(group, prefix));
        return;
    }

    if (sub === 'on' || sub === 'off') {
        const value = sub === 'on';
        const updated = db.updateGroup(m.chat, {
            antilink: value,
            antivirus: value,
            antivirtext: value
        });
        await m.reply(`🛡️ Semua proteksi *${value ? 'diaktifkan' : 'dinonaktifkan'}*.\n\n${statusText(updated, prefix)}`);
        return;
    }

    if (['link', 'virus', 'virtext', 'all'].includes(sub)) {
        const toggle = parseToggle(args[1]);
        if (toggle === null) {
            await m.reply(`⚙️ Gunakan: *${prefix}antispam ${sub} on|off*\n\n${statusText(group, prefix)}`);
            return;
        }

        const changes = sub === 'all'
            ? { antilink: toggle, antivirus: toggle, antivirtext: toggle }
            : { [sub === 'link' ? 'antilink' : sub === 'virus' ? 'antivirus' : 'antivirtext']: toggle };
        const updated = db.updateGroup(m.chat, changes);
        await m.reply(`✅ Pengaturan anti-spam diperbarui.\n\n${statusText(updated, prefix)}`);
        return;
    }

    if (sub === 'action' || sub === 'hukuman') {
        const raw = String(m.args[1] || '').toLowerCase();
        const action = normalizeAction(raw);
        const accepted = ['delete', 'hapus', 'deletekick', 'delete-kick', 'hapus-kick', 'hapuskick', 'kick'];
        if (!accepted.includes(raw) || !ACTIONS.has(action)) {
            await m.reply(`⚖️ Pilih hukuman:\n• *${prefix}antispam action delete* — hapus pesan\n• *${prefix}antispam action deletekick* — hapus + kick\n• *${prefix}antispam action kick* — kick saja`);
            return;
        }
        const updated = db.updateGroup(m.chat, { antispamAction: action });
        await m.reply(`⚖️ Hukuman diubah ke *${actionLabel(updated.antispamAction)}*.\n\n${statusText(updated, prefix)}`);
        return;
    }

    if (sub === 'dm' || sub === 'pm') {
        const toggle = parseToggle(args[1]);
        if (toggle === null) {
            await m.reply(`📩 Gunakan: *${prefix}antispam dm on|off*`);
            return;
        }
        const updated = db.updateGroup(m.chat, { antispamDm: toggle });
        await m.reply(`${toggle ? '✅' : '❌'} Pesan pribadi ke pengirim *${toggle ? 'diaktifkan' : 'dinonaktifkan'}*.\n\n${statusText(updated, prefix)}`);
        return;
    }

    await m.reply(`❓ Subcommand tidak dikenal.\n\n${statusText(group, prefix)}`);
}

module.exports = {
    config: pluginConfig,
    handler
};

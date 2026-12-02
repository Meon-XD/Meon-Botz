/**
 * @file plugins/group/_joinConfig.js
 * @description Helper konfigurasi auto-join grup (.setjoin / .join)
 */

const NAME_PATTERN = /^[a-z0-9][a-z0-9_-]{0,31}$/i;

/**
 * Cek apakah user boleh mengatur auto-join di grup ini
 * @param {Object} m - Serialized message
 * @returns {boolean} True jika boleh
 */
function canManageJoin(m) {
    return Boolean(m.isOwner || m.isPremium || m.isAdmin);
}

/**
 * Validasi nama konfigurasi
 * @param {string} name - Nama konfigurasi
 * @returns {string|null} Nama valid atau null
 */
function normalizeJoinName(name) {
    const value = String(name || '').trim().toLowerCase();
    if (!NAME_PATTERN.test(value)) return null;
    return value;
}

/**
 * Simpan konfigurasi auto-join dari grup saat ini
 * @param {Object} m - Serialized message
 * @param {Object} sock - Socket connection
 * @param {Object} db - Database
 * @param {string} name - Nama konfigurasi
 * @returns {Promise<{ok: boolean, message: string, data?: Object}>} Hasil
 */
async function saveJoinConfig(m, sock, db, name) {
    if (!m.isGroup) {
        return { ok: false, message: '👥 Command ini hanya bisa dipakai di dalam grup.' };
    }
    if (!canManageJoin(m)) {
        return { ok: false, message: '🛡️ Hanya admin grup, owner, atau premium yang bisa mengatur auto-join.' };
    }

    const key = normalizeJoinName(name);
    if (!key) {
        return { ok: false, message: '❌ Nama tidak valid. Gunakan huruf/angka/underscore, maksimal 32 karakter.\nContoh: .setjoin coc' };
    }

    let inviteCode = '';
    try {
        inviteCode = await sock.groupInviteCode(m.chat);
    } catch {
        inviteCode = '';
    }

    const data = db.setJoinGroup(key, {
        groupJid: m.chat,
        groupName: m.groupName || m.groupMetadata?.subject || 'Grup',
        inviteCode,
        createdBy: m.sender
    });

    return {
        ok: true,
        data,
        message: `✅ Auto-join *${key}* disimpan.\n\n🏠 Grup: ${data.groupName}\n🆔 JID: ${data.groupJid}\n\nSekarang user bisa mengetik *.join ${key}* untuk masuk ke grup ini.`
    };
}

/**
 * Daftar auto-join yang valid, terurut berdasarkan nama
 * @param {Object} db - Database
 * @returns {Array<Object>} Entri auto-join
 */
function getJoinEntries(db) {
    return Object.values(db.getJoinGroups())
        .filter((entry) => entry && entry.name && entry.groupJid)
        .sort((a, b) => String(a.name).localeCompare(String(b.name)));
}

/**
 * Cari auto-join berdasarkan nama atau nomor urut
 * @param {Object} db - Database
 * @param {string} input - Nama atau nomor (1-based)
 * @returns {{entry: Object, index: number, total: number}|null} Hasil pencarian
 */
function resolveJoinSelection(db, input) {
    const raw = String(input ?? '').trim();
    if (!raw) return null;

    const entries = getJoinEntries(db);
    if (/^\d+$/.test(raw)) {
        const index = Number(raw) - 1;
        const entry = entries[index];
        return entry ? { entry, index, total: entries.length } : null;
    }

    const key = normalizeJoinName(raw);
    const index = entries.findIndex((entry) => entry.name === key);
    return index >= 0 ? { entry: entries[index], index, total: entries.length } : null;
}

/**
 * Format daftar konfigurasi auto-join
 * @param {Object} db - Database
 * @param {string} [prefix='.'] - Prefix command
 * @returns {string} Teks daftar
 */
function formatJoinList(db, prefix = '.') {
    const entries = getJoinEntries(db);

    if (!entries.length) {
        return [
            '╭─「 🔗 *AUTO JOIN GRUP* 」',
            '│',
            '│  📭 Belum ada grup yang terdaftar.',
            '│',
            '│  ✦ Tambahkan dari dalam grup:',
            `│    ╰➜ ${prefix}setjoin <nama>`,
            '╰────────────'
        ].join('\n');
    }

    const lines = [
        '╭─「 🔗 *AUTO JOIN GRUP* 」',
        '│',
        `│  ✦ *${entries.length}* grup bisa langsung digabung`,
        '│'
    ];

    entries.forEach((entry, index) => {
        const number = String(index + 1).padStart(2, '0');
        lines.push(`│  ${number} ✦ *${entry.groupName || entry.name}*`);
        lines.push(`│      ┗➤ ${prefix}join ${index + 1}`);
        if (index < entries.length - 1) lines.push('│');
    });

    lines.push('╰────────────');
    lines.push(`📌 Ketik *${prefix}join <nomor>* — contoh *${prefix}join 1*`);
    return lines.join('\n');
}

/**
 * Coba masukkan user ke grup target
 * @param {Object} sock - Socket connection
 * @param {Object} db - Database
 * @param {Object} config - Konfigurasi auto-join
 * @param {string} userJid - JID user
 * @returns {Promise<{ok: boolean, already: boolean, invite: string, reason: string}>} Hasil
 */
async function addUserToJoinGroup(sock, db, config, userJid) {
    let lastError = '';
    let invite = config.inviteCode ? `https://chat.whatsapp.com/${config.inviteCode}` : '';

    try {
        const results = await sock.groupParticipantsUpdate(config.groupJid, [userJid], 'add');
        const result = Array.isArray(results) ? results[0] : results;
        const status = String(result?.status || result?.content?.status || '200');

        if (status === '200') {
            return { ok: true, already: false, invite: '', reason: '' };
        }
        if (status === '409') {
            return { ok: true, already: true, invite: '', reason: 'sudah menjadi anggota' };
        }

        lastError = result?.content?.error || result?.error || `status ${status}`;
    } catch (error) {
        lastError = error.message;
    }

    if (!invite) {
        try {
            const code = await sock.groupInviteCode(config.groupJid);
            if (code) {
                invite = `https://chat.whatsapp.com/${code}`;
                db.setJoinGroup(config.name, { inviteCode: code });
            }
        } catch {
            // biarkan invite kosong
        }
    }

    return { ok: false, already: false, invite, reason: lastError };
}

module.exports = {
    NAME_PATTERN,
    canManageJoin,
    normalizeJoinName,
    saveJoinConfig,
    getJoinEntries,
    resolveJoinSelection,
    formatJoinList,
    addUserToJoinGroup
};

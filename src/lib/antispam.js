/**
 * @file src/lib/antispam.js
 * @description Deteksi dan penindakan anti-spam grup (link, virus, virtext)
 */

const { normalizeNumber, participantNumbers } = require('./serialize');

const DEFAULT_ACTION = 'delete';
const ACTIONS = new Set(['delete', 'deletekick', 'kick']);
const ACTION_ALIASES = {
    hapus: 'delete',
    delete: 'delete',
    hapuskick: 'deletekick',
    'hapus-kick': 'deletekick',
    deletekick: 'deletekick',
    'delete-kick': 'deletekick',
    kick: 'kick'
};

const INVISIBLE_RE = /[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g;
const COMBINING_RE = /[\u0300-\u036F\u1AB0-\u1AFF\u1DC0-\u1DFF\u20D0-\u20FF\uFE20-\uFE2F]/g;
const REPEATED_CHAR_RE = /(\S)\1{39,}/;
const REPEATED_CHUNK_RE = /(.{2,10})\1{24,}/;

const LINK_RES = [
    /(?:https?:\/\/|www\.)[^\s]+/i,
    /\b(?:chat\.whatsapp\.com|wa\.me|api\.whatsapp\.com|whatsapp\.com\/channel)\/[^\s]*/i,
    /\b(?:vt\.tiktok\.com|vm\.tiktok\.com|tiktok\.com)\/[^\s]*/i,
    /\b[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)+\.(?:com|net|org|id|me|ly|link|site|xyz|co|io|tv|app|info|biz|online|store|shop|club|pro|cc|to|gg|so|be|dev|tech|live|news|fun|space|website|top|vip)\b(?:\/\S*)?/i
];

const VIRUS_TEXT_PATTERNS = [
    /\b(?:sebarkan|forward|teruskan|kirim(?:kan)?)\s+(?:ke|kepada)\s+\d+\s+(?:orang|grup|grup lain|kontak)/i,
    /\b(?:jangan\s+)?(?:buka|klik)\s+(?:link|file|apk)\s+(?:ini|berikut)/i,
    /\b(?:akun|hp|whatsapp)\s+(?:anda|kamu)\s+(?:akan\s+)?(?:dibajak|dihack|diretas|hilang)/i,
    /\b(?:virus|malware|trojan)\b.{0,40}\b(?:apk|link|file|pesan)\b/i,
    /\b(?:hati-hati|awas)\b.{0,50}\b(?:virus|penipuan|hack|bajak)\b/i,
    /\b(?:wajib|harus)\s+(?:di)?(?:share|sebarkan|forward)\b/i,
    /\bpesan\s+berantai\b/i
];

const VIRUS_EXT_RE = /\.(?:apk|exe|scr|bat|cmd|msi|vbs|jar|ps1)$/i;

/**
 * Normalisasi nilai aksi hukuman
 * @param {string} value - Nilai dari database
 * @returns {'delete'|'deletekick'|'kick'} Aksi valid
 */
function normalizeAction(value) {
    const key = String(value || '').toLowerCase();
    return ACTION_ALIASES[key] || DEFAULT_ACTION;
}

/**
 * Label aksi untuk ditampilkan
 * @param {string} value - Nilai aksi
 * @returns {string} Label
 */
function actionLabel(value) {
    const action = normalizeAction(value);
    if (action === 'deletekick') return 'Hapus + Kick';
    if (action === 'kick') return 'Kick';
    return 'Hapus pesan';
}

/**
 * Cek apakah teks terindikasi virtext
 * @param {string} text - Isi pesan
 * @returns {boolean} True jika virtext
 */
function isVirtext(text) {
    if (!text) return false;

    const invisible = (text.match(INVISIBLE_RE) || []).length;
    const combining = (text.match(COMBINING_RE) || []).length;
    const lines = text.split('\n').length;

    return text.length > 6000
        || invisible >= 12
        || (combining >= 25 && combining / text.length >= 0.25)
        || lines > 80
        || REPEATED_CHAR_RE.test(text)
        || REPEATED_CHUNK_RE.test(text);
}

/**
 * Cek apakah pesan terindikasi virus
 * @param {Object} m - Serialized message
 * @param {string} text - Isi pesan
 * @returns {boolean} True jika virus
 */
function isVirus(m, text) {
    const content = m.message?.[m.type] || m.message?.documentMessage || {};
    const fileName = String(content.fileName || content.filename || '');
    const mimetype = String(content.mimetype || '');

    if (VIRUS_EXT_RE.test(fileName) || mimetype === 'application/vnd.android.package-archive') {
        return true;
    }

    return VIRUS_TEXT_PATTERNS.some((pattern) => pattern.test(text));
}

/**
 * Cek apakah pesan mengandung link
 * @param {string} text - Isi pesan
 * @returns {boolean} True jika mengandung link
 */
function hasLink(text) {
    if (!text) return false;
    return LINK_RES.some((pattern) => pattern.test(text));
}

/**
 * Deteksi pelanggaran anti-spam pada pesan
 * @param {Object} m - Serialized message
 * @param {Object} group - Data grup
 * @returns {'link'|'virus'|'virtext'|null} Jenis pelanggaran
 */
function detectAntiSpam(m, group) {
    if (!group || !m) return null;

    const text = String(m.body || '');
    if (group.antivirus && isVirus(m, text)) return 'virus';
    if (group.antilink && hasLink(text)) return 'link';
    if (group.antivirtext && isVirtext(text)) return 'virtext';
    return null;
}

/**
 * Label jenis pelanggaran
 * @param {string} type - Jenis pelanggaran
 * @returns {string} Label
 */
function violationLabel(type) {
    if (type === 'virus') return 'virus';
    if (type === 'virtext') return 'virtext';
    return 'link';
}

/**
 * Cari JID participant yang cocok dengan pengirim
 * @param {Object} m - Serialized message
 * @returns {string} JID participant
 */
function resolveMemberJid(m) {
    const number = normalizeNumber(m.sender);
    const participant = (m.groupMembers || []).find((item) => participantNumbers(item).has(number));
    return participant?.id || m.sender;
}

/**
 * Ambil JID untuk pesan pribadi
 * @param {Object} sock - Socket connection
 * @param {Object} m - Serialized message
 * @returns {Promise<string>} JID tujuan
 */
async function resolveDmJid(sock, m) {
    const jid = m.sender;
    if (!String(jid).endsWith('@lid')) return jid;
    try {
        const pn = await sock.signalRepository?.lidMapping?.getPNForLID?.(jid);
        if (pn) return pn;
    } catch {
        // mapping tidak tersedia
    }
    return jid;
}

/**
 * Jalankan hukuman anti-spam
 * @param {Object} m - Serialized message
 * @param {Object} sock - Socket connection
 * @param {Object} group - Data grup
 * @param {'link'|'virus'|'virtext'} type - Jenis pelanggaran
 * @returns {Promise<void>}
 */
async function punish(m, sock, group, type) {
    const action = normalizeAction(group.antispamAction);
    const label = violationLabel(type);
    const deleted = action !== 'kick';
    const kicked = action === 'deletekick' || action === 'kick';

    if (deleted) {
        try {
            await sock.sendMessage(m.chat, { delete: m.key });
        } catch {
            // bot mungkin bukan admin
        }
    }

    if (group.antispamDm) {
        try {
            const dmJid = await resolveDmJid(sock, m);
            let dmText = `⚠️ *Anti-Spam*\n\nPesanmu di *${m.groupName || 'grup'}* ${deleted ? 'dihapus' : 'dilanggar'} karena terdeteksi *${label}*.`;
            if (kicked) dmText += '\n\nKamu juga dikeluarkan dari grup.';
            await sock.sendMessage(dmJid, { text: dmText });
        } catch {
            // privasi penerima bisa menolak pesan
        }
    }

    let notice = deleted
        ? `🚫 Pesan *${label}* dari @${m.senderNumber} dihapus.`
        : `🚫 Pesan *${label}* dari @${m.senderNumber} terdeteksi.`;
    if (kicked) notice += ' Pengirim dikeluarkan dari grup.';
    if (!m.isBotAdmin) notice += '\n⚠️ Bot bukan admin, tindakan mungkin gagal.';

    try {
        await m.reply(notice, { mentions: [m.sender] });
    } catch {
        // abaikan kegagalan kirim
    }

    if (kicked) {
        try {
            const target = resolveMemberJid(m);
            await sock.groupParticipantsUpdate(m.chat, [target], 'remove');
        } catch {
            // bot mungkin bukan admin
        }
    }
}

/**
 * Deteksi dan tindak pelanggaran anti-spam
 * @param {Object} m - Serialized message
 * @param {Object} sock - Socket connection
 * @param {Object} db - Database
 * @returns {Promise<boolean>} True jika pesan ditindak
 */
async function handleAntiSpam(m, sock, db) {
    if (!m?.isGroup || m.fromMe || m.isAdmin || m.isOwner) return false;

    const group = db.getGroup(m.chat);
    if (!group) return false;

    const type = detectAntiSpam(m, group);
    if (!type) return false;

    await punish(m, sock, group, type);
    return true;
}

module.exports = {
    DEFAULT_ACTION,
    ACTIONS,
    normalizeAction,
    actionLabel,
    isVirtext,
    isVirus,
    hasLink,
    detectAntiSpam,
    handleAntiSpam
};

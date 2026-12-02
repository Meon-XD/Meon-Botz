/**
 * @file src/lib/channelSend.js
 * @description Pengiriman audio/video ke channel atau grup tujuan
 */

const { getForwardTarget, isNewsletterJid } = require('./channel');

let convertModule;
const loadConvert = async () => (convertModule ||= await import('./convert.mjs'));

/**
 * Ambil konten media dari pesan atau quoted message
 * @param {Object} target - Pesan target
 * @returns {Object|null}
 */
function getMediaContent(target) {
    if (!target?.message || !target?.type) return null;
    return target.message[target.type] || null;
}

/**
 * Cek apakah audio sudah berformat opus
 * @param {Object} target - Pesan target
 * @returns {boolean}
 */
function isOpusAudio(target) {
    const content = getMediaContent(target);
    return /opus/i.test(content?.mimetype || '');
}

/**
 * Buat contextInfo agar media tampil sebagai forward dari channel
 * @param {Object} dest - Tujuan forward
 * @param {Object} options - Opsi context
 * @param {string} [options.title] - Judul/nama channel yang ditampilkan
 * @param {Object} [options.config] - Config bot
 * @returns {Object}
 */
function buildForwardContext(dest, { title = '', config } = {}) {
    const contextInfo = {
        forwardingScore: 9999,
        isForwarded: true
    };

    const newsletterName = String(title || '').trim()
        || dest?.name
        || config?.saluran?.name
        || 'Saluran';
    const configuredJid = config?.saluran?.id;
    const newsletterJid = isNewsletterJid(configuredJid)
        ? configuredJid
        : isNewsletterJid(dest?.jid)
            ? dest.jid
            : null;

    if (isNewsletterJid(newsletterJid)) {
        contextInfo.forwardedNewsletterMessageInfo = {
            newsletterJid,
            newsletterName,
            serverMessageId: 127
        };
    }

    return contextInfo;
}

/**
 * Pilih media dari pesan saat ini atau pesan yang di-reply
 * @param {Object} m - Serialized message
 * @returns {Object|null}
 */
function pickMedia(m) {
    if (m.isAudio || m.isVideo) return m;
    if (m.quoted && (m.quoted.isAudio || m.quoted.isVideo)) return m.quoted;
    return null;
}

/**
 * Kirim audio/video ke tujuan forward
 * @param {Object} sock - Socket Baileys
 * @param {Object} m - Serialized message
 * @param {Object} options - Opsi pengiriman
 * @param {Object} options.db - Database instance
 * @param {Object} options.config - Config bot
 * @param {'auto'|'vn'|'video'} options.mode - Mode pengiriman
 * @param {string} [options.title] - Judul/caption video
 * @returns {Promise<{ok: boolean, reason?: string, dest?: Object, kind?: string}>}
 */
async function sendMediaToTarget(sock, m, { db, config, mode = 'auto', title = '' }) {
    const target = pickMedia(m);
    if (!target) return { ok: false, reason: 'no-media' };

    const mediaType = target.isAudio ? 'audio' : target.isVideo ? 'video' : null;
    if (!mediaType) return { ok: false, reason: 'no-media' };
    if (mode === 'video' && mediaType !== 'video') return { ok: false, reason: 'not-video' };

    const dest = getForwardTarget(db, config);
    if (!dest?.jid) return { ok: false, reason: 'no-target' };

    const buffer = await target.download();

    if (mode === 'vn' || (mode === 'auto' && mediaType === 'audio')) {
        let audio = buffer;
        if (!isOpusAudio(target)) {
            const { toVoiceNote } = await loadConvert();
            audio = await toVoiceNote(buffer);
        }

        await sock.sendMessage(dest.jid, {
            audio,
            mimetype: 'audio/ogg; codecs=opus',
            ptt: true,
            contextInfo: buildForwardContext(dest, { title, config })
        });

        return { ok: true, dest, kind: 'vn' };
    }

    if (mediaType === 'video') {
        await sock.sendMessage(dest.jid, {
            video: buffer,
            caption: title || '🎬 Video',
            contextInfo: buildForwardContext(dest, { title, config })
        });

        return { ok: true, dest, kind: 'video' };
    }

    return { ok: false, reason: 'unsupported' };
}

/**
 * Format nama tujuan untuk balasan
 * @param {Object} dest - Tujuan forward
 * @returns {string}
 */
function formatTarget(dest) {
    if (!dest?.jid) return '-';
    return dest.name ? `${dest.name} (${dest.jid})` : dest.jid;
}

module.exports = {
    pickMedia,
    sendMediaToTarget,
    formatTarget
};

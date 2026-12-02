const { normalizeNumber, participantNumbers } = require('../../src/lib/serialize');

const LABELS = {
    add: 'ditambahkan ke grup',
    remove: 'dikeluarkan dari grup',
    promote: 'dijadikan admin',
    demote: 'diturunkan dari admin'
};

/**
 * Ambil JID target dari mention, quote, atau teks command
 * @param {Object} m - Serialized message
 * @returns {string[]} Daftar JID unik
 */
function resolveTargetJids(m) {
    const raw = [];

    const mentions = Array.isArray(m.mentionedJidRaw) && m.mentionedJidRaw.length
        ? m.mentionedJidRaw
        : (m.mentionedJid || []);
    raw.push(...mentions);
    if (m.quoted?.senderAlt) raw.push(m.quoted.senderAlt);
    if (m.quoted?.sender) raw.push(m.quoted.sender);

    const text = String(m.text || '');
    for (const match of text.matchAll(/\d{8,16}/g)) {
        raw.push(`${match[0]}@s.whatsapp.net`);
    }

    return [...new Set(raw.filter(Boolean))];
}

/**
 * Ambil nomor target dari mention, quote, atau teks command
 * @param {Object} m - Serialized message
 * @returns {string[]} Daftar nomor unik
 */
function resolveTargetNumbers(m) {
    return [...new Set(resolveTargetJids(m).map(normalizeNumber).filter(Boolean))];
}

/**
 * Ubah JID LID menjadi JID nomor telepon bila mapping tersedia
 * @param {Object} sock - Socket connection
 * @param {string} jid - JID target
 * @returns {Promise<string>} JID hasil mapping
 */
async function mapLidToPn(sock, jid) {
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
 * Cari participant grup berdasarkan nomor (mendukung LID/PN)
 * @param {Object[]} participants - Daftar participant
 * @param {string} number - Nomor target
 * @returns {Object|null} Participant
 */
function findParticipant(participants, number) {
    return (participants || []).find((participant) => participantNumbers(participant).has(number)) || null;
}

/**
 * Aksi terhadap anggota grup: add, remove, promote, demote
 * @param {Object} m - Serialized message
 * @param {Object} sock - Socket connection
 * @param {'add'|'remove'|'promote'|'demote'} action - Aksi
 * @returns {Promise<void>}
 */
async function memberAction(m, sock, action) {
    if (!m.isAdmin && !m.isOwner) {
        await m.reply('🛡️ Command ini khusus admin grup.');
        return;
    }
    if (!m.isBotAdmin) {
        await m.reply('🤖 Jadikan bot admin grup terlebih dahulu.');
        return;
    }

    const jids = resolveTargetJids(m);
    if (!jids.length) {
        await m.reply('❓ Tag/reply target atau tulis nomornya.\nContoh: *.kick 628xxx*');
        return;
    }

    const botNumber = normalizeNumber(m.botJid || sock.user?.id);
    const targets = [];
    const skipped = [];

    for (const jid of jids) {
        const number = normalizeNumber(jid);
        if (!number) continue;
        if (number === botNumber) {
            skipped.push(number);
            continue;
        }

        if (action === 'add') {
            targets.push(await mapLidToPn(sock, jid));
            continue;
        }

        const participant = findParticipant(m.groupMembers, number);
        if (!participant) {
            skipped.push(number);
            continue;
        }
        if (participant.admin && !m.isOwner) {
            skipped.push(number);
            continue;
        }

        targets.push(participant.id);
    }

    const uniqueTargets = [...new Set(targets)];
    if (!uniqueTargets.length) {
        await m.reply('❌ Tidak ada target yang bisa diproses.');
        return;
    }

    const success = [];
    for (const target of uniqueTargets) {
        try {
            const result = await sock.groupParticipantsUpdate(m.chat, [target], action);
            const failed = Array.isArray(result) && result.some((item) => item?.status && item.status !== '200');
            if (failed) {
                skipped.push(normalizeNumber(target));
                continue;
            }
            success.push(target);
        } catch (error) {
            console.error(`[${action}]`, error.message);
            skipped.push(normalizeNumber(target));
        }
    }

    if (!success.length) {
        await m.react('❌');
        return;
    }

    const mentions = success;
    const list = success.map((id) => `@${normalizeNumber(id)}`).join(', ');
    let text = `✅ ${list} berhasil ${LABELS[action]}.`;
    if (skipped.length) {
        text += `\n⚠️ Dilewati: ${skipped.map((n) => `@${n}`).join(', ')}`;
        mentions.push(...skipped.map((n) => `${n}@s.whatsapp.net`));
    }

    await m.reply(text, { mentions });
}

module.exports = {
    memberAction,
    resolveTargetJids,
    resolveTargetNumbers,
    findParticipant,
    mapLidToPn
};

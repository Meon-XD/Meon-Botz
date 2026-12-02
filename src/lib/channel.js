/**
 * @file src/lib/channel.js
 * @description Helper untuk mendeteksi dan mengatur tujuan pengiriman ke channel/grup
 */

/**
 * Cek apakah JID adalah channel WhatsApp
 * @param {string} jid - JID yang dicek
 * @returns {boolean}
 */
function isNewsletterJid(jid) {
    return typeof jid === 'string' && jid.endsWith('@newsletter');
}

/**
 * Cek apakah JID adalah grup
 * @param {string} jid - JID yang dicek
 * @returns {boolean}
 */
function isGroupJid(jid) {
    return typeof jid === 'string' && jid.endsWith('@g.us');
}

/**
 * Parse input berupa link, JID, nomor, atau kode invite
 * @param {string} input - Input dari pengguna
 * @returns {{kind: string, jid?: string, key?: string}|null}
 */
function parseTargetInput(input) {
    const raw = String(input || '').trim();
    if (!raw) return null;

    const channelLink = raw.match(/(?:wa\.me|whatsapp\.com)\/channel\/([A-Za-z0-9_-]+)/i);
    if (channelLink) {
        return { kind: 'channel-invite', key: channelLink[1] };
    }

    const groupLink = raw.match(/chat\.whatsapp\.com\/([A-Za-z0-9_-]+)/i);
    if (groupLink) {
        return { kind: 'group-invite', key: groupLink[1] };
    }

    if (isNewsletterJid(raw)) {
        return { kind: 'newsletter', jid: raw };
    }

    if (isGroupJid(raw)) {
        return { kind: 'group', jid: raw };
    }

    if (raw.endsWith('@s.whatsapp.net')) {
        return { kind: 'user', jid: raw };
    }

    if (/^\d{15,}$/.test(raw) && raw.startsWith('120')) {
        return { kind: 'newsletter', jid: `${raw}@newsletter` };
    }

    if (/^\d{6,}$/.test(raw)) {
        return { kind: 'user', jid: `${raw}@s.whatsapp.net` };
    }

    return { kind: 'invite', key: raw };
}

/**
 * Ambil nama channel dari hasil newsletterMetadata
 * @param {Object} meta - Hasil newsletterMetadata
 * @returns {{name: string|null, handle: string|null, invite: string|null}}
 */
function readNewsletterMeta(meta) {
    const thread = meta?.thread_metadata || {};
    return {
        name: thread.name?.text || (typeof thread.name === 'string' ? thread.name : null) || meta?.name || meta?.subject || null,
        handle: thread.handle || meta?.handle || null,
        invite: thread.invite || meta?.invite || null
    };
}

/**
 * Resolve kode invite channel
 * @param {Object} sock - Socket Baileys
 * @param {string} key - Kode invite
 * @returns {Promise<{jid: string, name: string|null, kind: string, handle: string|null, invite: string|null}>}
 */
async function resolveChannelInvite(sock, key) {
    if (typeof sock.newsletterMetadata !== 'function') {
        throw new Error('Fitur channel tidak tersedia pada koneksi ini.');
    }

    const meta = await sock.newsletterMetadata('invite', key);
    if (!meta?.id) throw new Error('Kode invite channel tidak valid.');

    return {
        jid: meta.id,
        kind: 'newsletter',
        ...readNewsletterMeta(meta)
    };
}

/**
 * Resolve kode invite grup
 * @param {Object} sock - Socket Baileys
 * @param {string} key - Kode invite
 * @returns {Promise<{jid: string, name: string|null, kind: string, handle: null, invite: null}>}
 */
async function resolveGroupInvite(sock, key) {
    if (typeof sock.groupGetInviteInfo !== 'function') {
        throw new Error('Fitur grup tidak tersedia pada koneksi ini.');
    }

    const info = await sock.groupGetInviteInfo(key);
    if (!info?.id) throw new Error('Kode invite grup tidak valid.');

    return {
        jid: info.id,
        name: info.subject || null,
        kind: 'group',
        handle: null,
        invite: null
    };
}

/**
 * Resolve input menjadi JID tujuan yang valid
 * @param {Object} sock - Socket Baileys
 * @param {string} input - Link, JID, nomor, atau kode invite
 * @returns {Promise<{jid: string, name: string|null, kind: string, handle?: string|null, invite?: string|null}>}
 */
async function resolveForwardTarget(sock, input) {
    const parsed = parseTargetInput(input);
    if (!parsed) throw new Error('Tujuan tidak valid.');

    if (parsed.jid) {
        const target = {
            jid: parsed.jid,
            name: null,
            kind: parsed.kind,
            handle: null,
            invite: null
        };

        try {
            if (parsed.kind === 'newsletter' && typeof sock.newsletterMetadata === 'function') {
                const meta = await sock.newsletterMetadata('jid', parsed.jid);
                Object.assign(target, readNewsletterMeta(meta));
            } else if (parsed.kind === 'group' && typeof sock.groupMetadata === 'function') {
                const meta = await sock.groupMetadata(parsed.jid);
                target.name = meta?.subject || null;
            }
        } catch {
            // JID tetap dipakai walau metadata gagal diambil
        }

        return target;
    }

    if (parsed.kind === 'channel-invite') {
        return resolveChannelInvite(sock, parsed.key);
    }

    if (parsed.kind === 'group-invite') {
        return resolveGroupInvite(sock, parsed.key);
    }

    try {
        return await resolveChannelInvite(sock, parsed.key);
    } catch {
        // Bukan kode invite channel, coba sebagai invite grup
    }

    try {
        return await resolveGroupInvite(sock, parsed.key);
    } catch {
        // Biarkan gagal di bawah
    }

    throw new Error('Channel/grup tidak ditemukan. Pastikan link atau JID benar.');
}

/**
 * Ambil semua contextInfo yang relevan dari pesan
 * @param {Object} m - Serialized message
 * @returns {Object[]}
 */
function collectContextInfos(m) {
    const infos = [];
    const push = (info) => {
        if (info && typeof info === 'object' && !infos.includes(info)) infos.push(info);
    };

    if (m?.message && m?.type) push(m.message[m.type]?.contextInfo);
    if (m?.message?.contextInfo) push(m.message.contextInfo);

    const quoted = m?.quoted?.message;
    const quotedType = m?.quoted?.type;
    if (quoted && quotedType) push(quoted[quotedType]?.contextInfo);
    if (quoted?.contextInfo) push(quoted.contextInfo);

    if (m?.raw?.message) {
        for (const value of Object.values(m.raw.message)) {
            if (value && typeof value === 'object') push(value.contextInfo);
        }
    }

    return infos;
}

/**
 * Deteksi tujuan channel/grup dari pesan yang di-reply atau diteruskan
 * @param {Object} m - Serialized message
 * @returns {{jid: string, name: string|null}|null}
 */
function extractForwardTargetFromMessage(m) {
    for (const info of collectContextInfos(m)) {
        const newsletter = info.forwardedNewsletterMessageInfo;
        if (newsletter?.newsletterJid) {
            return {
                jid: newsletter.newsletterJid,
                name: newsletter.newsletterName || null
            };
        }

        if (isNewsletterJid(info.remoteJid)) {
            return { jid: info.remoteJid, name: null };
        }
    }

    return null;
}

/**
 * Ambil tujuan forward yang tersimpan, fallback ke channel config
 * @param {Object} db - Database instance
 * @param {Object} config - Config bot
 * @returns {{jid: string, name: string|null, kind: string, source: string}|null}
 */
function getForwardTarget(db, config) {
    const stored = db?.setting?.('chforward');
    if (stored) {
        return {
            jid: stored,
            name: db.setting('chforwardName') || null,
            kind: isNewsletterJid(stored) ? 'newsletter' : isGroupJid(stored) ? 'group' : 'user',
            source: 'stored'
        };
    }

    const fallback = config?.saluran?.id;
    if (fallback) {
        return {
            jid: fallback,
            name: config?.saluran?.name || null,
            kind: isNewsletterJid(fallback) ? 'newsletter' : isGroupJid(fallback) ? 'group' : 'user',
            source: 'config'
        };
    }

    return null;
}

module.exports = {
    isNewsletterJid,
    isGroupJid,
    parseTargetInput,
    resolveForwardTarget,
    extractForwardTargetFromMessage,
    getForwardTarget
};

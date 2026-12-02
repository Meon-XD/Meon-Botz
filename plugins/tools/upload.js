const pluginConfig = {
    name: 'upload',
    alias: [],
    category: 'tools',
    description: 'Upload foto/video/dokumen ke website PTI (owner)',
    usage: '!upload foto|file <judul>',
    example: '!upload foto Kegiatan Kampus',
    cooldown: 10,
    limit: 0,
    isEnabled: true,
    isOwner: true
};

const uploadApiUrl = process.env.WEBSITE_UPLOAD_API_URL || '';
const uploadApiSecret = process.env.WEBSITE_UPLOAD_SECRET || '';
const supabaseUrl = process.env.SUPABASE_URL || '';
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || '';

let supabase;
function getSupabase() {
    if (!supabase) {
        const { createClient } = require('@supabase/supabase-js');
        supabase = createClient(supabaseUrl, supabaseAnonKey, {
            auth: { persistSession: false, autoRefreshToken: false }
        });
    }
    return supabase;
}

async function uploadMediaToWebsite({ buffer, filename, contentType, type, title }) {
    if (!uploadApiUrl || !uploadApiSecret || !supabaseUrl || !supabaseAnonKey) {
        throw new Error('Upload website belum dikonfigurasi di .env');
    }
    const client = getSupabase();
    const headers = { 'content-type': 'application/json', authorization: `Bearer ${uploadApiSecret}` };

    const initRes = await fetch(uploadApiUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'init', filename, contentType, size: buffer.length })
    });
    const init = await initRes.json().catch(() => ({}));
    if (!initRes.ok || !init.path || !init.token) {
        throw new Error(init.error || `Gagal menyiapkan upload (${initRes.status}).`);
    }

    const { error } = await client.storage
        .from('pti-photos')
        .uploadToSignedUrl(init.path, init.token, buffer, {
            contentType: contentType || 'application/octet-stream',
            upsert: false
        });
    if (error) throw new Error(`Upload Storage gagal: ${error.message}`);

    const finishRes = await fetch(uploadApiUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
            action: 'finalize',
            path: init.path,
            type,
            filename,
            contentType: contentType || 'application/octet-stream',
            size: buffer.length,
            title,
            description: ''
        })
    });
    const finish = await finishRes.json().catch(() => ({}));
    if (!finishRes.ok || !finish.url) {
        throw new Error(finish.error || `Gagal menyimpan data website (${finishRes.status}).`);
    }
    return finish;
}

async function handler(m) {
    const [kindRaw, ...titleParts] = m.text.split(/\s+/).filter(Boolean);
    const kind = (kindRaw || '').toLowerCase();
    const title = titleParts.join(' ').trim();

    if (!['foto', 'file'].includes(kind) || !title) {
        await m.react('❓');
        return;
    }

    const target = m.isMedia ? m : (m.quoted?.isMedia ? m.quoted : null);
    if (!target) {
        await m.react('❓');
        return;
    }

    try {
        const buffer = await target.download();
        const content = target === m ? (m.raw?.message || {}) : (m.quoted?.message || {});
        const media = content.imageMessage || content.videoMessage || content.documentMessage
            || content.audioMessage || {};
        const contentType = media.mimetype || (target.isImage ? 'image/jpeg' : target.isVideo ? 'video/mp4' : 'application/octet-stream');
        const ext = (contentType.split('/')[1] || 'bin').split(';')[0];
        const filename = media.fileName || `upload_${Date.now()}.${ext}`;
        const type = kind === 'foto' ? 'photo' : 'file';

        const result = await uploadMediaToWebsite({ buffer, filename, contentType, type, title });
        await m.reply(`☁️ *Upload berhasil*\n\n📄 ${title}\n🔗 ${result.url}`);
        await m.react('✅');
    } catch (error) {
        console.error('[upload]', error.message);
        await m.react('❌');
    }
}

module.exports = { config: pluginConfig, handler };

const axios = require('axios');
const {
    DEFAULT_URL,
    getMcState,
    saveMcState,
    fetchLatestNews,
    formatNewsList,
    formatCheckTime,
    resolveGroupJid,
    sendNewsItem,
    pollMcNews,
    wakeMcNewsMonitor
} = require('../../src/lib/mcNews');
const { prettyCard, prettySection } = require('../../src/lib/coc');
const { getServerStatus, getBridgeInfo } = require('../../src/lib/mcBridge');

const pluginConfig = {
    name: 'mc',
    alias: ['minecraft', 'minecraf'],
    category: 'utility',
    description: 'Berita resmi Minecraft otomatis ke grup',
    usage: '.mc <news|version|status|set|check>',
    example: '.mc set notif on',
    isOwner: false,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 3,
    limit: 0,
    isEnabled: true
};

function requireOwner(m, config) {
    if (m.isOwner) return true;
    m.reply(config.messages?.ownerOnly || '🚫 Command ini khusus owner!');
    return false;
}

function parseToggle(value) {
    const text = String(value || '').toLowerCase();
    if (['on', 'true', '1', 'aktif', 'enable', 'enabled'].includes(text)) return true;
    if (['off', 'false', '0', 'mati', 'disable', 'disabled'].includes(text)) return false;
    return null;
}

function sourceHost() {
    try {
        return new URL(DEFAULT_URL).hostname.replace(/^www\./, '');
    } catch {
        return DEFAULT_URL;
    }
}

function buildStatus(state) {
    const groupJid = resolveGroupJid(state);
    const seenCount = Object.keys(state.seen || {}).length;
    const bridge = getBridgeInfo();
    const server = getServerStatus();
    const statusLabel = {
        online: '🟢 ON',
        offline: '🔴 OFF',
        starting: '🟡 STARTING',
        stopping: '🟡 STOPPING',
        error: '⚠️ ERROR'
    }[server.status] || '⚪ unknown';

    return prettyCard('⛏️', 'Status Minecraft News', [
        prettySection('🔔', 'Notifikasi'),
        `▸ Notif: ${state.notify ? '🟢 ON' : '🔴 OFF'}`,
        `▸ Grup: ${groupJid || 'belum diatur'}`,
        `▸ Interval: ${state.intervalMinutes} menit`,
        '',
        prettySection('📡', 'Sumber'),
        `▸ ${sourceHost()}`,
        `▸ ${DEFAULT_URL}`,
        '',
        prettySection('🧱', 'Bridge Server'),
        `▸ Plugin: ${server.online ? '✅ terhubung' : '❌ offline'}`,
        `▸ Status: ${statusLabel}`,
        `▸ Players: ${server.players || 0}`,
        `▸ Antrean: ${server.queue} queued / ${server.pending} pending`,
        `▸ Endpoint: ${bridge.publicUrl ? `${bridge.publicUrl}${bridge.eventPath}` : `port ${bridge.port}`}`,
        '',
        prettySection('📊', 'Statistik'),
        `▸ Artikel tersimpan: ${seenCount}`,
        `▸ Cek terakhir: ${formatCheckTime(state.lastCheckAt)}`,
        `▸ Error terakhir: ${state.lastError ? `❌ ${state.lastError}` : '✅ tidak ada'}`
    ]);
}

async function fetchVersion() {
    const response = await axios.get('https://launchermeta.mojang.com/mc/game/version_manifest.json', {
        timeout: 20000,
        headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) MeonBot/2.0' }
    });
    const latest = response.data?.latest || {};

    return prettyCard('🎮', 'Versi Minecraft', [
        `▸ Release terbaru: *${latest.release || '-'}*`,
        `▸ Snapshot terbaru: *${latest.snapshot || '-'}*`,
        '',
        prettySection('🔗', 'Info'),
        'https://www.minecraft.net/en-us/articles'
    ]);
}

async function handler(m, { sock, config }) {
    const args = m.args || [];
    const sub = (args[0] || '').toLowerCase();
    const state = getMcState();

    if (!sub || sub === 'status') {
        await m.reply(buildStatus(state));
        return;
    }

    if (sub === 'help' || sub === 'bantuan') {
        await m.reply([
            '⛏️ *MINECRAFT NEWS*',
            '',
            '📰 *Lihat berita*',
            '• `.mc news` — 5 berita terbaru',
            '• `.mc news <nomor>` — kirim artikel + gambar',
            '• `.mc version` — versi release & snapshot',
            '• `.mc bridge` — status server & plugin bridge',
            '• `.mc status` — status fitur',
            '',
            '⚙️ *Owner*',
            '• `.mc set notif on|off`',
            '• `.mc set group here|<jid>`',
            '• `.mc set interval <menit>`',
            '• `.mc check` — cek berita sekarang',
            '• `.mc on` / `.mc off`'
        ].join('\n'));
        return;
    }

    if (sub === 'version' || sub === 'versi') {
        await m.reply('⏳ Mengambil versi Minecraft...');
        try {
            await m.reply(await fetchVersion());
        } catch (error) {
            await m.reply(`❌ Gagal mengambil versi Minecraft: ${error.message}`);
        }
        return;
    }

    if (sub === 'bridge' || sub === 'server') {
        const server = getServerStatus();
        const bridge = getBridgeInfo();
        const statusLabel = {
            online: '🟢 ON',
            offline: '🔴 OFF',
            starting: '🟡 STARTING',
            stopping: '🟡 STOPPING',
            error: '⚠️ ERROR'
        }[server.status] || '⚪ unknown';
        const lastHeartbeat = server.lastHeartbeat
            ? new Date(server.lastHeartbeat).toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta' }) + ' WIB'
            : '-';

        await m.reply(prettyCard('🧱', 'Minecraft Bridge', [
            prettySection('📡', 'Koneksi'),
            `▸ Plugin: ${server.online ? '✅ terhubung' : '❌ offline'}`,
            `▸ Status: ${statusLabel}`,
            `▸ Heartbeat: ${lastHeartbeat}`,
            `▸ Players: ${server.players || 0}`,
            '',
            prettySection('🔗', 'Endpoint'),
            `▸ ${bridge.publicUrl || `port ${bridge.port}`}`,
            `▸ Token: ${bridge.tokenSet ? `✅ ${bridge.tokenFingerprint}` : '❌ belum diset'}`,
            `▸ HMAC: ${bridge.hmac ? '✅ aktif' : '⚪ nonaktif'}`,
            '',
            prettySection('📥', 'Antrean'),
            `▸ Queue: ${server.queue}`,
            `▸ Pending: ${server.pending}`,
            `▸ In-flight: ${server.inFlight}`,
            '',
            'Gunakan `.server` untuk kontrol penuh (owner).'
        ]));
        return;
    }

    if (sub === 'news' || sub === 'berita' || sub === 'latest') {
        await m.reply('⏳ Mengambil berita Minecraft...');
        try {
            const items = await fetchLatestNews(10);
            if (!items.length) {
                await m.reply('ℹ️ Belum ada berita Minecraft yang bisa diambil.');
                return;
            }

            const pick = Number(args[1]);
            if (Number.isInteger(pick) && pick >= 1) {
                const item = items[pick - 1];
                if (!item) {
                    await m.reply(`❌ Berita nomor ${pick} tidak tersedia. Maksimal ${items.length}.`);
                    return;
                }
                await sendNewsItem(sock, m.chat, item);
                return;
            }

            await m.reply(formatNewsList(items.slice(0, 5)));
        } catch (error) {
            await m.reply(`❌ Gagal mengambil berita Minecraft: ${error.message}`);
        }
        return;
    }

    if (sub === 'check' || sub === 'poll' || sub === 'cek') {
        if (!requireOwner(m, config)) return;
        await m.reply('⏳ Memeriksa berita Minecraft...');
        try {
            const result = await pollMcNews({ sock, force: true, notify: state.notify });
            if (result.initialized) {
                await m.reply('✅ Baseline berita disimpan. Berita baru berikutnya akan dikirim otomatis.');
                return;
            }
            if (result.newItems?.length) {
                await m.reply(`✅ ${result.newItems.length} berita baru diproses • terkirim: ${result.sent}`);
                return;
            }
            await m.reply('✅ Tidak ada berita baru.');
        } catch (error) {
            await m.reply(`❌ ${error.message}`);
        }
        return;
    }

    if (sub === 'on' || sub === 'off') {
        if (!requireOwner(m, config)) return;
        state.notify = sub === 'on';
        if (state.notify) {
            const target = state.groupJid || (m.isGroup ? m.chat : '') || resolveGroupJid(state);
            if (target) state.groupJid = target;
        }
        saveMcState(state);
        wakeMcNewsMonitor(1000);
        await m.reply([
            `✅ Notifikasi Minecraft: ${state.notify ? '🟢 ON' : '🔴 OFF'}`,
            state.notify
                ? `📤 Target grup: ${resolveGroupJid(state) || 'belum diatur — gunakan .mc set group here'}`
                : 'Notifikasi otomatis dimatikan.'
        ].join('\n'));
        return;
    }

    if (sub === 'set') {
        if (!requireOwner(m, config)) return;
        const key = (args[1] || '').toLowerCase();
        const value = args.slice(2).join(' ').trim();

        if (!key) {
            await m.reply([
                '⚙️ *Pengaturan Minecraft News*',
                '',
                '• `.mc set notif on|off`',
                '• `.mc set group here|<jid>`',
                '• `.mc set interval <menit>`',
                '• `.mc check` — cek berita sekarang'
            ].join('\n'));
            return;
        }

        if (key === 'notif' || key === 'notify') {
            const enabled = parseToggle(value);
            if (enabled === null) return m.reply('❌ Format: `.mc set notif on|off`');

            state.notify = enabled;
            if (enabled) {
                const target = state.groupJid || (m.isGroup ? m.chat : '') || resolveGroupJid(state);
                if (target) state.groupJid = target;
            }
            saveMcState(state);
            wakeMcNewsMonitor(1000);

            const groupJid = resolveGroupJid(state);
            await m.reply([
                `✅ Notifikasi Minecraft: ${enabled ? '🟢 ON' : '🔴 OFF'}`,
                enabled
                    ? `📤 Target grup: ${groupJid || 'belum diatur — gunakan .mc set group here'}`
                    : 'Notifikasi otomatis dimatikan.'
            ].join('\n'));
            return;
        }

        if (key === 'group' || key === 'grup') {
            if (!value) return m.reply('❌ Masukkan JID grup atau `here`.');
            let groupJid = value;
            if (groupJid === 'here' || groupJid === 'this') {
                if (!m.isGroup) return m.reply('❌ Jalankan di dalam grup atau berikan JID grup.');
                groupJid = m.chat;
            }
            if (!groupJid.endsWith('@g.us')) {
                return m.reply('❌ Format JID grup tidak valid. Gunakan `groupJid@g.us` atau `here`.');
            }
            state.groupJid = groupJid;
            saveMcState(state);
            wakeMcNewsMonitor(1000);
            await m.reply(`✅ Target grup Minecraft News disimpan:\n${groupJid}`);
            return;
        }

        if (key === 'interval') {
            const minutes = Number(value);
            if (!Number.isFinite(minutes) || minutes < 5) {
                return m.reply('❌ Interval minimal 5 menit. Contoh: `.mc set interval 30`');
            }
            state.intervalMinutes = Math.floor(minutes);
            saveMcState(state);
            wakeMcNewsMonitor(1000);
            await m.reply(`✅ Interval cek berita Minecraft: ${state.intervalMinutes} menit`);
            return;
        }

        await m.reply('❌ Pengaturan tidak dikenal. Gunakan `.mc set notif|group|interval`.');
        return;
    }

    await m.reply('❌ Command tidak dikenal. Gunakan `.mc help`.');
}

module.exports = {
    config: pluginConfig,
    handler
};

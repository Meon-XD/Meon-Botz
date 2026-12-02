const { getDatabase } = require('../../src/lib/database');
const {
    PATH,
    COMMAND_PATH,
    RESULT_PATH,
    STATUS_PATH,
    executeCommand,
    formatEvent,
    getOnlinePlayers,
    sendPlayerMessage,
    getServerStatus,
    getBridgeStats,
    getBridgeInfo,
    getBridgeToken,
    refreshGroupName,
    clearGroupName
} = require('../../src/lib/mcBridge');

const pluginConfig = {
    name: 'server',
    alias: ['mcserver', 'minecraft'],
    category: 'utility',
    description: 'Monitoring dan kontrol server Minecraft lewat plugin bridge',
    usage: '.server <status|players|reply|chat|count|commands|ping|stats|endpoint|token [show]|group|join|leave|name|test|cmd|panel|rename>',
    example: '.server cmd list',
    isOwner: false,
    isPremium: true,
    isGroup: false,
    isPrivate: false,
    cooldown: 2,
    limit: 0,
    isEnabled: true
};

function onOff(value) {
    const text = String(value || '').toLowerCase().trim();
    if (['on', 'aktif', 'nyala', 'true', '1'].includes(text)) return true;
    if (['off', 'mati', 'false', '0'].includes(text)) return false;
    return null;
}

function state(value, fallback = true) {
    if (value === undefined || value === null || value === '') return fallback;
    if (typeof value === 'boolean') return value;
    return !['false', 'off', '0', 'no', 'mati'].includes(String(value).toLowerCase().trim());
}

function endpoint() {
    const base = String(process.env.MC_PUBLIC_URL || '').trim().replace(/\/+$/, '');
    if (base) return `${base}${PATH}`;
    return `https://<domain-railway-anda>${PATH}`;
}

function serverLabel(value) {
    switch (String(value || '').toLowerCase()) {
        case 'online': return '🟢 ON';
        case 'offline': return '🔴 OFF';
        case 'starting': return '🟡 STARTING';
        case 'stopping': return '🟡 STOPPING';
        case 'error': return '⚠️ ERROR';
        default: return '⚪ Belum ada heartbeat';
    }
}

function heartbeatText(timestamp) {
    if (!timestamp) return '-';
    try {
        return new Date(timestamp).toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            timeZone: 'Asia/Jakarta'
        }) + ' WIB';
    } catch {
        return new Date(timestamp).toISOString();
    }
}

function durationText(ms) {
    const total = Math.max(0, Math.floor(Number(ms) / 1000));
    const days = Math.floor(total / 86400);
    const hours = Math.floor((total % 86400) / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    if (days > 0) return `${days}h ${hours}j ${minutes}m`;
    if (hours > 0) return `${hours}j ${minutes}m`;
    return `${minutes}m`;
}

function statusText(db, prefix) {
    const group = db.setting('mcGroup');
    const join = state(db.setting('mcJoin'), true);
    const leave = state(db.setting('mcLeave'), true);
    const name = db.setting('mcServerName') || 'Minecraft Server';
    const renameSetting = db.setting('mcAutoRename');
    const rename = state(renameSetting !== undefined ? renameSetting : db.setting('mcPanelRename'), true);
    const status = getServerStatus();
    const bridge = getBridgeInfo();
    const endpoint = bridge.publicUrl
        ? `${bridge.publicUrl}${PATH}`
        : `port ${bridge.port}${PATH}`;
    return [
        '🖥️ *MINECRAFT SERVER*',
        '━━━━━━━━━━━━━━━━━━',
        `📡 *Plugin*    : ${status.online ? '✅ Terhubung' : '❌ Offline'}`,
        `📊 *Status*    : ${serverLabel(status.status)}`,
        `⏱️ *Heartbeat* : ${heartbeatText(status.lastHeartbeat)}`,
        `🏷️ *Info panel*  : ${rename ? 'ON' : 'OFF'} (status grup)`,
        `🔐 *Token*     : ${bridge.tokenSet ? `✅ ${bridge.tokenFingerprint}` : '❌ Belum diset'}`,
        ...(status.stats.authFailures > 0
            ? [`⚠️ *Token plugin*: ❌ ${status.stats.authFailures} auth gagal${status.stats.lastAuthFingerprint ? ` (${status.stats.lastAuthFingerprint})` : ''} — samakan token plugin`]
            : []),
        `🧾 *HMAC*      : ${bridge.hmac ? '✅ Aktif' : '⚪ Nonaktif'}`,
        `🔗 *Endpoint*  : ${endpoint}`,
        `👥 *Grup*      : ${group || '❌ Belum diatur'}`,
        `🌐 *Server*    : ${name}`,
        `🟢 *Join*      : ${join ? 'ON' : 'OFF'}`,
        `🔴 *Leave*     : ${leave ? 'ON' : 'OFF'}`,
        `📥 *Antrean*   : ${status.queue} queued / ${status.pending} pending / ${status.inFlight} in-flight`,
        `🎮 *Players*   : ${status.players || 0}${Number(status.details?.maxPlayers) > 0 ? `/${status.details.maxPlayers}` : ''}`,
        '',
        '*Perintah:*',
        `• ${prefix}server players — player online + koordinat`,
        `• ${prefix}server reply <nama> <pesan> — balas ke player`,
        `• ${prefix}server chat on|off — pesan player ke WhatsApp`,
        `• ${prefix}server count on|off — angka player di nama grup`,
        `• ${prefix}server commands — daftar command server`,
        `• ${prefix}server cmd <perintah> — command konsol + output`,
        `• ${prefix}server ping — cek koneksi bridge`,
        `• ${prefix}server stats — statistik bridge`,
        `• ${prefix}server endpoint — URL endpoint plugin`,
        `• ${prefix}server token — cek fingerprint token`,
        `• ${prefix}server token show — tampilkan token (chat pribadi)`,
        `• ${prefix}server panel on|off — info/status grup`,
        `• ${prefix}server group — set grup ini sebagai tujuan`,
        `• ${prefix}server group off — hapus grup tujuan`,
        `• ${prefix}server join on|off`,
        `• ${prefix}server leave on|off`,
        `• ${prefix}server name <nama server>`,
        `• ${prefix}server test join|leave`
    ].join('\n');
}

async function handler(m, { sock }) {
    const db = getDatabase();
    const prefix = m.prefix || '.';
    const sub = String(m.args?.[0] || 'status').toLowerCase();
    const value = m.args?.[1];

    const ownerOnly = ['group', 'join', 'leave', 'name', 'test', 'panel', 'info', 'rename', 'stats', 'token', 'endpoint', 'cmd', 'console', 'players', 'list', 'online', 'reply', 'pm', 'msg', 'chat', 'message', 'count'];
    if (ownerOnly.includes(sub) && !m.isOwner) {
        await m.reply('❌ Pengaturan server hanya bisa dijalankan owner.');
        return;
    }

    if (sub === 'status' || sub === 'help') {
        await m.reply(statusText(db, prefix));
        return;
    }

    if (sub === 'players' || sub === 'list' || sub === 'online') {
        const status = getServerStatus();
        if (!status.online) {
            await m.reply('❌ Plugin Minecraft sedang offline. Cek bridge/plugin dulu.');
            return;
        }
        const players = getOnlinePlayers();
        if (!players.length) {
            await m.reply('🎮 Tidak ada player online.');
            return;
        }
        const max = Number(status.details?.maxPlayers) || 0;
        const lines = [
            `🎮 *PLAYER ONLINE* (${players.length}${max ? `/${max}` : ''})`,
            '━━━━━━━━━━━━━━━━━━'
        ];
        for (const player of players) {
            const coords = [player.x, player.y, player.z].every(Number.isFinite)
                ? `${player.x}, ${player.y}, ${player.z}`
                : '-';
            lines.push(`👤 *${player.name}*`);
            lines.push(`   🌍 ${player.world || '-'} | 📍 ${coords}`);
            const meta = [];
            if (player.ping !== null) meta.push(`📶 ${player.ping} ms`);
            if (player.health !== null) meta.push(`❤️ ${player.health}`);
            if (player.gameMode) meta.push(`🎮 ${player.gameMode}`);
            if (meta.length) lines.push(`   ${meta.join(' | ')}`);
        }
        lines.push('', `↩️ Balas: ${prefix}server reply <nama> <pesan>`);
        await m.reply(lines.join('\n'));
        return;
    }

    if (sub === 'reply' || sub === 'pm' || sub === 'msg') {
        const player = String(m.args?.[1] || '').trim();
        const message = m.args.slice(2).join(' ').trim();
        if (!player || !message) {
            await m.reply(`❌ Format: ${prefix}server reply <nama> <pesan>\n\nContoh: ${prefix}server reply Steve Halo dari WhatsApp`);
            return;
        }
        try {
            await sendPlayerMessage(player, message);
            await m.reply(`✅ Pesan terkirim ke *${player}*:\n> ${message}`);
        } catch (error) {
            await m.reply(`❌ Gagal mengirim pesan: ${error.message}`);
        }
        return;
    }

    if (sub === 'chat' || sub === 'message') {
        const current = state(db.setting('mcChat'), true);
        if (!value) {
            await m.reply(`💬 Mode pesan player: *${current ? 'ON' : 'OFF'}*\n\nContoh: ${prefix}server chat on`);
            return;
        }
        const enabled = onOff(value);
        if (enabled === null) {
            await m.reply(`❌ Gunakan *on* atau *off*.\n\nContoh: ${prefix}server chat on`);
            return;
        }
        db.setting('mcChat', enabled);
        await m.reply(`✅ Mode pesan player sekarang *${enabled ? 'ON' : 'OFF'}*.`);
        return;
    }

    if (sub === 'count') {
        const current = state(db.setting('mcGroupCount'), true);
        if (!value) {
            await m.reply(`🔢 Angka player di nama grup: *${current ? 'ON' : 'OFF'}*\n\nContoh: ${prefix}server count on`);
            return;
        }
        const enabled = onOff(value);
        if (enabled === null) {
            await m.reply(`❌ Gunakan *on* atau *off*.\n\nContoh: ${prefix}server count on`);
            return;
        }
        db.setting('mcGroupCount', enabled);
        await refreshGroupName().catch(() => {});
        await m.reply(`✅ Angka player di nama grup sekarang *${enabled ? 'ON' : 'OFF'}*.`);
        return;
    }

    if (sub === 'commands' || sub === 'cmdlist') {
        await m.reply([
            '🖥️ *COMMAND SERVER*',
            '━━━━━━━━━━━━━━━━━━',
            `• ${prefix}server status — ringkasan server`,
            `• ${prefix}server players — player online + koordinat`,
            `• ${prefix}server reply <nama> <pesan> — balas player`,
            `• ${prefix}server chat on|off — mode pesan player`,
            `• ${prefix}server count on|off — angka player di nama grup`,
            `• ${prefix}server cmd <perintah> — command konsol`,
            `• ${prefix}server ping — cek bridge`,
            `• ${prefix}server stats — statistik`,
            `• ${prefix}server endpoint — URL endpoint`,
            `• ${prefix}server token — cek fingerprint token`,
            `• ${prefix}server token show — tampilkan token (chat pribadi)`,
            `• ${prefix}server group — set grup tujuan`,
            `• ${prefix}server group off — hapus grup tujuan`,
            `• ${prefix}server join on|off — notifikasi join`,
            `• ${prefix}server leave on|off — notifikasi leave`,
            `• ${prefix}server name <nama> — nama server`,
            `• ${prefix}server panel on|off — status di nama grup`,
            `• ${prefix}server rename on|off — alias panel`,
            `• ${prefix}server test join|leave — tes notifikasi`,
            '',
            '💬 *Dari game:* `/wa <pesan>` untuk kirim ke WhatsApp.'
        ].join('\n'));
        return;
    }

    if (sub === 'ping') {
        const status = getServerStatus();
        const bridge = getBridgeInfo();
        await m.reply([
            '📡 *BRIDGE PING*',
            '━━━━━━━━━━━━━━━━━━',
            `🧩 *Bridge*    : ${bridge.running ? '✅ Berjalan' : '❌ Mati'}`,
            `📡 *Plugin*    : ${status.online ? '✅ Terhubung' : '❌ Offline'}`,
            `📊 *Status*    : ${serverLabel(status.status)}`,
            `⏱️ *Heartbeat* : ${heartbeatText(status.lastHeartbeat)}`,
            `🔐 *Auth gagal*: ${status.stats.authFailures}${status.stats.lastAuthFingerprint ? ` (${status.stats.lastAuthFingerprint})` : ''}`,
            `📥 *Antrean*   : ${status.queue} queued / ${status.pending} pending / ${status.inFlight} in-flight`
        ].join('\n'));
        return;
    }

    if (sub === 'endpoint') {
        const bridge = getBridgeInfo();
        const base = bridge.publicUrl || `http://<IP-VM>:${bridge.port}`;
        let portHint = '';
        if (bridge.publicUrl) {
            try {
                const urlPort = Number(new URL(bridge.publicUrl).port);
                if (urlPort && urlPort !== bridge.port) {
                    portHint = `⚠️ Public URL pakai port ${urlPort}, bridge listen di ${bridge.port}. Cek MC_BRIDGE_PORT/PORT atau reverse proxy.`;
                }
            } catch {}
        }
        await m.reply([
            '🔗 *ENDPOINT PLUGIN*',
            '━━━━━━━━━━━━━━━━━━',
            `• Event  : \`${base}${PATH}\``,
            `• Poll   : \`${base}${COMMAND_PATH}\``,
            `• Result : \`${base}${RESULT_PATH}\``,
            `• Status : \`${base}${STATUS_PATH}\``,
            `• Health : \`${base}/health\``,
            '',
            `🌐 *Public URL*: ${bridge.publicUrl || '❌ MC_PUBLIC_URL belum diset'}`,
            `🔌 *Port*      : ${bridge.port}`,
            `🔐 *Token*     : ${bridge.tokenSet ? `✅ ${bridge.tokenFingerprint}` : '❌ Belum diset'}`,
            `🧾 *HMAC*      : ${bridge.hmac ? '✅ Aktif' : '⚪ Nonaktif'}`,
            ...(portHint ? ['', portHint] : [])
        ].join('\n'));
        return;
    }

    if (sub === 'token') {
        const bridge = getBridgeInfo();
        const status = getServerStatus();
        const mode = String(value || '').toLowerCase();

        if (mode === 'show' || mode === 'reveal' || mode === 'lihat') {
            if (m.isGroup) {
                await m.reply(`🔒 Token hanya bisa ditampilkan di chat pribadi owner.\n\nKirim *${prefix}server token show* lewat chat pribadi bot.`);
                return;
            }
            const token = getBridgeToken();
            if (!token) {
                await m.reply('❌ `MC_BRIDGE_TOKEN` belum diset di environment bot.');
                return;
            }
            await m.reply([
                '🔐 *TOKEN BRIDGE*',
                '━━━━━━━━━━━━━━━━━━',
                `\`${token}\``,
                '',
                'Salin ke `plugins/MeonMCBridge/config.yml`:',
                `\`token: "${token}"\``,
                '',
                'Atau kirim dari konsol server:',
                `\`/meonbridge token ${token}\``,
                '',
                '⚠️ Jangan bagikan token ini ke siapa pun.'
            ].join('\n'));
            return;
        }

        await m.reply([
            '🔐 *TOKEN BRIDGE*',
            '━━━━━━━━━━━━━━━━━━',
            `Status       : ${bridge.tokenSet ? '✅ Terpasang' : '❌ Belum diset'}`,
            `Fingerprint  : ${bridge.tokenFingerprint || '-'}`,
            `Plugin akhir : ${status.stats.lastAuthFingerprint || '-'}`,
            `Auth gagal   : ${status.stats.authFailures}`,
            `HMAC         : ${bridge.hmac ? '✅ Aktif' : '⚪ Nonaktif'}`,
            '',
            'Token asli tidak ditampilkan di sini.',
            `Owner bisa kirim *${prefix}server token show* di chat pribadi.`,
            '',
            'Fingerprint bot dan plugin harus sama.',
            'Jika berbeda, salin token bot ke config plugin.'
        ].join('\n'));
        return;
    }

    if (sub === 'stats') {
        const bridge = getBridgeInfo();
        const stats = getBridgeStats();
        await m.reply([
            '📊 *STATISTIK BRIDGE*',
            '━━━━━━━━━━━━━━━━━━',
            `⏱️ *Uptime*      : ${durationText(stats.uptimeMs)}`,
            `📨 *Event masuk* : ${stats.eventsReceived}`,
            `✅ *Event kirim* : ${stats.eventsSent}`,
            `⏭️ *Diabaikan*   : ${stats.eventsIgnored}`,
            `♻️ *Duplikat*    : ${stats.duplicates}`,
            `🚫 *Auth gagal*  : ${stats.authFailures}`,
            `🔎 *Token plugin*: ${stats.lastAuthFingerprint || '-'}`,
            `🐢 *Rate limit*  : ${stats.rateLimited}`,
            '',
            `📤 *Cmd queue*   : ${stats.commandsQueued}`,
            `✅ *Cmd selesai* : ${stats.commandsCompleted}`,
            `❌ *Cmd gagal*   : ${stats.commandsFailed}`,
            `🔁 *Cmd retry*   : ${stats.commandsRetried}`,
            `⏳ *Pending*     : ${stats.pending} / in-flight ${stats.inFlight}`,
            '',
            `🎮 *Players*     : ${stats.onlinePlayers} online / ${stats.trackedSessions} sesi`,
            `🧾 *HMAC*        : ${bridge.hmac ? '✅ Aktif' : '⚪ Nonaktif'}`,
            `⚠️ *Error akhir* : ${stats.lastError || 'tidak ada'}`
        ].join('\n'));
        return;
    }

    if (sub === 'cmd' || sub === 'console') {
        const command = m.args.slice(1).join(' ').replace(/[\r\n\u0000]+/g, ' ').trim();
        if (!command) {
            await m.reply(`❌ Tulis command konsol.\n\nContoh: ${prefix}server cmd list`);
            return;
        }
        await m.reply(`⏳ Mengirim command ke plugin Minecraft:\n\`${command}\``);
        try {
            const result = await executeCommand(command);
            const lines = String(result.output || '').split('\n').slice(-40).join('\n').slice(-3500);
            const parts = [
                result.success
                    ? `✅ *Command dijalankan*\n\`${command}\``
                    : `❌ *Command gagal*\n\`${command}\``
            ];
            if (lines) parts.push(`📜 *Output:*\n\`\`\`\n${lines.replace(/```/g, '`ˋ`')}\n\`\`\``);
            else parts.push('📜 *Output:* tidak ada output terdeteksi.');
            await m.reply(parts.join('\n\n'));
        } catch (error) {
            await m.reply(`❌ Gagal menjalankan command.\n\n${error.message}`);
        }
        return;
    }

    if (sub === 'panel' || sub === 'info') {
        const renameSetting = db.setting('mcAutoRename');
        const current = state(renameSetting !== undefined ? renameSetting : db.setting('mcPanelRename'), true);
        if (!value) {
            await m.reply(`Info server panel: *${current ? 'ON' : 'OFF'}*\n\nContoh: ${prefix}server panel off`);
            return;
        }
        const enabled = onOff(value);
        if (enabled === null) {
            await m.reply(`❌ Gunakan *on* atau *off*.\n\nContoh: ${prefix}server panel off`);
            return;
        }
        db.setting('mcAutoRename', enabled);
        if (enabled) await refreshGroupName().catch(() => {});
        else await clearGroupName().catch(() => {});
        await m.reply(`✅ Info server panel sekarang *${enabled ? 'ON' : 'OFF'}*.`);
        return;
    }

    if (sub === 'rename') {
        const renameSetting = db.setting('mcAutoRename');
        const current = state(renameSetting !== undefined ? renameSetting : db.setting('mcPanelRename'), true);
        if (!value) {
            await m.reply(`Auto-rename grup: *${current ? 'ON' : 'OFF'}*\n\nContoh: ${prefix}server rename on`);
            return;
        }
        const enabled = onOff(value);
        if (enabled === null) {
            await m.reply(`❌ Gunakan *on* atau *off*.\n\nContoh: ${prefix}server rename on`);
            return;
        }
        db.setting('mcAutoRename', enabled);
        if (enabled) await refreshGroupName().catch(() => {});
        else await clearGroupName().catch(() => {});
        await m.reply(`✅ Info panel grup sekarang *${enabled ? 'ON' : 'OFF'}*.`);
        return;
    }

    if (sub === 'group') {
        if (String(value || '').toLowerCase() === 'off') {
            db.setting('mcGroup', '');
            await m.reply('✅ Grup tujuan notifikasi Minecraft dihapus.');
            return;
        }
        if (!m.isGroup) {
            await m.reply('❌ Jalankan perintah ini di grup yang ingin dijadikan tujuan.');
            return;
        }
        const current = await sock.groupMetadata(m.chat).catch(() => null);
        const base = String(current?.subject || '').replace(/\s*(?:🟢|🔴|🟡|⚠️|⛔)\s*(?:ON|OFF|STARTING|STOPPING|OFFLINE|ERROR|SUSPENDED)\s*$/iu, '').trim();
        db.setting('mcGroup', m.chat);
        db.setting('mcGroupBaseName', base || m.groupMetadata?.subject || 'Minecraft Server');
        await refreshGroupName().catch(() => {});
        await m.reply(`✅ Grup ini sekarang menjadi tujuan notifikasi Minecraft.\n\nGrup: *${base || m.chat}*`);
        return;
    }

    if (sub === 'join' || sub === 'leave') {
        if (!value) {
            await m.reply(`Status *${sub}*: ${state(db.setting(sub === 'join' ? 'mcJoin' : 'mcLeave'), true) ? 'ON' : 'OFF'}\n\nContoh: ${prefix}server ${sub} on`);
            return;
        }
        const enabled = onOff(value);
        if (enabled === null) {
            await m.reply(`❌ Gunakan *on* atau *off*.\n\nContoh: ${prefix}server ${sub} on`);
            return;
        }
        db.setting(sub === 'join' ? 'mcJoin' : 'mcLeave', enabled);
        await m.reply(`✅ Deteksi player *${sub}* sekarang *${enabled ? 'ON' : 'OFF'}*.`);
        return;
    }

    if (sub === 'name') {
        const name = m.args.slice(1).join(' ').trim();
        if (!name) {
            await m.reply(`Nama server: *${db.setting('mcServerName') || 'Minecraft Server'}*\n\nContoh: ${prefix}server name SMP Meon`);
            return;
        }
        db.setting('mcServerName', name);
        await m.reply(`✅ Nama server disimpan: *${name}*`);
        return;
    }

    if (sub === 'test') {
        const group = db.setting('mcGroup');
        if (!group) {
            await m.reply(`❌ Atur grup tujuan dulu dengan *${prefix}server group*.`);
            return;
        }
        const event = String(value || 'join').toLowerCase() === 'leave' ? 'leave' : 'join';
        const text = formatEvent({
            event,
            player: event === 'join' ? 'Steve' : 'Alex',
            platform: 'java',
            device: 'Java Edition (vanilla)',
            version: '1.21.1',
            server: db.setting('mcServerName') || 'Minecraft Server',
            sessionSeconds: event === 'leave' ? 754 : 0
        });
        await sock.sendMessage(group, { text: `🧪 *TEST NOTIFIKASI*\n\n${text}` });
        await m.reply('✅ Contoh notifikasi dikirim ke grup tujuan.');
        return;
    }

    await m.reply(`❌ Perintah tidak dikenal: *${sub}*\n\n${statusText(db, prefix)}`);
}

module.exports = {
    config: pluginConfig,
    handler
};

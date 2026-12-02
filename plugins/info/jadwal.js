const {
    DAY_ORDER,
    WEEKDAY_LABELS,
    TIMEZONE,
    ZONE_LABEL,
    getJadwalHari,
    getDayKey,
    getNextDayKey,
    buildDayText,
    buildWeeklyText,
    sendDayToOwner,
    getJadwalStatus
} = require('../../src/lib/jadwal');

const pluginConfig = {
    name: 'jadwal',
    alias: ['jadwalkuliah', 'kuliah', 'jadwalkelas'],
    category: 'info',
    description: 'Lihat jadwal kuliah dan status pengingat otomatis',
    usage: '.jadwal [hari ini|besok|senin..sabtu|status|test]',
    example: '.jadwal senin',
    isOwner: false,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 3,
    limit: 0,
    isEnabled: true
};

const DAY_ALIASES = {
    senin: 'senin',
    monday: 'senin',
    selasa: 'selasa',
    tuesday: 'selasa',
    rabu: 'rabu',
    wednesday: 'rabu',
    kamis: 'kamis',
    thursday: 'kamis',
    jumat: 'jumat',
    friday: 'jumat',
    sabtu: 'sabtu',
    saturday: 'sabtu',
    minggu: 'minggu',
    sunday: 'minggu',
    libur: 'minggu'
};

function formatNextReminder(item) {
    const when = item.at.toLocaleString('id-ID', {
        timeZone: TIMEZONE,
        weekday: 'long',
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
    });

    return `• ${when} ${ZONE_LABEL} — ${item.mapel}`;
}

function buildStatusText() {
    const status = getJadwalStatus();
    const lines = [];

    lines.push('╭───〔 📊 *STATUS JADWAL* 〕───⬣');
    lines.push('┃');
    lines.push(`┃ ${status.enabled ? '✅' : '❌'} Pengingat otomatis: *${status.enabled ? 'Aktif' : 'Nonaktif'}*`);
    lines.push(`┃ ${status.running ? '🟢' : '🔴'} Scheduler: *${status.running ? 'Berjalan' : 'Berhenti'}*`);
    lines.push(`┃ 📚 Total sesi: *${status.totalSessions}*`);
    lines.push(`┃ 🌐 Zona waktu: *${ZONE_LABEL} (${TIMEZONE})*`);
    lines.push(`┃ 👑 Owner: *${status.owners.join(', ') || '-'}*`);
    lines.push(`┃ ⏰ Pengingat: *${status.reminderMinutesBefore > 0 ? `${status.reminderMinutesBefore} menit sebelum` : 'Tepat waktu'}*`);
    lines.push('┃');

    if (status.nextReminders.length > 0) {
        lines.push('┃ 📅 *Jadwal berikutnya:*');
        status.nextReminders.forEach((item) => lines.push(`┃ ${formatNextReminder(item)}`));
    } else {
        lines.push('┃ 📅 Belum ada pengingat terjadwal.');
    }

    lines.push('┃');
    lines.push('╰━━━━━━━━━━━━━━━━━━━━━━━━⬣');

    return lines.join('\n');
}

async function handler(m, { sock }) {
    const args = (m.args || []).map((arg) => String(arg).toLowerCase());
    const query = args.join(' ').trim();
    const today = getDayKey();

    if (!query) {
        await m.reply(buildWeeklyText(today));
        return;
    }

    if (query === 'status') {
        if (!m.isOwner) {
            await m.reply('🚫 Status scheduler hanya untuk owner.');
            return;
        }
        await m.reply(buildStatusText());
        return;
    }

    if (query === 'test' || query === 'kirim') {
        if (!m.isOwner) {
            await m.reply('🚫 Test pengiriman hanya untuk owner.');
            return;
        }

        try {
            const count = await sendDayToOwner(today, sock);
            await m.reply(`✅ Jadwal hari ini berhasil dikirim ke *${count}* nomor owner.`);
        } catch (error) {
            await m.reply(`❌ Gagal mengirim jadwal: ${error.message}`);
        }
        return;
    }

    if (query === 'hari ini' || query === 'hariini' || query === 'ini' || query === 'today') {
        await m.reply(buildDayText(today));
        return;
    }

    if (query === 'besok' || query === 'tomorrow') {
        const tomorrow = getNextDayKey(today);
        await m.reply(buildDayText(tomorrow, {
            title: `JADWAL BESOK • ${WEEKDAY_LABELS[tomorrow].toUpperCase()}`
        }));
        return;
    }

    const dayKey = DAY_ALIASES[args[0]];

    if (dayKey) {
        await m.reply(buildDayText(dayKey));
        return;
    }

    if (DAY_ORDER.includes(query)) {
        await m.reply(buildDayText(query));
        return;
    }

    await m.reply(`❌ Pilihan tidak dikenal.

*Contoh:*
• \`.jadwal\` — jadwal seminggu
• \`.jadwal hari ini\`
• \`.jadwal besok\`
• \`.jadwal senin\`
• \`.jadwal status\` (owner)
• \`.jadwal test\` (owner)`);
}

module.exports = {
    config: pluginConfig,
    handler
};

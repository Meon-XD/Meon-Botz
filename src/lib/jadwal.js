/**
 * @file src/lib/jadwal.js
 * @description Jadwal kuliah mingguan dan pengingat otomatis ke nomor owner
 */

const config = require('../../config');
const { logger } = require('./colors');
const { getDatabase } = require('./database');

const TIMEZONE = config.jadwal?.timezone || 'Asia/Makassar';
const TIMEZONE_LABELS = {
    'Asia/Jakarta': 'WIB',
    'Asia/Makassar': 'WITA',
    'Asia/Jayapura': 'WIT'
};
const TIMEZONE_OFFSETS = {
    'Asia/Jakarta': 7,
    'Asia/Makassar': 8,
    'Asia/Jayapura': 9
};
const ZONE_LABEL = TIMEZONE_LABELS[TIMEZONE] || 'WITA';
const ZONE_OFFSET_MS = (TIMEZONE_OFFSETS[TIMEZONE] ?? 8) * 60 * 60 * 1000;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const WEEKDAY_KEYS = ['minggu', 'senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu'];

const WEEKDAY_LABELS = {
    senin: 'Senin',
    selasa: 'Selasa',
    rabu: 'Rabu',
    kamis: 'Kamis',
    jumat: 'Jumat',
    sabtu: 'Sabtu',
    minggu: 'Minggu'
};

const DAY_ORDER = ['senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu', 'minggu'];

const JADWAL = {
    senin: [
        { mulai: '15:30', selesai: '17:00', mapel: 'Perkembangan Peserta Didik', ruang: 'Ruang 2B' }
    ],
    selasa: [
        { mulai: '08:15', selesai: '09:45', mapel: 'Algoritma Pemrograman', ruang: 'Ruang 2B' },
        { mulai: '13:45', selesai: '15:15', mapel: 'Pancasila', ruang: 'Ruang 2F' }
    ],
    rabu: [
        { mulai: '15:30', selesai: '17:00', mapel: 'Teknologi Informasi', ruang: 'Ruang 2B' }
    ],
    kamis: [
        { mulai: '15:30', selesai: '17:00', mapel: 'Teori Belajar dan Pembelajaran', ruang: 'Ruang 2B' }
    ],
    jumat: [
        {
            mulai: '13:45',
            selesai: '15:15',
            mapel: 'Agama — Non-Islam',
            ruang: 'Kristen: 2D • Budha: 2C',
            catatan: 'Jadwal nonis'
        },
        {
            mulai: '15:30',
            selesai: '17:00',
            mapel: 'Agama — Islam',
            ruang: 'Ruang 2B',
            catatan: 'Jadwal Islam'
        }
    ],
    sabtu: [
        { mulai: '10:00', selesai: '11:30', mapel: 'Web Design', ruang: 'Ruang 2C' }
    ],
    minggu: []
};

const timers = new Map();
const sentOccurrences = new Map();

let currentSock = null;
let running = false;
let generation = 0;

function displayJam(jam) {
    return jam.replace(':', '.');
}

function getWibDate(date = new Date()) {
    return new Date(date.getTime() + ZONE_OFFSET_MS);
}

function getDayKey(date = new Date()) {
    return WEEKDAY_KEYS[getWibDate(date).getUTCDay()];
}

function getNextDayKey(dayKey) {
    const index = DAY_ORDER.indexOf(dayKey);
    return DAY_ORDER[(index + 1) % DAY_ORDER.length];
}

function formatDateLong(date = new Date()) {
    return new Intl.DateTimeFormat('id-ID', {
        timeZone: TIMEZONE,
        weekday: 'long',
        day: '2-digit',
        month: 'long',
        year: 'numeric'
    }).format(date);
}

function msUntilNext(dayKey, hour, minute) {
    const dayIndex = WEEKDAY_KEYS.indexOf(dayKey);
    if (dayIndex === -1) return WEEK_MS;

    const nowWib = getWibDate();
    const target = new Date(Date.UTC(
        nowWib.getUTCFullYear(),
        nowWib.getUTCMonth(),
        nowWib.getUTCDate(),
        hour,
        minute,
        0,
        0
    ));

    const delta = (dayIndex - target.getUTCDay() + 7) % 7;
    target.setUTCDate(target.getUTCDate() + delta);

    if (target.getTime() <= nowWib.getTime()) {
        target.setUTCDate(target.getUTCDate() + 7);
    }

    return target.getTime() - nowWib.getTime();
}

function getReminderOffsetMs() {
    const minutes = Number(config.jadwal?.reminderMinutesBefore || 0);
    return Math.max(0, Number.isFinite(minutes) ? minutes : 0) * 60 * 1000;
}

function normalizeNumber(number) {
    const digits = String(number || '').replace(/[^0-9]/g, '');
    if (!digits) return null;
    if (digits.startsWith('0')) return `62${digits.slice(1)}`;
    return digits;
}

function getOwnerJids() {
    const raw = config.owner?.number;
    const list = Array.isArray(raw) ? raw : [raw];
    const numbers = list.map(normalizeNumber).filter(Boolean);

    if (numbers.length === 0 && config.bot?.number) {
        const bot = normalizeNumber(config.bot.number);
        if (bot) numbers.push(bot);
    }

    return [...new Set(numbers)].map((number) => `${number}@s.whatsapp.net`);
}

function getJadwalData() {
    return JADWAL;
}

function getJadwalHari(dayKey) {
    return JADWAL[dayKey] || [];
}

function buildDayText(dayKey, options = {}) {
    const label = WEEKDAY_LABELS[dayKey] || dayKey;
    const list = getJadwalHari(dayKey);
    const title = options.title || `JADWAL ${label.toUpperCase()}`;
    const lines = [`╭───〔 📚 *${title}* 〕───⬣`, '┃'];

    if (list.length === 0) {
        lines.push('┃ 💤 Tidak ada jadwal kuliah.');
        lines.push('┃ Selamat beristirahat! 😴');
    } else {
        list.forEach((item, index) => {
            lines.push(`┃ ${index + 1}. ⏰ *${displayJam(item.mulai)} – ${displayJam(item.selesai)} ${ZONE_LABEL}*`);
            lines.push(`┃    📖 ${item.mapel}`);
            lines.push(`┃    📍 ${item.ruang}`);
            if (item.catatan) lines.push(`┃    📝 ${item.catatan}`);
            if (index < list.length - 1) lines.push('┃');
        });
    }

    lines.push('┃');
    lines.push('╰━━━━━━━━━━━━━━━━━━━━━━━━⬣');
    lines.push('');
    lines.push('_Mohon hadir tepat waktu. Semangat! 💪_');

    return lines.join('\n');
}

function buildWeeklyText(highlightDay = getDayKey()) {
    const lines = ['╭━━━〔 📚 *JADWAL KULIAH* 〕━━━⬣', '┃'];

    for (const dayKey of DAY_ORDER) {
        const label = WEEKDAY_LABELS[dayKey];
        const list = getJadwalHari(dayKey);
        const isToday = dayKey === highlightDay;
        const dayTitle = `*${label.toUpperCase()}*${isToday ? ' • Hari ini' : ''}`;

        lines.push(`┃ ${isToday ? '➤' : ' '} ${dayTitle}`);

        if (list.length === 0) {
            lines.push('┃    💤 Libur');
        } else {
            list.forEach((item, index) => {
                lines.push(`┃    ${index + 1}. ${displayJam(item.mulai)} – ${displayJam(item.selesai)} • ${item.mapel}`);
                lines.push(`┃       📍 ${item.ruang}${item.catatan ? ` • ${item.catatan}` : ''}`);
            });
        }

        lines.push('┃');
    }

    lines.push('╰━━━━━━━━━━━━━━━━━━━━━━━━⬣');
    lines.push('');
    lines.push(`_⏰ Semua waktu dalam ${ZONE_LABEL} (${TIMEZONE})_`);

    return lines.join('\n');
}

function buildReminderText(dayKey, entry) {
    const label = WEEKDAY_LABELS[dayKey] || dayKey;
    const list = getJadwalHari(dayKey);
    const activeIndex = list.indexOf(entry);
    const lines = [];

    lines.push('╭━━━〔 📚 *PENGINGAT JADWAL* 〕━━━⬣');
    lines.push('┃');
    lines.push(`┃ 📅 *${formatDateLong()}*`);
    lines.push('┃');
    lines.push(`┃ ⏰ *${displayJam(entry.mulai)} – ${displayJam(entry.selesai)} ${ZONE_LABEL}*`);
    lines.push(`┃ 📖 ${entry.mapel}`);
    lines.push(`┃ 🚪 ${entry.ruang}`);
    if (entry.catatan) lines.push(`┃ 📝 ${entry.catatan}`);
    lines.push('┃');
    lines.push('┃ 🔔 *Kelas akan segera dimulai!*');
    lines.push('╰━━━━━━━━━━━━━━━━━━━━━━━━⬣');
    lines.push('');
    lines.push(`╭───〔 📋 *JADWAL ${label.toUpperCase()}* 〕───⬣`);
    lines.push('┃');

    list.forEach((item, index) => {
        const marker = index === activeIndex ? '➤' : ' ';
        lines.push(`┃ ${marker} ${index + 1}. *${displayJam(item.mulai)} – ${displayJam(item.selesai)}*`);
        lines.push(`┃    📖 ${item.mapel}`);
        lines.push(`┃    📍 ${item.ruang}`);
        if (index < list.length - 1) lines.push('┃');
    });

    lines.push('┃');
    lines.push('╰━━━━━━━━━━━━━━━━━━━━━━━━⬣');
    lines.push('');
    lines.push('_Mohon hadir tepat waktu. Semangat! 💪_');
    lines.push(`_— ${config.bot?.name || 'Meon Bot'}_`);

    return lines.join('\n');
}

function occurrenceKey(dayKey, index) {
    const nowWib = getWibDate();
    const date = `${nowWib.getUTCFullYear()}${String(nowWib.getUTCMonth() + 1).padStart(2, '0')}${String(nowWib.getUTCDate()).padStart(2, '0')}`;
    return `${dayKey}:${index}:${date}`;
}

function cleanupSentOccurrences() {
    if (sentOccurrences.size < 100) return;
    const cutoff = Date.now() - WEEK_MS;
    for (const [key, timestamp] of sentOccurrences.entries()) {
        if (timestamp < cutoff) sentOccurrences.delete(key);
    }
}

async function sendToOwners(text, sock = currentSock) {
    if (!sock) throw new Error('Socket WhatsApp belum siap');

    const targets = getOwnerJids();
    if (targets.length === 0) throw new Error('Nomor owner belum diatur');

    const results = await Promise.allSettled(
        targets.map((jid) => sock.sendMessage(jid, { text }))
    );

    const success = results.filter((result) => result.status === 'fulfilled').length;
    const failed = results.length - success;

    if (failed > 0) {
        logger.warn('Jadwal', `Gagal kirim ke ${failed} nomor owner`);
    }

    if (success === 0) {
        throw new Error('Gagal mengirim ke semua nomor owner');
    }

    return success;
}

async function sendReminder(dayKey, entry, sock = currentSock) {
    const text = buildReminderText(dayKey, entry);
    const count = await sendToOwners(text, sock);

    try {
        const db = getDatabase();
        db.incrementStat('jadwalRemindersSent');
    } catch {
        // statistik opsional
    }

    logger.success('Jadwal', `Pengingat ${entry.mapel} terkirim ke ${count} owner`);
    return count;
}

async function sendDayToOwner(dayKey = getDayKey(), sock = currentSock) {
    const text = buildDayText(dayKey);
    return sendToOwners(text, sock);
}

function scheduleEntry(dayKey, index, entry, gen) {
    const [hour, minute] = entry.mulai.split(':').map(Number);
    let delay = msUntilNext(dayKey, hour, minute) - getReminderOffsetMs();

    if (delay < 0) delay += WEEK_MS;

    const key = `${dayKey}:${index}`;
    const runAt = Date.now() + delay;

    const timeout = setTimeout(async () => {
        timers.delete(key);
        if (gen !== generation || !running) return;

        const sendKey = occurrenceKey(dayKey, index);
        if (!sentOccurrences.has(sendKey)) {
            sentOccurrences.set(sendKey, Date.now());
            cleanupSentOccurrences();

            try {
                await sendReminder(dayKey, entry);
            } catch (error) {
                logger.error('Jadwal', `${entry.mapel}: ${error.message}`);
            }
        }

        if (gen === generation && running) {
            scheduleEntry(dayKey, index, entry, gen);
        }
    }, delay);

    timers.set(key, { timeout, runAt, dayKey, entry });
}

function stopJadwalScheduler(keepSocket = false) {
    running = false;
    generation++;

    for (const { timeout } of timers.values()) {
        clearTimeout(timeout);
    }
    timers.clear();

    if (!keepSocket) currentSock = null;
}

function startJadwalScheduler(sock = null) {
    if (sock) currentSock = sock;

    if (config.jadwal?.enabled === false) {
        logger.info('Jadwal', 'Pengingat otomatis dimatikan (JADWAL_ENABLED=false)');
        return false;
    }

    if (!currentSock) {
        logger.warn('Jadwal', 'Socket belum siap, pengingat belum dijadwalkan');
        return false;
    }

    const owners = getOwnerJids();
    if (owners.length === 0) {
        logger.warn('Jadwal', 'Nomor owner belum diatur, pengingat tidak dijalankan');
        return false;
    }

    stopJadwalScheduler(true);
    running = true;
    const gen = generation;

    let total = 0;
    for (const dayKey of DAY_ORDER) {
        getJadwalHari(dayKey).forEach((entry, index) => {
            scheduleEntry(dayKey, index, entry, gen);
            total++;
        });
    }

    const offset = Number(config.jadwal?.reminderMinutesBefore || 0);
    const offsetText = offset > 0 ? `${offset} menit sebelum jadwal` : 'tepat waktu';

    logger.success('Jadwal', `${total} sesi aktif • ${offsetText} • ${owners.length} owner • ${ZONE_LABEL}`);
    return true;
}

function getNextReminders(limit = 3) {
    return Array.from(timers.values())
        .sort((a, b) => a.runAt - b.runAt)
        .slice(0, limit)
        .map(({ runAt, dayKey, entry }) => ({
            at: new Date(runAt),
            dayKey,
            mapel: entry.mapel,
            mulai: entry.mulai
        }));
}

function getJadwalStatus() {
    const owners = getOwnerJids();
    return {
        enabled: config.jadwal?.enabled !== false,
        running,
        totalSessions: DAY_ORDER.reduce((total, dayKey) => total + getJadwalHari(dayKey).length, 0),
        owners: owners.map((jid) => jid.split('@')[0]),
        reminderMinutesBefore: Number(config.jadwal?.reminderMinutesBefore || 0),
        nextReminders: getNextReminders()
    };
}

module.exports = {
    JADWAL,
    DAY_ORDER,
    WEEKDAY_LABELS,
    TIMEZONE,
    ZONE_LABEL,
    getJadwalData,
    getJadwalHari,
    getDayKey,
    getNextDayKey,
    getOwnerJids,
    buildDayText,
    buildWeeklyText,
    buildReminderText,
    sendToOwners,
    sendReminder,
    sendDayToOwner,
    startJadwalScheduler,
    stopJadwalScheduler,
    getJadwalStatus,
    getNextReminders
};

const axios = require('axios');
const { getDatabase } = require('./database');

const SETTING_KEY = 'coc';
const DEFAULT_BASE_URL = 'https://api.clashofclans.com/v1';
const ROLE_RANK = { member: 0, admin: 1, coLeader: 2, leader: 3 };
const ROLE_LABEL = { member: 'Anggota', admin: 'Admin', coLeader: 'Co-Leader', leader: 'Leader' };
const DAY_MS = 24 * 60 * 60 * 1000;

const DEFAULT_CLAN_TAG = normalizeTag(process.env.COC_CLAN_TAG || '');

const DEFAULT_STATE = {
    enabled: true,
    clanTag: DEFAULT_CLAN_TAG,
    target: 'both',
    groupJid: '',
    intervalMinutes: 5,
    activeIntervalMinutes: 1,
    newsIntervalMinutes: 30,
    inactiveDays: 7,
    warReminderHours: 12,
    notify: {
        joinLeave: true,
        promotions: true,
        war: true,
        attacks: true,
        raid: true,
        inactive: true,
        news: true
    },
    notifyChannels: {
        group: true,
        owner: true
    },
    initialized: false,
    lastPollAt: null,
    lastError: null,
    lastClan: null,
    snapshot: {
        members: {},
        memberStats: {},
        war: {},
        raid: {},
        warKey: '',
        raidKey: '',
        cwl: {
            warTag: '',
            season: '',
            round: 0
        },
        seenAttacks: {},
        seenRaidAttacks: {},
        initializedAt: null
    },
    activity: {},
    notified: {
        inactive: {},
        warStarted: {},
        warBattle: {},
        warReminder: {},
        warEnded: {},
        raidStarted: {},
        raidReminder: {},
        raidEnded: {}
    },
    stats: {
        donations: {},
        received: {},
        attacks: {},
        raidAttacks: {},
        joinedAt: {},
        leftAt: {},
        warHistory: []
    }
};

class CocApiError extends Error {
    constructor(message, code = 'API_ERROR', status = 0) {
        super(message);
        this.name = 'CocApiError';
        this.code = code;
        this.status = status;
    }
}

function isObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function clone(value) {
    return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function mergeState(base, override) {
    if (Array.isArray(base)) return Array.isArray(override) ? override : clone(base);
    if (!isObject(base)) return override === undefined ? base : override;
    const result = {};
    for (const [key, value] of Object.entries(base)) {
        result[key] = mergeState(value, isObject(override) ? override[key] : undefined);
    }
    if (isObject(override)) {
        for (const [key, value] of Object.entries(override)) {
            if (!(key in result)) result[key] = clone(value);
        }
    }
    return result;
}

function resetCocTracking(state) {
    state.initialized = false;
    state.snapshot = clone(DEFAULT_STATE.snapshot);
    state.activity = {};
    state.notified = clone(DEFAULT_STATE.notified);
    state.stats = clone(DEFAULT_STATE.stats);
    state.lastClan = null;
    state.lastError = null;
    return state;
}

function getCocState() {
    const db = getDatabase();
    return mergeState(DEFAULT_STATE, db.setting(SETTING_KEY) || {});
}

function saveCocState(state) {
    const db = getDatabase();
    state.updatedAt = new Date().toISOString();
    db.setting(SETTING_KEY, state);
    return state;
}

function getApiConfig() {
    const baseUrl = (process.env.COC_API_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, '');
    const token = (process.env.COC_API_TOKEN || '').trim();
    const authHeader = process.env.COC_API_AUTH_HEADER || 'Authorization';
    const authPrefix = process.env.COC_API_AUTH_PREFIX === undefined ? 'Bearer ' : process.env.COC_API_AUTH_PREFIX;
    return { baseUrl, token, authHeader, authPrefix };
}

function isApiConfigured() {
    return Boolean(getApiConfig().token);
}

function normalizeTag(tag) {
    return String(tag || '')
        .trim()
        .replace(/^#/, '')
        .replace(/\s+/g, '')
        .toUpperCase();
}

function displayTag(tag) {
    const normalized = normalizeTag(tag);
    return normalized ? `#${normalized}` : '';
}

function encodeTag(tag) {
    return encodeURIComponent(`#${normalizeTag(tag)}`);
}

function parseCocTime(value) {
    if (!value) return null;
    const text = String(value);
    const match = text.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})\.(\d{3})Z$/);
    if (match) {
        return new Date(Date.UTC(
            Number(match[1]),
            Number(match[2]) - 1,
            Number(match[3]),
            Number(match[4]),
            Number(match[5]),
            Number(match[6]),
            Number(match[7])
        ));
    }
    const parsed = new Date(text);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatDuration(ms) {
    const totalMinutes = Math.max(0, Math.floor(ms / 60000));
    const days = Math.floor(totalMinutes / 1440);
    const hours = Math.floor((totalMinutes % 1440) / 60);
    const minutes = totalMinutes % 60;
    const parts = [];
    if (days) parts.push(`${days} hari`);
    if (hours) parts.push(`${hours} jam`);
    if (minutes || parts.length === 0) parts.push(`${minutes} menit`);
    return parts.join(' ');
}

function formatDateTime(value) {
    const date = value instanceof Date ? value : parseCocTime(value);
    if (!date) return '-';
    return date.toLocaleString('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

const SMALL_CAPS_MAP = Object.freeze({
    a: 'ᴀ', b: 'ʙ', c: 'ᴄ', d: 'ᴅ', e: 'ᴇ', f: 'ꜰ', g: 'ɢ', h: 'ʜ', i: 'ɪ',
    j: 'ᴊ', k: 'ᴋ', l: 'ʟ', m: 'ᴍ', n: 'ɴ', o: 'ᴏ', p: 'ᴘ', q: 'ǫ', r: 'ʀ',
    s: 'ꜱ', t: 'ᴛ', u: 'ᴜ', v: 'ᴠ', w: 'ᴡ', x: 'x', y: 'ʏ', z: 'ᴢ'
});

function smallCaps(value) {
    return String(value ?? '').replace(/[A-Za-z]/g, (char) => SMALL_CAPS_MAP[char.toLowerCase()] || char);
}

function boldName(name) {
    const value = String(name || 'Unknown').trim() || 'Unknown';
    return `*${value}*`;
}

function prettyCard(emoji, title, lines = []) {
    const body = lines
        .filter((line) => line !== undefined && line !== null && line !== false)
        .map((line) => (String(line).trim() === '' ? '│' : `│ ${line}`));

    return [
        `╭─「 ${emoji} *${smallCaps(title)}* 」`,
        ...body,
        '╰──────────────'
    ].join('\n');
}

function prettySection(emoji, title) {
    return `┄┄ ${emoji} *${smallCaps(title)}* ┄┄`;
}

function rankBadge(index) {
    return ['🥇', '🥈', '🥉'][index] || `${index + 1}.`;
}

function timeLeft(endTime) {
    const end = parseCocTime(endTime);
    return end ? end.getTime() - Date.now() : 0;
}

function warKey(war) {
    if (!war) return '';
    return war.startTime || war.preparationStartTime || war.endTime || '';
}

function raidKey(raid) {
    if (!raid) return '';
    return String(raid.seasonId || raid.startTime || raid.endTime || '');
}

function roleRank(role) {
    return ROLE_RANK[role] ?? 0;
}

function roleLabel(role) {
    return ROLE_LABEL[role] || role || 'Anggota';
}

function memberAttacks(member) {
    return Array.isArray(member?.attacks) ? member.attacks : [];
}

function memberMap(members) {
    return Object.fromEntries((members || []).map((member) => [normalizeTag(member.tag), member]));
}

function safeNumber(value, fallback = 0) {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
}

function buildHeaders() {
    const api = getApiConfig();
    const headers = { Accept: 'application/json' };
    if (api.token) {
        headers[api.authHeader] = `${api.authPrefix}${api.token}`;
    }
    return headers;
}

async function apiRequest(pathname, params = {}) {
    const api = getApiConfig();
    if (!api.token) {
        throw new CocApiError('COC_API_TOKEN belum diisi di .env', 'CONFIG_ERROR');
    }

    try {
        const response = await axios.get(`${api.baseUrl}${pathname}`, {
            headers: buildHeaders(),
            params,
            timeout: 20000
        });
        return response.data;
    } catch (error) {
        const status = error.response?.status || 0;
        const data = error.response?.data || {};
        const detail = data.message || data.reason || error.message;
        if (status === 401) {
            throw new CocApiError('Token CoC ditolak (401). Periksa COC_API_TOKEN.', 'AUTH_ERROR', status);
        }
        if (status === 403) {
            throw new CocApiError(`Akses CoC ditolak (403). Token tidak valid atau IP publik belum di-whitelist. ${detail}`, 'FORBIDDEN', status);
        }
        if (status === 404) {
            throw new CocApiError('Data CoC tidak ditemukan (404). Periksa clan/player tag.', 'NOT_FOUND', status);
        }
        if (status === 429) {
            throw new CocApiError('Rate limit API CoC tercapai (429). Coba lagi nanti.', 'RATE_LIMIT', status);
        }
        if (status >= 500) {
            throw new CocApiError(`Server API CoC error (${status}).`, 'SERVER_ERROR', status);
        }
        throw new CocApiError(`Gagal mengambil data CoC: ${detail}`, 'REQUEST_ERROR', status);
    }
}

function getClan(tag) {
    return apiRequest(`/clans/${encodeTag(tag)}`);
}

function getClanMembers(tag) {
    return apiRequest(`/clans/${encodeTag(tag)}/members`).then((data) => data.items || []);
}

function getCurrentWar(tag) {
    return apiRequest(`/clans/${encodeTag(tag)}/currentwar`);
}

function getWarLog(tag, limit = 10) {
    return apiRequest(`/clans/${encodeTag(tag)}/warlog`, { limit }).then((data) => data.items || []);
}

function getRaidSeasons(tag, limit = 6) {
    return apiRequest(`/clans/${encodeTag(tag)}/capitalraidseasons`, { limit }).then((data) => data.items || []);
}

function getPlayer(tag) {
    return apiRequest(`/players/${encodeTag(tag)}`);
}

function getLeagueGroup(tag) {
    return apiRequest(`/clans/${encodeTag(tag)}/currentwar/leaguegroup`);
}

function getLeagueWar(warTag) {
    return apiRequest(`/clanwarleagues/wars/${encodeTag(warTag)}`);
}

function isOurCwlWar(war, tag) {
    const normalized = normalizeTag(tag);
    return normalizeTag(war?.clan?.tag) === normalized || normalizeTag(war?.opponent?.tag) === normalized;
}

function orientCwlWar(war, tag) {
    if (!war || !isOurCwlWar(war, tag)) return war;
    const normalized = normalizeTag(tag);
    if (normalizeTag(war.clan?.tag) === normalized) return war;
    return { ...war, clan: war.opponent, opponent: war.clan };
}

async function findCwlWar(tag, group) {
    const rounds = group?.rounds || [];
    let preparation = null;
    let latestEnded = null;

    for (let index = 0; index < rounds.length; index++) {
        const warTags = [...new Set((rounds[index].warTags || []).filter((warTag) => warTag && warTag !== '#0'))];
        for (const warTag of warTags) {
            const rawWar = await getLeagueWar(warTag).catch(() => null);
            if (!rawWar || !isOurCwlWar(rawWar, tag)) continue;

            const war = {
                ...orientCwlWar(rawWar, tag),
                cwl: { round: index + 1, season: group?.season || '', warTag }
            };
            const candidate = { war, round: index + 1, warTag };
            if (war.state === 'inWar') return candidate;
            if (war.state === 'preparation' && !preparation) preparation = candidate;
            if (war.state === 'warEnded') latestEnded = candidate;
        }
    }

    return preparation || latestEnded;
}

async function getCwlInfo(tag) {
    const group = await getLeagueGroup(tag);
    const found = await findCwlWar(tag, group);
    return {
        group,
        war: found?.war || null,
        round: found?.round || 0,
        warTag: found?.warTag || ''
    };
}

async function resolveCwlWar(tag, cached = {}) {
    if (cached?.warTag) {
        const rawWar = await getLeagueWar(cached.warTag).catch(() => null);
        if (rawWar && isOurCwlWar(rawWar, tag) && rawWar.state === 'inWar') {
            const war = {
                ...orientCwlWar(rawWar, tag),
                cwl: {
                    round: safeNumber(cached.round),
                    season: cached.season || '',
                    warTag: cached.warTag
                }
            };
            return {
                war,
                round: safeNumber(cached.round),
                warTag: cached.warTag,
                season: cached.season || '',
                ended: false
            };
        }
    }

    const group = await getLeagueGroup(tag).catch(() => null);
    if (!group) return null;

    const found = await findCwlWar(tag, group);
    if (!found) return null;

    return {
        war: found.war,
        round: found.round,
        warTag: found.warTag,
        season: group.season || '',
        ended: found.war.state === 'warEnded'
    };
}

async function getActiveWar(tag, cached = {}) {
    let war = await getCurrentWar(tag).catch((error) => {
        if (error.status === 404) return { state: 'notInWar' };
        throw error;
    });
    let cwl = null;

    if (!war || war.state === 'notInWar') {
        const resolved = await resolveCwlWar(tag, cached);
        if (resolved?.war) {
            war = resolved.war;
            war.cwl = {
                round: resolved.round,
                season: resolved.season,
                warTag: resolved.warTag
            };
            cwl = resolved;
        }
    }

    return { war, cwl };
}

async function fetchClanBundle(tag) {
    const clanTag = normalizeTag(tag);
    if (!clanTag) throw new CocApiError('Clan tag kosong', 'VALIDATION_ERROR');

    const [clan, members, war, raids] = await Promise.all([
        getClan(clanTag),
        getClanMembers(clanTag),
        getCurrentWar(clanTag).catch((error) => {
            if (error.status === 404) return { state: 'notInWar' };
            throw error;
        }),
        getRaidSeasons(clanTag, 2).catch((error) => {
            if (error.status === 404) return [];
            throw error;
        })
    ]);

    return {
        clan,
        members,
        war,
        raid: raids.find((item) => item.state === 'ongoing') || raids[0] || null
    };
}

function warOutcome(war) {
    const ourStars = safeNumber(war.clan?.stars);
    const enemyStars = safeNumber(war.opponent?.stars);
    const ourDestruction = safeNumber(war.clan?.destructionPercentage);
    const enemyDestruction = safeNumber(war.opponent?.destructionPercentage);

    if (ourStars > enemyStars) return war.state === 'warEnded' ? 'MENANG' : 'Unggul';
    if (ourStars < enemyStars) return war.state === 'warEnded' ? 'KALAH' : 'Tertinggal';
    if (ourDestruction > enemyDestruction) return war.state === 'warEnded' ? 'MENANG' : 'Unggul';
    if (ourDestruction < enemyDestruction) return war.state === 'warEnded' ? 'KALAH' : 'Tertinggal';
    return 'Seri';
}

function formatPercent(value) {
    const number = safeNumber(value);
    return `${Number(number.toFixed(1))}`;
}

function getAttacksPerMember(war) {
    const provided = Number(war?.attacksPerMember);
    if (Number.isFinite(provided) && provided > 0) return provided;
    return war?.cwl ? 1 : 2;
}

function warParticipationStats(war) {
    const members = war?.clan?.members || [];
    const perMember = getAttacksPerMember(war);
    const attacked = members.filter((member) => memberAttacks(member).length > 0);
    const completed = members.filter((member) => memberAttacks(member).length >= perMember);
    const notAttacked = members.filter((member) => memberAttacks(member).length === 0);
    const usedAttacks = members.reduce((total, member) => total + memberAttacks(member).length, 0);
    const maxAttacks = safeNumber(war?.teamSize, members.length) * perMember;

    return {
        total: members.length,
        attacked: attacked.length,
        completed: completed.length,
        notAttacked: notAttacked.length,
        perMember,
        usedAttacks,
        maxAttacks,
        remainingAttacks: Math.max(0, maxAttacks - usedAttacks)
    };
}

function warParticipationLines(war) {
    const stats = warParticipationStats(war);
    return [
        `👥 Peserta: ${stats.total} • ✅ Sudah serang: ${stats.attacked} • 😴 Belum: ${stats.notAttacked}`,
        `🏁 Serangan lengkap: ${stats.completed}/${stats.total} • 🎯 Sisa serangan: ${stats.remainingAttacks}`
    ];
}

function warCountdownLine(war) {
    if (!war) return '';
    const now = Date.now();
    const start = parseCocTime(war.startTime);
    const end = parseCocTime(war.endTime);

    if (war.state === 'preparation' && start && start.getTime() > now) {
        return `⏳ Sisa persiapan: ${formatDuration(start.getTime() - now)}`;
    }
    if (['preparation', 'inWar'].includes(war.state) && end && end.getTime() > now) {
        return `⏳ Sisa waktu war: ${formatDuration(end.getTime() - now)}`;
    }
    if (war.state === 'warEnded') return '✅ War sudah selesai';
    return '';
}

function warScoreLines(war) {
    const clan = war.clan || {};
    const opponent = war.opponent || {};
    const perMember = getAttacksPerMember(war);
    const maxAttacks = safeNumber(war.teamSize) * perMember;
    const ourAttacks = safeNumber(clan.attacks);
    const enemyAttacks = safeNumber(opponent.attacks);

    return [
        `⭐ Bintang: ${safeNumber(clan.stars)} - ${safeNumber(opponent.stars)}`,
        `💥 Kerusakan: ${formatPercent(clan.destructionPercentage)}% - ${formatPercent(opponent.destructionPercentage)}%`,
        `🛡️ Serangan: ${ourAttacks}/${maxAttacks} - ${enemyAttacks}/${maxAttacks}`,
        `🎯 Sisa serangan: ${Math.max(0, maxAttacks - ourAttacks)} - ${Math.max(0, maxAttacks - enemyAttacks)}`,
        `📊 Posisi: ${warOutcome(war)}`
    ];
}

function warVersusLines(war) {
    const clan = war.clan || {};
    const opponent = war.opponent || {};
    const enemyMembers = Array.isArray(opponent.members)
        ? opponent.members.length
        : safeNumber(opponent.members, war.teamSize);

    const clanTag = clan.tag ? displayTag(clan.tag) : '-';
    const enemyTag = opponent.tag ? displayTag(opponent.tag) : '-';

    return [
        `⚔️ *${clan.name || 'Clan'}* vs *${opponent.name || 'Lawan'}*`,
        `🆔 ${clanTag} vs ${enemyTag}`,
        `ℹ️ Musuh: Level ${opponent.clanLevel || '-'} • ${enemyMembers || war.teamSize || 0} anggota`
    ];
}

function warTimeLines(war) {
    if (!war) return [];
    const prep = parseCocTime(war.preparationStartTime);
    const start = parseCocTime(war.startTime);
    const end = parseCocTime(war.endTime);
    const lines = [];

    if (prep) lines.push(`🕒 Persiapan mulai: ${formatDateTime(prep)}`);
    if (start) lines.push(`⚔️ War mulai: ${formatDateTime(start)}`);
    if (end) lines.push(`🏁 War selesai: ${formatDateTime(end)}`);

    const countdown = warCountdownLine(war);
    if (countdown) lines.push(countdown);

    return lines;
}

function formatCwl(info) {
    if (!info) {
        return prettyCard('⚔️', 'Clan War League', ['❌ Clan tidak sedang mengikuti CWL.']);
    }

    const { group, war, round } = info;
    const clans = group?.clans || [];
    const stateLabel = {
        preparation: 'Persiapan',
        inWar: 'Sedang War',
        ended: 'Selesai'
    }[group?.state] || group?.state || '-';

    const lines = [
        `🗓️ Season: ${group?.season || '-'}`,
        `📌 Status grup: ${stateLabel}`
    ];

    if (war && round) {
        const warState = {
            preparation: 'Persiapan',
            inWar: 'Sedang War',
            warEnded: 'Selesai'
        }[war.state] || war.state || '-';

        lines.push('');
        lines.push(prettySection('⚔️', `War Ronde ${round}`));
        lines.push(`▸ Status: ${warState}`);
        lines.push(...warVersusLines(war));
        lines.push('');
        lines.push(prettySection('📊', 'Skor War'));
        lines.push(...warScoreLines(war));
        lines.push('');
        lines.push(prettySection('👥', 'Partisipasi'));
        lines.push(...warParticipationLines(war));
        lines.push('');
        lines.push(prettySection('⏰', 'Jadwal War'));
        lines.push(...warTimeLines(war));
    } else {
        lines.push('');
        lines.push('ℹ️ Belum ada war CWL aktif pada season ini.');
    }

    lines.push('');
    lines.push(prettySection('👥', `Clan di Grup (${clans.length})`));
    const ourTag = normalizeTag(war?.clan?.tag);
    const enemyTag = normalizeTag(war?.opponent?.tag);
    for (const clan of clans) {
        const memberCount = Array.isArray(clan.members)
            ? clan.members.length
            : safeNumber(clan.members);
        const tagPart = clan.tag ? ` (${displayTag(clan.tag)})` : '';
        const clanTag = normalizeTag(clan.tag);
        const marker = clanTag && clanTag === ourTag
            ? ' • 🏠 clan kita'
            : clanTag && clanTag === enemyTag
                ? ' • ⚔️ lawan ronde ini'
                : '';
        lines.push(`▸ ${clan.name}${tagPart} • Lv ${clan.clanLevel || '-'} • ${memberCount} anggota${marker}`);
    }

    return prettyCard('⚔️', 'Clan War League', lines);
}

function formatClanSummary(clan) {
    return prettyCard('🏰', 'Info Clan', [
        `🏷️ Nama: ${clan.name || 'Clan'}`,
        `🆔 Tag: ${clan.tag || '-'}`,
        `📈 Level: ${clan.clanLevel || '-'}`,
        `👥 Anggota: ${clan.members || 0}`,
        `🏆 Poin: ${clan.clanPoints || 0} • ⚔️ War win: ${clan.warWins || 0}`,
        `🌍 Lokasi: ${clan.location?.name || 'Tidak diketahui'}`,
        '',
        prettySection('📝', 'Deskripsi'),
        clan.description || 'Tanpa deskripsi'
    ]);
}

function formatMembers(members) {
    if (!members.length) return prettyCard('👥', 'Anggota Clan', ['Tidak ada anggota.']);
    const sorted = [...members].sort((a, b) => safeNumber(b.trophies) - safeNumber(a.trophies));
    const lines = [`▸ Total: ${members.length} anggota`, ''];
    for (const member of sorted) {
        lines.push(`▸ ${boldName(member.name)} (${displayTag(member.tag)}) — ${roleLabel(member.role)} • 🏆 ${member.trophies || 0} • TH${member.townHallLevel || '-'}`);
    }
    return prettyCard('👥', 'Anggota Clan', lines);
}

function formatDonations(members) {
    const sorted = [...members].sort((a, b) => safeNumber(b.donations) - safeNumber(a.donations));
    const lines = [`▸ Total anggota: ${members.length}`, ''];
    for (const [index, member] of sorted.slice(0, 25).entries()) {
        lines.push(`${rankBadge(index)} ${boldName(member.name)} (${displayTag(member.tag)}) — 📤 ${member.donations || 0} • 📥 ${member.donationsReceived || 0}`);
    }
    return prettyCard('🎁', 'Statistik Donasi', lines);
}

function getLeaderboard(members, state, metric = 'donations') {
    const key = String(metric || 'donations').toLowerCase();
    const resolver = {
        donations: (member) => safeNumber(member.donations),
        received: (member) => safeNumber(member.donationsReceived),
        trophies: (member) => safeNumber(member.trophies),
        capital: (member) => safeNumber(member.clanCapitalContributions),
        attacks: (member) => safeNumber(state.stats?.attacks?.[normalizeTag(member.tag)]),
        raid: (member) => safeNumber(state.stats?.raidAttacks?.[normalizeTag(member.tag)]),
        raidloot: (member) => {
            const raidMember = (state.snapshot?.raid?.members || []).find(
                (item) => normalizeTag(item.tag) === normalizeTag(member.tag)
            );
            return safeNumber(raidMember?.capitalResourcesLooted);
        }
    }[key] || ((member) => safeNumber(member.donations));

    return [...members]
        .map((member) => ({ member, value: resolver(member) }))
        .sort((a, b) => b.value - a.value);
}

function formatLeaderboard(members, state, metric = 'donations') {
    const labels = {
        donations: 'Donasi Keluar',
        received: 'Donasi Masuk',
        trophies: 'Piala',
        capital: 'Kontribusi Capital',
        attacks: 'Serangan War',
        raid: 'Serangan Raid',
        raidloot: 'Loot Raid'
    };
    const label = labels[String(metric).toLowerCase()] || labels.donations;
    const rows = getLeaderboard(members, state, metric).slice(0, 25);
    const lines = [`▸ Kategori: ${label}`, `▸ Total anggota: ${members.length}`, ''];
    for (const [index, row] of rows.entries()) {
        lines.push(`${rankBadge(index)} ${boldName(row.member.name)} (${displayTag(row.member.tag)}) — ${row.value}`);
    }
    return prettyCard('🏆', `Leaderboard ${label}`, lines);
}

function formatInactive(state, members) {
    const days = safeNumber(state.inactiveDays, 7);
    const threshold = days * DAY_MS;
    const now = Date.now();
    const inactive = members
        .map((member) => {
            const tag = normalizeTag(member.tag);
            const last = safeNumber(state.activity?.[tag], now);
            return { member, last, idle: now - last };
        })
        .filter((row) => row.idle >= threshold)
        .sort((a, b) => b.idle - a.idle);

    if (!inactive.length) {
        return prettyCard('😴', 'Anggota Pasif', [`✅ Tidak ada anggota pasif ≥ ${days} hari.`]);
    }

    const lines = [`▸ Ambang pasif: ${days} hari`, `▸ Ditemukan: ${inactive.length} anggota`, ''];
    for (const row of inactive.slice(0, 30)) {
        lines.push(`▸ ${boldName(row.member.name)} (${displayTag(row.member.tag)}) — ⏳ ${formatDuration(row.idle)}`);
    }
    return prettyCard('😴', 'Anggota Pasif', lines);
}

function warMemberStats(war) {
    const perMember = getAttacksPerMember(war);
    return (war?.clan?.members || []).map((member, index) => {
        const attacks = Array.isArray(member.attacks) ? member.attacks : [];
        const stars = attacks.reduce((total, attack) => total + safeNumber(attack.stars), 0);
        const destruction = attacks.reduce((total, attack) => total + safeNumber(attack.destructionPercentage), 0);

        return {
            name: member.name || 'Unknown',
            tag: member.tag,
            townHall: member.townhallLevel,
            position: safeNumber(member.mapPosition, index + 1),
            attacks: attacks.length,
            perMember,
            remaining: Math.max(0, perMember - attacks.length),
            stars,
            destruction
        };
    });
}

function formatWarMembers(war, mode = 'sisa') {
    if (!war || war.state === 'notInWar') {
        return prettyCard('⚔️', 'Status War', ['❌ Clan tidak sedang dalam war / CWL.']);
    }

    const members = warMemberStats(war);
    const stats = warParticipationStats(war);
    const normalizedMode = ['belum', 'notattacked', 'belumwar'].includes(mode)
        ? 'belum'
        : ['sudah', 'attacked'].includes(mode)
            ? 'sudah'
            : ['semua', 'all', 'stats', 'statistik'].includes(mode)
                ? 'semua'
                : 'sisa';

    let list = members;
    let title = '';
    let emoji = '🎯';

    if (normalizedMode === 'belum') {
        list = members.filter((member) => member.attacks === 0);
        title = 'Belum Serang';
        emoji = '😴';
    } else if (normalizedMode === 'sudah') {
        list = members.filter((member) => member.attacks > 0);
        title = 'Sudah Serang';
        emoji = '✅';
    } else if (normalizedMode === 'semua') {
        list = [...members].sort((a, b) => b.stars - a.stars || b.destruction - a.destruction);
        title = 'Statistik War';
        emoji = '📋';
    } else {
        list = members.filter((member) => member.remaining > 0);
        title = 'Sisa Serangan';
    }

    const lines = [
        `▸ Anggota: ${list.length}/${members.length}`,
        `▸ Sudah serang: ${stats.attacked} • Belum: ${stats.notAttacked}`,
        `▸ Serangan clan: ${stats.usedAttacks}/${stats.maxAttacks}`,
        `▸ Serangan lengkap: ${stats.completed}/${stats.total} • Sisa: ${stats.remainingAttacks}`
    ];

    const countdown = warCountdownLine(war);
    if (countdown) lines.push(countdown);
    if (war.state === 'preparation') lines.push('ℹ️ War masih persiapan; serangan belum dimulai.');

    if (!list.length) {
        lines.push('');
        lines.push(normalizedMode === 'belum'
            ? '✅ Semua anggota sudah menyerang.'
            : normalizedMode === 'sudah'
                ? 'ℹ️ Belum ada anggota yang menyerang.'
                : normalizedMode === 'sisa'
                    ? '✅ Semua serangan sudah habis.'
                    : 'ℹ️ Tidak ada anggota.');
        return prettyCard(emoji, title, lines);
    }

    if (normalizedMode === 'sisa') {
        list = [...list].sort((a, b) => b.remaining - a.remaining || a.position - b.position);
    } else if (normalizedMode === 'belum') {
        list = [...list].sort((a, b) => a.position - b.position);
    } else if (normalizedMode === 'sudah') {
        list = [...list].sort((a, b) => b.stars - a.stars || b.destruction - a.destruction);
    }

    lines.push('');
    lines.push(prettySection('👥', 'Daftar Anggota'));
    for (const member of list) {
        const identity = `${boldName(member.name)} (${displayTag(member.tag)})`;
        if (normalizedMode === 'sudah' || normalizedMode === 'semua') {
            lines.push(`▸ ${identity} • ${member.attacks}/${member.perMember} • ⭐ ${member.stars} • 💥 ${member.destruction}%`);
        } else {
            lines.push(`▸ ${identity} • ${member.attacks}/${member.perMember} • sisa ${member.remaining}`);
        }
    }

    return prettyCard(emoji, title, lines);
}

function formatWar(war) {
    if (!war || war.state === 'notInWar') {
        return prettyCard('⚔️', 'Status War', ['❌ Clan tidak sedang dalam war / CWL.']);
    }

    const stateLabel = {
        preparation: 'Persiapan',
        inWar: 'Sedang War',
        warEnded: 'War Selesai'
    }[war.state] || war.state;
    const title = war.cwl
        ? `CWL Ronde ${war.cwl.round || '-'}`
        : 'Clan War';

    return prettyCard('⚔️', title, [
        `▸ Status: ${stateLabel}`,
        `▸ Mode: ${war.cwl ? 'Clan War League' : 'War Biasa'}`,
        '',
        prettySection('🛡️', 'Pertandingan'),
        ...warVersusLines(war),
        '',
        prettySection('📊', 'Skor'),
        ...warScoreLines(war),
        '',
        prettySection('👥', 'Partisipasi'),
        ...warParticipationLines(war),
        '',
        prettySection('⏰', 'Jadwal'),
        ...warTimeLines(war),
        '',
        prettySection('ℹ️', 'Info War'),
        `▸ ${war.teamSize || 0} vs ${war.teamSize || 0} • ${getAttacksPerMember(war)} serangan/anggota`
    ]);
}

function formatWarResult(war, label = 'War') {
    return prettyCard('🏁', `${label} Selesai`, [
        `▸ Hasil: ${warOutcome(war)}`,
        '',
        ...warVersusLines(war),
        '',
        prettySection('👥', 'Partisipasi'),
        ...warParticipationLines(war),
        '',
        prettySection('📊', 'Skor Akhir'),
        ...warScoreLines(war)
    ]);
}

function raidSummaryLines(raid) {
    if (!raid) return ['▸ Belum ada data Raid Weekend.'];
    const remaining = timeLeft(raid.endTime);
    return [
        `▸ Status: ${raid.state === 'ongoing' ? 'Sedang Berlangsung' : raid.state === 'ended' ? 'Selesai' : raid.state || '-'}`,
        `🪙 Loot: ${raid.capitalTotalLoot || 0}`,
        `⚔️ Serangan: ${raid.totalAttacks || 0}`,
        `🏘️ District hancur: ${raid.enemyDistrictsDestroyed || 0}`,
        `✅ Raid selesai: ${raid.raidsCompleted || 0}`,
        '',
        prettySection('⏰', 'Jadwal'),
        `🕒 Mulai: ${formatDateTime(raid.startTime)}`,
        `🏁 Selesai: ${formatDateTime(raid.endTime)}`,
        remaining > 0 ? `⏳ Sisa: ${formatDuration(remaining)}` : '✅ Raid sudah selesai'
    ];
}

function formatRaid(raid) {
    return prettyCard('🏙️', 'Raid Weekend', raidSummaryLines(raid));
}

function formatEvents(state, raid) {
    return prettyCard('📅', 'Event Clan', [
        prettySection('🏙️', 'Raid Weekend'),
        ...raidSummaryLines(raid),
        '',
        prettySection('ℹ️', 'Catatan'),
        '▸ Clan Games tidak tersedia lewat API resmi CoC.',
        state.lastPollAt ? `🔄 Poll terakhir: ${formatDateTime(state.lastPollAt)}` : ''
    ]);
}

function formatPlayer(player) {
    return prettyCard('👤', 'Profil Player', [
        `🏷️ Nama: ${boldName(player.name || 'Player')}`,
        `🆔 Tag: ${player.tag || '-'}`,
        '',
        prettySection('📊', 'Statistik'),
        `▸ Town Hall: ${player.townHallLevel || '-'}`,
        `▸ Level: ${player.expLevel || '-'}`,
        `▸ Piala: ${player.trophies || 0} • Best: ${player.bestTrophies || 0}`,
        `▸ War stars: ${player.warStars || 0}`,
        `▸ Clan: ${player.clan?.name || 'Tidak ada'}`,
        `▸ Donasi: 📤 ${player.donations || 0} • 📥 ${player.donationsReceived || 0}`
    ]);
}

function formatStatus(state) {
    const api = getApiConfig();
    const cwl = state.snapshot?.cwl || {};
    return prettyCard('🤖', 'Status Clash of Clans', [
        prettySection('⚙️', 'Bot'),
        `▸ Aktif: ${state.enabled ? '🟢 ON' : '🔴 OFF'}`,
        `▸ Target: ${state.target}`,
        `▸ Grup: ${state.groupJid || 'belum diatur'}`,
        '',
        prettySection('🏰', 'Clan'),
        `▸ Clan: ${state.clanTag ? displayTag(state.clanTag) : 'belum diatur'}`,
        `▸ CWL: ${cwl.warTag ? `🟢 ${cwl.season || '-'} • ronde ${cwl.round || '-'}` : 'tidak aktif'}`,
        `▸ Ambang pasif: ${state.inactiveDays} hari`,
        '',
        prettySection('🔔', 'Notifikasi'),
        `▸ Channel: grup ${state.notifyChannels?.group === false ? '🔴 OFF' : '🟢 ON'} • owner ${state.notifyChannels?.owner === false ? '🔴 OFF' : '🟢 ON'}`,
        `▸ Interval normal: ${state.intervalMinutes} menit`,
        `▸ Interval war/raid: ${state.activeIntervalMinutes} menit`,
        `▸ Berita/event: ${state.notify?.news === false ? '🔴 OFF' : '🟢 ON'} • tiap ${state.newsIntervalMinutes} menit`,
        `▸ Pengingat war: ${state.warReminderHours} jam sebelum selesai`,
        '',
        prettySection('🔑', 'API'),
        `▸ Token: ${api.token ? '✅ terisi' : '❌ kosong'}`,
        `▸ Base URL: ${api.baseUrl}`,
        `▸ Poll terakhir: ${state.lastPollAt ? formatDateTime(state.lastPollAt) : 'belum pernah'}`,
        state.lastError ? `❌ Error terakhir: ${state.lastError}` : '✅ Error terakhir: tidak ada'
    ]);
}

function attackLabel(war, member, attack) {
    const defender = (war.opponent?.members || []).find(
        (item) => normalizeTag(item.tag) === normalizeTag(attack.defenderTag)
    );
    const perMember = getAttacksPerMember(war);
    const usedAttacks = memberAttacks(member).length;
    const remaining = Math.max(0, perMember - usedAttacks);
    const stats = warParticipationStats(war);
    const countdown = warCountdownLine(war);

    return prettyCard('⚔️', war.cwl ? 'CWL Serangan Baru' : 'Serangan Baru', [
        `▸ Penyerang: ${boldName(member.name)} (${displayTag(member.tag)})`,
        `▸ Target: ${defender ? `${boldName(defender.name)} (${displayTag(defender.tag)})` : (attack.defenderTag || '?')}`,
        `▸ Hasil: ⭐ ${attack.stars || 0} • 💥 ${formatPercent(attack.destructionPercentage)}%`,
        `▸ Urutan: #${attack.order || '-'} • Serangan: ${usedAttacks}/${perMember}${remaining === 0 ? ' ✅ lengkap' : ` • sisa ${remaining}`}`,
        `▸ Peserta: ${stats.total} • ✅ Sudah: ${stats.attacked} • 😴 Belum: ${stats.notAttacked}`,
        countdown ? `▸ ${countdown}` : ''
    ].filter(Boolean));
}

function raidAttackLabel(member, attack) {
    return prettyCard('🏙️', 'Serangan Raid Baru', [
        `▸ Penyerang: ${boldName(member.name)} (${displayTag(member.tag)})`,
        `▸ District: #${attack.defenderDistrictId || '-'}`,
        `▸ Hasil: 💥 ${attack.destructionPercent || 0}% • 🪙 ${attack.capitalResourcesLooted || 0} loot`
    ]);
}

function baselineSnapshot(state, payload, now) {
    const members = payload.members || [];
    const war = payload.war || {};
    const raid = payload.raid || null;
    const warId = warKey(war);
    const raidId = raidKey(raid);

    state.snapshot = clone(DEFAULT_STATE.snapshot);
    state.snapshot.initializedAt = now;
    state.snapshot.members = memberMap(members);
    state.snapshot.memberStats = {};
    for (const member of members) {
        const tag = normalizeTag(member.tag);
        state.snapshot.memberStats[tag] = {
            donations: safeNumber(member.donations),
            donationsReceived: safeNumber(member.donationsReceived),
            trophies: safeNumber(member.trophies),
            capitalContributions: safeNumber(member.clanCapitalContributions),
            role: member.role,
            name: member.name
        };
        state.activity[tag] = now;
    }
    state.snapshot.war = war;
    state.snapshot.warKey = warId;
    state.snapshot.raid = raid || {};
    state.snapshot.raidKey = raidId;
    state.lastClan = payload.clan ? {
        name: payload.clan.name,
        tag: payload.clan.tag,
        clanLevel: payload.clan.clanLevel,
        members: payload.clan.members,
        clanPoints: payload.clan.clanPoints
    } : state.lastClan;

    for (const member of war.clan?.members || []) {
        for (const attack of memberAttacks(member)) {
            state.snapshot.seenAttacks[`${warId}|${normalizeTag(member.tag)}|${attack.order}`] = true;
        }
    }
    for (const member of raid?.members || []) {
        for (const attack of memberAttacks(member)) {
            state.snapshot.seenRaidAttacks[`${raidId}|${normalizeTag(member.tag)}|${attack.order}`] = true;
        }
    }
    if (warId && ['preparation', 'inWar', 'warEnded'].includes(war.state)) {
        state.notified.warStarted[warId] = true;
    }
    if (warId && war.state === 'warEnded') state.notified.warEnded[warId] = true;
    if (raidId && raid?.state === 'ongoing') state.notified.raidStarted[raidId] = true;
    if (raidId && raid?.state === 'ended') state.notified.raidEnded[raidId] = true;

    state.initialized = true;
    return [];
}

function processCocSnapshot(state, payload, options = {}) {
    const now = options.now || Date.now();
    const messages = [];
    if (!state.initialized) {
        baselineSnapshot(state, payload, now);
        return messages;
    }

    const members = payload.members || [];
    const nextMembers = memberMap(members);
    const previousMembers = state.snapshot.members || {};

    for (const member of members) {
        const tag = normalizeTag(member.tag);
        const previous = previousMembers[tag];
        const previousStats = state.snapshot.memberStats?.[tag] || {};
        const nextStats = {
            donations: safeNumber(member.donations),
            donationsReceived: safeNumber(member.donationsReceived),
            trophies: safeNumber(member.trophies),
            capitalContributions: safeNumber(member.clanCapitalContributions),
            role: member.role,
            name: member.name
        };

        if (!previous) {
            state.stats.joinedAt[tag] = now;
            delete state.stats.leftAt[tag];
            state.activity[tag] = now;
            if (state.notify.joinLeave) {
                messages.push({
                    text: prettyCard('➕', 'Anggota Baru', [
                        `▸ Nama: ${boldName(member.name)} (${displayTag(member.tag)})`,
                        `▸ Pangkat: ${roleLabel(member.role)}`,
                        `▸ Town Hall: ${member.townHallLevel || '-'}`,
                        `▸ Piala: 🏆 ${member.trophies || 0}`
                    ])
                });
            }
        } else {
            if (previous.role !== member.role && state.notify.promotions) {
                const promoted = roleRank(member.role) > roleRank(previous.role);
                messages.push({
                    text: prettyCard(promoted ? '⬆️' : '⬇️', promoted ? 'Promosi' : 'Demosi', [
                        `▸ Nama: ${boldName(member.name)} (${displayTag(member.tag)})`,
                        `▸ Pangkat: ${roleLabel(previous.role)} → ${roleLabel(member.role)}`
                    ])
                });
            }

            const donationDelta = nextStats.donations - safeNumber(previousStats.donations);
            const receivedDelta = nextStats.donationsReceived - safeNumber(previousStats.donationsReceived);
            const trophyChanged = nextStats.trophies !== safeNumber(previousStats.trophies);
            const capitalChanged = nextStats.capitalContributions !== safeNumber(previousStats.capitalContributions);

            if (donationDelta > 0) {
                state.stats.donations[tag] = safeNumber(state.stats.donations[tag]) + donationDelta;
            }
            if (receivedDelta > 0) {
                state.stats.received[tag] = safeNumber(state.stats.received[tag]) + receivedDelta;
            }
            if (donationDelta > 0 || receivedDelta > 0 || trophyChanged || capitalChanged) {
                state.activity[tag] = now;
                delete state.notified.inactive[tag];
            }
        }

        state.snapshot.members[tag] = member;
        state.snapshot.memberStats[tag] = nextStats;
    }

    for (const [tag, member] of Object.entries(previousMembers)) {
        if (nextMembers[tag]) continue;
        const alreadyNotified = Boolean(state.stats.leftAt[tag]);
        state.stats.leftAt[tag] = now;
        if (!alreadyNotified && state.notify.joinLeave) {
            messages.push({
                text: prettyCard('➖', 'Anggota Keluar', [
                    `▸ ${boldName(member.name)} (${displayTag(member.tag)}) keluar dari clan.`
                ])
            });
        }
        delete state.notified.inactive[tag];
        delete state.snapshot.members[tag];
        delete state.snapshot.memberStats[tag];
    }

    const war = payload.war || { state: 'notInWar' };
    const currentWarId = warKey(war);
    const previousWarId = state.snapshot.warKey || '';
    const previousWarState = currentWarId && currentWarId === previousWarId ? state.snapshot.war?.state : 'notInWar';

    if (currentWarId && currentWarId !== previousWarId) {
        state.snapshot.seenAttacks = {};
    }

    if (['preparation', 'inWar'].includes(war.state)) {
        if (state.notify.war && !state.notified.warStarted[currentWarId]) {
            messages.push({
                text: prettyCard('⚔️', payload.cwl ? 'CWL War Dimulai' : 'War Dimulai', [
                    `▸ ${war.clan?.name || 'Clan'} vs ${war.opponent?.name || 'Lawan'}`,
                    `▸ ${war.teamSize || 0} vs ${war.teamSize || 0} • ${getAttacksPerMember(war)} serangan/anggota`,
                    ...warParticipationLines(war),
                    '',
                    ...warTimeLines(war)
                ])
            });
            state.notified.warStarted[currentWarId] = true;
        }

        if (
            state.notify.war &&
            war.state === 'inWar' &&
            previousWarState === 'preparation' &&
            !state.notified.warBattle[currentWarId]
        ) {
            messages.push({
                text: [
                    prettySection('🚨', `${payload.cwl ? 'CWL ' : ''}Battle Day Dimulai`),
                    '',
                    formatWar(war)
                ].join('\n')
            });
            state.notified.warBattle[currentWarId] = true;
        }

        for (const member of war.clan?.members || []) {
            const tag = normalizeTag(member.tag);
            for (const attack of memberAttacks(member)) {
                const key = `${currentWarId}|${tag}|${attack.order}`;
                if (!state.snapshot.seenAttacks[key]) {
                    state.snapshot.seenAttacks[key] = true;
                    state.stats.attacks[tag] = safeNumber(state.stats.attacks[tag]) + 1;
                    state.activity[tag] = now;
                    delete state.notified.inactive[tag];
                    if (state.notify.attacks && previousWarState !== 'notInWar') {
                        messages.push({ text: attackLabel(war, member, attack) });
                    }
                }
            }
        }

        const remaining = timeLeft(war.endTime);
        if (
            state.notify.war &&
            war.state === 'inWar' &&
            remaining > 0 &&
            remaining <= safeNumber(state.warReminderHours, 12) * 60 * 60 * 1000 &&
            !state.notified.warReminder[currentWarId]
        ) {
            const perMember = getAttacksPerMember(war);
            const stats = warParticipationStats(war);
            const missed = (war.clan?.members || []).filter(
                (member) => memberAttacks(member).length < perMember
            );
            messages.push({
                text: prettyCard('⏰', `${payload.cwl ? 'CWL ' : ''}Pengingat War`, [
                    `▸ Sisa waktu: ${formatDuration(remaining)}`,
                    `▸ Sudah serang: ${stats.attacked} • Belum: ${stats.notAttacked} • Serangan lengkap: ${stats.completed}/${stats.total}`,
                    '',
                    prettySection('😴', 'Belum Menyerang'),
                    ...(missed.length
                        ? missed.map((member) => `▸ ${boldName(member.name)} (${displayTag(member.tag)}) • ${memberAttacks(member).length}/${perMember}`)
                        : ['✅ Semua anggota sudah menyerang'])
                ])
            });
            state.notified.warReminder[currentWarId] = true;
        }
    }

    if (war.state === 'warEnded' && previousWarState !== 'warEnded') {
        if (state.notify.war && !state.notified.warEnded[currentWarId]) {
            messages.push({ text: formatWarResult(war, payload.cwl ? 'CWL War' : 'War') });
            state.notified.warEnded[currentWarId] = true;
        }
        if (currentWarId && !state.stats.warHistory.some((item) => item.key === currentWarId)) {
            state.stats.warHistory.push({
                key: currentWarId,
                at: now,
                clanStars: safeNumber(war.clan?.stars),
                opponentStars: safeNumber(war.opponent?.stars),
                clanDestruction: safeNumber(war.clan?.destructionPercentage),
                opponentDestruction: safeNumber(war.opponent?.destructionPercentage)
            });
            state.stats.warHistory = state.stats.warHistory.slice(-50);
        }
    }

    state.snapshot.war = war;
    state.snapshot.warKey = currentWarId;

    const raid = payload.raid || null;
    const currentRaidId = raidKey(raid);
    const previousRaidId = state.snapshot.raidKey || '';
    const previousRaidState = currentRaidId && currentRaidId === previousRaidId ? state.snapshot.raid?.state : '';

    if (currentRaidId && currentRaidId !== previousRaidId) {
        state.snapshot.seenRaidAttacks = {};
    }

    if (raid?.state === 'ongoing') {
        if (state.notify.raid && !state.notified.raidStarted[currentRaidId]) {
            messages.push({
                text: prettyCard('🏙️', 'Raid Weekend Dimulai', [
                    `🪙 Loot: ${raid.capitalTotalLoot || 0}`,
                    `⏳ Sisa: ${formatDuration(timeLeft(raid.endTime))}`
                ])
            });
            state.notified.raidStarted[currentRaidId] = true;
        }

        for (const member of raid.members || []) {
            const tag = normalizeTag(member.tag);
            for (const attack of memberAttacks(member)) {
                const key = `${currentRaidId}|${tag}|${attack.order}`;
                if (!state.snapshot.seenRaidAttacks[key]) {
                    state.snapshot.seenRaidAttacks[key] = true;
                    state.stats.raidAttacks[tag] = safeNumber(state.stats.raidAttacks[tag]) + 1;
                    state.activity[tag] = now;
                    delete state.notified.inactive[tag];
                    if (state.notify.raid && previousRaidState === 'ongoing') {
                        messages.push({ text: raidAttackLabel(member, attack) });
                    }
                }
            }
        }

        const remaining = timeLeft(raid.endTime);
        if (
            state.notify.raid &&
            remaining > 0 &&
            remaining <= safeNumber(state.warReminderHours, 12) * 60 * 60 * 1000 &&
            !state.notified.raidReminder[currentRaidId]
        ) {
            const limit = safeNumber(raid.attackLimit, 6) + safeNumber(raid.bonusAttackLimit, 0);
            const missed = (raid.members || []).filter((member) => memberAttacks(member).length < limit);
            if (missed.length) {
                messages.push({
                    text: prettyCard('⏰', 'Pengingat Raid Weekend', [
                        `▸ Sisa waktu: ${formatDuration(remaining)}`,
                        '',
                        prettySection('😴', 'Belum Menghabiskan Serangan'),
                        ...missed.map((member) => `▸ ${boldName(member.name)} (${displayTag(member.tag)}) • ${memberAttacks(member).length}/${limit}`)
                    ])
                });
            }
            state.notified.raidReminder[currentRaidId] = true;
        }
    }

    if (raid?.state === 'ended' && previousRaidState !== 'ended') {
        if (state.notify.raid && !state.notified.raidEnded[currentRaidId]) {
            messages.push({
                text: prettyCard('🏁', 'Raid Weekend Selesai', [
                    `🪙 Loot: ${raid.capitalTotalLoot || 0}`,
                    `⚔️ Serangan: ${raid.totalAttacks || 0}`,
                    `🏘️ District hancur: ${raid.enemyDistrictsDestroyed || 0}`,
                    `✅ Raid selesai: ${raid.raidsCompleted || 0}`
                ])
            });
            state.notified.raidEnded[currentRaidId] = true;
        }
    }

    state.snapshot.raid = raid || {};
    state.snapshot.raidKey = currentRaidId;

    if (state.notify.inactive) {
        const threshold = safeNumber(state.inactiveDays, 7) * DAY_MS;
        const inactive = members
            .map((member) => {
                const tag = normalizeTag(member.tag);
                const last = safeNumber(state.activity[tag], state.snapshot.initializedAt || now);
                return { member, tag, last };
            })
            .filter((row) => now - row.last >= threshold && !state.notified.inactive[row.tag]);
        if (inactive.length) {
            messages.push({
                text: prettyCard('😴', `Deteksi Anggota Pasif (≥ ${state.inactiveDays} hari)`, [
                    ...inactive.slice(0, 30).map((row) => `▸ ${boldName(row.member.name)} (${displayTag(row.member.tag)}) — ${formatDuration(now - row.last)}`)
                ])
            });
            for (const row of inactive) state.notified.inactive[row.tag] = now;
        }
    }

    state.lastClan = payload.clan ? {
        name: payload.clan.name,
        tag: payload.clan.tag,
        clanLevel: payload.clan.clanLevel,
        members: payload.clan.members,
        clanPoints: payload.clan.clanPoints
    } : state.lastClan;

    pruneNotified(state);
    return messages;
}

function pruneNotified(state) {
    for (const [key, value] of Object.entries(state.notified)) {
        const entries = Object.entries(value || {});
        if (entries.length <= 50) continue;
        state.notified[key] = Object.fromEntries(entries.slice(-50));
    }
}

module.exports = {
    CocApiError,
    DEFAULT_STATE,
    DEFAULT_BASE_URL,
    SETTING_KEY,
    getCocState,
    saveCocState,
    resetCocTracking,
    getApiConfig,
    isApiConfigured,
    normalizeTag,
    displayTag,
    encodeTag,
    smallCaps,
    prettyCard,
    prettySection,
    parseCocTime,
    formatDuration,
    formatDateTime,
    timeLeft,
    roleLabel,
    getClan,
    getClanMembers,
    getCurrentWar,
    getWarLog,
    getRaidSeasons,
    getPlayer,
    getLeagueGroup,
    getLeagueWar,
    findCwlWar,
    getCwlInfo,
    resolveCwlWar,
    getActiveWar,
    fetchClanBundle,
    processCocSnapshot,
    formatClanSummary,
    formatCwl,
    formatWarMembers,
    formatMembers,
    formatDonations,
    formatLeaderboard,
    formatInactive,
    formatWar,
    formatWarResult,
    formatRaid,
    formatEvents,
    formatPlayer,
    formatStatus,
    getLeaderboard
};

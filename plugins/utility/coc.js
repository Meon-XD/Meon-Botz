const {
    getCocState,
    saveCocState,
    resetCocTracking,
    isApiConfigured,
    normalizeTag,
    displayTag,
    roleLabel,
    getClan,
    getClanMembers,
    getRaidSeasons,
    getPlayer,
    getCwlInfo,
    getActiveWar,
    formatClanSummary,
    formatCwl,
    formatMembers,
    formatDonations,
    formatLeaderboard,
    formatInactive,
    formatWar,
    formatWarMembers,
    formatRaid,
    formatEvents,
    formatPlayer,
    formatStatus
} = require('../../src/lib/coc');
const { pollCocNow, wakeCocMonitor } = require('../../src/lib/cocMonitor');
const { pollCocNews, fetchLatestNews, formatNewsList, formatNews, wakeCocNewsMonitor } = require('../../src/lib/cocNews');

const pluginConfig = {
    name: 'coc',
    alias: ['clash', 'clashofclans'],
    category: 'utility',
    description: 'Clash of Clans read-only tracker & notifikasi',
    usage: '.coc <set|on|off|status|clan|members|war|raid|donasi|leaderboard|inactive|player|poll>',
    example: '.coc clan #ABC123',
    isOwner: false,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 3,
    limit: 0,
    isEnabled: true
};

function parseTarget(value) {
    const target = String(value || '').toLowerCase();
    if (['group', 'grup'].includes(target)) return 'group';
    if (['owner', 'bot'].includes(target)) return 'owner';
    if (['both', 'all'].includes(target)) return 'both';
    return null;
}

function parseNumber(value, fallback) {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
}

function requireOwner(m) {
    return Boolean(m.isOwner);
}


const ROLE_ORDER = ['leader', 'coLeader', 'admin', 'member'];

function truncateText(text, max) {
    const value = String(text || '').trim();
    return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function chunkArray(list, size) {
    const chunks = [];
    for (let index = 0; index < list.length; index += size) {
        chunks.push(list.slice(index, index + size));
    }
    return chunks;
}

function buildMemberSections(members, prefix) {
    const sections = [];
    const sorted = [...members].sort((a, b) => Number(b.trophies || 0) - Number(a.trophies || 0));

    for (const role of ROLE_ORDER) {
        const list = sorted.filter((member) => (member.role || 'member') === role);
        if (!list.length) continue;

        const chunks = chunkArray(list, 10);
        for (const [index, chunk] of chunks.entries()) {
            const label = roleLabel(role);
            const title = chunks.length > 1
                ? `${label} ${index + 1}/${chunks.length}`
                : label;

            sections.push({
                title,
                rows: chunk.map((member) => ({
                    title: truncateText(member.name || 'Unknown', 24),
                    description: truncateText(
                        `${displayTag(member.tag)} • ${label} • 🏆 ${member.trophies || 0} • TH${member.townHallLevel || '-'}`,
                        72
                    ),
                    id: `${prefix}coc player ${displayTag(member.tag)}`
                }))
            });
        }
    }

    return sections.slice(0, 10);
}

async function sendMemberList(sock, m, members, prefix) {
    const sections = buildMemberSections(members, prefix);
    const text = [
        `👥 *Anggota Clan* (${members.length})`,
        '',
        'Klik tombol *Pilih Member* di bawah, lalu pilih player untuk melihat profilnya.',
        'Setiap baris menampilkan nama, tag, pangkat, dan trophy.'
    ].join('\n');

    if (!sections.length) {
        await m.reply('Tidak ada anggota.');
        return;
    }

    try {
        await sock.sendMessage(m.chat, {
            text,
            footer: 'Pilih salah satu member untuk melihat profil.',
            nativeFlow: [{
                text: '👥 Pilih Member',
                sections
            }]
        });
    } catch {
        await m.reply(formatMembers(members));
    }
}

const WAR_MEMBER_MODES = [
    'belum', 'notattacked', 'belumwar',
    'sudah', 'attacked',
    'sisa', 'remaining',
    'semua', 'all', 'stats', 'statistik'
];

function buildWarButtons(prefix) {
    return [
        { text: '😴 Belum Serang', id: `${prefix}coc war belum` },
        { text: '✅ Sudah Serang', id: `${prefix}coc war sudah` },
        { text: '🎯 Sisa Serangan', id: `${prefix}coc war sisa` },
        { text: '📋 Statistik', id: `${prefix}coc war semua` }
    ];
}

async function sendWarMessage(sock, m, text, prefix, footer) {
    try {
        await sock.sendMessage(m.chat, {
            text,
            footer,
            nativeFlow: buildWarButtons(prefix)
        });
    } catch {
        await m.reply(text);
    }
}

async function handler(m, { sock, config }) {
    const args = m.args || [];
    const sub = (args[0] || '').toLowerCase();
    const state = getCocState();

    if (!sub) {
        await m.reply(formatStatus(state));
        return;
    }

    if (sub === 'help' || sub === 'bantuan') {
        await m.reply([
            '🏰 *Clash of Clans — Read Only*',
            '',
            '📊 *Lihat data*',
            '• `.coc status`',
            '• `.coc clan`',
            '• `.coc members` — daftar member (tombol pilih profil)',
            '• `.coc war` — skor & tombol detail serangan',
            '• `.coc war belum|sudah|sisa|semua` — status serangan member',
            '• `.coc cwl` — Clan War League (dengan tombol serangan)',
            '• `.coc raid`',
            '• `.coc events`',
            '• `.coc donasi`',
            '• `.coc leaderboard [donations|received|trophies|capital|attacks|raid|raidloot]`',
            '• `.coc inactive`',
            '• `.coc player <tag>`',
            '• `.coc news` — berita/event terbaru Clash of Clans',
            '',
            '⚙️ *Owner*',
            '• `.coc set clan <tag>`',
            '• `.coc set group here`',
            '• `.coc set target group|owner|both`',
            '• `.coc set notify group on|off`',
            '• `.coc set notify owner on|off`',
            '• `.coc set notify news on|off`',
            '• `.coc set interval <menit>`',
            '• `.coc set activeinterval <menit>`',
            '• `.coc set newsinterval <menit>`',
            '• `.coc set inactive <hari>`',
            '• `.coc set warreminder <jam>`',
            '• `.coc on` / `.coc off`',
            '• `.coc poll`',
            '• `.coc reset`',
            '',
            'ℹ️ Role Discord tidak tersedia. Clan Games tidak diekspos API resmi.'
        ].join('\n'));
        return;
    }

    if (sub === 'status') {
        await m.reply(formatStatus(state));
        return;
    }

    if (sub === 'on') {
        if (!requireOwner(m)) return m.reply(config.messages?.ownerOnly || '🚫 Command ini khusus owner!');
        if (!state.clanTag) return m.reply('❌ Atur clan tag dulu: `.coc set clan <tag>`');
        if (!isApiConfigured()) {
            return m.reply('❌ COC_API_TOKEN belum diisi di .env\n\nAPI resmi CoC butuh JWT dari developer.clashofclans.com yang di-whitelist ke IP publik bot.');
        }
        state.enabled = true;
        state.lastError = null;
        saveCocState(state);
        wakeCocMonitor(1000);
        await m.reply('✅ CoC tracking diaktifkan.\nNotifikasi otomatis akan berjalan sesuai polling.');
        return;
    }

    if (sub === 'off') {
        if (!requireOwner(m)) return m.reply(config.messages?.ownerOnly || '🚫 Command ini khusus owner!');
        state.enabled = false;
        saveCocState(state);
        await m.reply('✅ CoC tracking dinonaktifkan.');
        return;
    }

    if (sub === 'poll') {
        if (!requireOwner(m)) return m.reply(config.messages?.ownerOnly || '🚫 Command ini khusus owner!');
        if (!state.clanTag) return m.reply('❌ Atur clan tag dulu: `.coc set clan <tag>`');
        if (!isApiConfigured()) {
            return m.reply('❌ COC_API_TOKEN belum diisi di .env');
        }
        await m.reply('⏳ Memuat data clan...');
        try {
            const result = await pollCocNow({ sock, config, notify: true, force: true });
            await m.reply(result.summary || '✅ Poll selesai.');
        } catch (error) {
            await m.reply(`❌ ${error.message}`);
        }
        return;
    }

    if (sub === 'set') {
        if (!requireOwner(m)) return m.reply(config.messages?.ownerOnly || '🚫 Command ini khusus owner!');
        const key = (args[1] || '').toLowerCase();
        const value = args.slice(2).join(' ');

        if (!key) {
            await m.reply([
                '⚙️ *Pengaturan CoC*',
                '',
                '• `.coc set clan <tag>`',
                '• `.coc set group <jid>` atau `.coc set group here`',
                '• `.coc set target group|owner|both`',
                '• `.coc set notify group on|off`',
                '• `.coc set notify owner on|off`',
                '• `.coc set notify news on|off`',
                '• `.coc set interval <menit>` (minimal 1, saat santai)',
                '• `.coc set activeinterval <menit>` (saat war/raid)',
                '• `.coc set newsinterval <menit>` (berita/event)',
                '• `.coc set inactive <hari>`',
                '• `.coc set warreminder <jam>`',
                '• `.coc reset` (hapus tracking notifikasi & snapshot)'
            ].join('\n'));
            return;
        }

        if (key === 'clan' || key.startsWith('#')) {
            const clanValue = key.startsWith('#') ? [args[1], ...args.slice(2)].join(' ') : value;
            if (!clanValue) return m.reply('❌ Masukkan clan tag, contoh: `.coc set clan #ABC123`');
            const normalized = normalizeTag(clanValue);
            if (!normalized) return m.reply('❌ Clan tag tidak valid.');
            state.clanTag = normalized;
            resetCocTracking(state);
            saveCocState(state);
            wakeCocMonitor(500);
            await m.reply(`✅ Clan tag disimpan: ${displayTag(normalized)}\nTracking & notifikasi akan diinisialisasi ulang.`);
            return;
        }

        if (key === 'group') {
            if (!value) return m.reply('❌ Masukkan JID grup atau `here` untuk grup ini.');
            let groupJid = value.trim();
            if (groupJid === 'here' || groupJid === 'this') {
                if (!m.isGroup) return m.reply('❌ Jalankan di dalam grup atau berikan JID grup.');
                groupJid = m.chat;
            }
            if (!groupJid.includes('@g.us') && !groupJid.includes('@s.whatsapp.net')) {
                return m.reply('❌ Format JID tidak valid. Gunakan `groupJid@g.us` atau `here`.');
            }
            state.groupJid = groupJid;
            saveCocState(state);
            await m.reply(`✅ Target grup disimpan: ${groupJid}`);
            return;
        }

        if (key === 'target') {
            const target = parseTarget(value);
            if (!target) return m.reply('❌ Target tidak valid. Gunakan: group | owner | both');
            state.target = target;
            saveCocState(state);
            await m.reply(`✅ Target notifikasi: ${target}`);
            return;
        }

        if (key === 'notify' || key === 'notif') {
            const channel = (args[2] || '').toLowerCase();
            const flag = (args[3] || '').toLowerCase();
            if (!['group', 'grup', 'owner', 'news', 'berita'].includes(channel)) {
                return m.reply('❌ Format: `.coc set notify group|owner|news on|off`');
            }
            const enabled = ['on', 'true', '1', 'aktif'].includes(flag)
                ? true
                : ['off', 'false', '0', 'mati'].includes(flag)
                    ? false
                    : null;
            if (enabled === null) return m.reply('❌ Gunakan `on` atau `off`.');
            if (channel === 'news' || channel === 'berita') {
                state.notify = { ...(state.notify || {}), news: enabled };
                saveCocState(state);
                wakeCocNewsMonitor(100);
                await m.reply(`✅ Notifikasi berita/event: ${enabled ? '🟢 ON' : '🔴 OFF'}`);
                return;
            }
            const channelKey = channel === 'owner' ? 'owner' : 'group';
            state.notifyChannels = { group: true, owner: true, ...(state.notifyChannels || {}) };
            state.notifyChannels[channelKey] = enabled;
            saveCocState(state);
            await m.reply(`✅ Notifikasi ${channelKey}: ${enabled ? '🟢 ON' : '🔴 OFF'}`);
            return;
        }

        if (key === 'interval') {
            const interval = parseNumber(value, 0);
            if (interval < 1) return m.reply('❌ Interval minimal 1 menit.');
            state.intervalMinutes = Math.floor(interval);
            saveCocState(state);
            wakeCocMonitor(100);
            await m.reply(`✅ Interval polling normal: ${state.intervalMinutes} menit`);
            return;
        }

        if (key === 'activeinterval') {
            const interval = parseNumber(value, 0);
            if (interval < 1) return m.reply('❌ Interval minimal 1 menit.');
            state.activeIntervalMinutes = Math.floor(interval);
            saveCocState(state);
            wakeCocMonitor(100);
            await m.reply(`✅ Interval polling saat war/raid: ${state.activeIntervalMinutes} menit`);
            return;
        }

        if (key === 'newsinterval') {
            const interval = parseNumber(value, 0);
            if (interval < 5) return m.reply('❌ Interval berita minimal 5 menit.');
            state.newsIntervalMinutes = Math.floor(interval);
            saveCocState(state);
            wakeCocNewsMonitor(100);
            await m.reply(`✅ Interval cek berita/event: ${state.newsIntervalMinutes} menit`);
            return;
        }

        if (key === 'inactive') {
            const days = parseNumber(value, 0);
            if (days < 1) return m.reply('❌ Ambang pasif minimal 1 hari.');
            state.inactiveDays = Math.floor(days);
            saveCocState(state);
            await m.reply(`✅ Ambang pasif: ${state.inactiveDays} hari`);
            return;
        }

        if (key === 'warreminder') {
            const hours = parseNumber(value, 0);
            if (hours < 1) return m.reply('❌ Pengingat minimal 1 jam.');
            state.warReminderHours = Math.floor(hours);
            saveCocState(state);
            await m.reply(`✅ Pengingat war/raid: ${state.warReminderHours} jam sebelum selesai`);
            return;
        }

        await m.reply('❌ Pengaturan tidak dikenal.');
        return;
    }

    if (sub === 'reset') {
        if (!requireOwner(m)) return m.reply(config.messages?.ownerOnly || '🚫 Command ini khusus owner!');
        resetCocTracking(state);
        saveCocState(state);
        await m.reply('✅ Snapshot & tracking notifikasi CoC di-reset.');
        return;
    }

    if (!isApiConfigured()) {
        return m.reply('❌ COC_API_TOKEN belum diisi di .env\n\nAPI resmi CoC butuh JWT dari developer.clashofclans.com yang di-whitelist ke IP publik bot.');
    }
    if (!state.clanTag) {
        return m.reply('❌ Clan tag belum diatur. Owner bisa pakai: `.coc set clan <tag>`');
    }

    try {
        if (sub === 'clan') {
            const clan = await getClan(state.clanTag);
            await m.reply(formatClanSummary(clan));
            return;
        }

        if (sub === 'members') {
            const members = await getClanMembers(state.clanTag);
            const prefix = m.prefix || config.command?.prefix || '.';
            await sendMemberList(sock, m, members, prefix);
            return;
        }

        if (sub === 'donasi') {
            const members = await getClanMembers(state.clanTag);
            await m.reply(formatDonations(members));
            return;
        }

        if (sub === 'leaderboard') {
            const metric = args[1] || 'donations';
            const members = await getClanMembers(state.clanTag);
            await m.reply(formatLeaderboard(members, state, metric));
            return;
        }

        if (sub === 'inactive') {
            const members = await getClanMembers(state.clanTag);
            await m.reply(formatInactive(state, members));
            return;
        }

        if (sub === 'war') {
            const prefix = m.prefix || config.command?.prefix || '.';
            const mode = (args[1] || '').toLowerCase();
            const { war } = await getActiveWar(state.clanTag, state.snapshot?.cwl || {});

            if (!war || war.state === 'notInWar') {
                await m.reply('⚔️ Clan tidak sedang dalam war / CWL.');
                return;
            }

            if (mode && WAR_MEMBER_MODES.includes(mode)) {
                await m.reply(formatWarMembers(war, mode));
                return;
            }

            await sendWarMessage(
                sock,
                m,
                formatWar(war),
                prefix,
                'Pilih detail serangan member lewat tombol di bawah.'
            );
            return;
        }

        if (sub === 'cwl' || sub === 'league' || sub === 'liga') {
            const prefix = m.prefix || config.command?.prefix || '.';
            const mode = (args[1] || '').toLowerCase();

            try {
                const info = await getCwlInfo(state.clanTag);

                if (mode && WAR_MEMBER_MODES.includes(mode) && info.war) {
                    await m.reply(formatWarMembers(info.war, mode));
                    return;
                }

                await sendWarMessage(
                    sock,
                    m,
                    formatCwl(info),
                    prefix,
                    'Pilih detail serangan member lewat tombol di bawah.'
                );
            } catch (error) {
                if (error.status === 404) {
                    await m.reply('⚔️ Clan tidak sedang mengikuti Clan War League.');
                    return;
                }
                throw error;
            }
            return;
        }

        if (sub === 'raid') {
            const raids = await getRaidSeasons(state.clanTag, 2);
            const raid = raids.find((item) => item.state === 'ongoing') || raids[0] || null;
            await m.reply(formatRaid(raid));
            return;
        }

        if (sub === 'news' || sub === 'berita') {
            if (args[1] === 'check' || args[1] === 'poll') {
                if (!requireOwner(m)) return m.reply(config.messages?.ownerOnly || '🚫 Command ini khusus owner!');
                await m.reply('⏳ Memeriksa berita terbaru...');
                try {
                    const result = await pollCocNews({ sock, config, notify: true, force: true });
                    const count = result.newItems?.length || 0;
                    await m.reply(count ? `✅ ${count} berita baru dikirim.` : '✅ Tidak ada berita baru.');
                } catch (error) {
                    await m.reply(`❌ ${error.message}`);
                }
                return;
            }
            await m.reply('⏳ Mengambil berita terbaru...');
            try {
                const items = await fetchLatestNews(3);
                await m.reply(formatNewsList(items));
            } catch (error) {
                await m.reply(`❌ ${error.message}`);
            }
            return;
        }

        if (sub === 'events') {
            const raids = await getRaidSeasons(state.clanTag, 2);
            const raid = raids.find(item => item.state === 'ongoing') || raids[0] || null;
            await m.reply(formatEvents(state, raid));
            return;
        }

        if (sub === 'player') {
            if (!args[1]) return m.reply('❌ Masukkan tag player, contoh: `.coc player #ABC123`');
            const player = await getPlayer(args[1]);
            await m.reply(formatPlayer(player));
            return;
        }

        await m.reply(formatStatus(state));
    } catch (error) {
        await m.reply(`❌ ${error.message}`);
    }
}

module.exports = {
    config: pluginConfig,
    handler
};

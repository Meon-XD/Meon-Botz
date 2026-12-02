/**
 * @file plugins/main/menu.js
 * @description Plugin menu dengan tombol dan submenu per kategori
 * @author Ourin-AI Team
 * @version 7.0.0
 */

const { formatUptime, getTimeGreeting } = require('../../src/lib/formatter');
const { getCommandsByCategory, getCategories, getPluginCount } = require('../../src/lib/plugins');

const pluginConfig = {
    name: 'menu',
    alias: [
        'help', 'bantuan', 'commands', 'm',
        'allmenu', 'gamemenu', 'funmenu', 'cocmenu', 'utilitymenu',
        'toolsmenu', 'downloadmenu', 'searchmenu', 'groupmenu',
        'ownermenu', 'mainmenu', 'infomenu'
    ],
    category: 'main',
    description: 'Menampilkan menu utama bot',
    usage: '.menu',
    example: '.allmenu',
    isOwner: false,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 3,
    limit: 0,
    isEnabled: true
};

const CATEGORY_META = {
    owner: { emoji: '👑', title: 'OWNER' },
    main: { emoji: '🏠', title: 'MAIN' },
    utility: { emoji: '🔧', title: 'UTILITY' },
    tools: { emoji: '🛠️', title: 'TOOLS' },
    fun: { emoji: '🎉', title: 'FUN' },
    game: { emoji: '🎮', title: 'GAME' },
    download: { emoji: '📥', title: 'DOWNLOAD' },
    search: { emoji: '🔍', title: 'SEARCH' },
    group: { emoji: '👥', title: 'GROUP' },
    info: { emoji: 'ℹ️', title: 'INFO' },
    media: { emoji: '🎬', title: 'MEDIA' },
    ai: { emoji: '🤖', title: 'AI' },
    sticker: { emoji: '🖼️', title: 'STICKER' }
};

const CATEGORY_ORDER = [
    'owner', 'main', 'utility', 'tools', 'fun', 'game',
    'download', 'search', 'group', 'info', 'media', 'ai', 'sticker'
];

const COC_PUBLIC = [
    'status', 'clan', 'members', 'war', 'cwl', 'raid', 'events', 'news',
    'donasi', 'leaderboard [metrik]', 'inactive', 'player <tag>'
];

const COC_OWNER = [
    'on / off', 'poll',
    'set clan <tag>', 'set #<tag>', 'set group here',
    'set target group|owner|both',
    'set notify group|owner|news on|off',
    'set interval <menit>', 'set activeinterval <menit>',
    'set newsinterval <menit>',
    'set inactive <hari>', 'set warreminder <jam>', 'reset'
];

function formatTime(date) {
    return date.toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
    });
}

function formatDateShort(date) {
    const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    return `${days[date.getDay()]}, ${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

function buildCocLines(prefix, isOwner) {
    const lines = ['╭─「 🏰 *CLASH OF CLANS* 」'];
    for (const cmd of COC_PUBLIC) {
        lines.push(`│ • ${prefix}coc ${cmd}`);
    }
    if (isOwner) {
        for (const cmd of COC_OWNER) {
            lines.push(`│ • ${prefix}coc ${cmd}`);
        }
    }
    lines.push('╰────────────');
    return lines;
}

function buildCategoryLines(prefix, category, commands) {
    const meta = CATEGORY_META[category] || { emoji: '📋', title: category.toUpperCase() };
    const lines = [`╭─「 ${meta.emoji} *${meta.title}* 」`];
    for (const cmd of commands) {
        lines.push(`│ • ${prefix}${cmd}`);
    }
    lines.push('╰────────────');
    return lines;
}

function getMenuButtons(prefix, isOwner) {
    const defs = [
        { cmd: 'allmenu', text: '📋 All Menu' },
        { cmd: 'gamemenu', text: '🎮 Game' },
        { cmd: 'funmenu', text: '🎉 Fun' },
        { cmd: 'cocmenu', text: '🏰 CoC' },
        { cmd: 'utilitymenu', text: '🔧 Utility' },
        { cmd: 'toolsmenu', text: '🛠️ Tools' },
        { cmd: 'downloadmenu', text: '📥 Download' },
        { cmd: 'searchmenu', text: '🔍 Search' },
        { cmd: 'groupmenu', text: '👥 Group' },
        isOwner
            ? { cmd: 'ownermenu', text: '👑 Owner' }
            : { cmd: 'infomenu', text: 'ℹ️ Info' }
    ];
    return defs.map((item) => ({ text: item.text, id: `${prefix}${item.cmd}` }));
}

function buildOverview(m, botConfig, db, uptime) {
    const prefix = botConfig.command?.prefix || '.';
    const now = new Date();
    const totalCommands = getPluginCount();

    let role = '👤 User';
    if (m.isOwner) role = '👑 Owner';
    else if (m.isPremium) role = '💎 Premium';

    const user = db.getUser(m.sender);
    const botName = botConfig.bot?.name || 'Meon Bot';

    return [
        `Halo, *${m.pushName}* 👋`,
        `${getTimeGreeting()}, selamat datang di *${botName}*.`,
        '',
        '╭─「 🤖 *BOT INFO* 」',
        `│ • Nama: ${botName}`,
        `│ • Versi: v${botConfig.bot?.version || '2.0.0'}`,
        `│ • Mode: ${(botConfig.mode || 'public').toUpperCase()}`,
        `│ • Prefix: ${prefix}`,
        `│ • Uptime: ${formatUptime(uptime)}`,
        `│ • Total Command: ${totalCommands}`,
        '╰────────────',
        '',
        '╭─「 👤 *USER INFO* 」',
        `│ • Nama: ${m.pushName}`,
        `│ • Role: ${role}`,
        `│ • Limit: ${user?.limit ?? 25}`,
        `│ • Waktu: ${formatTime(now)} WIB`,
        `│ • Tanggal: ${formatDateShort(now)}`,
        '╰────────────',
        '',
        'Tekan tombol di bawah, atau ketik:',
        `• ${prefix}allmenu — semua command`,
        `• ${prefix}toolsmenu — alat, kirim ke channel & cek ID`,
        `• ${prefix}downloadmenu — ytmp4, ytmp3 & play audio`,
        `• ${prefix}groupmenu — command grup & cek ID grup`,
        `• ${prefix}server — kontrol & info server Minecraft`,
        `• ${prefix}cocmenu — menu Clash of Clans`,
        `• ${prefix}gamemenu — menu game`,
        `• ${prefix}funmenu — menu fun`,
        '',
        '╭─「 🔗 *AUTO JOIN GRUP* 」',
        `│ • ${prefix}join <nomor|nama> — masuk ke grup`,
        `│ • ${prefix}setjoin <nama> — simpan grup ini`,
        `│ • ${prefix}create join <nama> — buat auto-join`,
        `│ • ${prefix}listjoin — daftar grup`,
        `│ • ${prefix}rvo — buka pesan view once`,
        '╰────────────'
    ].join('\n');
}

function buildAllMenu(prefix, isOwner, commandsByCategory) {
    const lines = ['📋 *ALL MENU*', ''];

    for (const category of CATEGORY_ORDER) {
        if (category === 'owner' && !isOwner) continue;
        const commands = commandsByCategory[category] || [];
        if (!commands.length) continue;
        lines.push(...buildCategoryLines(prefix, category, commands), '');
    }

    lines.push(...buildCocLines(prefix, isOwner));
    lines.push('');
    lines.push(`Ketik ${prefix}menu untuk kembali ke menu utama.`);
    return lines.join('\n');
}

function buildCategoryMenu(prefix, category, isOwner, commandsByCategory) {
    const commands = commandsByCategory[category] || [];
    const meta = CATEGORY_META[category] || { emoji: '📋', title: category.toUpperCase() };
    const lines = [`${meta.emoji} *${meta.title} MENU*`, ''];

    if (!commands.length) {
        lines.push('Belum ada command di kategori ini.');
    } else {
        lines.push(...buildCategoryLines(prefix, category, commands));
    }

    if (category === 'group') {
        lines.push('');
        lines.push('╭─「 🛡️ *ANTI SPAM* 」');
        lines.push(`│ • ${prefix}antispam status — cek pengaturan`);
        lines.push(`│ • ${prefix}antispam on|off — semua proteksi`);
        lines.push(`│ • ${prefix}antispam link|virus|virtext on|off`);
        lines.push(`│ • ${prefix}antispam action delete|deletekick|kick`);
        lines.push(`│ • ${prefix}antispam dm on|off — pesan pribadi`);
        lines.push('╰────────────');
        lines.push('');
        lines.push('╭─「 🔗 *AUTO JOIN* 」');
        lines.push(`│ • ${prefix}setjoin <nama> — simpan grup ini (admin/owner/premium)`);
        lines.push(`│ • ${prefix}create join <nama> — sama seperti setjoin`);
        lines.push(`│ • ${prefix}join <nomor|nama> — user masuk ke grup`);
        lines.push(`│ • ${prefix}listjoin — daftar auto-join`);
        lines.push(`│ • ${prefix}deljoin <nama> — hapus auto-join`);
        lines.push(`│ • ${prefix}rvo — buka media view once (reply pesan)`);
        lines.push('╰────────────');
    }

    lines.push('');
    lines.push(`Ketik ${prefix}allmenu untuk semua menu.`);
    return lines.join('\n');
}

function buildCocMenu(prefix, isOwner) {
    return [
        '🏰 *COC MENU*',
        '',
        ...buildCocLines(prefix, isOwner),
        '',
        `Ketik ${prefix}allmenu untuk semua menu.`
    ].join('\n');
}

async function sendWithButtons(sock, m, text, buttons, footer) {
    try {
        await sock.sendMessage(m.chat, {
            text,
            footer,
            nativeFlow: buttons
        });
    } catch {
        await m.reply(text);
    }
}

async function handler(m, { sock, config: botConfig, db, uptime }) {
    const prefix = botConfig.command?.prefix || '.';
    const command = String(m.command || 'menu').toLowerCase();
    const categories = getCategories();
    const commandsByCategory = getCommandsByCategory();

    const target = command.endsWith('menu') && command !== 'menu'
        ? command.slice(0, -4)
        : null;

    if (!target) {
        const text = buildOverview(m, botConfig, db, uptime);
        const footer = `© ${new Date().getFullYear()} ${botConfig.bot?.name || 'Meon Bot'}`;
        await sendWithButtons(sock, m, text, getMenuButtons(prefix, m.isOwner), footer);
        return;
    }

    if (target === 'all') {
        const text = buildAllMenu(prefix, m.isOwner, commandsByCategory);
        await sendWithButtons(sock, m, text, [
            { text: '🏠 Menu Utama', id: `${prefix}menu` },
            { text: '🏰 CoC', id: `${prefix}cocmenu` }
        ], 'Ketik menu untuk kembali.');
        return;
    }

    if (target === 'coc') {
        const text = buildCocMenu(prefix, m.isOwner);
        await sendWithButtons(sock, m, text, [
            { text: '📋 All Menu', id: `${prefix}allmenu` },
            { text: '🏠 Menu Utama', id: `${prefix}menu` }
        ], 'Ketik menu untuk kembali.');
        return;
    }

    if (target === 'owner' && !m.isOwner) {
        await m.reply(botConfig.messages?.ownerOnly || '🚫 Command ini khusus owner!');
        return;
    }

    if (!categories.includes(target)) {
        await m.reply(`❌ Menu *${target}* tidak ditemukan.\nKetik ${prefix}allmenu untuk melihat semua menu.`);
        return;
    }

    const text = buildCategoryMenu(prefix, target, m.isOwner, commandsByCategory);
    await sendWithButtons(sock, m, text, [
        { text: '📋 All Menu', id: `${prefix}allmenu` },
        { text: '🏠 Menu Utama', id: `${prefix}menu` }
    ], 'Ketik menu untuk kembali.');
}

module.exports = {
    config: pluginConfig,
    handler
};

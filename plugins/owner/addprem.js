/**
 * @file plugins/owner/addprem.js
 * @description Menambahkan user premium secara permanen
 * @author Ourin-AI Team
 * @version 1.0.0
 */

const pluginConfig = {
    name: 'addprem',
    alias: ['addpremium', 'premadd'],
    category: 'owner',
    description: 'Menambahkan user premium',
    usage: '.addprem <nomor>',
    example: '.addprem 6281234567890',
    isOwner: true,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 3,
    limit: 0,
    isEnabled: true
};

function normalizeNumber(value) {
    let number = String(value || '').replace(/[^0-9]/g, '');
    if (number.startsWith('0')) number = '62' + number.slice(1);
    else if (number.startsWith('8')) number = '62' + number;
    return number;
}

function targetNumber(m) {
    if (m.mentionedJid?.length) return m.mentionedJid[0];
    if (m.quoted?.sender) return m.quoted.sender;
    return (m.text || '').trim().split(/\s+/)[0] || '';
}

async function handler(m, { db }) {
    const number = normalizeNumber(targetNumber(m));

    if (number.length < 8 || number.length > 15) {
        await m.reply(`💎 *Tambah Premium*\n\nContoh:\n${m.prefix}addprem 6281234567890\n${m.prefix}addprem (reply/mention user)`);
        await m.react('❓');
        return;
    }

    const user = db.getUser(number);
    if (user?.isPremium) {
        await m.reply(`💎 ${number} sudah menjadi premium user.`);
        await m.react('ℹ️');
        return;
    }

    db.setUser(number, { isPremium: true });
    await m.reply(`✅ Berhasil menambahkan premium:\n📱 ${number}`);
    await m.react('✅');
}

module.exports = { config: pluginConfig, handler };

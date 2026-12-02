/**
 * @file plugins/owner/delprem.js
 * @description Menghapus status premium user
 * @author Ourin-AI Team
 * @version 1.0.0
 */

const pluginConfig = {
    name: 'delprem',
    alias: ['delpremium', 'premdel'],
    category: 'owner',
    description: 'Menghapus status premium user',
    usage: '.delprem <nomor>',
    example: '.delprem 6281234567890',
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
        await m.reply(`💎 *Hapus Premium*\n\nContoh:\n${m.prefix}delprem 6281234567890\n${m.prefix}delprem (reply/mention user)`);
        await m.react('❓');
        return;
    }

    const user = db.getUser(number);
    if (!user?.isPremium) {
        await m.reply(`ℹ️ ${number} bukan premium user.`);
        await m.react('ℹ️');
        return;
    }

    db.setUser(number, { isPremium: false });
    await m.reply(`✅ Status premium dihapus:\n📱 ${number}`);
    await m.react('✅');
}

module.exports = { config: pluginConfig, handler };

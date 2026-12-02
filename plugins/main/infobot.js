/**
 * @file plugins/main/infobot.js
 * @description Plugin untuk menampilkan informasi lengkap bot dengan context info
 * @author Ourin-AI Team
 * @version 2.0.0
 */

const config = require('../../config');
const { formatUptime } = require('../../src/lib/formatter');
const { getPluginCount } = require('../../src/lib/plugins');
const { getDatabase } = require('../../src/lib/database');
const fs = require('fs');
const path = require('path');

/**
 * Konfigurasi plugin infobot
 * @type {import('../../src/lib/plugins').PluginConfig}
 */
const pluginConfig = {
    name: 'infobot',
    alias: ['botinfo', 'info', 'about'],
    category: 'main',
    description: 'Menampilkan informasi lengkap tentang bot',
    usage: '.infobot',
    example: '.infobot',
    isOwner: false,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 5,
    limit: 0,
    isEnabled: true
};

/**
 * Handler untuk command infobot
 * @param {Object} m - Serialized message
 * @param {Object} context - Handler context
 * @returns {Promise<void>}
 */
async function handler(m, { sock, config: botConfig, db, uptime }) {
    const uptimeFormatted = formatUptime(uptime);
    const totalUsers = db.getUserCount();
    const totalCommands = getPluginCount();
    
    const stats = db.getStats();
    const userStatus = m.isOwner ? 'Owner' : m.isPremium ? 'Premium' : 'Free User';
    const statusEmoji = m.isOwner ? '👑' : m.isPremium ? '💎' : '🆓';
    
    let infoText = '';
    
    infoText += `┌──「 🤖 *INFORMASI BOT* 」\n`;
    infoText += `│  ◦ \`Nama\`: ${botConfig.bot?.name || 'Ourin-AI'}\n`;
    infoText += `│  ◦ \`Versi\`: ${botConfig.bot?.version || '1.0.0'}\n`;
    infoText += `│  ◦ \`Developer\`: ${botConfig.bot?.developer || 'Ourin Team'}\n`;
    infoText += `│  ◦ \`Owner\`: ${botConfig.owner?.name || 'Owner'}\n`;
    infoText += `│  ◦ \`Mode\`: ${(botConfig.mode || 'public').charAt(0).toUpperCase() + (botConfig.mode || 'public').slice(1)}\n`;
    infoText += `│  ◦ \`Prefix\`: [ ${botConfig.command?.prefix || '.'} ]\n`;
    infoText += `│  ◦ \`Library\`: Baileys MD\n`;
    infoText += `│  ◦ \`Platform\`: Node.js\n`;
    infoText += `└────────────────\n\n`;
    
    infoText += `┌──「 📊 *STATISTIK* 」\n`;
    infoText += `│  ◦ \`Uptime\`: ${uptimeFormatted}\n`;
    infoText += `│  ◦ \`Total Users\`: ${totalUsers}\n`;
    infoText += `│  ◦ \`Total Fitur\`: ${totalCommands}\n`;
    infoText += `│  ◦ \`CMD Executed\`: ${stats.commandsExecuted || 0}\n`;
    infoText += `└────────────────\n\n`;
    
    infoText += `┌──「 💻 *RUNTIME* 」\n`;
    infoText += `│  ◦ \`RAM\`: ${(process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2)} MB\n`;
    infoText += `│  ◦ \`Node\`: ${process.version}\n`;
    infoText += `│  ◦ \`Status\`: Online \n`;
    infoText += `└────────────────`;
    
    let thumbnail = null;
    try {
        const logoFile = path.resolve(process.cwd(), botConfig.logo?.file || './assets/logo-preview.jpg');
        if (fs.existsSync(logoFile)) thumbnail = fs.readFileSync(logoFile);
    } catch {
        thumbnail = null;
    }

    const contextInfo = {
        mentionedJid: [m.sender],
        forwardingScore: 999,
        isForwarded: true,
        externalAdReply: {
            showAdAttribution: true,
            title: `${botConfig.bot?.name || 'Meon Bot'} `,
            body: `${statusEmoji} ${userStatus} • v${botConfig.bot?.version || '2.0.0'}`,
            mediaType: 1,
            renderLargerThumbnail: true,
            thumbnail,
            sourceUrl: botConfig.bot?.website || '',
            previewType: 'PHOTO'
        }
    };
    
    await sock.sendMessage(m.chat, {
        text: infoText,
        contextInfo: contextInfo
    }, {
        quoted: m.raw
    });
}

module.exports = {
    config: pluginConfig,
    handler
};

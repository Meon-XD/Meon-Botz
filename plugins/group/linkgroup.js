const pluginConfig = {
    name: 'linkgroup',
    alias: [],
    category: 'group',
    description: 'Tautan undangan grup',
    usage: '!linkgroup',
    example: '!linkgroup',
    cooldown: 5,
    limit: 0,
    isGroup: true,
    isEnabled: true
};

async function handler(m, { sock }) {
    if (!m.isAdmin && !m.isOwner) {
        await m.react('❌');
        return;
    }
    if (!m.isBotAdmin) {
        await m.react('❌');
        return;
    }
    try {
        const code = await sock.groupInviteCode(m.chat);
        await m.reply(`🔗 *Tautan undangan grup*\nhttps://chat.whatsapp.com/${code}`);
    } catch (error) {
        console.error('[linkgroup]', error.message);
        await m.react('❌');
    }
}

module.exports = { config: pluginConfig, handler };

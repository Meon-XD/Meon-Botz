const { guardGroupManager } = require('./_groupSettings');

const pluginConfig = {
    name: 'resetlink',
    alias: ['revokelink', 'resetlinkgc'],
    category: 'group',
    description: 'Reset link undangan grup',
    usage: '!resetlink',
    example: '!resetlink',
    cooldown: 5,
    limit: 0,
    isGroup: true,
    isEnabled: true
};

async function handler(m, { sock }) {
    if (!(await guardGroupManager(m))) return;
    try {
        const code = await sock.groupRevokeInvite(m.chat);
        await m.reply(`🔗 Link undangan baru:\nhttps://chat.whatsapp.com/${code}`);
    } catch (error) {
        console.error('[resetlink]', error.message);
        await m.reply('❌ Gagal mereset link undangan.');
    }
}

module.exports = { config: pluginConfig, handler };

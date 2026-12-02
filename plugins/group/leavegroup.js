const pluginConfig = {
    name: 'leavegroup',
    alias: ['leavegc', 'keluargrup'],
    category: 'group',
    description: 'Bot keluar dari grup (owner only)',
    usage: '!leavegroup',
    example: '!leavegroup',
    isOwner: true,
    cooldown: 5,
    limit: 0,
    isGroup: true,
    isEnabled: true
};

async function handler(m, { sock }) {
    try {
        await m.reply('👋 Bot akan keluar dari grup ini.');
        await sock.groupLeave(m.chat);
    } catch (error) {
        console.error('[leavegroup]', error.message);
        await m.reply('❌ Gagal keluar dari grup.');
    }
}

module.exports = { config: pluginConfig, handler };

const pluginConfig = {
    name: 'hidetag',
    alias: [],
    category: 'group',
    description: 'Mention tersembunyi ke semua anggota',
    usage: '!hidetag [pesan]',
    example: '!hidetag Info penting',
    cooldown: 10,
    limit: 0,
    isGroup: true,
    isEnabled: true
};

async function handler(m, { sock }) {
    if (!m.isAdmin && !m.isOwner) {
        await m.react('❌');
        return;
    }
    const mentions = m.groupMembers.map((p) => p.id);
    await sock.sendMessage(m.chat, {
        text: m.text || '👋',
        mentions
    }, { quoted: m.raw });
}

module.exports = { config: pluginConfig, handler };

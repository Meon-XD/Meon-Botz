const pluginConfig = {
    name: 'tagall',
    alias: [],
    category: 'group',
    description: 'Mention semua anggota grup',
    usage: '!tagall [pesan]',
    example: '!tagall Rapat malam ini',
    cooldown: 10,
    limit: 0,
    isGroup: true,
    isEnabled: true
};

async function handler(m, { sock, config }) {
    if (!m.isAdmin && !m.isOwner) {
        await m.react('❌');
        return;
    }
    const mentions = m.groupMembers.map((p) => p.id);
    const list = mentions.map((id, i) => `${i + 1}. @${id.split('@')[0]}`).join('\n');
    await sock.sendMessage(m.chat, {
        text: `📢 *TAG ALL* — ${config.bot?.name || 'Meon Bot'}\n${m.text ? `💬 ${m.text}\n` : ''}\n${list}`,
        mentions
    }, { quoted: m.raw });
}

module.exports = { config: pluginConfig, handler };

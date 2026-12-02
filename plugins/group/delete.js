const pluginConfig = {
    name: 'delete',
    alias: ['del'],
    category: 'group',
    description: 'Hapus pesan yang di-reply',
    usage: 'Reply pesan dengan !delete',
    example: '!delete',
    cooldown: 3,
    limit: 0,
    isEnabled: true
};

async function handler(m, { sock }) {
    const quoted = m.quoted;
    if (!quoted?.id || !quoted?.sender) {
        await m.react('❓');
        return;
    }

    if (m.isGroup && !m.isBotAdmin && !m.isOwner) {
        await m.react('❌');
        return;
    }

    const botNum = (sock.user?.id || '').split(':')[0].split('@')[0];
    const senderNum = quoted.sender.split('@')[0].split(':')[0];

    try {
        await sock.sendMessage(m.chat, {
            delete: {
                remoteJid: m.chat,
                fromMe: senderNum === botNum,
                id: quoted.id,
                participant: quoted.sender
            }
        });
        await m.react('✅');
    } catch (error) {
        console.error('[delete]', error.message);
        await m.react('❌');
    }
}

module.exports = { config: pluginConfig, handler };

const pluginConfig = {
    name: 'adminlist',
    alias: ['listadmin', 'admins'],
    category: 'group',
    description: 'Daftar admin grup',
    usage: '!adminlist',
    example: '!adminlist',
    cooldown: 5,
    limit: 0,
    isGroup: true,
    isEnabled: true
};

function number(id) {
    return String(id || '').split('@')[0].split(':')[0];
}

async function handler(m) {
    const admins = (m.groupMembers || []).filter((p) => p.admin);
    if (!admins.length) {
        await m.reply('ℹ️ Grup ini belum memiliki admin.');
        return;
    }

    const list = admins.map((p, i) => {
        const role = p.admin === 'superadmin' ? '👑' : '🛡️';
        return `${i + 1}. ${role} @${number(p.id)}`;
    }).join('\n');

    await m.reply(`🛡️ *DAFTAR ADMIN*\n\n${list}`, {
        mentions: admins.map((p) => p.id)
    });
}

module.exports = { config: pluginConfig, handler };

const { memberAction } = require('./_member');

const pluginConfig = {
    name: 'promote',
    alias: [],
    category: 'group',
    description: 'Jadikan anggota admin',
    usage: '!promote @anggota',
    example: '!promote @628xxx',
    cooldown: 5,
    limit: 0,
    isGroup: true,
    isEnabled: true
};

async function handler(m, { sock }) {
    await memberAction(m, sock, 'promote');
}

module.exports = { config: pluginConfig, handler };

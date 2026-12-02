const { memberAction } = require('./_member');

const pluginConfig = {
    name: 'kick',
    alias: [],
    category: 'group',
    description: 'Keluarkan anggota grup',
    usage: '!kick @anggota',
    example: '!kick @628xxx',
    cooldown: 5,
    limit: 0,
    isGroup: true,
    isEnabled: true
};

async function handler(m, { sock }) {
    await memberAction(m, sock, 'remove');
}

module.exports = { config: pluginConfig, handler };

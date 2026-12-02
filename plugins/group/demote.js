const { memberAction } = require('./_member');

const pluginConfig = {
    name: 'demote',
    alias: [],
    category: 'group',
    description: 'Turunkan admin',
    usage: '!demote @anggota',
    example: '!demote @628xxx',
    cooldown: 5,
    limit: 0,
    isGroup: true,
    isEnabled: true
};

async function handler(m, { sock }) {
    await memberAction(m, sock, 'demote');
}

module.exports = { config: pluginConfig, handler };

const { memberAction } = require('./_member');

const pluginConfig = {
    name: 'add',
    alias: ['tambah'],
    category: 'group',
    description: 'Tambahkan anggota ke grup',
    usage: '!add 628xxx atau reply/mention',
    example: '!add 6281234567890',
    cooldown: 5,
    limit: 0,
    isGroup: true,
    isAdmin: true,
    isBotAdmin: true,
    isEnabled: true
};

async function handler(m, { sock }) {
    await memberAction(m, sock, 'add');
}

module.exports = { config: pluginConfig, handler };

const { sendNativeGame } = require('../../src/lib/htmlGames');

const pluginConfig = {
    name: 'catur',
    alias: [],
    category: 'game',
    description: 'Catur mini app HTML di WhatsApp',
    usage: '.catur',
    example: '.catur',
    isOwner: false,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 3,
    limit: 0,
    isEnabled: true
};

async function handler(m, { sock }) {
    await sendNativeGame(m, sock, 'catur');
}

module.exports = { config: pluginConfig, handler };

const pluginConfig = {
    name: 'koin',
    alias: ['coin'],
    category: 'fun',
    description: 'Lempar koin',
    usage: '!koin',
    example: '!koin',
    cooldown: 3,
    limit: 0,
    isEnabled: true
};

let mod;
const load = async () => (mod ||= await import('../../src/lib/games.mjs'));

async function handler(m) {
    const { flipCoin } = await load();
    await m.reply(flipCoin());
}

module.exports = { config: pluginConfig, handler };

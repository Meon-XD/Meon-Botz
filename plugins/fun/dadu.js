const pluginConfig = {
    name: 'dadu',
    alias: ['dice'],
    category: 'fun',
    description: 'Lempar dadu',
    usage: '!dadu [sisi]',
    example: '!dadu 6',
    cooldown: 3,
    limit: 0,
    isEnabled: true
};

let mod;
const load = async () => (mod ||= await import('../../src/lib/games.mjs'));

async function handler(m) {
    const { rollDice } = await load();
    await m.reply(rollDice(m.text));
}

module.exports = { config: pluginConfig, handler };

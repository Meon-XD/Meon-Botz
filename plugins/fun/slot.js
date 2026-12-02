const pluginConfig = {
    name: 'slot',
    alias: [],
    category: 'fun',
    description: 'Main slot keberuntungan',
    usage: '!slot',
    example: '!slot',
    cooldown: 3,
    limit: 0,
    isEnabled: true
};

let mod;
const load = async () => (mod ||= await import('../../src/lib/games.mjs'));

async function handler(m) {
    const { playSlot } = await load();
    await m.reply(playSlot());
}

module.exports = { config: pluginConfig, handler };

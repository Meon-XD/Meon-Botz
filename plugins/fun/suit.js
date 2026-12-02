const pluginConfig = {
    name: 'suit',
    alias: [],
    category: 'fun',
    description: 'Batu gunting kertas',
    usage: '!suit batu|gunting|kertas',
    example: '!suit batu',
    cooldown: 3,
    limit: 0,
    isEnabled: true
};

let mod;
const load = async () => (mod ||= await import('../../src/lib/games.mjs'));

async function handler(m) {
    const { playSuit } = await load();
    const result = playSuit(m.text);
    if (!result) {
        await m.react('❓');
        return;
    }
    await m.reply(result);
}

module.exports = { config: pluginConfig, handler };

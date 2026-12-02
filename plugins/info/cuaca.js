const pluginConfig = {
    name: 'cuaca',
    alias: ['weather'],
    category: 'info',
    description: 'Cuaca dan prakiraan 3 hari',
    usage: '!cuaca [kota]',
    example: '!cuaca Jakarta',
    cooldown: 5,
    limit: 0,
    isEnabled: true
};

let mod;
const load = async () => (mod ||= await import('../../src/lib/info.mjs'));

async function handler(m, { config }) {
    const { weatherInfo } = await load();
    try {
        await m.reply(await weatherInfo(m.text || config.defaultCity || 'Jakarta'));
    } catch (error) {
        console.error('[cuaca]', error.message);
        await m.react('❌');
    }
}

module.exports = { config: pluginConfig, handler };

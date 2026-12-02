const pluginConfig = {
    name: 'gempa',
    alias: ['earthquake'],
    category: 'info',
    description: 'Gempa terbaru dari BMKG',
    usage: '!gempa [jumlah]',
    example: '!gempa 5',
    cooldown: 5,
    limit: 0,
    isEnabled: true
};

let mod;
const load = async () => (mod ||= await import('../../src/lib/info.mjs'));

async function handler(m) {
    const { latestEarthquake, recentEarthquakes } = await load();
    try {
        const limit = Number(m.text);
        await m.reply(limit > 1 ? await recentEarthquakes(Math.min(limit, 10)) : await latestEarthquake());
    } catch (error) {
        console.error('[gempa]', error.message);
        await m.react('❌');
    }
}

module.exports = { config: pluginConfig, handler };

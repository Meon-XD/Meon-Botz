const pluginConfig = {
    name: 'yts',
    alias: ['ytsearch'],
    category: 'search',
    description: 'Cari video YouTube',
    usage: '!yts <kata kunci>',
    example: '!yts lofi hip hop',
    cooldown: 8,
    limit: 0,
    isEnabled: true
};

let mod;
const load = async () => (mod ||= await import('../../src/lib/social.mjs'));

async function handler(m) {
    const query = m.text.trim();
    if (!query) {
        await m.react('❓');
        return;
    }
    const { searchPlatform, formatSearch } = await load();
    try {
        await m.reply(formatSearch(await searchPlatform('youtube', query, 5)));
    } catch (error) {
        console.error('[yts]', error.message);
        await m.react('❌');
    }
}

module.exports = { config: pluginConfig, handler };

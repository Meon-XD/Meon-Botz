const pluginConfig = {
    name: 'search',
    alias: ['cari'],
    category: 'search',
    description: 'Cari di YouTube, TikTok, Instagram, Facebook, X, GitHub, atau web',
    usage: '!search [platform] <kata kunci>',
    example: '!search tiktok kucing lucu',
    cooldown: 8,
    limit: 0,
    isEnabled: true
};

let mod;
const load = async () => (mod ||= await import('../../src/lib/social.mjs'));

async function handler(m) {
    const { parsePlatform, searchPlatform, formatSearch } = await load();
    const [first, ...rest] = m.text.split(/\s+/).filter(Boolean);
    const platform = parsePlatform(first);
    const query = (platform ? rest.join(' ') : m.text).trim();

    if (!query) {
        await m.react('❓');
        return;
    }

    try {
        await m.reply(formatSearch(await searchPlatform(platform || 'web', query, 5)));
    } catch (error) {
        console.error('[search]', error.message);
        await m.react('❌');
    }
}

module.exports = { config: pluginConfig, handler };

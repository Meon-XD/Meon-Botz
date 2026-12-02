const pluginConfig = {
    name: 'stalk',
    alias: ['stalker'],
    category: 'search',
    description: 'Lihat profil TikTok, YouTube, X, GitHub, Facebook, atau Instagram',
    usage: '!stalk <platform> <username>',
    example: '!stalk github octocat',
    cooldown: 8,
    limit: 0,
    isEnabled: true
};

let mod;
const load = async () => (mod ||= await import('../../src/lib/social.mjs'));

async function handler(m) {
    const { parsePlatform, stalkProfile, formatProfile } = await load();
    const [first, ...rest] = m.text.split(/\s+/).filter(Boolean);
    const platform = parsePlatform(first);
    const username = (platform ? rest.join(' ') : '').trim();

    if (!platform || !username) {
        await m.react('❓');
        return;
    }

    try {
        await m.reply(formatProfile(await stalkProfile(platform, username)));
    } catch (error) {
        console.error('[stalk]', error.message);
        await m.react('❌');
    }
}

module.exports = { config: pluginConfig, handler };

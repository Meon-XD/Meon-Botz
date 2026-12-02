const pluginConfig = {
    name: 'xnxxsearch',
    alias: ['xnxxs', 'carixnxx', 'searchxnxx'],
    category: 'search',
    description: 'Cari video di XNXX (khusus premium)',
    usage: '!xnxxsearch <kata kunci>',
    example: '!xnxxsearch indonesia',
    isPremium: true,
    cooldown: 10,
    limit: 1,
    isEnabled: true
};

let mod;
const load = async () => (mod ||= await import('../../src/lib/xnxx.mjs'));

async function handler(m) {
    const { searchXnxx, formatXnxxResults } = await load();
    const query = String(m.text || '').trim();

    if (!query) {
        await m.reply(`🔞 *XNXX Search*\n\nContoh: *${m.prefix}xnxxsearch kata kunci*`);
        await m.react('❓');
        return;
    }

    try {
        await m.react('🔎');
        const results = await searchXnxx(query, 0);
        await m.reply(formatXnxxResults(query, results));
        await m.react('✅');
    } catch (error) {
        console.error('[xnxxsearch]', error.message);
        await m.reply(`❌ Gagal mencari di XNXX.\n\n_${error.message}_`);
        await m.react('❌');
    }
}

module.exports = { config: pluginConfig, handler };

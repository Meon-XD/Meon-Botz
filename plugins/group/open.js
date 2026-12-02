const { guardGroupManager } = require('./_groupSettings');

const pluginConfig = {
    name: 'open',
    alias: ['bukagrup', 'opengroup'],
    category: 'group',
    description: 'Buka grup agar semua anggota bisa kirim pesan',
    usage: '!open',
    example: '!open',
    cooldown: 5,
    limit: 0,
    isGroup: true,
    isEnabled: true
};

async function handler(m, { sock }) {
    if (!(await guardGroupManager(m))) return;
    try {
        await sock.groupSettingUpdate(m.chat, 'not_announcement');
        await m.reply('🔓 Grup dibuka. Semua anggota bisa mengirim pesan.');
    } catch (error) {
        console.error('[open]', error.message);
        await m.reply('❌ Gagal membuka grup.');
    }
}

module.exports = { config: pluginConfig, handler };

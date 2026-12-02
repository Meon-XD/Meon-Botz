const { guardGroupManager } = require('./_groupSettings');

const pluginConfig = {
    name: 'close',
    alias: ['tutupgrup', 'closegroup'],
    category: 'group',
    description: 'Tutup grup agar hanya admin yang bisa kirim pesan',
    usage: '!close',
    example: '!close',
    cooldown: 5,
    limit: 0,
    isGroup: true,
    isEnabled: true
};

async function handler(m, { sock }) {
    if (!(await guardGroupManager(m))) return;
    try {
        await sock.groupSettingUpdate(m.chat, 'announcement');
        await m.reply('🔒 Grup ditutup. Hanya admin yang bisa mengirim pesan.');
    } catch (error) {
        console.error('[close]', error.message);
        await m.reply('❌ Gagal menutup grup.');
    }
}

module.exports = { config: pluginConfig, handler };

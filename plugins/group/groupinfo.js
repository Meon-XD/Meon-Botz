const pluginConfig = {
    name: 'groupinfo',
    alias: [],
    category: 'group',
    description: 'Informasi grup',
    usage: '!groupinfo',
    example: '!groupinfo',
    cooldown: 5,
    limit: 0,
    isGroup: true,
    isEnabled: true
};

async function handler(m) {
    const meta = m.groupMetadata;
    const members = m.groupMembers || [];

    if (!meta) {
        await m.reply('❌ Gagal mengambil metadata grup. Coba lagi nanti.');
        return;
    }

    const admins = members.filter((p) => p.admin).length;
    await m.reply(
        `╭─❖ *INFO GRUP* ❖─\n` +
        `│ Nama: ${meta.subject || '-'}\n` +
        `│ ID: ${m.chat}\n` +
        `│ Anggota: ${members.length}\n` +
        `│ Admin: ${admins}\n` +
        `│ Dibuat: ${meta.creation ? new Date(meta.creation * 1000).toLocaleString('id-ID') : 'Tidak tersedia'}\n` +
        `╰──────────────❖`
    );
}

module.exports = { config: pluginConfig, handler };

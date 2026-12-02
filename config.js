/**
 * ═══════════════════════════════════════════════════════════════════
 *                         OURIN-AI CONFIG
 *                          Version 1.2.0
 * ═══════════════════════════════════════════════════════════════════
 * 
 * File ini berisi semua pengaturan bot.
 * Bagian yang WAJIB diubah ditandai dengan [WAJIB]
 * Bagian lainnya sudah memiliki default yang baik.
 * 
 * ═══════════════════════════════════════════════════════════════════
 */

try { process.loadEnvFile(); } catch { /* .env tidak ada atau Node lama */ }

const prefixList = (process.env.BOT_PREFIX || '!,.')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

const config = {

    // ═══════════════════════════════════════════════════════════════
    // [WAJIB] PENGATURAN OWNER
    // ═══════════════════════════════════════════════════════════════
    // 
    // Nomor owner adalah nomor yang memiliki akses PENUH ke bot.
    // Format: 628xxxxxxxxxx (tanpa + atau 0 di depan)
    // Contoh: ['6281234567890'] atau ['6281234567890', '6289876543210']
    //
    owner: {
        name: process.env.OWNER_NAME || 'MeonRDT',
        number: (process.env.OWNER_NUMBER || '6281234567890')
            .split(',').map((n) => n.trim()).filter(Boolean)
    },

    // ═══════════════════════════════════════════════════════════════
    // [WAJIB] MODE BOT
    // ═══════════════════════════════════════════════════════════════
    //
    // 'public' = Semua orang bisa menggunakan bot
    // 'self'   = Hanya bot sendiri (fromMe) yang bisa menggunakan
    //
    mode: 'public',

    // Kota default untuk !cuaca
    defaultCity: process.env.DEFAULT_CITY || 'Jakarta',

    // ═══════════════════════════════════════════════════════════════
    // INFORMASI BOT
    // ═══════════════════════════════════════════════════════════════
    bot: {
        name: 'Meon Bot',
        version: '2.0.0',
        description: 'Meon Bot WhatsApp — plugin modular Ourin-MD',
        developer: 'MeonRDT',
        number: process.env.BOT_NUMBER || null,
        website: process.env.SOURCE_URL || ''
    },

    // ═══════════════════════════════════════════════════════════════
    // PENGATURAN COMMAND
    // ═══════════════════════════════════════════════════════════════
    command: {
        // Prefix utama untuk command (misal: !menu)
        prefix: prefixList[0] || '!',

        // Prefix alternatif yang diizinkan
        alternativePrefix: prefixList.slice(1),

        // Semua prefix di atas diterima
        multiPrefix: true,
        prefixList: prefixList.length ? prefixList : ['!'],
        caseSensitive: false,

        // Cooldown global semua command per pengguna (detik)
        cooldown: Math.max(0, Number(process.env.COMMAND_COOLDOWN || 3)),

        // true = owner tidak terkena cooldown, false = owner tetap kena
        ownerBypassCooldown: process.env.OWNER_BYPASS_COOLDOWN === 'true'
    },

    // ═══════════════════════════════════════════════════════════════
    // LIMIT HARIAN
    // ═══════════════════════════════════════════════════════════════
    limits: {
        // Limit untuk user biasa
        default: 25,
        
        // Limit untuk premium user
        premium: 100,
        
        // Limit untuk owner (-1 = unlimited)
        owner: -1
    },

    // ═══════════════════════════════════════════════════════════════
    // DAFTAR PREMIUM & BANNED
    // ═══════════════════════════════════════════════════════════════
    premiumUsers: (process.env.PREMIUM_USERS || '')
        .split(',').map((n) => n.trim()).filter(Boolean),
    bannedUsers: (process.env.BANNED_USERS || '')
        .split(',').map((n) => n.trim()).filter(Boolean),

    // ═══════════════════════════════════════════════════════════════
    // FITUR ON/OFF
    // ═══════════════════════════════════════════════════════════════
    features: {
        // Anti spam pesan non-command
        antiSpam: true,
        antiSpamInterval: 3000,
        
        // Anti call - tolak panggilan masuk
        antiCall: true,
        
        // Auto read - tandai pesan sudah dibaca
        autoRead: false,
        
        // Auto typing - tampilkan "sedang mengetik..."
        autoTyping: true,
        
        // Log pesan ke console
        logMessage: true,
        
        // Daily limit reset otomatis jam 00:00
        dailyLimitReset: true
    },

    // ═══════════════════════════════════════════════════════════════
    // WELCOME & GOODBYE
    // ═══════════════════════════════════════════════════════════════
    welcome: {
        // Default status untuk group baru
        defaultEnabled: true
    },
    
    goodbye: {
        // Default status untuk group baru
        defaultEnabled: true
    },

    // ═══════════════════════════════════════════════════════════════
    // STICKER
    // ═══════════════════════════════════════════════════════════════
    sticker: {
        packname: 'Meon Bot',
        author: 'by MeonRDT'
    },

    // ═══════════════════════════════════════════════════════════════
    // LOGO / THUMBNAIL MENU
    // ═══════════════════════════════════════════════════════════════
    logo: {
        // URL publik HTTPS diutamakan; fallback bytes file lokal
        url: process.env.LOGO_URL || process.env.THUMBNAIL_URL || '',
        file: process.env.LOGO_FILE || './assets/logo-preview.jpg'
    },

    // ═══════════════════════════════════════════════════════════════
    // PESAN BOT
    // ═══════════════════════════════════════════════════════════════
    messages: {
        wait: '⏳ Tunggu sebentar...',
        success: '✅ Berhasil!',
        error: '❌ Terjadi kesalahan!',
        ownerOnly: '🚫 Command ini khusus owner!',
        premiumOnly: '💎 Command ini khusus premium!',
        groupOnly: '👥 Command ini hanya untuk grup!',
        privateOnly: '📱 Command ini hanya untuk private chat!',
        cooldown: '⏱️ Tunggu %time% detik lagi!',
        limitExceeded: '📊 Limit harian kamu sudah habis!',
        banned: '🚫 Kamu dibanned dari bot ini!'
    },

    // ═══════════════════════════════════════════════════════════════
    // SCHEDULER
    // ═══════════════════════════════════════════════════════════════
    scheduler: {
        // Jam reset limit (0-23)
        resetHour: 0,
        resetMinute: 0
    },

    // ═══════════════════════════════════════════════════════════════
    // JADWAL OTOMATIS
    // ═══════════════════════════════════════════════════════════════
    jadwal: {
        // Kirim pengingat otomatis ke nomor owner sesuai jam jadwal
        enabled: process.env.JADWAL_ENABLED !== 'false',

        // Zona waktu jadwal: Asia/Jakarta (WIB), Asia/Makassar (WITA), Asia/Jayapura (WIT)
        timezone: process.env.JADWAL_TIMEZONE || 'Asia/Makassar',

        // Kirim berapa menit sebelum jadwal dimulai (0 = tepat waktu)
        reminderMinutesBefore: Math.max(0, Number(process.env.JADWAL_REMINDER_MINUTES || 0))
    },

    // ═══════════════════════════════════════════════════════════════
    // BACKUP
    // ═══════════════════════════════════════════════════════════════
    backup: {
        // Backup otomatis
        enabled: true,
        
        // Interval backup dalam jam
        intervalHours: 24,
        
        // Berapa hari backup disimpan
        retainDays: 7,

        // Folder backup, bisa diarahkan ke volume hosting
        dir: process.env.BACKUP_DIR || 'backups'
    },

    // ═══════════════════════════════════════════════════════════════
    // DATABASE
    // ═══════════════════════════════════════════════════════════════
    database: {
        path: process.env.DATABASE_PATH || './src/database'
    },

    // ═══════════════════════════════════════════════════════════════
    // SESSION
    // ═══════════════════════════════════════════════════════════════
    session: {
        path: process.env.SESSION_PATH || './sesi',
        usePairingCode: true,
        pairingNumber: process.env.BOT_NUMBER || '',
        printQRInTerminal: true,
        maxReconnectAttempts: 10,
        reconnectInterval: 5000
    },

    // ═══════════════════════════════════════════════════════════════
    // SALURAN (NEWSLETTER)
    // ═══════════════════════════════════════════════════════════════
    saluran: {
        id: '120363330386797391@newsletter',
        name: 'Meon',
        link: 'https://whatsapp.com/channel/0029VajUoDV9mrGmUXtZy91a'
    }
}

function isOwner(number) {
    if (!number) return false
    const cleanNumber = number.replace(/[^0-9]/g, '')
    
    if (config.bot.number) {
        const botClean = config.bot.number.replace(/[^0-9]/g, '')
        if (cleanNumber.includes(botClean) || botClean.includes(cleanNumber)) {
            return true
        }
    }
    
    return config.owner.number.some(owner => {
        const cleanOwner = owner.replace(/[^0-9]/g, '')
        return cleanNumber.includes(cleanOwner) || cleanOwner.includes(cleanNumber)
    })
}

function isPremium(number) {
    if (!number) return false
    if (isOwner(number)) return true
    
    const cleanNumber = number.replace(/[^0-9]/g, '')
    return config.premiumUsers.some(premium => {
        const cleanPremium = premium.replace(/[^0-9]/g, '')
        return cleanNumber.includes(cleanPremium) || cleanPremium.includes(cleanNumber)
    })
}

function isBanned(number) {
    if (!number) return false
    if (isOwner(number)) return false
    
    const cleanNumber = number.replace(/[^0-9]/g, '')
    return config.bannedUsers.some(banned => {
        const cleanBanned = banned.replace(/[^0-9]/g, '')
        return cleanNumber.includes(cleanBanned) || cleanBanned.includes(cleanNumber)
    })
}

function setBotNumber(number) {
    if (number) {
        config.bot.number = number.replace(/[^0-9]/g, '')
    }
}

function isSelf(number) {
    if (!number || !config.bot.number) return false
    const cleanNumber = number.replace(/[^0-9]/g, '')
    const botNumber = config.bot.number.replace(/[^0-9]/g, '')
    return cleanNumber.includes(botNumber) || botNumber.includes(cleanNumber)
}

function getConfig() {
    return config
}

module.exports = {
    ...config,
    config,
    getConfig,
    isOwner,
    isPremium,
    isBanned,
    setBotNumber,
    isSelf
}

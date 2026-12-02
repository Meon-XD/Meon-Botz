const SLOT_SYMBOLS = ['🍒', '🍋', '🍊', '🍇', '🔔', '⭐', '💎'];
const pick = (items) => items[Math.floor(Math.random() * items.length)];
const randomInt = (max) => Math.floor(Math.random() * max);

export function playSlot() {
    const reels = [pick(SLOT_SYMBOLS), pick(SLOT_SYMBOLS), pick(SLOT_SYMBOLS)];
    const unique = new Set(reels).size;
    const result = unique === 1
        ? '💎 JACKPOT! Tiga simbol sama!'
        : unique === 2
            ? '✨ Hampir menang, dua simbol sama.'
            : '🙂 Belum beruntung, coba lagi.';

    return [
        '🎰 *SLOT KEBERUNTUNGAN*',
        '',
        `┃ ${reels.join(' ┃ ')} ┃`,
        '',
        result
    ].join('\n');
}

export function rollDice(sides = 6) {
    const max = Math.min(Math.max(Number(sides) || 6, 2), 100);
    const value = 1 + randomInt(max);
    return `🎲 *DADU ${max} SISI*\n\nHasil: *${value}*`;
}

export function flipCoin() {
    const result = Math.random() < 0.5 ? 'KEPALA 👑' : 'EKOR 🪙';
    return `🪙 *LEMPAR KOIN*\n\nHasil: *${result}*`;
}

const SUIT_ALIASES = {
    batu: 'batu', rock: 'batu', r: 'batu',
    gunting: 'gunting', scissors: 'gunting', scissor: 'gunting',
    kertas: 'kertas', paper: 'kertas', p: 'kertas'
};
const SUIT_ICON = { batu: '✊', gunting: '✌️', kertas: '🖐️' };

export function playSuit(input) {
    const player = SUIT_ALIASES[String(input || '').trim().toLowerCase()];
    if (!player) return null;

    const choices = ['batu', 'gunting', 'kertas'];
    const bot = pick(choices);
    const wins = { batu: 'gunting', gunting: 'kertas', kertas: 'batu' };
    const result = player === bot
        ? '🤝 Seri!'
        : wins[player] === bot
            ? '🎉 Kamu menang!'
            : '🤖 Bot menang!';

    return [
        '✊ *BATU GUNTING KERTAS*',
        '',
        `Kamu : ${SUIT_ICON[player]} ${player}`,
        `Bot  : ${SUIT_ICON[bot]} ${bot}`,
        '',
        result
    ].join('\n');
}

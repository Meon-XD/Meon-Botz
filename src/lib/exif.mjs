import { randomBytes } from 'crypto';

// Menyisipkan metadata stiker WhatsApp (nama pack & author) ke file WebP.
// Stiker bot ini selalu berukuran 512x512.
export function addExif(webp, pack, author, emojis = ['🤖']) {
    const json = {
        'sticker-pack-id': randomBytes(16).toString('hex'),
        'sticker-pack-name': pack,
        'sticker-pack-publisher': author,
        emojis
    };
    const jsonBuf = Buffer.from(JSON.stringify(json), 'utf8');
    const head = Buffer.from([
        0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57,
        0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00
    ]);
    const exif = Buffer.concat([head, jsonBuf]);
    exif.writeUInt32LE(jsonBuf.length, 14);

    if (webp.toString('ascii', 0, 4) !== 'RIFF' || webp.toString('ascii', 8, 12) !== 'WEBP') return webp;

    const chunk = (tag, data) => {
        const h = Buffer.alloc(8);
        h.write(tag, 0, 'ascii');
        h.writeUInt32LE(data.length, 4);
        return Buffer.concat([h, data, data.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0)]);
    };

    let body = webp.subarray(12);
    if (body.toString('ascii', 0, 4) === 'VP8X') {
        // sudah extended: nyalakan flag EXIF (bit 3)
        body = Buffer.from(body);
        body[8] |= 0x08;
    } else {
        // bungkus VP8/VP8L biasa dengan VP8X (512x512 -> 511)
        const vp8x = Buffer.alloc(10);
        vp8x[0] = 0x08 | 0x10;           // EXIF + alpha
        vp8x.writeUIntLE(511, 4, 3);     // lebar - 1
        vp8x.writeUIntLE(511, 7, 3);     // tinggi - 1
        body = Buffer.concat([chunk('VP8X', vp8x), body]);
    }
    body = Buffer.concat([body, chunk('EXIF', exif)]);

    const out = Buffer.alloc(12);
    out.write('RIFF', 0, 'ascii');
    out.writeUInt32LE(body.length + 4, 4);
    out.write('WEBP', 8, 'ascii');
    return Buffer.concat([out, body]);
}

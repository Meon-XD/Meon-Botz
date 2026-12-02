const WEATHER_CODES = {
    0: 'Cerah',
    1: 'Cerah berawan',
    2: 'Berawan',
    3: 'Mendung',
    45: 'Berkabut',
    48: 'Berkabut tebal',
    51: 'Gerimis ringan',
    53: 'Gerimis',
    55: 'Gerimis lebat',
    56: 'Gerimis beku ringan',
    57: 'Gerimis beku lebat',
    61: 'Hujan ringan',
    63: 'Hujan',
    65: 'Hujan lebat',
    66: 'Hujan beku ringan',
    67: 'Hujan beku lebat',
    71: 'Salju ringan',
    73: 'Salju',
    75: 'Salju lebat',
    77: 'Butir salju',
    80: 'Hujan lokal ringan',
    81: 'Hujan lokal',
    82: 'Hujan lokal lebat',
    85: 'Hujan salju ringan',
    86: 'Hujan salju lebat',
    95: 'Badai petir',
    96: 'Badai petir + hujan es ringan',
    99: 'Badai petir + hujan es lebat'
};

const weatherLabel = (code) => WEATHER_CODES[code] || `Kode cuaca ${code}`;

async function getJson(url, timeout = 20000) {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeout) });
    if (!res.ok) throw new Error(`Layanan data menolak permintaan (${res.status}).`);
    return res.json();
}

const round = (value, digits = 0) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return '-';
    return n.toFixed(digits).replace(/\.0+$/, '');
};

const dayName = (iso) => {
    const date = new Date(`${iso}T12:00:00Z`);
    if (Number.isNaN(date.getTime())) return iso;
    return new Intl.DateTimeFormat('id-ID', {
        weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC'
    }).format(date);
};

export async function weatherInfo(city) {
    const name = String(city || '').trim();
    if (!name) throw new Error('Nama kota belum diisi.');

    const geo = await getJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&language=id&format=json`);
    const place = geo.results?.[0];
    if (!place) throw new Error(`Kota "${name}" tidak ditemukan.`);

    const params = new URLSearchParams({
        latitude: String(place.latitude),
        longitude: String(place.longitude),
        current: 'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m',
        daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
        timezone: 'auto',
        forecast_days: '3'
    });
    const data = await getJson(`https://api.open-meteo.com/v1/forecast?${params}`);

    const current = data.current || {};
    const daily = data.daily || {};
    const location = [place.name, place.admin1, place.country].filter(Boolean).filter((v, i, arr) => arr.indexOf(v) === i).join(', ');

    const lines = [
        `🌤️ *CUACA — ${location}*`,
        '',
        `Kondisi : ${weatherLabel(current.weather_code)}`,
        `Suhu    : ${round(current.temperature_2m)}°C (terasa ${round(current.apparent_temperature)}°C)`,
        `Lembap  : ${round(current.relative_humidity_2m)}%`,
        `Angin   : ${round(current.wind_speed_10m, 1)} km/jam`,
        `Hujan   : ${round(current.precipitation, 1)} mm`,
        '',
        '*Prakiraan 3 hari*'
    ];

    const times = Array.isArray(daily.time) ? daily.time : [];
    for (let i = 0; i < times.length; i++) {
        lines.push(
            `• ${dayName(times[i])}: ${round(daily.temperature_2m_min?.[i])}–${round(daily.temperature_2m_max?.[i])}°C, ` +
            `hujan ${round(daily.precipitation_probability_max?.[i])}% — ${weatherLabel(daily.weather_code?.[i])}`
        );
    }

    return lines.join('\n');
}

function earthquakeText(gempa) {
    return [
        '🌋 *GEMPA TERBARU — BMKG*',
        '',
        `Magnitudo : *${gempa.Magnitude || '-'}*`,
        `Waktu     : ${gempa.Tanggal || '-'} ${gempa.Jam || ''}`.trim(),
        `Lokasi    : ${gempa.Wilayah || '-'}`,
        `Kedalaman : ${gempa.Kedalaman || '-'}`,
        `Koordinat : ${gempa.Lintang || '-'}, ${gempa.Bujur || '-'}`,
        `Potensi   : ${gempa.Potensi || '-'}`,
        `Dirasakan : ${gempa.Dirasakan || '-'}`
    ].join('\n');
}

export async function latestEarthquake() {
    const data = await getJson('https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json');
    const gempa = data.Infogempa?.gempa;
    if (!gempa) throw new Error('Data gempa terbaru tidak tersedia.');
    return earthquakeText(gempa);
}

export async function recentEarthquakes(limit = 5) {
    const data = await getJson('https://data.bmkg.go.id/DataMKG/TEWS/gempaterkini.json');
    const list = data.Infogempa?.gempa;
    if (!Array.isArray(list) || !list.length) throw new Error('Data gempa terkini tidak tersedia.');

    const max = Math.min(Math.max(1, Number(limit) || 5), 15);
    const lines = [`🌋 *${max} GEMPA TERKINI — BMKG*`, ''];

    list.slice(0, max).forEach((g, i) => {
        lines.push(
            `${i + 1}. *M${g.Magnitude || '-'}* • ${g.Jam || ''} ${g.Tanggal || ''}`.trim(),
            `   ${g.Wilayah || '-'}`,
            `   Kedalaman ${g.Kedalaman || '-'} • ${g.Potensi || '-'}`,
            ''
        );
    });

    return lines.join('\n').trim();
}

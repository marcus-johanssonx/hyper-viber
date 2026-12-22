// C64-inspirerat rymdspel: väj för asteroider, planeter och satelliter.
const W = 160, H = 200;
const C = { black: '#000000', white: '#ffffff', red: '#883932', cyan: '#67b6bd', purple: '#8b3f96',
    green: '#55a049', blue: '#352879', yellow: '#bfce72', orange: '#8b5429', brown: '#574200', lred: '#b86962',
    dgrey: '#505050', grey: '#787878', lgreen: '#94e089', lblue: '#7869c4', lgrey: '#9f9f9f' };

// --- Grafikhjälp: ordnad dithering och sprites som ritas en gång ---
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => v / 16 - 0.47);
const dith = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
function ramp(colors, t, x, y) { // färg ur en mörk→ljus-ramp, ditherad mellan stegen (C64-skuggning)
    const i = Math.floor(t * colors.length + dith(x, y));
    return colors[Math.max(0, Math.min(colors.length - 1, i))];
}
function light(nx, ny) { // ljus från övre vänster på en sfär, 0..1
    const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    return Math.max(0, Math.min(1, 0.15 + 0.85 * (-0.55 * nx - 0.55 * ny + 0.63 * nz)));
}
const RGB = {};
const rgb = hex => RGB[hex] ??= [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
function sprite(w, h, fn) { // fn(x, y) ger färg eller null (genomskinlig)
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const cx = c.getContext('2d'), img = cx.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const col = fn(x, y); if (!col) continue;
        const [r, g, b] = rgb(col), i = (y * w + x) * 4;
        img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = 255;
    }
    cx.putImageData(img, 0, 0);
    return c;
}
function disc(g, cx, cy, r, color) { // pixel-cirkel utan kantutjämning
    g.fillStyle = color;
    for (let y = -r; y <= r; y++) {
        const w = Math.floor(Math.sqrt(r * r - y * y));
        g.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2 + 1, 1);
    }
}

// --- Pixeltypsnitt 3x5 i C64-anda (ersätter suddig systemfont) ---
const FONT = {
    '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001011001111', '4': '101101111001001',
    '5': '111100111001111', '6': '111100111101111', '7': '111001010010010', '8': '111101111101111', '9': '111101111001111',
    A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111',
    F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', K: '101101110101101',
    L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100',
    R: '110101110101101', S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010',
    W: '101101111111101', X: '101101010101101', Y: '101101010010010', Z: '111001010100111', '!': '010010010000010', ':': '000010000010000',
    '-': '000000111000000',
};
function text(g, str, x, y, color, { scale = 1, align = 'left', shadow = null } = {}) {
    const w = str.length * 4 * scale - scale;
    if (align === 'center') x -= Math.floor(w / 2); else if (align === 'right') x -= w;
    const pass = (ox, col) => {
        for (let i = 0; i < str.length; i++) {
            const gl = FONT[str[i]]; if (!gl) continue;
            for (let r = 0; r < 5; r++) {
                g.fillStyle = typeof col === 'function' ? col(r) : col; // funktion = färg per rad (rasterfärger)
                for (let c = 0; c < 3; c++) if (gl[r * 3 + c] === '1') g.fillRect(x + ox + (i * 4 + c) * scale, y + ox + r * scale, scale, scale);
            }
        }
    };
    if (shadow) pass(1, shadow);
    pass(0, color);
}

// --- Ljud i SID-stil: fyrkant/sågtand/brus med snabb attack och avklingning ---
let ac = null, master = null;
// Inställningar sätts från SettingsService (C#) via applySettings
const settings = { volume: 100, vibration: true, buttons: 'auto' };
window.applySettings = s => {
    Object.assign(settings, s);
    if (master) master.gain.value = settings.volume / 100;
    document.body.classList.toggle('btn-always', settings.buttons === 'always');
    document.body.classList.toggle('btn-never', settings.buttons === 'never');
};
function audio() { // AudioContext får bara startas efter användarens första tryck
    if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = settings.volume / 100; master.connect(ac.destination); }
    if (ac.state === 'suspended') ac.resume();
    return ac;
}
function tone(type, f0, f1, dur, vol = 0.15, delay = 0) {
    if (!ac) return;
    const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(master); o.start(t); o.stop(t + dur);
}
function eerie(f0, f1, dur, vol, delay) { // kuslig vissling: sinus som glider mellan toner med vibrato, plus ett svagt eko
    if (!ac) return;
    for (const [d, v] of [[0, vol], [0.25, vol * 0.35]]) {
        const t = ac.currentTime + delay + d, o = ac.createOscillator(), g = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.4);
        lfo.frequency.value = 6; lg.gain.value = f1 * 0.015; lfo.connect(lg).connect(o.frequency);
        g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(v, t + 0.15); g.gain.setValueAtTime(v, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        o.connect(g).connect(master); o.start(t); o.stop(t + dur); lfo.start(t); lfo.stop(t + dur);
    }
}
function noise(dur, vol = 0.3) {
    if (!ac) return;
    const len = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0, v = 0; i < len; i++) { if (i % 24 === 0) v = Math.random() * 2 - 1; d[i] = v; } // hackigt brus som SID
    const src = ac.createBufferSource(), g = ac.createGain(), lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(3000, ac.currentTime); lp.frequency.exponentialRampToValueAtTime(100, ac.currentTime + dur);
    g.gain.setValueAtTime(vol, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    src.buffer = buf; src.connect(lp).connect(g).connect(master); src.start();
}
const sfx = {
    start: () => [262, 330, 392, 523].forEach((f, i) => tone('square', f, f, 0.08, 0.12, i * 0.08)),
    crash: () => { noise(1.2); tone('sawtooth', 220, 30, 0.8, 0.2); },
    milestone: () => { tone('square', 880, 880, 0.06, 0.1); tone('square', 1320, 1320, 0.08, 0.1, 0.07); },
    whoosh: () => tone('triangle', 600, 150, 0.25, 0.08),
    shoot: () => { tone('square', 1600, 400, 0.1, 0.12); tone('triangle', 2400, 800, 0.06, 0.06); }, // ljust "pew"
    bigShoot: () => { // starkare skott: dovt sågtandsdån + brusknall + djup bas
        tone('sawtooth', 500, 60, 0.3, 0.16); tone('square', 120, 40, 0.25, 0.14); noise(0.18, 0.22);
    },
    powerup: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone('square', f, f, 0.06, 0.1, i * 0.05)),
    heart: v => { tone('triangle', 80, 40, 0.14, v); tone('triangle', 70, 35, 0.12, v * 0.7, 0.22); }, // lågt hjärtslag i värld 3: lubb-dubb
    squelch: () => { tone('sine', 320, 60, 0.18, 0.12); noise(0.15, 0.12); }, // blött plask när en varelse spricker
    leech: () => { tone('sawtooth', 140, 70, 0.35, 0.08); tone('sine', 300, 150, 0.2, 0.06, 0.1); }, // iglen suger fast
    mimic: () => { tone('square', 200, 900, 0.15, 0.1); noise(0.2, 0.15); tone('sawtooth', 900, 150, 0.2, 0.08, 0.15); }, // falska solen visar tänderna
    ufoBoss: () => [[523, 523, 1.0, 0], [523, 622, 0.9, 1.0], [622, 494, 1.2, 1.9], [494, 466, 1.8, 3.1]].forEach(([a, b, d, w]) => eerie(a, b, d, 0.1, w)), // kuslig signal när UFO-bossen kommer
    bossFanfare: () => [[294, 0, 0.22], [392, 0.24, 0.07], [392, 0.32, 0.28], [392, 0.64, 0.22], [523, 0.88, 0.07], [523, 0.96, 0.28], [587, 1.28, 0.14], [659, 1.44, 0.14], [523, 1.6, 0.14], [784, 1.76, 0.9]]
        .forEach(([f, w, d]) => { tone('sawtooth', f, f, d, 0.1, w); tone('square', f / 2, f / 2, d, 0.05, w); }), // egen mässingsfanfar när bossen i udda banor kommer: kvartssprång, punkterad rytm, sågtand med fyrkant en oktav under
    ufo: () => { for (let i = 0; i < 8; i++) tone('square', i % 2 ? 700 : 500, i % 2 ? 500 : 700, 0.12, 0.06, i * 0.12); }, // varnande tjut
    ufoDown: () => { noise(0.8, 0.3); [1047, 784, 1047, 1319, 1568].forEach((f, i) => tone('sawtooth', f, f, 0.08, 0.1, 0.1 + i * 0.07)); },
    redPowerup: () => [0, 1, 2].forEach(i => { // tre sågtandssvep som "sprids" uppåt i tonhöjd
        tone('sawtooth', 220 * (i + 1), 880 * (i + 1), 0.15, 0.08, i * 0.1);
        tone('square', 330 * (i + 1), 330 * (i + 1), 0.05, 0.06, i * 0.1 + 0.12);
    }),
    laser: () => { tone('sawtooth', 3000, 200, 0.2, 0.12); tone('square', 1500, 100, 0.18, 0.08); noise(0.1, 0.12); },
    starAppear: () => [2637, 3136, 2637, 3136, 3520].forEach((f, i) => tone('triangle', f, f, 0.06, 0.09, i * 0.09)), // klingande signal: polstjärnan är på väg
    twin: () => [1047, 1319, 1568, 2093].forEach((f, i) => tone('triangle', f, f, 0.1, 0.1, i * 0.07)),
    laserPowerup: () => { tone('square', 200, 2000, 0.4, 0.1); [1568, 2093, 2637].forEach((f, i) => tone('triangle', f, f, 0.08, 0.1, 0.4 + i * 0.06)); },
    breakup: () => { noise(0.4, 0.25); tone('square', 900, 120, 0.3, 0.1); },
    magma: () => { noise(1.5, 0.35); tone('sawtooth', 70, 30, 1.6, 0.14); tone('square', 55, 35, 1.4, 0.1, 0.3); }, // dovt muller: Magma Titan kommer eller byter fas
    storm: () => { noise(0.8, 0.2); tone('sawtooth', 300, 80, 0.6, 0.08); },
    chime: () => [2093, 2637, 1568].forEach((f, i) => tone('triangle', f, f, 0.09, 0.08, i * 0.04)), // klirr när något går sönder i julvärlden
    hoho: () => [196, 165, 147].forEach((f, i) => { tone('sawtooth', f, f * 0.8, 0.28, 0.13, i * 0.36); tone('square', f / 2, f * 0.4, 0.28, 0.08, i * 0.36); }), // HO HO HO
    jingle: (n, dur, minor) => { const f = n === 'E' && minor ? 622 : NOTES[n]; tone('square', f, f, dur * 0.9, minor ? 0.05 : 0.035); tone('triangle', f / 4, f / 4, dur * 0.9, 0.07); }, // en ton av julbanans melodi med bas två oktaver under
};
// Jingle Bells (1857, fri), refrängen: ton + längd i åttondelar. I moll sänks bara E.
const NOTES = { C: 523, D: 587, E: 659, F: 698, G: 784 };
const JINGLE = 'E2 E2 E4 E2 E2 E4 E2 G2 C3 D1 E8 F2 F2 F3 F1 F2 E2 E2 E1 E1 E2 D2 D2 E2 D4 G4 E2 E2 E4 E2 E2 E4 E2 G2 C3 D1 E8 F2 F2 F3 F1 F2 E2 E2 E1 E1 G2 G2 F2 D2 C8'.split(' ');

const SPARKS = [[C.yellow, 1, 1], [C.yellow, 1, 1], [C.white, 1, 1], [C.white, 1, 1], [C.orange, 1, 1], [C.yellow, 1, 1]];
const SATELLITE_PARTS = [[C.lblue, 5, 3], [C.lblue, 5, 3], [C.lgrey, 3, 2], [C.lgrey, 2, 3], [C.yellow, 2, 2], [C.red, 1, 2], ...SPARKS];
const UFO_PARTS = [[C.lgrey, 5, 2], [C.lgrey, 4, 2], [C.grey, 4, 2], [C.cyan, 3, 2], [C.cyan, 2, 2], [C.lgreen, 1, 1], [C.red, 1, 1], ...SPARKS, ...SPARKS];
const PLANET_RAMPS = [
    [C.black, C.brown, C.red, C.lred],
    [C.black, C.blue, C.lblue, C.cyan],
    [C.black, C.dgrey, C.green, C.lgreen],
    [C.black, C.brown, C.orange, C.yellow],
    [C.black, C.blue, C.purple, C.lred],
];
const SMALL_ROCK = 6; // stenar med radie 5–6 kan skjutas sönder, 7–9 tål skott
const ROCK_RAMPS =[[C.black, C.dgrey, C.grey, C.lgrey], [C.black, C.brown, C.orange, C.lgrey], [C.black, C.brown, C.red, C.orange], [C.blue, C.lblue, C.cyan, C.white]]; // 2 = brinnande sten i värld 4, 3 = ismeteorit i värld 5
const WEAPONS = { double: [C.orange, C.yellow, 'D'], spread: [C.red, C.lred, 'S'], heavy: [C.blue, C.cyan, 'H'] }; // värld 4:s vapenkapslar: [mörk, ljus, bokstav]
const WORLD_NAMES = ['PLANET RUSH', 'ALIEN VOID', 'BIO-MECHANICAL NEBULA', 'ASTEROID STORM', 'COSMIC CHRISTMAS']; // visas under LEVEL N; typsnittet saknar J och Q
const FLAME =[C.yellow, C.orange, C.orange, C.red]; // brinnande stenars eldsvans, närmast stenen först
const MAGMA_R = 18, MAGMA_HP = 60; // Magma Titan: radie och träffar
const MAGMA_PARTS = [[C.brown, 4, 3], [C.brown, 3, 3], [C.dgrey, 3, 2], [C.red, 3, 2], [C.orange, 3, 3], [C.orange, 2, 2], [C.yellow, 2, 2], [C.yellow, 1, 1], [C.white, 1, 1], ...SPARKS, ...SPARKS];

const SANTA_HW = 20, SANTA_HH = 17, SANTA_HP = 75, SANTA_Y = 44; // tomten: halv bredd och höjd, träffar, höjden han patrullerar på
const SANTA_PARTS = [[C.green, 5, 3], [C.green, 4, 3], [C.lgreen, 3, 3], [C.red, 5, 4], [C.red, 4, 4], [C.red, 3, 3], [C.white, 4, 3], [C.white, 3, 3], [C.white, 1, 4], [C.red, 1, 4], [C.lblue, 3, 3], [C.purple, 3, 3], [C.yellow, 4, 1], [C.yellow, 3, 1], [C.lgrey, 5, 1], ...SPARKS, ...SPARKS];
const XMAS_PARTS = { // bitar när värld 5:s hinder sprängs
    flake: [[C.white, 1, 2], [C.white, 2, 1], [C.cyan, 1, 1], [C.cyan, 1, 1]],
    deer: [[C.orange, 3, 2], [C.orange, 2, 2], [C.brown, 2, 2], [C.yellow, 1, 2], [C.yellow, 1, 2], [C.red, 1, 1]],
    bauble: [[C.yellow, 2, 1], [C.white, 1, 1], [C.red, 2, 2], [C.lblue, 2, 2], [C.lred, 1, 2], ...SPARKS],
};
const deer = (x, y, extra) => ({ kind: 'deer', x, y, r: 5, vx: 0, vy: 0, hp: 2, ...extra });
const alien = (x, extra) => { const tough = Math.random() < 0.4; return { kind: 'alien', x, y: -6, r: 5, vx: 0, vy: 40, hp: tough ? 3 : 2, tough, anim: Math.random() * 6, ...extra }; };
const tinyFlake = (x, y, vx) => ({ kind: 'flake', tiny: true, x, y, r: 3, vx, vy: 0, hp: 1 });

function breakApart(o, debris, parts) { // föremålet delas i bitar som snurrar iväg
    for (const [color, w, h] of parts) {
        const a = Math.random() * Math.PI * 2, v = 20 + Math.random() * (w * h > 2 ? 25 : 60);
        debris.push({ x: o.x, y: o.y, vx: o.vx * 0.5 + Math.cos(a) * v, vy: Math.sin(a) * v, w, h, color,
            spin: (Math.random() - 0.5) * 10, rot: 0, life: 1 + Math.random() * 0.6 });
    }
}

const BIO_PARTS = { // bitar när värld 3:s varelser sprängs
    pod: [[C.green, 2, 2], [C.lgreen, 2, 2], [C.lgreen, 1, 2], [C.purple, 1, 1], [C.white, 1, 1]],
    spore: [[C.lgreen, 1, 1], [C.purple, 1, 1]],
    drone: [[C.purple, 2, 2], [C.purple, 2, 1], [C.lblue, 1, 2], [C.grey, 1, 1], [C.red, 1, 1], ...SPARKS],
    leech: [[C.lred, 2, 2], [C.red, 2, 1], [C.red, 1, 2], [C.lred, 1, 1]],
    jelly: [[C.lblue, 3, 2], [C.lblue, 2, 2], [C.cyan, 2, 1], [C.purple, 1, 3], [C.purple, 1, 3], [C.white, 1, 1]],
    mimic: [[C.yellow, 2, 2], [C.orange, 2, 2], [C.white, 1, 2], [C.red, 1, 1], ...SPARKS],
    sting: [[C.cyan, 1, 1]],
};
const SPORE_RANGE = 30; // sporens livslängd som sträcka från sprängningen: hitboxen krymper från 4 till 1 px
const ghost = o => o.kind === 'sun' || o.kind === 'meteor' || o.kind === 'sting'; // skott och laser går rakt igenom
const glowing = o => o.kind === 'jelly' && Math.sin(o.phase * 0.5) > 0.3; // manetvakten är osårbar medan den lyser

function formation(type) { // Bio-Drones flyger alltid i formation: 0 = V med 5, 1 = orm med 6 i sinusvåg, 2 = tång från båda sidor
    const R = Math.random, d = (x, y, extra) => ({ kind: 'drone', x, y, r: 4, vx: 0, hp: 2, ...extra });
    if (type === 0) { const x = 34 + R() * (W - 68); return [0, -1, 1, -2, 2].map(i => d(x + i * 12, -6 - Math.abs(i) * 9)); }
    if (type === 1) { const x0 = 35 + R() * (W - 70); return Array.from({ length: 6 }, (_, i) => d(x0, -6 - i * 11, { x0, phase: -i * 0.6 })); }
    return [-1, 1].flatMap(side => [0, 1, 2].map(i => d(side < 0 ? -6 : W + 6, 20 + i * 14, { vx: -side * 70 }))); // farten i sidled avtar: de stannar ca 65 px in från var sin kant och stänger in mitten
}

const burningRock = (x, y, r, extra) => ({ kind: 'asteroid', x, y, r, vx: 0, vy: 0, rot: Math.random() * 6, seed: Math.random() * 6, ramp: 2, hp: r <= SMALL_ROCK ? 1 : r <= 8 ? 2 : 3,
    craters: Array.from({ length: 2 }, () => [Math.random() * 6.28, Math.random() * r * 0.5, 1 + Math.random() * 1.5]), ...extra });

// ending = banans slutsträcka: bara små hinder. w = värld 1–5. p = hur långt banan har kommit (0–1).
// Kan ge en lista (formationer).
function spawn(ending, w, p = 1) {
    const t = Math.random(), x = 10 + Math.random() * (W - 20), R = Math.random;
    if (w === 5) { // julvärlden: ismeteoriter, snöflingor, julgranskulor, aliens i tomteluva och renspann
        if (ending) return t < 0.5 ? burningRock(x, -5, 4 + Math.floor(R() * 2), { ramp: 3 }) : tinyFlake(x, -4, (R() - 0.5) * 20);
        const x0 = 32 + R() * (W - 64), side = R() < 0.5 ? -1 : 1;
        if (t < 0.36) { const r = 5 + Math.floor(R() * 5); return burningRock(x, -r, r, { ramp: 3, vy: R() * 20, vx: R() < 0.3 ? side * (12 + R() * 20) : 0 }); }
        if (t < 0.6) return { kind: 'flake', x: x0, x0, y: -7, r: 6, vx: 0, vy: -10, hp: 2, phase: R() * 6 };
        if (t < 0.75) return { kind: 'bauble', x, y: -7, r: 5, vx: side * (20 + R() * 25), vy: 0, hp: 2, color: Math.floor(R() * 3) };
        if (t < 0.91) return alien(x, { hat: true });
        return Array.from({ length: 5 }, (_, i) => deer(x0, -6 - i * 14, { x0, phase: -i * 0.5, ...(i === 0 && { rudolf: true, hp: 3 }) })); // renspann på led med Rudolf först
    }
    if (w === 4) { // asteroidstormen: brinnande stenar, några snett eller i vågor; andra halvan (stormen) tätare, snabbare och vildare
        const storm = p >= 0.5, r = ending ? 4 + Math.floor(R() * 3) : 4 + Math.floor(R() * 7);
        const o = burningRock(x, -r, r, { vy: 10 + R() * (storm ? 40 : 25) });
        if (!ending && t < (storm ? 0.4 : 0.25)) o.vx = (R() < 0.5 ? -1 : 1) * (15 + R() * 25);
        else if (!ending && t < (storm ? 0.65 : 0.4)) { o.x0 = Math.max(30, Math.min(W - 30, x)); o.phase = R() * 6; }
        return o;
    }
    if (w === 3) { // biomekaniska nebulosan: först mest sporkapslar, sedan drönare, iglar och maneter; slutet bara sporer och några drönare
        const early = p < 0.2;
        if (t < (ending ? 0.8 : early ? 0.9 : 0.4)) return { kind: 'pod', x, y: -6, r: 5, vx: 0, vy: -15, hp: 1 };
        if (ending || early || t < 0.6) return formation(ending ? 0 : Math.floor(R() * 3));
        if (t < 0.85) return { kind: 'leech', x, y: -6, r: 4, vx: 0, vy: 10, hp: 1 };
        const x0 = 30 + R() * (W - 60);
        return { kind: 'jelly', x: x0, x0, y: -8, r: 6, vx: 0, vy: 15, hp: 3, phase: R() * 6, drip: 0 };
    }
    if (w === 2 && t >= 0.5) {
        if (t < 0.78 || ending) return alien(x, { small: ending });
        const x0 = 30 + R() * (W - 60);
        return { kind: 'eufo', x: x0, x0, y: -6, r: 6, vx: 0, vy: -8, hp: 3, phase: R() * 6 };
    }
    if (t < 0.5) {
        const r = ending ? 5 + Math.floor(R() * 2) : 5 + Math.floor(R() * 5);
        return { kind: 'asteroid', x, y: -r, r, vx: 0, rot: R() * 6, seed: R() * 6, ramp: R() < 0.3 ? 1 : 0,
            craters: Array.from({ length: 2 }, () => [R() * 6.28, R() * r * 0.5, 1 + R() * 1.5]) };
    }
    if (t < 0.8) {
        const r = ending ? 12 : 12 + Math.floor(R() * 10), rmp = Math.floor(R() * PLANET_RAMPS.length);
        return { kind: 'planet', small: ending, x, y: -r, r, vx: 0, ramp: rmp, color: PLANET_RAMPS[rmp][2], ring: R() < 0.5,
            style: R() < 0.5 ? 'gas' : 'rock', seed: R() * 6,
            craters: Array.from({ length: 4 }, () => { const a = R() * 6.28, d = R() * r * 0.6; return [Math.cos(a) * d, Math.sin(a) * d, 1.5 + R() * 2.5]; }) };
    }
    return { kind: 'satellite', x, y: -6, r: 5, vx: (R() < 0.5 ? -1 : 1) * (10 + R() * 15) };
}

// --- Sprites ---
function planetSprite(o) { // skuggad planet med gasband eller kratrar, ring bakom/framför
    const r = o.r, rx = o.ring ? Math.round(r * 1.7) : r, ry = r * 0.38, cx = rx + 1, cy = r + 1, rmp = PLANET_RAMPS[o.ramp];
    o.off = [cx, cy];
    return sprite(rx * 2 + 3, r * 2 + 3, (px, py) => {
        const x = px - cx, y = py - cy, inPlanet = x * x + y * y <= r * r + r * 0.8;
        if (o.ring) {
            const yy = y - x * 0.18, e = (x * x) / (rx * rx) + (yy * yy) / (ry * ry);
            if (e > 0.62 && e < 1 && (yy >= 0 || !inPlanet)) // bakre halvan döljs av planeten
                return e < 0.8 ? ((px + py) & 1 ? C.lgrey : C.grey) : (yy < 0 ? C.orange : C.yellow);
        }
        if (!inPlanet) return null;
        let t = light(x / r, y / r);
        if (o.style === 'gas') t += Math.sin(y * 0.8 + o.seed) * 0.12 + Math.sin(y * 0.31 + o.seed * 2) * 0.08;
        else for (const [kx, ky, kr] of o.craters) {
            const d = Math.hypot(x - kx, y - ky);
            if (d < kr) t -= 0.22; else if (d < kr + 1 && x - kx + y - ky > 0) t += 0.12; // ljus kraterkant nere till höger
        }
        return ramp(rmp, t, px, py);
    });
}
function asteroidFrames(o) { // ojämn klump med kratrar, 8 rotationsbilder
    const r = o.r, n = 8, sz = r * 2 + 3, c = r + 1, k = o.seed, rmp = ROCK_RAMPS[o.ramp];
    return Array.from({ length: n }, (_, f) => sprite(sz, sz, (px, py) => {
        const x = px - c, y = py - c, d = Math.hypot(x, y), turn = f * Math.PI * 2 / n, a = Math.atan2(y, x) - turn;
        const edge = r * (0.8 + 0.12 * Math.sin(3 * a + k) + 0.08 * Math.sin(5 * a + k * 2) + 0.05 * Math.sin(7 * a + k * 3));
        if (d > edge) return null;
        let t = light(x / r, y / r);
        for (const [ca, cd, cr] of o.craters) {
            const kx = Math.cos(ca + turn) * cd, ky = Math.sin(ca + turn) * cd, dd = Math.hypot(x - kx, y - ky);
            if (dd < cr && o.ramp === 2) return dd < cr * 0.5 ? C.yellow : C.orange; // brinnande sten: glödande lava i kratrarna
            if (dd < cr) t -= 0.25; else if (dd < cr + 1 && x - kx + y - ky > 0) t += 0.15;
        }
        return ramp(rmp, t, px, py);
    }));
}
let SHIP, SAT, UFO, PANEL, BIG_SHIP, BOSS, BOSS_UFO, EUFO, ALIENS, BIO, JELLY, MIMIC, MAGMA, SANTA, DEER, HAT, FLAKES, BAUBLES, GIFT, CANES, MOON, SLEIGH;
const fromRows = (rows, pal) => sprite(rows[0].length, rows.length, (x, y) => pal[rows[y][x]] || null);
const BOSS_LAMPS = []; // bossens vinglampor [dx, dy, ring] relativt mitten; blinkar när bossen ritas
function bigShipSprite() { // detaljerat skepp för startsidan: skuggad kropp, cockpit, svepta vingar, kanoner, två motorer
    return sprite(31, 38, (px, y) => {
        const x = px - 15, ax = Math.abs(x);
        if (ax >= 12 && ax <= 13 && y >= 20 && y <= 34) return y <= 21 ? C.red : ax === 12 ? C.lgrey : C.grey; // vingspetskanoner
        if (y >= 33 && ax >= 1 && ax <= 4) return y >= 36 && (ax === 2 || ax === 3) ? C.orange : C.dgrey; // motormunstycken
        const hw = y < 10 ? 0.5 + y * 0.3 : 3.5 + (y - 10) * 0.04;
        if (y <= 34 && ax <= hw) {
            if ((x * x) / 4 + ((y - 13) ** 2) / 16 <= 1) return x < 0 && y < 12 ? C.white : x > 0 ? C.blue : C.cyan; // cockpit
            if (y === 24 || y === 25) return ax <= 1 ? C.white : C.red; // ränder
            return ramp([C.dgrey, C.grey, C.lgrey, C.white], 0.55 - 0.5 * (x / hw), px, y);
        }
        const span = Math.min(12, 3 + (y - 17) * 0.75);
        if (y >= 17 && y <= 32 && ax <= span) {
            if (y === 32 || ax >= Math.floor(span)) return C.blue; // vingkant
            if (ax % 4 === 0) return C.blue; // panelfogar
            if (y === 29 && ax >= 6 && ax <= 9) return C.yellow; // markering
            return ramp([C.blue, C.lblue, C.lgrey], 0.8 - ax / 14 - (y - 17) / 40, px, y);
        }
        return null;
    });
}
function santaSprite() { // tomten framifrån i sin raketsläde, nosen nedåt: luva, skägg, polkagriskanoner och grön släde med guldkant; mitten i (20, 17)
    return sprite(41, 36, (px, y) => {
        const x = px - 20, ax = Math.abs(x);
        if ((x - 9) ** 2 + (y - 3) ** 2 <= 5) return C.white; // tofs
        if (y >= 1 && y <= 8) { const cx = (8 - y) * 0.8, h = 1 + y * 0.8; if (Math.abs(x - cx) <= h) return ramp([C.red, C.red, C.lred], 0.6 - (x - cx) / h * 0.5, px, y); } // luva som lutar åt höger
        if (y >= 9 && y <= 11 && ax <= 9) return y === 11 || ax === 9 ? C.lgrey : C.white; // luvans kant
        if (y >= 12 && y <= 17 && ax <= 7) { // ansikte: arga ögonbryn, ögon, röd nos
            if (y === 12 + (ax < 3 ? 1 : 0) && ax >= 2 && ax <= 5) return C.white;
            if (y >= 13 && y <= 14 && (ax === 3 || ax === 4)) return C.black;
            if (y >= 14 && y <= 15 && ax <= 1) return C.red;
            if (y < 16 && ax < 7) return C.lred;
        }
        if (y >= 14 && y <= 28 && ax <= Math.min(9, 9 - (y - 19) * 0.9)) return y === 18 && ax <= 2 ? C.red : ramp([C.lgrey, C.white, C.white], 0.7 - x / 25 - (y % 4 === 0 ? 0.3 : 0), px, y); // skägg med mun
        if (ax >= 16 && ax <= 19 && y >= 13 && y <= 29) return y >= 28 ? C.dgrey : (x + y & 3) < 2 ? C.red : C.white; // polkagriskanoner
        if (y >= 17 && y <= 23 && ax <= 15) return ax >= 14 ? C.white : ramp([C.red, C.lred], 0.5 - x / 30, px, y); // röd rock med vita muddar
        const hull = 18 - (y - 23) * 0.5;
        if (y >= 24 && y <= 32 && ax <= hull) return y === 32 || ax > hull - 1 ? C.black : y <= 25 ? (y === 24 ? C.yellow : C.orange) : ramp([C.green, C.lgreen], 0.75 - ax / 30 - (y - 26) / 16, px, y); // släde med guldkant; svart kant syns mot norrskenet
        if (y === 34 && ax <= 15 || (y === 33 && (ax === 6 || ax === 11)) || (ax === 16 && y >= 32 && y <= 33)) return C.lgrey; // medar
        return null;
    });
}
function auroraSprite() { // norrsken: ridåer av strålar som tonar från grönt nertill till lila upptill, glest ditherat så att hindren syns
    return sprite(W, 100, (x, y) => {
        const d = 78 + 14 * Math.sin(x * 0.045) + 6 * Math.sin(x * 0.11 + 2) - y; // höjd över ridåns nederkant
        if (d < 0 || d > 62) return null;
        const ray = 0.6 + 0.4 * Math.sin(x * 0.45 + 3 * Math.sin(x * 0.09));
        return dith(x, y) + 0.47 < ray * (1 - d / 62) * 0.55 ? (d < 16 ? C.green : d < 36 ? C.blue : C.purple) : null;
    });
}
function makeSprites() {
    BIG_SHIP = bigShipSprite();
    const SHIP_ROWS = [
        '.....w.....',
        '....wwg....',
        '....wcg....',
        '...wccgg...',
        '...wwcgg...',
        '..bwwwggb..',
        '.bbwwrggbb.',
        'bbBwwwggBbb',
        'bB.wgggg.Bb',
        'B...ddd...B',
    ];
    const SHIP_COL = { w: C.white, g: C.lgrey, c: C.cyan, b: C.lblue, B: C.blue, r: C.red, d: C.dgrey };
    SHIP = sprite(11, SHIP_ROWS.length, (x, y) => SHIP_COL[SHIP_ROWS[y][x]] || null);
    const EUFO_ROWS = [ // fientligt UFO: kantigt, lila med rött öga och gröna lampor
        '.....PPP.....',
        '....PrrrP....',
        '.PPPPPPPPPPP.',
        'PgPgPgPgPgPgP',
        '.PPPPPPPPPPP.',
        '...d.....d...',
        '..d.......d..',
    ];
    EUFO = sprite(13, 7, (x, y) => ({ P: C.purple, r: C.red, g: C.lgreen, d: C.grey })[EUFO_ROWS[y][x]] || null);
    const ALIEN_ROWS = [ // tentakelvarelse; två bilder för vickande tentakler
        ['...ggggg...', '..ggggggg..', '.ggwkgwkgg.', '.ggggggggg.', '..gGgGgGg..', '.g.g.g.g.g.', 'g..g...g..g'],
        ['...ggggg...', '..ggggggg..', '.ggwkgwkgg.', '.ggggggggg.', '..gGgGgGg..', '..g.g.g.g..', '.g..g.g..g.'],
    ];
    ALIENS = [[C.lgreen, C.green], [C.lred, C.purple]].map(([light, dark]) => ALIEN_ROWS.map(rows =>
        sprite(11, 7, (x, y) => ({ g: light, G: dark, w: C.white, k: C.black })[rows[y][x]] || null)));
    BOSS_UFO = sprite(29, 15, (px, py) => { // bossen i jämna banor: stort UFO med röd kupol och lila disk
        const x = px - 14, y = py - 8;
        if (y < 0 && (x * x) / 30 + ((y + 1) ** 2) / 36 <= 1) return x <= -2 && y <= -4 ? C.white : x >= 2 ? C.red : C.lred;
        if ((x * x) / 196 + ((y - 1) ** 2) / 12 <= 1) return y <= -1 ? (x < -4 ? C.lgrey : C.purple) : y === 0 ? C.lgrey : y <= 2 ? C.purple : C.dgrey;
        if (y >= 4 && y <= 6 && Math.abs(x) <= 2) return y === 6 ? C.red : C.grey; // laserkanon under disken
        return null;
    });
    BOSS_LAMPS.length = 0;
    BOSS = sprite(39, 29, (px, y) => { // bossen i udda banor: insektslikt krigsskepp ovanifrån med nosen nedåt, mitten i (19, 14)
        const x = px - 19, ax = Math.abs(x), side = Math.sign(x);
        if (ax >= 16 && ax <= 18 && y >= 3 && y <= 14) { // cyan kanonkapslar på vingspetsarna, mynning nedåt
            const d = x - side * 17;
            return y === 3 || y === 14 ? C.dgrey : d < 0 ? C.white : d === 0 ? C.cyan : C.lblue;
        }
        if (y <= 1 && (ax === 2 || ax === 3)) return C.dgrey; // motormunstycken baktill
        const hw = y < 4 ? 3 : y < 16 ? 3 + (y - 4) * 0.35 : 7.2 - (y - 16) * 0.7; // kroppens halva bredd
        if (y >= 1 && y <= 22 && ax <= hw) {
            const c = x * x + (y - 12) ** 2;
            if (c <= 1) return C.white; if (c <= 3) return C.lred; if (c <= 7) return C.red; // röd kärna
            if (y === 18 && ax === 3) return C.yellow; // ögon
            if (y % 4 === 0 || ax >= Math.floor(hw)) return ax >= Math.floor(hw) ? C.black : C.dgrey; // kant och plåtfogar (svart kant syns mot den blå rymden)
            return ramp([C.dgrey, C.purple, C.lblue], 0.6 - 0.45 * (x / hw), px, y);
        }
        if (y >= 20) { // böjda käkar framtill
            const cx = y <= 24 ? 4 + (y - 20) * 0.9 : 7.6 - (y - 24) * 1.1;
            if (Math.abs(ax - cx) <= (y >= 26 ? 0.6 : 1.1)) return y >= 27 ? C.white : ax < cx ? C.lgrey : C.purple;
        }
        const top = 9 - (ax - 4) * 0.5, bot = 19 - (ax - 4) * 0.6; // bakåtsvepta vingar
        if (ax >= 4 && ax <= 16 && y >= top && y <= bot) {
            const mid = Math.round((top + bot) / 2);
            if (y === mid && ax % 3 === 0 && ax <= 15) { BOSS_LAMPS.push([x, y - 14, ax / 3 - 2]); return C.lgreen; } // lamprad
            if (y < top + 1 || y > bot - 1) return C.black;
            return ax % 4 === 0 ? C.dgrey : ramp([C.dgrey, C.purple, C.purple, C.lblue], 0.7 - ax / 40 - (x > 0 ? 0.1 : 0), px, y);
        }
        return null;
    });
    SAT = sprite(19, 7, (x, y) => { // två solpaneler, guldfoliekropp, antenn
        if ((x <= 6 || x >= 12) && y >= 1 && y <= 5) {
            if (y === 1 || y === 5 || x === 0 || x === 6 || x === 12 || x === 18) return C.grey;
            return y === 3 || x % 3 === 0 ? C.blue : ((x + y) % 4 === 0 ? C.cyan : C.lblue);
        }
        if ((x === 7 || x === 11) && y === 3) return C.grey;
        if (x >= 8 && x <= 10 && y >= 1 && y <= 5) return y === 1 ? C.white : x === 10 ? C.grey : y === 3 ? C.yellow : y === 4 ? C.orange : C.lgrey;
        if (x === 9 && y === 0) return C.lgrey;
        return null;
    });
    UFO = sprite(17, 9, (px, py) => { // cyan glaskupol och metalldisk med skuggad undersida
        const x = px - 8, y = py - 5;
        if (y < 0 && (x * x) / 12.96 + ((y + 0.5) ** 2) / 17.64 <= 1) return x <= -1 && y <= -3 ? C.white : x >= 2 ? C.lblue : C.cyan;
        if ((x * x) / 68.9 + ((y - 1) ** 2) / 6.76 <= 1) return y <= -1 ? (x < -2 ? C.white : C.lgrey) : y === 0 ? C.lgrey : y === 1 ? C.grey : C.dgrey;
        return null;
    });
    PANEL = sprite(W, 62, (x, y) => (x + y) & 1 ? C.black : null); // halvgenomskinlig mörk ruta för GAME OVER
    // Värld 3: biomekaniska varelser
    BIO = {
        pod: fromRows([ // sporkapsel: grön bulb med lila prickar
            '...gGg...', '..gGWGg..', '.gGpGGGg.', 'gGGGGpGGg', 'gGpGGGGGg', 'gGGGGGpGg', '.gGGpGGg.', '..gGGGg..', '...gpg...',
        ], { g: C.green, G: C.lgreen, p: C.purple, W: C.white }),
        drone: fromRows([ // Bio-Drone: liten skalbagge med lila skal och rött öga
            'k.......k', '.kgGGGgk.', '.gGWGGGg.', 'kgggrgggk', '.gGGgGGg.', 'k.gGgGg.k', '...g.g...',
        ], { k: C.grey, g: C.purple, G: C.lblue, W: C.white, r: C.red }),
        leech: fromRows([ // igel: segmenterad mask med rund sugmun
            '..rrr..', '.rRRRr.', '.rkkkr.', '..rRr..', '.rRRRr.', '..rRr..', '.rRRRr.', '..rRr..', '...r...',
        ], { r: C.red, R: C.lred, k: C.black }),
    };
    JELLY = [[C.lblue, C.blue, C.purple], [C.white, C.cyan, C.lgreen]].map(([bell, rim, tent]) => sprite(13, 11, (px, y) => { // manetvakt: [släckt, lysande]
        const x = px - 6;
        if (y <= 5) return (x * x) / 36 + ((y - 5) ** 2) / 25 <= 1 ? (y === 5 ? rim : x < -1 && y < 3 ? C.white : bell) : null;
        return (px === 2 || px === 6 || px === 10) && y % 3 !== 2 ? tent : null; // streckade tentakler
    }));
    const MIMIC_TOP = ['.o.......o.', 'ooyyyyyyyoo', 'oyykyyykyyo', 'oyyyyyyyyyo'], MIMIC_BOT = ['oyyyyyyyyyo', '.ooyyyyyoo.'];
    MIMIC = [['owrwrwrwrwo', '.rrrrrrrrr.', 'owrwrwrwrwo'], ['owywywywywo', 'oywywywywyo', 'oyyyyyyyyyo']].map(mouth => // falsk sol som biter: gapar och stänger
        fromRows([...MIMIC_TOP, ...mouth, ...MIMIC_BOT], { o: C.orange, y: C.yellow, k: C.black, w: C.white, r: C.red }));
    const MR = MAGMA_R;
    MAGMA = [0, 1].map(hot => sprite(MR * 2 + 3, MR * 2 + 3, (px, py) => { // Magma Titan: knölig sten med lavasprickor ut från kärnan; [sval, het] växlas så att sprickorna pulserar
        const x = px - MR - 1, y = py - MR - 1, d = Math.hypot(x, y), a = Math.atan2(y, x);
        const edge = MR * (0.88 + 0.07 * Math.sin(3 * a + 1) + 0.05 * Math.sin(7 * a + 2));
        if (d > edge) return null;
        const crack = Math.abs(Math.sin(a * 5 + d * 0.35) + 0.6 * Math.sin(a * 9 - d * 0.2 + 1));
        if (crack < 0.13 + hot * 0.07 && d > 4 && d < edge - 1.5) return d < MR * 0.45 || hot ? C.yellow : C.orange;
        if (crack < 0.3 + hot * 0.07 && d < edge - 1) return C.red; // glödande kant runt sprickan
        return ramp([C.black, C.brown, C.dgrey, C.grey], light(x / MR, y / MR), px, py);
    }));
    // Värld 5: julvärlden
    SANTA = santaSprite();
    const DEER_TOP = ['a.a.....a.a', '.aa.....aa.', '..aa...aa..', '...bbbbb...', '.bbkbbbkbb.', '...bbbbb...', '....BnB....', '...rryrr...'];
    DEER = [['...bb.bb...', '..bb...bb..', '..h.....h..'], ['...bbbbb...', '....b.b....', '....h.h....']].map(legs => // ren rakt framifrån; två bilder för galoppen
        fromRows([...DEER_TOP, ...legs], { a: C.yellow, b: C.orange, B: C.lgrey, k: C.white, n: C.black, r: C.green, y: C.yellow, h: C.grey }));
    HAT = fromRows(['...rrr.w', '..rrrrrr', '.rrrrr..', 'wwwwwww.'], { r: C.red, w: C.white });
    FLAKES = [6, 2].map(n => sprite(n * 2 + 1, n * 2 + 1, (px, py) => { // [stor, liten] snöflinga: kors, diagonaler och små grenar
        const a = Math.abs(px - n), b = Math.abs(py - n), hi = Math.max(a, b), lo = Math.min(a, b);
        return hi <= 1 ? C.white : lo === 0 || (lo === 1 && hi === 4) ? (hi % 3 ? C.white : C.cyan) : a === b && a <= n - 2 ? C.cyan : null;
    }));
    BAUBLES = [[C.black, C.red, C.lred, C.white], [C.blue, C.lblue, C.cyan, C.white], [C.brown, C.orange, C.yellow, C.white]].map(rmp => sprite(11, 13, (px, py) => { // julgranskula med guldhatt och sicksackband
        const x = px - 5, y = py - 7;
        if (y <= -5) return Math.abs(x) <= 1 ? (y === -7 ? C.lgrey : C.yellow) : null;
        if (x * x + y * y > 28) return null;
        return y === (px & 1) ? C.white : ramp(rmp, light(x / 5.3, y / 5.3) * 0.88, px, py);
    }));
    GIFT = fromRows(['..ww.ww..', '...www...', 'ggggwgggg', 'GGGGwGGGG', 'ggggwgggg', 'wwwwwwwww', 'ggggwgggg', 'ggggwgggg', 'GGGGwGGGG'], { g: C.lgreen, G: C.green, w: C.white });
    const CANE = ['..rrwwr..', '.rww.rrw.', '.ww...ww.', '......rr.', '......ww.', '......rr.', '......ww.', '......rr.', '......ww.'];
    CANES = [0, 1, 2, 3].map(k => sprite(9, 9, (x, y) => { for (let i = 0; i < k; i++) [x, y] = [y, 8 - x]; return { r: C.lred, w: C.white }[CANE[y][x]] || null; })); // polkagriskäpp i fyra vridningar
    MOON = sprite(45, 45, (px, py) => { // stor blek måne långt bort: platt och mörk så att den inte ser ut som ett hinder
        const x = px - 22, y = py - 22, d = Math.hypot(x, y);
        if (d > 22) return null;
        const sea = Math.hypot(x + 6, y + 5) < 6 || Math.hypot(x - 8, y - 4) < 5 || Math.hypot(x + 3, y - 11) < 4;
        return dith(px, py) < (sea ? -0.3 : 0) ? C.grey : C.dgrey;
    });
    SLEIGH = fromRows([ // tomtens ekipage från sidan, bara en siluett i bakgrunden
        '.....xx.................x.x.........x.x.........x.x.',
        '....xxx.................xxx.........xxx.........xxx.',
        '....xxx..................x...........x...........x..',
        'x...xxxx................xxxx........xxxx........xxxx',
        'xx.xxxxxx....x..........xx..........xx..........xx..',
        'xxxxxxxxxx..xx....xxxxxxxx....xxxxxxxx....xxxxxxxx..',
        'xxxxxxxxxxxxx.x.x.xxxxxxx.x.x.xxxxxxx.x.x.xxxxxxx...',
        '.xxxxxxxxxxx......x.....x.....x.....x.....x.....x...',
        '..x......x.......x......x....x......x....x......x...',
        'xxxxxxxxxxxxx....x.......x...x.......x...x.......x..',
    ], { x: C.black });
}

function drawCapsule(g, o, tick) { // vapenkapsel i värld 4: färgad kapsel med bokstav, blinkande kant
    const x = Math.round(o.x), y = Math.round(o.y), [dark, lite, ch] = WEAPONS[o.weapon];
    g.fillStyle = tick % 16 < 8 ? C.white : lite; g.fillRect(x - 4, y - 3, 9, 7); g.fillRect(x - 3, y - 4, 7, 9);
    g.fillStyle = dark; g.fillRect(x - 3, y - 3, 7, 7);
    text(g, ch, x - 1, y - 2, C.white);
}

function drawSun(g, o, tick) { // ditherat glödsken, skuggad kärna, roterande strålar
    const x = Math.round(o.x), y = Math.round(o.y);
    const glow = o.red ? C.red : C.orange, core = o.red ? [C.red, C.lred, C.white] : [C.orange, C.yellow, C.white];
    g.fillStyle = glow;
    for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > 3.5 && d <= 6 && dith(dx + (tick >> 3), dy) + 0.5 < (1 - (d - 3.5) / 2.5) * 0.7) g.fillRect(x + dx, y + dy, 1, 1);
    }
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        if (dx * dx + dy * dy > 10) continue;
        g.fillStyle = ramp(core, light(dx / 3, dy / 3) + 0.2, x + dx, y + dy); g.fillRect(x + dx, y + dy, 1, 1);
    }
    for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4 + tick * 0.04;
        for (const dist of k % 2 ? [5] : [5, 6, 7]) {
            g.fillStyle = dist === 5 ? core[1] : glow;
            g.fillRect(x + Math.round(Math.cos(a) * dist), y + Math.round(Math.sin(a) * dist), 1, 1);
        }
    }
}

const TWIN_DX = 16, MAX_SPEED = 110; // nås vid sträcka 2400, alltså den sista femtedelen av en bana
const LEVEL_LEN = 3000, END_SPEED = 35, BOSS_HP = 40; // banans längd, fart på slutsträckan, bossens träffar (stora skott räknas dubbelt)
const BOSS_HW = 19, BOSS_HH = 14, BOSS_GUN = 17; // bossen i udda banor: halv bredd och höjd, kanonkapslarnas avstånd från mitten
const BOSS_PARTS = [[C.purple, 4, 3], [C.purple, 3, 3], [C.purple, 3, 2], [C.lblue, 3, 2], [C.blue, 4, 2], [C.blue, 2, 2], [C.red, 3, 3], [C.lred, 2, 1], [C.white, 1, 1],
    [C.cyan, 2, 4], [C.cyan, 2, 4], [C.lgreen, 1, 1], [C.lgreen, 1, 1], [C.lgrey, 1, 3], [C.lgrey, 1, 3], [C.yellow, 1, 1], ...SPARKS];
function drawStar(g, o, tick) { // polstjärna: stor ljus fyruddig stjärna med blinkande strålar
    const x = Math.round(o.x), y = Math.round(o.y), L = 6 + (tick >> 2) % 2;
    g.fillStyle = C.lblue; for (let i = -L; i <= L; i++) { g.fillRect(x + i, y, 1, 1); g.fillRect(x, y + i, 1, 1); }
    g.fillStyle = C.cyan; for (let i = -3; i <= 3; i++) { g.fillRect(x + i, y - 1, 1, 3); g.fillRect(x - 1, y + i, 3, 1); }
    g.fillStyle = C.white; g.fillRect(x - 1, y - 1, 3, 3); g.fillRect(x - 4, y, 9, 1); g.fillRect(x, y - 4, 1, 9);
}

const HOLE_X = W / 2, HOLE_Y = 56; // svarta hålets position efter bossen
function drawHole(g, x, y, tick, grow) { // svart hål: svart kärna, ljus fotonring och snurrande ackretionsskiva
    const R = 10 * grow, D = [C.purple, C.red, C.orange, C.yellow];
    if (R < 1) return;
    for (let dy = -Math.ceil(R * 1.2); dy <= Math.ceil(R * 1.2); dy++) for (let dx = -Math.ceil(R * 2.4); dx <= Math.ceil(R * 2.4); dx++) {
        const d = Math.hypot(dx, dy), e = Math.hypot(dx, dy * 2.6), px = x + dx, py = y + dy;
        let col = null;
        if (d < R) col = C.black;
        else if (d < R + 1.2) col = (Math.atan2(dy, dx) * 4 + tick * 0.3) % 2 < 1 ? C.white : C.lred;
        if (e > R * 1.25 && e < R * 2.4 && !(d < R + 1.2 && dy < 0)) { // skivan syns framför hålet men döljs bakom det
            const a = Math.atan2(dy * 2.6, dx) - tick * 0.06, fade = 1 - (e - R * 1.25) / (R * 1.15);
            col = ramp(D, (0.55 + 0.45 * Math.sin(a * 3 + e * 0.4)) * fade, px, py);
        }
        if (col) { g.fillStyle = col; g.fillRect(px, py, 1, 1); }
    }
}

function drawCrystal(g, o, tick) { // laser-power-up: glittrande cyan kristall
    const x = Math.round(o.x), y = Math.round(o.y);
    [1, 3, 5, 7, 5, 3, 1].forEach((w, i) => {
        const h = (w - 1) / 2, row = y - 3 + i;
        for (let dx = -h; dx <= h; dx++) {
            g.fillStyle = dx < 0 ? (i < 3 ? C.white : C.cyan) : dx === 0 ? C.white : (i < 3 ? C.lblue : C.blue);
            g.fillRect(x + dx, row, 1, 1);
        }
    });
    g.fillStyle = tick % 8 < 4 ? C.white : C.cyan; // roterande glitter
    for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2 + tick * 0.08;
        g.fillRect(x + Math.round(Math.cos(a) * 6), y + Math.round(Math.sin(a) * 6), 1, 1);
    }
}

function drawGift(g, o, tick) { // julklapp med okänd power-up: grönt paket med roterande glitter (tomtens farliga paket är röda)
    const x = Math.round(o.x), y = Math.round(o.y);
    g.drawImage(GIFT, x - 4, y - 5);
    g.fillStyle = tick % 8 < 4 ? C.white : C.yellow;
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + tick * 0.08; g.fillRect(x + Math.round(Math.cos(a) * 8), y + Math.round(Math.sin(a) * 8), 1, 1); }
}

function drawObstacle(g, o, tick) {
    const x = Math.round(o.x), y = Math.round(o.y);
    if (o.kind === 'ufo') {
        g.drawImage(UFO, x - 8, y - 5);
        const lit = Math.floor(tick / 5) % 5;
        [-6, -3, 0, 3, 6].forEach((lx, i) => { g.fillStyle = i === lit ? C.yellow : i === (lit + 1) % 5 ? C.white : C.red; g.fillRect(x + lx, y + 1, 1, 1); });
    } else if (o.kind === 'eufo') {
        g.drawImage(EUFO, x - 6, y - 3);
        if (o.flash > 0) disc(g, x, y, 5, C.white);
    } else if (o.kind === 'alien') {
        g.drawImage(ALIENS[o.tough ? 1 : 0][(tick >> 3) % 2], x - 5, y - 3);
        if (o.hat) g.drawImage(HAT, x - 4, y - 7);
        if (o.flash > 0) disc(g, x, y, 4, C.white);
    } else if (o.kind === 'meteor') { // brinnande meteor med eldsvans bakåt längs farten
        const vy = o.vy + o.speed, d = Math.hypot(o.vx, vy) || 1, ux = -o.vx / d, uy = -vy / d;
        for (let i = 12; i >= 1; i--) {
            if ((i + tick) % 3 === 0 && i > 4) continue; // flimrar
            g.fillStyle = i > 8 ? C.red : i > 4 ? C.orange : C.yellow;
            const w = i < 5 ? 2 : 1;
            g.fillRect(Math.round(x + ux * i * 1.3), Math.round(y + uy * i * 1.3), w, w);
        }
        disc(g, x, y, 3, C.orange); disc(g, x, y, 2, C.yellow); g.fillStyle = C.white; g.fillRect(x - 1, y - 1, 2, 2);
    } else if (o.kind === 'sting') { // sticksspår efter manetvakten: flimrande nässelceller
        g.fillStyle = (tick + x) % 6 < 3 ? C.cyan : C.lblue; g.fillRect(x, y, 1, 2);
    } else if (o.kind === 'spore') {
        const near = o.d < SPORE_RANGE * 0.6; // blekare och mindre långt från sprängningen
        g.fillStyle = near ? C.lgreen : C.green; if (near) g.fillRect(x - 1, y - 1, 3, 3); else g.fillRect(x, y, 1, 1);
        if (near) g.fillStyle = tick % 8 < 4 ? C.purple : C.green; g.fillRect(x, y, 1, 1);
    } else if (o.kind === 'mimic' && !o.open) {
        drawSun(g, o, tick); // ser ut som en vanlig gul sol tills skeppet kommer nära
    } else if (BIO_PARTS[o.kind]) { // sporkapsel, drönare, igel, manetvakt, avslöjad mimic
        const spr = o.kind === 'jelly' ? JELLY[+glowing(o)] : o.kind === 'mimic' ? MIMIC[(tick >> 3) % 2] : BIO[o.kind];
        g.drawImage(spr, x - (spr.width >> 1), y - (spr.height >> 1));
        if (o.flash > 0) disc(g, x, y, o.r, C.white);
    } else if (XMAS_PARTS[o.kind]) { // snöflinga, ren, julgranskula
        const spr = o.kind === 'deer' ? DEER[(tick >> 3) % 2] : o.kind === 'flake' ? FLAKES[+!!o.tiny] : BAUBLES[o.color];
        g.drawImage(spr, x - (spr.width >> 1), y - (spr.height >> 1));
        if (o.rudolf) disc(g, x, y + 1, 1, tick % 16 < 10 ? C.red : C.lred); // Rudolfs nos
        if (o.flash > 0) disc(g, x, y, o.r - 1, C.white);
    } else if (o.kind === 'sun') {
        if (o.gift) drawGift(g, o, tick); else if (o.weapon) drawCapsule(g, o, tick); else if (o.star) drawStar(g, o, tick); else if (o.laser) drawCrystal(g, o, tick); else drawSun(g, o, tick);
    } else if (o.kind === 'planet') {
        o.spr ??= planetSprite(o);
        g.drawImage(o.spr, x - o.off[0], y - o.off[1]);
        if (o.flash > 0) disc(g, o.x, o.y, o.r, C.white); // blinkar vitt vid träff
    } else if (o.kind === 'asteroid') {
        o.frames ??= asteroidFrames(o);
        if (o.ramp === 2) for (let i = 1; i <= 4; i++) { // brinnande sten: flimrande eldsvans bakåt
            if ((i + tick) % 3 === 0) continue;
            g.fillStyle = FLAME[i - 1];
            g.fillRect(x - Math.sign(o.vx) * i, y - o.r - i + 1, i < 3 ? 2 : 1, 1);
        }
        const f = ((Math.floor(o.rot / (Math.PI * 2) * 8) % 8) + 8) % 8;
        g.drawImage(o.frames[f], x - o.r - 1, y - o.r - 1);
    } else {
        g.drawImage(SAT, x - 9, y - 3);
        g.fillStyle = tick % 40 < 20 ? C.red : C.white; g.fillRect(x, y - 4, 1, 1);
    }
}

function drawShip(g, x, y, tick) {
    x = Math.round(x); y = Math.round(y);
    g.drawImage(SHIP, x - 5, y - 7);
    const len = 3 + (tick % 4 < 2 ? 1 : 0); // flimrande motorflamma
    const rows = [[C.yellow, C.white], [C.orange, C.yellow], [null, C.orange], [null, C.red]];
    for (let i = 0; i < len; i++) {
        const [side, mid] = rows[i];
        if (side) { g.fillStyle = side; g.fillRect(x - 1, y + 3 + i, 3, 1); }
        g.fillStyle = mid; g.fillRect(x, y + 3 + i, 1, 1);
    }
    const blink = tick % 30 < 15; // positionsljus på vingspetsarna
    g.fillStyle = blink ? C.red : C.blue; g.fillRect(x - 5, y + 2, 1, 1);
    g.fillStyle = blink ? C.lgreen : C.blue; g.fillRect(x + 5, y + 2, 1, 1);
}

window.startGame = function (dotnet, initialBest) { // dotnet = Home.razor (highscore-listan), initialBest = listans etta
    const cv = document.getElementById('game');
    if (!cv || cv._running) return;
    cv._running = true;
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    makeSprites();

    // Bakgrund: tre stjärnlager i olika fart + en ditherad nebulosa långt bak (sömlöst upprepad i höjdled)
    const STAR_SPEED = [0, 0.12, 0.35, 0.85];
    const stars = Array.from({ length: 55 }, (_, i) => ({ x: Math.random() * W, y: Math.random() * H, s: i < 30 ? 1 : i < 47 ? 2 : 3 }));
    const NEB_H = H * 2;
    const blobs = Array.from({ length: 6 }, () => ({ x: Math.random() * W, y: Math.random() * NEB_H, r: 20 + Math.random() * 35, k: 0.3 + Math.random() * 0.4 }));
    const fog = (x, y) => {
        let d = 0;
        for (const b of blobs) { let dy = Math.abs(y - b.y); dy = Math.min(dy, NEB_H - dy); const dx = x - b.x; d += b.k * Math.exp(-(dx * dx + dy * dy) / (b.r * b.r)); }
        return d * 0.8 + dith(x, y);
    };
    const NEB = sprite(W, NEB_H, (x, y) => fog(x, y) < 0.85 ? null : C.blue); // dämpad: bara glest, mörkblått rutmönster
    const K = Math.PI * 2 / NEB_H; // ådrorna upprepas sömlöst i höjdled
    const nebula3 = () => { // värld 3 i tre ljusstyrkor: ådrorna pulserar, dämpat så att fienderna syns
        const cell = new Uint8Array(W * NEB_H); // räknas en gång per pixel och delas av de tre bilderna
        for (let y = 0; y < NEB_H; y++) for (let x = 0; x < W; x++) {
            const a = Math.abs(Math.sin(x * 0.06 + 2.2 * Math.sin(y * K * 2) + Math.sin(y * K * 5 + x * 0.03)));
            const b = Math.abs(Math.sin(x * 0.045 - 1.8 * Math.sin(y * K * 3 + 1) + 4));
            cell[y * W + x] = a < 0.05 + dith(x, y) * 0.1 ? 1 : b < 0.04 + dith(x, y) * 0.08 ? 2 : (t => t > 1.05 ? 3 : t > 0.7 ? 4 : 0)(fog(x, y)); // lila åder, grön åder, mörklila nebulosa
        }
        return [[C.blue, C.dgrey], [C.blue, C.green], [C.purple, C.green]].map(([pv, gv]) => sprite(W, NEB_H, (x, y) => [null, pv, gv, C.purple, C.blue][cell[y * W + x]]));
    };
    let NEB3 = null, NEB4 = null, AURORA = null, nebY = 0; // NEB3, NEB4 och AURORA ritas först när värld 3, 4 och 5 visas
    const CYCLE = [C.red, C.lred, C.orange, C.yellow, C.white, C.yellow, C.orange, C.lred]; // rasterfärger för GAME OVER

    let dir = 0, vdir = 0, keys = { l: false, r: false, u: false, d: false }, mode = 'title'; // 'title' = startsidan, 'play' = spelet
    const notify = (method, ...args) => dotnet?.invokeMethodAsync(method, ...args).catch(() => { }); // till Razor-sidan
    const naming = () => !!document.getElementById('hs-name') || !!document.getElementById('settings'); // namninmatning eller inställningar öppna: spelet ska inte starta
    const start = () => { if (naming()) return; mode = 'play'; reset(); notify('OnPlay'); };
    const retry = () => { if (naming() || performance.now() - s.deadAt < 600) return; reset(); notify('OnPlay'); };
    let s, last = performance.now(), tick = 0, best = 0, newBest = false;
    best = initialBest || 0; // listan sparas av HighscoreService (C#)

    const START_LEVEL = Math.max(1, parseInt(new URLSearchParams(location.search).get('level')) || 1); // test: ?level=2 börjar på bana 2
    function reset() { s = { x: W / 2, y: H - 24, obs: [], dist: 0, speed: 50, next: 0.5, dead: false, deadAt: 0, shots: [], debris: [], bonus: 0, cool: 0, sunNext: 6 + Math.random() * 6, big: 0, ufoNext: 20 + Math.random() * 15, inv: 0, redNext: 15 + Math.random() * 10, spread: 0, laserNext: 12 + Math.random() * 6, starNext: 7 + Math.random() * 6, twin: 0, laser: 0, beam: 0, wpn: null, wpnT: 0, storm: false, bombs: 3, flashT: 0, metNext: 3, level: START_LEVEL, lvStart: 0, msg: 'LEVEL ' + START_LEVEL, msgT: 2.5, boss: null, ebul: [], outro: null, mimics: 0, mimicNext: 10, beat: 0, note: 0, wind: 0, windT: 0, fly: 0, leech: null, startAt: performance.now() }; sfx.start(); }
    const score = () => Math.floor(s.dist) + s.bonus;
    function destroy(o) { // spräng ett hinder i bitar (gemensamt för skott och laser)
        o.hit = true;
        if (o.kind !== 'spore' && o.kind !== 'sting' && !o.tiny) s.bonus += 10; // sporer, sticksspår och små snöflingor ger inga poäng
        if (XMAS_PARTS[o.kind]) {
            breakApart(o, s.debris, XMAS_PARTS[o.kind]);
            if (o.tiny) return; // tyst, annars blir en smart bomb en ljudvägg
            sfx.chime(); noise(0.15, 0.1);
            if (o.kind === 'flake') for (const vx of [-28, 0, 28]) s.obs.push(tinyFlake(o.x, o.y, vx)); // stor flinga spricker i tre små
            return;
        }
        if (BIO_PARTS[o.kind]) {
            breakApart(o, s.debris, BIO_PARTS[o.kind]);
            if (o.kind !== 'spore' && o.kind !== 'sting') sfx.squelch(); // annars blir en smart bomb en ljudvägg
            if (o.kind === 'pod') for (const vx of [-18, 18]) for (const vy of [-18, 18]) s.obs.push({ kind: 'spore', x: o.x, y: o.y, r: 2, vx, vy, hp: 1, d: 0 }); // spricker i 4 långsamma sporer: dödliga vid sprängningen, ofarligare ju längre bort de kommit
            return;
        }
        if (o.kind === 'ufo') { s.inv = 10; breakApart(o, s.debris, UFO_PARTS); sfx.ufoDown(); return; }
        if (o.kind === 'satellite') { breakApart(o, s.debris, SATELLITE_PARTS); sfx.breakup(); }
        else if (o.kind === 'eufo') { breakApart(o, s.debris, [[C.purple, 3, 2], [C.purple, 3, 2], [C.purple, 2, 2], [C.red, 2, 1], [C.lgreen, 1, 1], [C.grey, 1, 2], ...SPARKS]); sfx.breakup(); }
        else if (o.kind === 'alien') { const c = o.tough ? C.lred : C.lgreen; breakApart(o, s.debris, [[c, 2, 2], [c, 2, 2], [c, 1, 2], [c, 2, 1], [C.white, 1, 1], [C.black, 1, 1]]); tone('square', 900, 120, 0.2, 0.08); noise(0.2, 0.15); }
        else if (o.kind === 'meteor') { breakApart(o, s.debris, [[C.orange, 2, 2], [C.red, 2, 2], [C.yellow, 1, 1], ...SPARKS]); noise(0.3, 0.2); }
        else if (o.kind === 'planet') {
            const rmp = PLANET_RAMPS[o.ramp]; sfx.breakup(); noise(0.6, 0.3);
            breakApart(o, s.debris, [[rmp[2], 5, 4], [rmp[2], 4, 4], [rmp[3], 4, 3], [rmp[1], 3, 3], [rmp[2], 3, 2], [rmp[3], 3, 3], [C.yellow, 4, 1], [C.yellow, 3, 1], ...SPARKS]);
        } else {
            const rmp = ROCK_RAMPS[o.ramp], big = o.r > SMALL_ROCK; noise(0.25, 0.2); tone('square', 400, 90, 0.15, 0.08);
            breakApart(o, s.debris, [[rmp[2], 2, 2], [rmp[3], 2, 2], [rmp[1], 2, 1], [rmp[2], 1, 2], [rmp[3], 1, 1], [rmp[2], 1, 1],
                ...(big ? [[rmp[2], 3, 3], [rmp[3], 3, 2], [rmp[1], 2, 3]] : []), ...(o.ramp === 2 ? SPARKS : [])]);
        }
    }
    function outro(dt) { // allt står still; skeppet styrs in i hålet, krymper och snurrar
        const o = s.outro; o.t += dt; s.msgT -= dt;
        s.speed = Math.max(0, s.speed - 50 * dt);
        if (o.t < 1.5) return;
        if (!o.sound) { o.sound = true; tone('triangle', 900, 50, 2.2, 0.12); tone('sawtooth', 120, 30, 2.2, 0.05); }
        const dx = HOLE_X - s.x, dy = HOLE_Y - s.y, d = Math.hypot(dx, dy), v = Math.min(d, (20 + (o.t - 1.5) * 40) * dt);
        if (d > 0.5) { s.x += dx / d * v; s.y += dy / d * v; }
        o.sc = Math.min(1, d / 40); o.rot += dt * (2 + (1 - o.sc) * 10);
        if (d < 1 || o.t > 9) { // nästa bana
            s.outro = null; s.obs = []; s.x = W / 2; s.y = H - 24;
            s.level++; s.lvStart = s.dist; s.ended = false; s.storm = false; s.fly = 0; s.note = 0; s.windT = 0; s.bombs = 3; /* ny bana fyller på smarta bomber, högst 3 */ s.metNext = 3; s.mimics = 0; s.mimicNext = 10; s.msg = 'LEVEL ' + s.level; s.msgT = 2.5; sfx.start();
        }
    }
    const world = () => (s.level - 1) % 5 + 1; // 1: nebulosa och planeter, 2: svart rymd med aliens, 3: biomekaniska nebulosan, 4: asteroidstormen, 5: julvärlden
    const unleech = () => { destroy({ kind: 'leech', x: s.x, y: s.y - 2, vx: 0 }); s.leech = null; }; // iglen dör: skakad loss, tagen av tvillingen eller en smart bomb
    function bomb() { // smart bomb: spränger allt på skärmen (bossen tar 10 i skada), 3 per spel
        if (s.dead || s.outro || s.bombs <= 0) return;
        s.bombs--; s.flashT = 0.35; buzz([80, 40, 160]);
        if (s.leech) unleech();
        for (const o of s.obs) if (!o.hit && o.kind !== 'sun' && o.y > -10 && o.y < H + 10) destroy(o);
        s.ebul = [];
        if (s.boss) hitBoss(10);
        noise(1.2, 0.4); tone('sawtooth', 200, 30, 1, 0.12); tone('square', 1200, 100, 0.5, 0.08);
    }
    function bossPhase(bo, sound) { // fas 1–3 efter hälsa (Magma Titan och tomten); meddelande, blixt och ljud vid fasbyte
        const ph = bo.hp > bo.max * 2 / 3 ? 1 : bo.hp > bo.max / 3 ? 2 : 3;
        if (ph > bo.phase) { bo.phase = ph; s.flashT = 0.15; s.msg = ph === 3 ? 'CRITICAL!' : 'PHASE 2'; s.msgT = 1.5; sound(); }
        return ph;
    }
    function santaClaus(bo, dt) { // tomten: klappregn → polkagrisbumeranger → renrusning → (från fas 2) slädattack
        const R = Math.random, ph = bossPhase(bo, sfx.hoho), pause = [2.4, 1.9, 1.4][ph - 1];
        if (bo.dash) { // 1: skakar med siktlinje, 2: dyker rakt ner, 3: åker upp igen
            if (bo.dash === 1) { if ((bo.dashT -= dt) <= 0) { bo.dash = 2; noise(0.7, 0.3); tone('sawtooth', 500, 60, 0.7, 0.12); } }
            else if (bo.dash === 2) { bo.y += 190 * dt; if (bo.y >= H - 20) { bo.dash = 3; buzz(60); } }
            else { bo.y -= 80 * dt; if (bo.y <= SANTA_Y) { bo.y = SANTA_Y; bo.dash = 0; bo.cool = pause; } }
            return;
        }
        if (bo.cool > 0 || bo.y < 30) return;
        const atk = bo.atk++ % (ph === 1 ? 3 : 4); bo.cool = pause;
        if (atk === 0) { // klappregn: solfjäder av röda paket som spricker i fyra gnistor
            const n = [3, 4, 5][ph - 1];
            for (let i = 0; i < n; i++) { const a = Math.PI / 2 + (i / (n - 1) - 0.5) * 1.7; s.ebul.push({ x: bo.x + Math.cos(a) * 12, y: bo.y + 14, vx: Math.cos(a) * 48, vy: Math.sin(a) * 48, gift: true, t: 1.5 }); }
            sfx.hoho();
        } else if (atk === 1) { // polkagrisbumeranger från kanonerna: bromsas upp, vänder vid skärmens nederkant och kommer tillbaka
            for (const side of [-1, 1]) for (const k of ph === 3 ? [1, 2] : [1]) s.ebul.push({ x: bo.x + side * 17, y: bo.y + 12, vx: side * 35 * k, vy: 120, ax: -side * 20 * k, ay: -50, cane: true });
            tone('triangle', 400, 1400, 0.25, 0.1); tone('triangle', 1400, 400, 0.25, 0.1, 0.25);
        } else if (atk === 2) { // renrusning i skilda filer utgående från skeppet, alltid en rakt mot det, efter en blinkande varning
            const lanes = Array.from({ length: 17 }, (_, i) => s.x + (i - 8) * 18).filter(x => x !== s.x && x >= 8 && x <= W - 8);
            bo.rain = Array.from({ length: [3, 4, 5][ph - 1] }, (_, i) => deer(i ? lanes.splice(Math.floor(R() * lanes.length), 1)[0] : s.x, -6, { hp: 1, vy: [55, 70, 85][ph - 1] }));
            bo.rainT = 0.9; [0, 1, 2, 3].forEach(i => tone('square', 2093, 2093, 0.05, 0.05, i * 0.12));
        } else { bo.dash = 1; bo.dashT = 0.9; tone('sawtooth', 100, 900, 0.9, 0.09); }
    }
    function magmaTitan(bo, dt) { // Magma Titan: lavaskur → meteorregn → kärnöverladdning i tur och ordning; fas 2 och 3 snabbare och tätare
        const R = Math.random, ph = bossPhase(bo, sfx.magma);
        if (R() < dt * (ph === 3 ? 30 : 10)) s.debris.push({ x: bo.x + (R() - 0.5) * 30, y: bo.y + (R() - 0.5) * 30, vx: (R() - 0.5) * 30, vy: -25 - R() * 25, w: 1, h: 1, // lavagnistor
            color: R() < 0.5 ? C.orange : C.yellow, spin: 0, rot: 0, life: 0.6 });
        const lava = (a, v) => s.ebul.push({ x: bo.x + Math.cos(a) * 10, y: bo.y + Math.sin(a) * 10, vx: Math.cos(a) * v, vy: Math.sin(a) * v, lava: true });
        if (bo.charge > 0) {
            if ((bo.charge -= dt) > 0) return;
            bo.charge = 0; bo.cool = [2.2, 1.6, 1.1][ph - 1];
            // kärnan brister: en ring av lava med en lucka snett nedåt på andra sidan om skeppet, så att man måste flytta sig dit
            const n = [12, 16, 20][ph - 1], toShip = Math.atan2(s.y - bo.y, s.x - bo.x); // tätt intill bossen hinner man inte flytta sig: då hamnar luckan där skeppet är
            const gap = Math.hypot(s.x - bo.x, s.y - bo.y) < 45 ? toShip : Math.PI / 2 + (s.x < bo.x ? -0.7 : 0.7);
            for (let i = 0; i < n; i++) if (i > 1 && i < n - 1) lava(gap + i * Math.PI * 2 / n, [55, 65, 75][ph - 1]);
            noise(0.8, 0.3); tone('square', 900, 60, 0.5, 0.1); buzz(80);
            return;
        }
        if (bo.cool > 0 || bo.y < 30) return;
        const atk = bo.atk++ % 3; bo.cool = [2.2, 1.6, 1.1][ph - 1];
        if (atk === 0) { // lavaskur: solfjäder nedåt
            const n = [5, 7, 9][ph - 1];
            for (let i = 0; i < n; i++) lava(Math.PI / 2 + (i / (n - 1) - 0.5) * 1.6, [50, 60, 70][ph - 1]);
            tone('sawtooth', 160, 60, 0.3, 0.1); noise(0.3, 0.15);
        } else if (atk === 1) { // meteorregn: små brinnande stenar uppifrån eller från sidorna, efter en blinkande varning vid kanten
            bo.rain = Array.from({ length: [3, 4, 5][ph - 1] }, () => {
                const side = R() < 0.35 ? (R() < 0.5 ? -1 : 1) : 0;
                return side ? burningRock(side < 0 ? -6 : W + 6, 30 + R() * 60, 4, { vx: -side * (30 + R() * 20), vy: 10 + R() * 15 })
                    : burningRock(15 + R() * (W - 30), -6, 4, { vy: 20 + R() * 20 });
            });
            bo.rainT = 0.6; sfx.whoosh();
        } else { bo.charge = 1.2; tone('sawtooth', 100, 1200, 1.2, 0.08); } // kärnöverladdning: laddar med blinkande kärna och växande ring
    }
    const buzz = pattern => { if (settings.vibration) try { navigator.vibrate?.(pattern); } catch { } }; // vibration (Android; iPhone saknar stöd)
    function die() {
        buzz(300);
        s.dead = true; s.deadAt = performance.now(); newBest = score() > best;
        if (newBest) best = score();
        sfx.crash(); notify('OnGameOver', score(), s.level, Math.round(s.deadAt - s.startAt)); // speltiden låter servern rimlighetskontrollera poängen
    }
    function hitBoss(dmg) {
        const b = s.boss; b.hp -= dmg; b.flash = 0.08;
        if (b.hp > 0) { tone('square', 220, 110, 0.06, 0.08); return; }
        for (let k = 0; k < (b.magma || b.santa ? 3 : 2); k++) breakApart(b, s.debris, b.santa ? SANTA_PARTS : b.magma ? MAGMA_PARTS : BOSS_PARTS);
        if (b.magma) { s.flashT = 0.3; sfx.magma(); } // Magma Titan brister i en stor lavaexplosion
        sfx.ufoDown(); noise(1, 0.3);
        buzz([60, 30, 60, 30, 200]); s.bonus += b.magma || b.santa ? 500 : 100; s.boss = null; s.ebul = []; s.shots = []; s.beam = 0; s.twin = 0; s.leech = null;
        s.msg = b.santa ? 'MERRY CHRISTMAS!' : 'LEVEL ' + s.level + ' CLEAR'; s.msgT = 2.5; s.outro = { t: 0, rot: 0, sc: 1 }; // farten stannar och skeppet sugs in i ett svart hål
    }
    const xs = () => s.twin > 0 ? [s.x, s.x + TWIN_DX] : [s.x]; // tvillingskeppet flyger till höger om originalet
    const bossW = b => b.ufo ? 14 : b.santa ? SANTA_HW - 2 : b.magma ? MAGMA_R - 2 : BOSS_HW - 1, bossH = b => b.ufo ? 8 : b.santa ? SANTA_HH - 1 : b.magma ? MAGMA_R - 2 : BOSS_HH; // var skott träffar bossen
    const fire = () => {
        if (s.dead || s.outro || s.cool > 0) return;
        if (s.laser > 0) { s.beam = 0.15; s.cool = 0.25; sfx.laser(); if (s.boss && s.boss.y > 0 && s.boss.y < s.y && xs().some(sx => Math.abs(s.boss.x - sx) < bossW(s.boss))) hitBoss(4); return; } // laser ersätter vanliga skott
        if (s.wpnT > 0) { // värld 4:s vapen ersätter vanliga skott; tvillingen skjuter samma
            for (const sx of xs()) {
                if (s.wpn === 'double') for (const dx of [-2, 2]) s.shots.push({ x: sx + dx, y: s.y - 8, vx: 0, dmg: 1 });
                else if (s.wpn === 'spread') for (const vx of [-80, -40, 0, 40, 80]) s.shots.push({ x: sx, y: s.y - 8, vx, dmg: 1 });
                else s.shots.push({ x: sx, y: s.y - 8, vx: 0, dmg: 4, heavy: true }); // tung laser: långsam, 4 i skada, går igenom det den spränger
            }
            s.cool = s.wpn === 'heavy' ? 0.4 : s.wpn === 'spread' ? 0.25 : 0.2;
            (s.wpn === 'heavy' ? sfx.laser : sfx.shoot)();
            return;
        }
        for (const sx of xs()) for (const vx of s.spread > 0 ? [-60, 0, 60] : [0]) s.shots.push({ x: sx, y: s.y - 8, vx, big: s.big > 0 }); // röd sol: framåt + snett åt sidorna
        s.cool = world() === 3 ? 0.11 : 0.2; // värld 3: nästan dubbel eldhastighet
        (s.big > 0 ? sfx.bigShoot : sfx.shoot)();
    };
    reset();
    const unlock = () => audio(); // startmelodin spelas av reset() när spelet börjar

    const setDir = () => { dir = (keys.r ? 1 : 0) - (keys.l ? 1 : 0); vdir = (keys.d ? 1 : 0) - (keys.u ? 1 : 0); };
    // Tangentbord används: dölj pekknapparna. Ett fingertryck visar dem igen.
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch') document.body.classList.remove('kbd'); });
    addEventListener('keydown', e => {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return; // formulär i Razor-komponenterna
        document.body.classList.add('kbd');
        if (e.key.startsWith('Arrow') || e.key === ' ') e.preventDefault(); // annars flyttar Android/WebView fokus
        unlock();
        if (mode === 'title' && (e.key === 's' || e.key === 'S') && !naming()) { notify('OnOpenSettings'); return; } // S öppnar inställningarna
        if (mode === 'title') { start(); return; }
        if (e.key === 'ArrowLeft') keys.l = true; else if (e.key === 'ArrowRight') keys.r = true;
        else if (e.key === 'ArrowUp') keys.u = true; else if (e.key === 'ArrowDown') keys.d = true;
        else if (e.key === ' ') { if (!s.dead) fire(); else retry(); }
        else if (e.key === 'Enter') bomb();
        setDir();
    });
    addEventListener('keyup', e => { if (e.key === 'ArrowLeft') keys.l = false; if (e.key === 'ArrowRight') keys.r = false; if (e.key === 'ArrowUp') keys.u = false; if (e.key === 'ArrowDown') keys.d = false; setDir(); });
    // Pekskärm: knapparna under spelytan styr som piltangenterna; FIRE skjuter automatiskt så länge den hålls in
    let fireHeld = false;
    const toCanvas = e => { const b = cv.getBoundingClientRect(); return { x: (e.clientX - b.left) * W / b.width, y: (e.clientY - b.top) * H / b.height }; };
    cv.addEventListener('pointerdown', e => { // tryck på spelytan: starta, börja om, eller bombikonerna uppe till höger
        unlock();
        if (mode === 'title') { start(); return; }
        if (s.dead) { retry(); return; }
        const p = toCanvas(e);
        if (p.y < 24 && p.x > W - 7 - Math.max(1, s.bombs) * 7) bomb();
    });
    for (const btn of document.querySelectorAll('#pad [data-k]')) {
        const k = btn.dataset.k;
        const press = on => {
            btn.classList.toggle('on', on);
            if (k === 'fire') fireHeld = on; else if (k !== 'bomb') { keys[k] = on; setDir(); }
        };
        btn.addEventListener('pointerdown', e => {
            e.preventDefault(); unlock(); try { btn.setPointerCapture(e.pointerId); } catch { }
            if (mode === 'title') { start(); return; }
            if (s.dead) { retry(); return; }
            if (k === 'bomb') bomb(); else press(true);
        });
        for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(ev, () => press(false));
        btn.addEventListener('contextmenu', e => e.preventDefault()); // långt tryck ska inte öppna menyn
    }

    function update(dt) {
        for (const d of s.debris) { d.x += d.vx * dt; d.y += (d.vy + s.speed * 0.6) * dt; d.rot += d.spin * dt; d.life -= dt; }
        s.debris = s.debris.filter(d => d.life > 0);
        if (s.dead) return;
        if (s.outro) { outro(dt); return; }
        if (fireHeld) fire(); // automatisk eld medan FIRE hålls in (fire() har egen nedkylning)
        s.cool -= dt; s.big -= dt; s.inv -= dt;
        s.ufoNext -= dt;
        if (s.ufoNext <= 0) { // tefatet korsar skärmen upptill och försvinner om det inte skjuts ner
            s.ufoNext = 25 + Math.random() * 20;
            const left = Math.random() < 0.5;
            s.obs.push({ kind: 'ufo', x: left ? -10 : W + 10, y: 35, r: 6, vx: left ? 45 : -45, phase: 0, turns: 0 });
            sfx.ufo();
        }
        const w4 = world() === 4, gift = world() === 5; // asteroidstormen: vapenkapslar i stället för gul sol, röd sol och kristall; julvärlden: samma power-ups men inslagna
        s.sunNext -= dt; s.wpnT -= dt;
        if (s.sunNext <= 0) { s.sunNext = 8 + Math.random() * 7; s.obs.push({ kind: 'sun', x: W / 2, y: -6, r: 3, vx: 0, phase: Math.random() * 6, gift, ...(w4 && { weapon: 'double' }) }); }
        s.flashT -= dt;
        if (world() === 3 && !s.ended && s.mimics < 2 && (s.mimicNext -= dt) <= 0) { // Mimic: falsk gul sol som inte svävar i sinusbana, högst två per bana
            s.mimics++; s.mimicNext = 12 + Math.random() * 8;
            s.obs.push({ kind: 'mimic', x: 20 + Math.random() * (W - 40), y: -6, r: 3, vx: 0, hp: 2 });
        }
        if (world() === 2 && !s.ended && (s.metNext -= dt) <= 0) { // brinnande meteorer går inte att skjuta ner
            s.metNext = 3 + Math.random() * 3; const left = Math.random() < 0.5;
            s.obs.push({ kind: 'meteor', x: 20 + Math.random() * (W - 40), y: -6, r: 3, vx: (left ? -1 : 1) * (15 + Math.random() * 25), vy: 70 });
            noise(0.4, 0.08);
        }
        s.redNext -= dt; s.spread -= dt;
        if (s.redNext <= 0) { s.redNext = 15 + Math.random() * 10; s.obs.push({ kind: 'sun', gift, ...(w4 ? { weapon: 'spread' } : { red: true }), x: W / 2, y: -6, r: 3, vx: 0, phase: Math.random() * 6 }); }
        s.starNext -= dt;
        if (s.starNext <= 0) { s.starNext = 12 + Math.random() * 8; s.obs.push({ kind: 'sun', star: true, x: W / 2, y: -6, r: 3, vx: 0, phase: Math.random() * 6 }); sfx.starAppear(); }
        s.laserNext -= dt;
        if (s.laserNext <= 0) { s.laserNext = 15 + Math.random() * 8; s.obs.push({ kind: 'sun', gift, ...(w4 ? { weapon: 'heavy' } : { laser: true }), x: W / 2, y: -6, r: 3, vx: 0, phase: Math.random() * 6 }); }
        for (const b of s.shots) {
            b.y -= (b.heavy ? 120 : 160) * dt; b.x += b.vx * dt;
            if (s.boss && Math.abs(b.x - s.boss.x) < bossW(s.boss) && Math.abs(b.y - s.boss.y) < bossH(s.boss)) { b.y = -99; hitBoss(b.big ? 2 : b.dmg || 1); if (!s.boss) break; continue; }
            for (const o of s.obs) if (!o.hit && !ghost(o) && Math.hypot(o.x - b.x, o.y - b.y) < o.r + (o.kind === 'satellite' ? 4 : 0) + (b.big || b.heavy ? 4 : 1)) {
                const by = b.y; b.y = -99; // skottet förbrukas mot alla hinder; satelliter, tefat, små stenar och (med stora skott) planeter går sönder
                if (o.kind === 'satellite' || o.kind === 'ufo' || (o.kind === 'asteroid' && !o.hp && (o.r <= SMALL_ROCK || world() === 2))) destroy(o);
                else if (o.kind === 'planet' ? b.big || b.heavy || o.small : o.hp) { // fiender med hp tål även vanliga skott; stora skott biter på planeter; slutsträckans små planeter tål även vanliga skott
                    if (glowing(o)) { tone('triangle', 1800, 1800, 0.05, 0.06); break; } // studsar mot den lysande manetvakten
                    o.hp = (o.hp ?? Math.floor((o.r - 12) / 2) + 2) - (b.dmg || 1); // radie 12–13: 2 skott ... 20–21: 6 skott
                    o.flash = 0.1;
                    if (o.hp > 0) { tone('square', 300, 150, 0.08, 0.1); break; }
                    destroy(o);
                }
                if (b.heavy && o.hit) { b.y = by; continue; } // tunga lasern fortsätter genom det den sprängt
                break;
            }
        }
        s.shots = s.shots.filter(b => b.y > -4 && b.x > -4 && b.x < W + 4);
        s.laser -= dt; s.beam -= dt; s.twin -= dt;
        if (s.beam > 0) for (const o of s.obs) { // laserstrålen spränger allt framför skeppet med en träff
            if (!o.hit && !ghost(o) && !glowing(o) && o.y < s.y && xs().some(sx => Math.abs(o.x - sx) < o.r + (o.kind === 'satellite' ? 6 : 2))) destroy(o);
        }
        s.obs = s.obs.filter(o => !o.hit);
        const ld = s.dist - s.lvStart, ending = ld >= LEVEL_LEN; // sträcka på denna bana
        if (ending && !s.ended) { // värld 3 lånar insektsbossen tills Void Queen byggs (steg 3 i backloggen)
            const ufo = world() === 2, magma = world() === 4, santa = world() === 5, hp = magma ? MAGMA_HP : santa ? SANTA_HP : BOSS_HP;
            s.ended = true; s.boss = { x: W / 2, y: ufo ? -12 : magma ? -MAGMA_R - 2 : santa ? -SANTA_HH - 3 : -BOSS_HH - 1, vx: magma ? 18 : santa ? 24 : 30, hp, max: hp, cool: 2, flash: 0, ufo, magma, santa, dash: 0, dashT: 0, lz: 0, lzT: 0, atk: 0, phase: 1, charge: 0, rain: null };
            s.msg = magma ? 'MAGMA TITAN' : santa ? 'SANTA CLAUS' : 'BOSS'; s.msgT = 2.5; s.note = 0; (santa ? sfx.hoho : magma ? sfx.magma : ufo ? sfx.ufoBoss : sfx.bossFanfare)();
        }
        if ((w4 || gift) && !s.storm && !ending && ld >= LEVEL_LEN / 2) { s.storm = true; s.msg = w4 ? 'METEOR STORM' : 'BLIZZARD!'; s.msgT = 2.5; sfx.storm(); } // andra halvan: tätare och vildare
        s.wind = 0;
        if (gift) {
            if (!s.fly && !ending && ld >= LEVEL_LEN / 4) { s.fly = dt; s.msg = 'HO HO HO!'; s.msgT = 2; sfx.hoho(); } // tomtens släde drar förbi i bakgrunden: ofarlig, förebådar bossen
            else if (s.fly) s.fly += dt;
            if (s.storm && !ending) { s.windT += dt; s.wind = 28 * Math.sin(s.windT * 1.1); } // snöstormens byar: alltid svagare än styrningen (70)
            for (const st of stars) st.x = (st.x + s.wind * st.s * dt + W) % W;
            if ((s.beat -= dt) <= 0) { // Jingle Bells: snabbare under banan, i moll när tomten kommit
                const n = JINGLE[s.note++ % JINGLE.length]; s.beat = n[1] * (s.ended ? 0.13 : 0.17 - 0.05 * Math.min(1, ld / LEVEL_LEN));
                sfx.jingle(n[0], s.beat, s.ended);
            }
        }
        if (world() === 3 && (s.beat -= dt) <= 0) { s.beat = 1.3 - 0.7 * Math.min(1, ld / LEVEL_LEN); sfx.heart(s.ended ? 0.22 : 0.12); } // hjärtslaget blir snabbare under banan och starkare vid bossen
        const bo = s.boss;
        if (bo) { // glider ner, patrullerar i sidled och skjuter riktade skott mot skeppet
            const edge = bo.ufo ? 14 : bo.santa ? SANTA_HW + 1 : bo.magma ? MAGMA_R + 1 : BOSS_HW + 1; // vänder innan vingspetsarna lämnar skärmen
            if (bo.y < (bo.magma ? 44 : bo.santa ? SANTA_Y : 40)) bo.y += (bo.magma ? 12 : 20) * dt; // Magma Titan och tomten är större och stannar lite lägre, under hälsostapeln
            else if (!bo.lz && !(bo.charge > 0) && !bo.dash) { bo.x += bo.vx * dt; if ((bo.x < edge && bo.vx < 0) || (bo.x > W - edge && bo.vx > 0)) bo.vx = -bo.vx; }
            bo.flash -= dt; bo.cool -= dt;
            if (bo.rain && (bo.rainT -= dt) <= 0) { s.obs.push(...bo.rain); bo.rain = null; } // meteorerna eller renarna kommer efter varningen
            if (bo.ufo) { // UFO-bossen: laddar (siktlinje), skjuter sedan en laserstråle rakt ner; står still under tiden
                if (!bo.lz && bo.cool <= 0 && bo.y >= 30) { bo.lz = 1; bo.lzT = 0.8; tone('sawtooth', 200, 1400, 0.8, 0.06); }
                else if (bo.lz && (bo.lzT -= dt) <= 0) {
                    if (bo.lz === 1) { bo.lz = 2; bo.lzT = 0.6; sfx.laser(); noise(0.5, 0.15); }
                    else { bo.lz = 0; bo.cool = 1 + Math.random() * 1.2; }
                }
                if (bo.lz === 2 && s.inv <= 0 && Math.abs(s.x - bo.x) < 6 && s.y > bo.y) { die(); return; }
            } else if (bo.magma) magmaTitan(bo, dt);
            else if (bo.santa) santaClaus(bo, dt);
            else if (bo.cool <= 0 && bo.y >= 30) {
                bo.cool = 1.1 + Math.random() * 0.5;
                for (const cx of [bo.x - BOSS_GUN, bo.x + BOSS_GUN]) { const dx = s.x - cx, dy = s.y - (bo.y + 1), d = Math.hypot(dx, dy) || 1; s.ebul.push({ x: cx, y: bo.y + 1, vx: dx / d * 70, vy: dy / d * 70 }); } // från kanonkapslarnas mynningar
                tone('sawtooth', 600, 200, 0.12, 0.06);
            }
            if (s.inv <= 0 && (bo.magma ? Math.hypot(bo.x - s.x, bo.y - s.y) < MAGMA_R + 2
                : Math.abs(bo.x - s.x) < (bo.ufo ? 13 : bo.santa ? SANTA_HW : BOSS_HW + 1) && Math.abs(bo.y - s.y) < (bo.ufo ? 14 : bo.santa ? SANTA_HH + 3 : BOSS_HH + 4))) { die(); return; }
        }
        for (const e of s.ebul) if (e.cane) { e.vx += e.ax * dt; e.vy += e.ay * dt; } // bumerang
            else if (e.gift && (e.t -= dt) <= 0) { // paketet spricker i fyra gnistor
                e.gift = false; e.lava = true; for (const [vx, vy] of [[-38, -22], [38, -22], [-38, 38]]) s.ebul.push({ x: e.x, y: e.y, vx, vy, lava: true });
                e.vx = e.vy = 38; tone('square', 900, 300, 0.08, 0.06);
            }
        for (const e of s.ebul) { e.x += e.vx * dt; e.y += e.vy * dt; if (s.inv <= 0 && Math.hypot(e.x - s.x, e.y - (s.y - 2)) < 4) { die(); return; } }
        s.ebul = s.ebul.filter(e => e.y < H + 4 && e.y > -4 && e.x > (e.cane ? -70 : -4) && e.x < W + (e.cane ? 70 : 4)); // käpparna får svänga ut en bit utanför kanten
        s.msgT -= dt;
        s.speed = ending ? s.speed + (END_SPEED - s.speed) * Math.min(1, dt * 1.5) // bromsar mjukt in på slutsträckan
            : Math.min(MAX_SPEED, 50 + ld / 40); // farten ökar med sträckan, upp till en gräns
        const before = s.dist;
        s.dist += s.speed * dt;
        if (Math.floor(s.dist / 500) > Math.floor(before / 500)) sfx.milestone();
        if (s.leech) { // skaka loss iglen genom att växla vänster och höger; tvillingen tar den direkt
            if (dir && dir !== s.leech.dir) { s.leech.dir = dir; s.leech.n++; }
            if (s.leech.n >= 4 || s.twin > 0) unleech();
        }
        s.x = Math.max(5, Math.min(W - 5 - (s.twin > 0 ? TWIN_DX : 0), s.x + (dir * (s.leech ? 25 : 70) + s.wind) * dt));
        s.y = Math.max(16, Math.min(H - 8, s.y + vdir * 55 * dt)); // gräns så skeppet aldrig lämnar bild
        s.next -= dt;
        if (s.next <= 0) { s.obs.push(...[spawn(ending, world(), ld / LEVEL_LEN)].flat()); s.next = (28 + Math.random() * 30) / s.speed * (s.storm && !ending ? (gift ? 0.8 : 0.7) : 1); } // meteorstormen och snöstormen: tätare
        for (const o of s.obs) {
            if (o.kind === 'ufo') { // sicksackar i sidled, vänder vid kanten en gång, sedan flyger det iväg
                o.phase += dt * 4; o.x += o.vx * dt; o.y = 35 + Math.sin(o.phase) * 10;
                if ((o.x < 10 && o.vx < 0) || (o.x > W - 10 && o.vx > 0)) { if (o.turns++ < 1) o.vx = -o.vx; else if (o.x < -12 || o.x > W + 12) o.hit = true; }
                continue;
            }
            o.y += (s.speed + (o.vy || 0)) * dt; o.x += o.vx * dt; if (o.kind === 'asteroid') o.rot += dt * 2;
            if (o.x0 !== undefined) { o.phase += dt * 3; o.x = o.x0 + Math.sin(o.phase) * 25; } // fientliga UFO:n, drönarorm och manetvakter sicksackar nedåt
            if (o.kind === 'drone') o.vx *= 1 - dt; // tångformationen bromsar in i sidled
            if (o.kind === 'jelly' && o.y > 0 && (o.drip -= dt) <= 0) { o.drip = 0.15; s.obs.push({ kind: 'sting', x: o.x, y: o.y - 6, r: 1, vx: 0 }); } // lämnar sticksspår
            if (o.kind === 'mimic' && !o.open && Math.hypot(o.x - s.x, o.y - s.y) < 40) { o.open = true; o.r = 5; sfx.mimic(); } // förvandlas nära skeppet
            if (o.kind === 'alien' || o.kind === 'leech' || o.open) o.vx = Math.max(-35, Math.min(35, o.vx + Math.sign(s.x - o.x) * 60 * dt)); // styr mot skeppet
            if (o.kind === 'meteor') o.speed = s.speed;
            if (o.flash > 0) o.flash -= dt;
            if (o.kind === 'sun') { // svävar i en sinusbana; plockas upp i stället för att krascha
                o.phase += dt * 2; o.x = W / 2 + Math.sin(o.phase) * (W / 2 - 12);
                if (Math.hypot(o.x - s.x, o.y - (s.y - 2)) < o.r + 6) { o.hit = true;
                    if (o.gift) { s.msg = o.laser ? 'LASER!' : o.red ? 'SPREAD SHOT!' : 'BIG SHOT!'; s.msgT = 1.2; } // vad som låg i klappen
                    if (o.weapon) { s.wpn = o.weapon; s.wpnT = 10; ({ double: sfx.powerup, spread: sfx.redPowerup, heavy: sfx.laserPowerup })[o.weapon](); } // nytt vapen ersätter det förra
                    else if (o.star) { s.twin = 10; sfx.twin(); }
                    else if (o.laser) { s.laser = 5; sfx.laserPowerup(); } // laser håller bara 5 sek
                    else if (o.red) { s.spread = 10; sfx.redPowerup(); } else { s.big = 10; sfx.powerup(); } }
                continue;
            }
            if (o.kind === 'satellite' && (o.x < 8 || o.x > W - 8)) o.vx = -o.vx;
            if ((o.ramp >= 2 || o.kind === 'bauble') && ((o.x < 6 && o.vx < 0) || (o.x > W - 6 && o.vx > 0))) o.vx = -o.vx; // brinnande stenar, ismeteoriter och julgranskulor studsar mot kanterna
            const rr = o.r + (o.kind === 'satellite' ? 4 : 0) + 2; // hitbox: lite förlåtande
            // odödlig (s.inv > 0): flyger rakt igenom hindren
            if (o.kind === 'spore') { o.d += Math.hypot(o.vx, o.vy) * dt; if (o.d >= SPORE_RANGE) { o.hit = true; continue; } } // sporen tynar ut och försvinner
            if (s.inv <= 0 && Math.hypot(o.x - s.x, o.y - (s.y - 2)) < (o.kind === 'spore' ? 1 + 3 * (1 - o.d / SPORE_RANGE) : rr)) {
                if (o.kind !== 'leech') { die(); return; }
                if (!s.leech) { o.hit = true; s.leech = { dir: 0, n: 0 }; s.msg = 'SHAKE!'; s.msgT = 1.5; sfx.leech(); } // iglen dödar inte: den suger fast; en andra igel flyger förbi utan verkan
            }
            if (!o.passed && o.y > s.y && o.kind !== 'sting') { o.passed = true; if (Math.abs(o.x - s.x) < rr + 10) sfx.whoosh(); } // nära ögat
        }
        s.obs = s.obs.filter(o => o.y < H + 30);
    }

    function drawBackground(inv, speed) {
        // odödlig: bakgrunden blinkar (ca 4 ggr/s, mörka färger för att inte blända), snabbare sista 2 sek
        const flash = inv && tick % (s.inv > 2 ? 16 : 8) < (s.inv > 2 ? 8 : 4);
        g.fillStyle = flash ? C.blue : C.black;
        g.fillRect(0, 0, W, H);
        if (mode === 'play' && world() === 2) { // ingen nebulosa, inga streck: bara små stjärnor som blinkar
            stars.forEach((st, i) => {
                const ph = (i * 37 + (tick >> 2)) % 24;
                if (ph < 2) return; // släckt en kort stund
                g.fillStyle = ph < 5 ? C.white : i % 3 ? C.dgrey : C.grey;
                g.fillRect(Math.round(st.x), Math.round(st.y), 1, 1);
            });
            return;
        }
        if (mode === 'play' && world() === 5) { // julvärlden: måne, böljande norrsken, slädens siluett och snö i stället för stjärnor
            AURORA ??= auroraSprite();
            g.drawImage(MOON, 98, 38);
            for (let x = 0; x < W; x += 4) g.drawImage(AURORA, x, 0, 4, 100, x, 10 + Math.round(Math.sin(tick * 0.015 + x * 0.06) * 4), 4, 100);
            if (s.fly) {
                const x = Math.round(s.fly * 40) - 55, y = 54 + Math.round(Math.sin(s.fly * 1.5) * 4);
                g.drawImage(SLEIGH, x, y);
                for (let i = 1; i < 14; i++) if ((i + (tick >> 2)) % 3) { g.fillStyle = i % 2 ? C.yellow : C.lgrey; g.fillRect(x - i * 3, y + 5 + Math.round(Math.sin(i * 1.7) * 3), 1, 1); } // stjärnstoft efter släden
            }
            const gust = 1 + Math.floor(Math.abs(s.wind) / 6); // snön blir streck i byarna
            stars.forEach((st, i) => {
                g.fillStyle = [C.dgrey, C.lgrey, C.white][st.s - 1];
                g.fillRect(Math.round(st.x + Math.sin(tick * 0.03 + i) * st.s), Math.round(st.y), st.s > 1 ? gust : 1, 1);
            });
            return;
        }
        const oy = Math.floor(nebY % NEB_H);
        const neb = mode !== 'play' ? NEB : world() === 3 ? (NEB3 ??= nebula3())[[0, 1, 2, 1][(tick / 40 | 0) % 4]]
            : world() === 4 ? (NEB4 ??= sprite(W, NEB_H, (x, y) => (t => t > 1.15 ? C.red : t > 0.9 ? C.brown : null)(fog(x, y)))) : NEB; // värld 4: svagt glödande stoft i brunt och rött
        g.drawImage(neb, 0, oy - NEB_H); g.drawImage(neb, 0, oy);
        const streak = Math.max(1, Math.min(6, Math.floor(speed / 60))); // närmaste stjärnorna drar ut vid hög fart
        stars.forEach((st, i) => {
            const x = Math.round(st.x), y = Math.round(st.y);
            if (st.s === 1) { g.fillStyle = C.dgrey; g.fillRect(x, y, 1, 1); }
            else if (st.s === 2) { g.fillStyle = i % 2 ? C.grey : C.lgrey; g.fillRect(x, y, 1, 1); }
            else {
                g.fillStyle = C.dgrey; g.fillRect(x, y - streak, 1, streak);
                g.fillStyle = ((i * 7 + (tick >> 3)) % 13 === 0) ? C.cyan : C.white; g.fillRect(x, y, 1, 1); // glimtar ibland
            }
        });
    }

    function drawHud() {
        g.fillStyle = C.black; g.fillRect(0, 0, W, 10);
        g.fillStyle = C.blue; g.fillRect(0, 10, W, 1);
        for (let x = 0; x < W; x += 2) g.fillRect(x, 11, 1, 1);
        if (world() === 5) for (let i = 0; i < 20; i++) { g.fillStyle = [C.red, C.yellow, C.lgreen, C.cyan][(i + (tick >> 4)) % 4]; g.fillRect(3 + i * 8, 11, 2, 2); } // julgransslinga
        text(g, String(score()).padStart(6, '0'), 3, 3, C.white, { shadow: C.blue });
        text(g, String(Math.max(best, score())).padStart(6, '0'), W - 3, 3, C.cyan, { align: 'right', shadow: C.blue });
        text(g, 'HI', W - 3 - 23 - 4, 3, C.lblue, { align: 'right', shadow: C.blue });
        // power-up-mätare med ikon; blinkar sista 2 sek
        let mx = 3;
        const meter = (t, col, icon) => {
            if (t <= 0 || s.dead) return;
            icon(mx + 2, 16);
            g.fillStyle = C.dgrey; g.fillRect(mx + 6, 15, 25, 3);
            if (t > 2 || tick % 8 < 4) { g.fillStyle = col; g.fillRect(mx + 6, 15, Math.ceil(t * 2.5), 3); g.fillStyle = C.white; g.fillRect(mx + 6, 15, Math.ceil(t * 2.5), 1); }
            mx += 35;
        };
        meter(s.big, C.yellow, (x, y) => disc(g, x, y, 2, C.yellow));
        meter(s.spread, C.red, (x, y) => { disc(g, x, y, 2, C.red); g.fillStyle = C.lred; g.fillRect(x - 1, y - 1, 1, 1); });
        meter(s.inv, C.lgreen, (x, y) => { disc(g, x, y, 2, C.lgreen); g.fillStyle = C.black; g.fillRect(x, y, 1, 1); });
        meter(s.twin, C.white, (x, y) => { g.fillStyle = C.white; g.fillRect(x - 2, y, 5, 1); g.fillRect(x, y - 2, 1, 5); });
        meter(s.wpnT, WEAPONS[s.wpn]?.[1], (x, y) => text(g, WEAPONS[s.wpn][2], x - 1, y - 2, WEAPONS[s.wpn][1]));
        meter(s.laser * 2, C.cyan, (x, y) => { g.fillStyle = C.cyan; g.fillRect(x, y - 2, 1, 5); g.fillRect(x - 1, y - 1, 3, 3); g.fillStyle = C.white; g.fillRect(x, y - 1, 1, 2); }); // 5 sek visas på samma skala
    }

    function draw() {
        const inv = s.inv > 0 && !s.dead;
        g.save(); if (s.boss?.magma && s.boss.y < 0 && !s.dead) g.translate((tick >> 1) % 2 ? 1 : -1, 0); // skärmen skakar när Magma Titan kommer, bara medan den glider in över kanten (knappt 2 s)
        drawBackground(inv, s.dead ? 0 : s.speed);
        for (const o of s.obs) drawObstacle(g, o, tick);
        for (const d of s.debris) {
            if (d.life < 0.4 && tick % 4 < 2) continue; // blinkar innan den försvinner
            g.fillStyle = d.color;
            const flip = Math.abs(Math.sin(d.rot)) > 0.7; // grov "rotation": byt bredd/höjd
            g.fillRect(Math.round(d.x), Math.round(d.y), flip ? d.h : d.w, flip ? d.w : d.h);
        }
        for (const b of s.shots) {
            const x = Math.round(b.x), y = Math.round(b.y);
            if (b.big) { // glödande plasmaklot
                g.fillStyle = tick % 4 < 2 ? C.orange : C.red; g.fillRect(x - 1, y - 3, 3, 7); g.fillRect(x - 2, y - 2, 5, 5);
                g.fillStyle = C.yellow; g.fillRect(x - 1, y - 2, 3, 5);
                g.fillStyle = C.white; g.fillRect(x, y - 1, 1, 3);
            } else if (b.heavy) { // tung laserbult
                g.fillStyle = tick % 2 ? C.lblue : C.blue; g.fillRect(x - 2, y - 3, 5, 8);
                g.fillStyle = C.cyan; g.fillRect(x - 1, y - 5, 3, 11);
                g.fillStyle = C.white; g.fillRect(x, y - 4, 1, 8);
            } else { g.fillStyle = C.yellow; g.fillRect(x, y, 1, 3); g.fillStyle = C.white; g.fillRect(x, y, 1, 1); }
        }
        if (s.beam > 0 && !s.dead) for (const sx of xs()) { // laserstråle från nosen upp till statusraden, smalnar av när den slocknar
            const x = Math.round(sx), top = 12, h = Math.round(s.y) - 8 - top, wide = s.beam > 0.07;
            g.fillStyle = tick % 2 ? C.lblue : C.blue; if (wide) g.fillRect(x - 2, top, 5, h);
            g.fillStyle = C.cyan; g.fillRect(x - 1, top, 3, h);
            g.fillStyle = C.white; g.fillRect(x, top, 1, h);
            disc(g, x, Math.round(s.y) - 8, wide ? 3 : 2, C.white); // mynningsblixt
        }
        if (s.outro) drawHole(g, HOLE_X, HOLE_Y, tick, Math.min(1, s.outro.t / 1.2));
        const bo = s.boss;
        if (bo && bo.lz) { // UFO-bossens laser: blinkande siktlinje medan den laddar, sedan bred stråle
            const x = Math.round(bo.x), top = Math.round(bo.y) + 7;
            if (bo.lz === 1) { if (tick % 4 < 2) { g.fillStyle = C.red; for (let y = top; y < H; y += 3) g.fillRect(x, y, 1, 2); } }
            else {
                g.fillStyle = tick % 2 ? C.red : C.purple; g.fillRect(x - 3, top, 7, H - top);
                g.fillStyle = C.lred; g.fillRect(x - 2, top, 5, H - top);
                g.fillStyle = C.white; g.fillRect(x - 1, top, 3, H - top);
            }
        }
        if (bo?.dash === 1 && tick % 6 < 4) { g.fillStyle = C.red; for (let y = Math.round(bo.y) + 18; y < H; y += 5) for (const dx of [-SANTA_HW + 1, SANTA_HW - 1]) g.fillRect(Math.round(bo.x) + dx, y, 1, 3); } // slädattackens fil
        if (bo?.rain && tick % 6 < 3) for (const o of bo.rain) { // varning där meteorregnet eller renarna kommer in
            g.fillStyle = C.yellow; g.fillRect(Math.max(1, Math.min(W - 4, Math.round(o.x) - 1)), Math.max(13, Math.round(o.y) - 1), 3, 3);
        }
        if (bo && !(bo.flash > 0 && tick % 2)) {
            if (bo.magma) {
                const x = Math.round(bo.x), y = Math.round(bo.y), ch = bo.charge > 0;
                g.drawImage(MAGMA[bo.phase === 3 ? (tick >> 2) % 2 : (tick >> 4) % 2], x - MAGMA_R - 1, y - MAGMA_R - 1); // sprickorna pulserar, snabbare i fas 3
                const cr = ch ? 5 + (tick % 4 < 2 ? 1 : 0) : 3 + [0, 1, 2, 1][(tick >> 3) % 4];
                disc(g, x, y, cr, ch && tick % 4 < 2 ? C.white : bo.phase === 3 && tick % 6 < 3 ? C.red : C.orange); // glödande kärna
                disc(g, x, y, cr - 2, ch ? C.white : C.yellow);
                if (ch) for (let i = 0; i < 32; i++) { // kärnöverladdning: växande prickad ring varnar
                    if ((i + (tick >> 1)) % 4 >= 2) continue;
                    const a = i / 32 * Math.PI * 2, rr = MAGMA_R + 2 + (1.2 - bo.charge) * 12;
                    g.fillStyle = i % 2 ? C.yellow : C.white;
                    g.fillRect(Math.round(x + Math.cos(a) * rr), Math.round(y + Math.sin(a) * rr), 1, 1);
                }
            } else if (bo.santa) {
                const x = Math.round(bo.x) + (bo.dash === 1 ? (tick >> 1) % 2 * 2 - 1 : 0), y = Math.round(bo.y); // skakar innan han dyker
                for (const ex of [-13, 12]) for (let i = 0; i < 4 + tick % 3 + (bo.dash === 2 ? 6 : 0); i++) { g.fillStyle = i < 3 ? C.yellow : i < 5 ? C.orange : C.red; g.fillRect(x + ex, y - 2 - i, 2, 1); } // raketlågor baktill
                g.drawImage(SANTA, x - 20, y - 17);
                [-12, -8, -4, 0, 4, 8, 12].forEach((lx, i) => { g.fillStyle = [C.yellow, C.lred, C.white][(i + (tick >> 3)) % 3]; g.fillRect(x + lx, y + 11, 1, 1); }); // blinkande lampor på släden
                if (bo.phase === 3) { g.fillStyle = tick % 8 < 4 ? C.red : C.yellow; g.fillRect(x - 4, y - 4, 2, 2); g.fillRect(x + 3, y - 4, 2, 2); } // glödande ögon
            } else if (bo.ufo) {
                g.drawImage(BOSS_UFO, Math.round(bo.x) - 14, Math.round(bo.y) - 8);
                const lit = Math.floor(tick / 4) % 6; // roterande lampor längs disken
                [-11, -7, -3, 1, 5, 9].forEach((lx, i) => { g.fillStyle = i === lit ? C.yellow : i === (lit + 1) % 6 ? C.white : C.lgreen; g.fillRect(Math.round(bo.x) + lx, Math.round(bo.y) + 1, 2, 1); });
            } else {
                const x = Math.round(bo.x), y = Math.round(bo.y), r = [0, 1, 2, 1][(tick >> 3) % 4];
                g.fillStyle = tick % 4 < 2 ? C.yellow : C.orange; // fladdrande motorglöd baktill
                for (const ex of [-3, 2]) g.fillRect(x + ex, y - BOSS_HH - 1 - (tick >> 1) % 2, 2, 2);
                g.drawImage(BOSS, x - BOSS_HW, y - BOSS_HH);
                BOSS_LAMPS.forEach(([lx, ly, ring]) => { g.fillStyle = ring === (tick >> 3) % 4 ? C.white : C.lgreen; g.fillRect(x + lx, y + ly, 1, 1); }); // lamporna blinkar utåt längs vingarna
                if (r) disc(g, x, y - 2, r, C.lred); // pulserande kärna
                g.fillStyle = C.white; g.fillRect(x, y - 2, 1, 1);
            }
        }
        for (const e of s.ebul) {
            if (e.cane) g.drawImage(CANES[(tick >> 2) % 4], Math.round(e.x) - 4, Math.round(e.y) - 4);
            else if (e.gift) { // rött paket, blinkar vitt strax innan det spricker
                const x = Math.round(e.x), y = Math.round(e.y);
                g.fillStyle = e.t < 0.5 && tick % 6 < 3 ? C.white : C.red; g.fillRect(x - 3, y - 2, 7, 6);
                g.fillStyle = C.yellow; g.fillRect(x, y - 2, 1, 6); g.fillRect(x - 3, y, 7, 1); g.fillRect(x - 1, y - 3, 1, 1); g.fillRect(x + 1, y - 3, 1, 1);
            } else if (e.lava) { g.fillStyle = tick % 4 < 2 ? C.orange : C.red; g.fillRect(Math.round(e.x) - 1, Math.round(e.y) - 1, 3, 3); g.fillStyle = C.yellow; g.fillRect(Math.round(e.x), Math.round(e.y), 1, 1); } // lavaklump eller gnista
            else { g.fillStyle = tick % 4 < 2 ? C.lred : C.yellow; g.fillRect(Math.round(e.x) - 1, Math.round(e.y) - 1, 2, 2); }
        }
        if (s.outro) { g.save(); g.translate(Math.round(s.x), Math.round(s.y)); g.rotate(s.outro.rot); g.scale(s.outro.sc, s.outro.sc); drawShip(g, 0, 0, tick); g.restore(); }
        else if (!s.dead) {
            drawShip(g, s.x, s.y, tick);
            if (s.twin > 0 && (s.twin > 2 || tick % 8 < 4)) drawShip(g, s.x + TWIN_DX, s.y, tick);
            if (s.leech) g.drawImage(BIO.leech, Math.round(s.x) - 3, Math.round(s.y) - 4 + (tick >> 3) % 2); // fastsugen igel på skeppet
            if (inv && (s.inv > 2 || tick % 8 < 4)) { // roterande sköldring
                for (let i = 0; i < 36; i++) {
                    if ((i + (tick >> 1)) % 4 >= 2) continue;
                    const a = i / 36 * Math.PI * 2;
                    g.fillStyle = [C.lgreen, C.cyan, C.white][(i >> 1) % 3];
                    g.fillRect(Math.round(s.x + Math.cos(a) * 10), Math.round(s.y - 1 + Math.sin(a) * 10), 1, 1);
                }
            }
        } else { // explosion: vit blixt, ditherad tryckvåg, gnistor
            const t = (performance.now() - s.deadAt) / 1000;
            if (t < 0.08) disc(g, s.x, s.y - 2, 9, C.white);
            else if (t < 0.6) {
                const rr = 4 + t * 70;
                g.fillStyle = t < 0.3 ? C.yellow : C.orange;
                for (let i = 0; i < 48; i++) if ((i + tick) % 2) g.fillRect(Math.round(s.x + Math.cos(i / 48 * Math.PI * 2) * rr), Math.round(s.y - 2 + Math.sin(i / 48 * Math.PI * 2) * rr), 1, 1);
            }
            for (let i = 0; i < 14; i++) {
                const a = i * 0.45, r = t * 40;
                g.fillStyle = [C.yellow, C.orange, C.red, C.white][i % 4];
                g.fillRect(Math.round(s.x + Math.cos(a) * r), Math.round(s.y + Math.sin(a) * r), 2, 2);
            }
        }
        g.restore();
        if (s.flashT > 0) { g.fillStyle = tick % 2 ? C.white : C.yellow; g.fillRect(0, 0, W, H); }
        drawHud();
        if (!s.dead) for (let k = 0; k < s.bombs; k++) { const bx = W - 7 - k * 7; disc(g, bx, 17, 2, C.grey); g.fillStyle = C.lgrey; g.fillRect(bx - 1, 16, 1, 1); g.fillStyle = tick % 8 < 4 ? C.yellow : C.orange; g.fillRect(bx + 2, 14, 1, 1); g.fillStyle = C.lgrey; g.fillRect(bx + 1, 15, 1, 1); } // en ikon per kvarvarande smart bomb
        if (s.boss && !s.dead) { g.fillStyle = C.dgrey; g.fillRect(30, 22, 100, 2); g.fillStyle = C.red; g.fillRect(30, 22, Math.ceil(100 * s.boss.hp / s.boss.max), 2); }
        if (s.msgT > 0 && !s.dead && tick % 30 < 22) text(g, s.msg, W / 2, 70, r => CYCLE[(r + (tick >> 2)) % CYCLE.length], { align: 'center', shadow: C.black });
        if (s.msgT > 0 && !s.dead && s.msg === 'LEVEL ' + s.level) text(g, WORLD_NAMES[world() - 1], W / 2, 80, C.lgrey, { align: 'center', shadow: C.black }); // världens namn under banans nummer, blinkar inte
        if (s.dead) {
            g.drawImage(PANEL, 0, 28); // upptill: highscore-listan visas under
            g.fillStyle = C.lblue; g.fillRect(0, 28, W, 1); g.fillRect(0, 89, W, 1);
            g.fillStyle = C.blue; g.fillRect(0, 29, W, 1); g.fillRect(0, 88, W, 1);
            text(g, 'GAME OVER', W / 2, 36, r => CYCLE[(r + (tick >> 2)) % CYCLE.length], { scale: 2, align: 'center', shadow: C.black });
            if (newBest) text(g, 'NEW HIGHSCORE!', W / 2, 56, tick % 20 < 10 ? C.yellow : C.lgreen, { align: 'center', shadow: C.black });
            else text(g, 'HIGHSCORE ' + String(best).padStart(6, '0'), W / 2, 56, C.white, { align: 'center', shadow: C.black });
            if (tick % 40 < 25 && !naming()) text(g, 'PRESS TO RETRY', W / 2, 74, C.cyan, { align: 'center', shadow: C.black });
        }
    }

    const TITLE_SPEED = 300; // startsidan: skeppet rusar fram i hyperfart
    function drawTitle() {
        drawBackground(false, TITLE_SPEED);
        const sx = W / 2 + Math.round(Math.sin(tick * 0.02) * 6), sy = 60 + Math.round(Math.sin(tick * 0.05) * 3); // plats för highscore-listan under
        // två motorflammor under det stora skeppet
        for (const ex of [-3, 2]) {
            const len = 7 + (tick + ex) % 3;
            for (let i = 0; i < len; i++) {
                g.fillStyle = i < 2 ? C.white : i < 4 ? C.yellow : i < 6 ? C.orange : C.red;
                g.fillRect(sx + ex, sy + 38 + i, 2, 1);
            }
        }
        g.drawImage(BIG_SHIP, sx - 15, sy);
        g.fillStyle = tick % 30 < 15 ? C.lgreen : C.red; g.fillRect(sx - 13, sy + 20, 1, 1); g.fillRect(sx + 13, sy + 20, 1, 1); // kanonljus
        // titel med vågande bokstäver och rasterfärger
        const title = 'HYPER-VIBER', sc = 3, x0 = W / 2 - Math.floor((title.length * 4 * sc - sc) / 2);
        for (let i = 0; i < title.length; i++) {
            const dy = Math.round(Math.sin(tick * 0.08 + i * 0.6) * 3);
            text(g, title[i], x0 + i * 4 * sc, 28 + dy, r => CYCLE[(r + i + (tick >> 2)) % CYCLE.length], { scale: sc, shadow: C.blue });
        }
        if (tick % 40 < 25) text(g, 'PRESS TO START', W / 2, 190, C.white, { align: 'center', shadow: C.blue });
    }

    function loop(now) {
        const dt = Math.min(0.05, (now - last) / 1000); last = now; tick++;
        const v = mode === 'title' ? TITLE_SPEED : s.dead ? 0 : s.speed;
        for (const st of stars) { st.y += v * STAR_SPEED[st.s] * dt; if (st.y > H) { st.y = 0; st.x = Math.random() * W; } }
        nebY += v * 0.05 * dt;
        if (mode === 'title') drawTitle(); else { update(dt); draw(); }
        requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
    // Handtag för enhetstesterna (tests/js): läsa och ställa in spelets tillstånd. Används inte av sidan.
    return { get state() { return s; }, get mode() { return mode; }, get best() { return best; } };
};

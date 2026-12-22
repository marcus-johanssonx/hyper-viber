// Enhetstester för spellogiken i wwwroot/game.js. Kör: node --test tests/js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { loadGame } from './harness.mjs';

// --- hjälpare ---
const rock = (x, y, r = 5) => ({ kind: 'asteroid', x, y, r, vx: 0, rot: 0, seed: 1, ramp: 0, craters: [[0, 1, 1], [1, 1, 1]] });
const planet = (x, y, r = 12) => ({ kind: 'planet', x, y, r, vx: 0, ramp: 0, color: '#fff', ring: false, style: 'rock', seed: 1, craters: [[0, 0, 2], [1, 1, 2], [2, 2, 2], [1, 0, 2]] });
const satellite = (x, y) => ({ kind: 'satellite', x, y, r: 5, vx: 0 });
const alien = (x, y, hp = 2) => ({ kind: 'alien', x, y, r: 5, vx: 0, vy: 0, hp, anim: 0 });
const eufo = (x, y) => ({ kind: 'eufo', x, x0: x, y, r: 6, vx: 0, vy: 0, hp: 3, phase: 0 });
const meteor = (x, y) => ({ kind: 'meteor', x, y, r: 3, vx: 0, vy: 0 });
// power-ups svävar i sidled kring mitten (x = 80 när phase = 0), där skeppet startar
const powerup = (s, extra) => ({ kind: 'sun', x: s.x, y: s.y - 2, r: 3, vx: 0, phase: 0, ...extra });

// Spel i gång utan slumpmässiga hinder eller power-ups, så att varje test styr själv
function calm(opts) {
    const g = loadGame(opts).start();
    Object.assign(g.s, { next: 1e9, sunNext: 1e9, redNext: 1e9, laserNext: 1e9, starNext: 1e9, ufoNext: 1e9, metNext: 1e9, mimicNext: 1e9 });
    return g;
}
// Skjut ett skott rakt upp mot bossen och vänta tills det träffat
function hitBoss(g) {
    const hp = g.s.boss.hp;
    g.run(0.25); // nedkylning
    g.s.boss.x = g.s.x; g.s.boss.vx = 0;
    g.key(' ');
    g.run(2, () => !g.s.boss || g.s.boss.hp < hp);
}
// Lägg ett hinder rakt framför skeppet och skjut
function shootAt(g, o, seconds = 0.5) {
    g.s.obs.push(o);
    g.key(' '); g.key(' ', 'keyup');
    g.run(seconds);
    return o;
}

describe('start och omstart', () => {
    test('startsidan väntar, valfri tangent startar bana 1 och meddelar Razor', () => {
        const g = loadGame();
        assert.equal(g.game.mode, 'title');
        g.start();
        assert.equal(g.game.mode, 'play');
        assert.equal(g.s.level, 1);
        assert.equal(g.s.bombs, 3);
        assert.deepEqual(g.calls.at(-1), ['OnPlay']);
    });

    test('?level=2 startar på bana 2; ogiltigt värde ger bana 1', () => {
        assert.equal(loadGame({ search: '?level=2' }).start().s.level, 2);
        assert.equal(loadGame({ search: '?level=abc' }).start().s.level, 1);
        assert.equal(loadGame({ search: '?level=-3' }).start().s.level, 1);
    });

    test('rekordet från highscore-listan används som HI', () => {
        assert.equal(loadGame({ best: 4321 }).game.best, 4321);
    });

    test('fungerar utan Razor-referens (t.ex. om Blazor inte svarar)', () => {
        const g = loadGame({ dotnet: false }).start();
        assert.equal(g.game.mode, 'play');
    });

    test('skärmen rensas varje bildruta under spelet, annars blir allt kvar som streck', () => {
        const g = calm();
        const before = g.clears;
        g.run(1);
        assert.ok(g.clears - before >= 59, `rensades ${g.clears - before} gånger på 60 bildrutor`);
    });

    test('krasch avslutar spelet, vibrerar och skickar poäng och bana till Razor', () => {
        const g = calm();
        g.s.obs.push(rock(g.s.x, g.s.y - 2));
        g.run(0.1);
        assert.equal(g.s.dead, true);
        assert.deepEqual(g.vibrations, [300]);
        const [method, score, level, durationMs] = g.calls.at(-1);
        assert.equal(method, 'OnGameOver');
        assert.ok(score > 0);
        assert.equal(level, 1);
        assert.ok(Number.isInteger(durationMs) && durationMs > 0,'speltiden i ms skickas med');
        assert.equal(g.game.best, score); // nytt rekord blir HI direkt
    });

    test('ett sämre resultat ändrar inte rekordet', () => {
        const g = calm({ best: 1e6 });
        g.s.obs.push(rock(g.s.x, g.s.y - 2));
        g.run(1);
        assert.equal(g.s.dead, true);
        assert.equal(g.game.best, 1e6);
    });

    test('startsidan ritas och animeras utan att spelet startar av sig självt', () => {
        const g = loadGame();
        g.run(3);
        assert.equal(g.game.mode, 'title');
    });

    test('omstart med mellanslag kräver en kort paus efter kraschen', () => {
        const g = calm();
        g.s.obs.push(rock(g.s.x, g.s.y - 2));
        g.run(0.1);
        g.key(' ');
        assert.equal(g.s.dead, true, 'för tidigt: ingen omstart');
        g.run(0.7);
        g.key(' ');
        assert.equal(g.s.dead, false);
        assert.deepEqual(g.calls.at(-1), ['OnPlay']);
    });

    test('ingen start eller omstart medan namn skrivs eller inställningar är öppna', () => {
        const g = loadGame();
        g.ids.add('settings');
        g.key('x');
        assert.equal(g.game.mode, 'title');

        g.ids.clear(); g.start();
        Object.assign(g.s, { next: 1e9 });
        g.s.obs.push(rock(g.s.x, g.s.y - 2)); g.run(0.8);
        g.ids.add('hs-name');
        g.key(' ');
        assert.equal(g.s.dead, true);
    });

    test('tangenter i ett textfält styr inte spelet', () => {
        const g = loadGame();
        g.win.dispatch('keydown', { key: 'x', target: new g.win.HTMLInputElement(), preventDefault() { } });
        assert.equal(g.game.mode, 'title');
    });
});

describe('styrning', () => {
    test('piltangenter flyttar skeppet i alla riktningar och stannar vid keyup', () => {
        const g = calm();
        const { x, y } = g.s;
        g.key('ArrowLeft'); g.key('ArrowUp'); g.run(0.5);
        assert.ok(g.s.x < x - 30 && g.s.y < y - 20);
        g.key('ArrowLeft', 'keyup'); g.key('ArrowUp', 'keyup');
        const stopped = { x: g.s.x, y: g.s.y };
        g.run(0.5);
        assert.deepEqual({ x: g.s.x, y: g.s.y }, stopped);
        g.key('ArrowRight'); g.key('ArrowDown'); g.run(0.3);
        assert.ok(g.s.x > stopped.x && g.s.y > stopped.y);
    });

    test('skeppet kan aldrig lämna bilden', () => {
        const g = calm();
        g.key('ArrowLeft'); g.key('ArrowUp'); g.run(5);
        assert.deepEqual([g.s.x, g.s.y], [5, 16]);
        g.key('ArrowLeft', 'keyup'); g.key('ArrowUp', 'keyup');
        g.key('ArrowRight'); g.key('ArrowDown'); g.run(5);
        assert.deepEqual([g.s.x, g.s.y], [155, 192]);
    });

    test('mellanslag skjuter, med nedkylning mellan skotten', () => {
        const g = calm();
        g.key(' '); g.key(' ');
        assert.equal(g.s.shots.length, 1);
        g.run(0.25); g.key(' ');
        assert.equal(g.s.shots.length, 2);
    });

    test('pekknappar: styrkors flyttar, FIRE skjuter automatiskt medan den hålls, BOMB fäller bomb', () => {
        const g = calm();
        const x = g.s.x;
        g.press('l'); g.press('fire'); g.run(1);
        assert.ok(g.s.x < x - 50);
        assert.ok(g.s.shots.length >= 3, 'automatisk eld');
        assert.equal(g.buttons.fire.on, true);
        g.press('l', false); g.press('fire', false);
        assert.equal(g.buttons.fire.on, false);
        g.press('bomb');
        assert.equal(g.s.bombs, 2);
    });

    test('pekknapp startar spelet från startsidan', () => {
        const g = loadGame();
        g.press('fire');
        assert.equal(g.game.mode, 'play');
    });

    test('tryck på spelytan startar; tryck på bombikonerna fäller bomb', () => {
        const g = loadGame();
        g.tap(80, 100);
        assert.equal(g.game.mode, 'play');
        g.tap(80, 100);
        assert.equal(g.s.bombs, 3, 'vanligt tryck är ingen bomb');
        g.tap(150, 17);
        assert.equal(g.s.bombs, 2);
    });

    test('tangentbord döljer pekknapparna, fingertryck visar dem igen', () => {
        const g = loadGame();
        g.key('x');
        assert.ok(g.classes.has('kbd'));
        g.touch();
        assert.ok(!g.classes.has('kbd'));
    });
});

describe('power-ups', () => {
    test('gul sol ger stora skott i 10 s', () => {
        const g = calm();
        g.s.obs.push(powerup(g.s));
        g.run(0.05);
        assert.ok(g.s.big > 9.9);
        g.key(' ');
        assert.equal(g.s.shots[0].big, true);
    });

    test('röd sol ger spridda skott: framåt och snett åt båda sidor', () => {
        const g = calm();
        g.s.obs.push(powerup(g.s, { red: true }));
        g.run(0.05);
        g.key(' ');
        assert.deepEqual([...g.s.shots.map(b => b.vx)], [-60, 0, 60]); // [...]: arrayen kommer från spelets egen vm-kontext
    });

    test('kristall ger laser i 5 s som ersätter vanliga skott', () => {
        const g = calm();
        g.s.obs.push(powerup(g.s, { laser: true }));
        g.run(0.05);
        assert.ok(g.s.laser > 4.9 && g.s.laser <= 5);
        g.key(' ');
        assert.equal(g.s.shots.length, 0);
        assert.ok(g.s.beam > 0);
    });

    test('polstjärna ger tvillingskepp i 10 s som skjuter samtidigt', () => {
        const g = calm();
        g.s.obs.push(powerup(g.s, { star: true }));
        g.run(0.05);
        assert.ok(g.s.twin > 9.9);
        g.key(' ');
        assert.deepEqual([...g.s.shots.map(b => b.x - g.s.x)], [0, 16]);
    });

    test('med tvillingen kan skeppet inte åka så långt åt höger att tvillingen hamnar utanför', () => {
        const g = calm();
        g.s.twin = 100;
        g.key('ArrowRight'); g.run(5);
        assert.equal(g.s.x + 16, 155);
    });

    test('power-ups kommer av sig själva och polstjärnan har en egen ljudsignal', () => {
        const g = loadGame().start().safe();
        const kinds = new Set();
        g.run(30, () => { for (const o of g.s.obs) if (o.kind === 'sun') kinds.add(o.star ? 'star' : o.laser ? 'laser' : o.red ? 'red' : 'yellow'); return kinds.size === 4; });
        assert.equal(kinds.size, 4);
        assert.ok(g.tones.some(t => t.freq === 3520), 'polstjärnans signal');
    });

    test('tefatet kommer av sig självt, vänder vid kanten en gång och försvinner sedan', () => {
        const g = calm();
        g.s.ufoNext = 0.01;
        g.run(0.05);
        const ufo = g.s.obs.find(o => o.kind === 'ufo');
        assert.ok(ufo, 'tefatet dök upp');
        const dir = Math.sign(ufo.vx);
        g.run(6, () => Math.sign(ufo.vx) !== dir);
        assert.equal(ufo.turns, 1, 'vände vid kanten');
        g.run(8, () => ufo.hit);
        assert.ok(ufo.hit, 'flög iväg och togs bort');
        assert.equal(g.s.inv <= 0, true, 'ingen odödlighet utan träff');
    });

    test('nedskjutet tefat ger odödlighet i 10 s', () => {
        const g = calm();
        g.s.y = 45; // tefatet flyger upptill (y 25–45)
        const ufo = { kind: 'ufo', x: g.s.x, y: 35, r: 6, vx: 0, phase: 0, turns: 0 };
        shootAt(g, ufo, 0.2);
        assert.ok(ufo.hit);
        assert.ok(g.s.inv > 9);
        g.s.obs.push(planet(g.s.x, g.s.y - 2, 20));
        g.run(0.2);
        assert.equal(g.s.dead, false, 'flyger rakt igenom');
    });
});

describe('skjuta sönder hinder', () => {
    test('små stenar och satelliter går sönder och ger 10 bonuspoäng', () => {
        const g = calm();
        assert.ok(shootAt(g, rock(g.s.x, g.s.y - 40, 6)).hit);
        assert.ok(shootAt(g, satellite(g.s.x, g.s.y - 40)).hit);
        assert.equal(g.s.bonus, 20);
    });

    test('bana 1: stora stenar och planeter tål vanliga skott', () => {
        const g = calm();
        assert.ok(!shootAt(g, rock(g.s.x, g.s.y - 50, 8), 0.3).hit);
        g.s.obs = [];
        assert.ok(!shootAt(g, planet(g.s.x, g.s.y - 50), 0.3).hit);
    });

    test('stora skott: planeter kräver fler träffar ju större de är', () => {
        const g = calm();
        g.s.big = 100;
        const small = planet(g.s.x, -20, 12);
        g.s.obs.push(small);
        let shots = 0;
        while (!small.hit && shots < 10) { g.key(' '); shots++; g.run(0.25); small.y = g.s.y - 50; }
        assert.equal(shots, 2, 'radie 12 tål 2 skott');

        const big = planet(g.s.x, g.s.y - 50, 20);
        g.s.obs.push(big);
        shots = 0;
        while (!big.hit && shots < 20) { g.key(' '); shots++; g.run(0.25); big.y = g.s.y - 50; }
        assert.equal(shots, 6, 'radie 20 tål 6 skott');
    });

    test('laserstrålen förstör allt i kolumnen ovanför skeppet med en träff', () => {
        const g = calm();
        g.s.laser = 5;
        const p = planet(g.s.x, 60, 20), beside = rock(g.s.x + 40, 60, 8);
        g.s.obs.push(p, beside);
        g.key(' '); g.run(0.05);
        assert.ok(p.hit);
        assert.ok(!beside.hit);
    });

    test('bana 2: allt utom meteorer går att skjuta sönder', () => {
        const g = calm({ search: '?level=2' });
        g.s.inv = 1e9; // målen läggs nära skeppet
        assert.ok(shootAt(g, rock(g.s.x, g.s.y - 40, 9)).hit, 'stora stenar');
        const a = alien(g.s.x, g.s.y - 20);
        g.s.obs.push(a);
        for (let i = 0; i < 2; i++) { a.y = g.s.y - 20; a.x = g.s.x; g.key(' '); g.run(0.25); }
        assert.ok(a.hit, 'grön alien: 2 träffar');
        const u = eufo(g.s.x, g.s.y - 20);
        g.s.obs.push(u);
        for (let i = 0; i < 3; i++) { u.y = g.s.y - 20; u.x0 = g.s.x; u.phase = 0; g.key(' '); g.run(0.25); }
        assert.ok(u.hit, 'fientligt UFO: 3 träffar');
        const m = meteor(g.s.x, g.s.y - 60);
        g.s.obs.push(m);
        g.key(' '); g.run(0.2);
        assert.ok(!m.hit, 'meteorer går inte att skjuta');
    });
});

describe('banor', () => {
    test('farten ökar med sträckan (50 + sträcka/40) och stannar vid taket 110 innan banan tar slut', () => {
        const g = calm();
        g.run(0.1);
        assert.ok(g.s.speed < 60);
        g.s.dist = 2000;
        g.run(1 / 60);
        assert.ok(Math.abs(g.s.speed - 100) < 1);
        g.s.dist = 2900;
        g.run(1 / 60);
        assert.equal(g.s.speed, 110);
    });

    test('bana 1 har planeter och satelliter men inga aliens', () => {
        const g = loadGame({ seed: 3 }).start().safe();
        const seen = new Set();
        g.run(20, () => { g.s.obs.forEach(o => seen.add(o.kind)); g.s.dist = 0; });
        assert.ok(seen.has('planet') && seen.has('satellite') && seen.has('asteroid'));
        assert.ok(!seen.has('alien') && !seen.has('eufo') && !seen.has('meteor'));
    });

    test('bana 2 har aliens, fientliga UFO:n och meteorer men inga planeter eller satelliter', () => {
        const g = loadGame({ search: '?level=2', seed: 3 }).start().safe();
        const seen = new Set();
        g.run(20, () => { g.s.obs.forEach(o => seen.add(o.kind)); g.s.dist = 0; });
        assert.ok(seen.has('alien') && seen.has('eufo') && seen.has('meteor') && seen.has('asteroid'));
        assert.ok(!seen.has('planet') && !seen.has('satellite'));
    });

    test('slutet på banan: bossen kommer, farten bromsas till 35 och bara små hinder dyker upp', () => {
        const g = loadGame().start().safe();
        g.s.dist = 3000;
        g.run(0.05);
        assert.ok(g.s.boss);
        assert.equal(g.s.boss.ufo, false);
        assert.equal(g.s.msg, 'BOSS');
        g.run(8);
        assert.ok(Math.abs(g.s.speed - 35) < 1);
        g.s.obs = [];
        g.run(10);
        for (const o of g.s.obs.filter(o => o.kind === 'asteroid' || o.kind === 'planet')) assert.ok(o.kind === 'planet' ? o.r === 12 : o.r <= 6);
    });

    test('bossen tål 40 träffar (stora skott 2), sedan svart hål och nästa bana', () => {
        const g = calm();
        g.s.dist = 3000; g.run(0.05);
        const boss = g.s.boss;
        g.s.inv = 1e9;
        g.run(2); // glider ner
        for (let i = 0; i < 20; i++) hitBoss(g);
        assert.equal(boss.hp, 20, 'vanligt skott = 1');
        g.s.big = 100;
        hitBoss(g);
        assert.equal(boss.hp, 18, 'stort skott = 2');
        while (g.s.boss) hitBoss(g);
        assert.ok(g.s.bonus >= 100);
        assert.ok(g.s.outro, 'svarta hålet');
        assert.equal(g.s.msg, 'LEVEL 1 CLEAR');
        g.key('ArrowLeft'); g.key(' ');
        assert.equal(g.s.shots.length, 0, 'kan inte skjuta under utgången');

        g.run(10, () => !g.s.outro);
        assert.equal(g.s.level, 2);
        assert.equal(g.s.msg, 'LEVEL 2');
        assert.deepEqual([g.s.x, g.s.y, g.s.obs.length], [80, 176, 0]);
        assert.ok(g.s.speed < 60, 'farten börjar om');
    });

    test('svarta hålet: farten går till noll och skeppet dras in i hålet', () => {
        const g = calm();
        g.s.dist = 3000; g.run(0.05);
        g.s.inv = 1e9; g.s.boss.hp = 1;
        hitBoss(g);
        assert.ok(g.s.outro);
        g.run(2.5);
        assert.equal(g.s.speed, 0);
        assert.ok(g.s.y < 176, 'på väg mot hålet');
    });

    test('bossen i bana 1 skjuter riktade skott som dödar', () => {
        const g = calm();
        g.s.dist = 3000;
        g.run(10, () => g.s.dead);
        assert.equal(g.s.dead, true);
        assert.equal(g.calls.at(-1)[0], 'OnGameOver');
        assert.ok(g.calls.at(-1)[3] > 0, 'speltiden skickas med');
    });

    test('bossen i bana 1 kommer med en mässingsfanfar i stället för tefatets tjut', () => {
        const g = calm();
        g.tones.length = 0;
        g.s.dist = 3000; g.run(0.05);
        assert.ok(g.s.boss);
        assert.deepEqual(g.tones.filter(t => t.type === 'sawtooth').map(t => t.freq), [294, 392, 392, 392, 523, 523, 587, 659, 523, 784]);
        assert.ok(!g.tones.some(t => t.type === 'square' && t.freq === 500), 'inget tefatstjut');
    });

    test('bossen i bana 1 träffas ut till vingspetsarna och skjuter från kanonkapslarna', () => {
        const g = calm();
        g.s.dist = 3000; g.run(0.05);
        const boss = g.s.boss;
        g.s.inv = 1e9;
        g.run(3); // glider ner
        assert.ok(boss.y >= 40);
        for (const [dx, hit] of [[16, true], [-16, true], [22, false]]) {
            const hp = boss.hp;
            g.s.shots = []; g.s.ebul = []; boss.cool = 99; g.run(0.25);
            boss.vx = 0; boss.x = g.s.x + dx;
            g.key(' '); g.run(1.5);
            assert.equal(boss.hp < hp, hit, `skott ${dx} px från mitten`);
        }
        boss.x = 80; boss.cool = 0; g.s.ebul = [];
        g.run(1 / 60);
        const xs = g.s.ebul.map(e => e.x).sort((a, b) => a - b);
        assert.equal(xs.length, 2);
        assert.ok(Math.abs(xs[0] - 63) < 2 && Math.abs(xs[1] - 97) < 2, `skotten startar vid kapslarna: ${xs}`);
        assert.ok(g.s.ebul.every(e => e.vy > 0), 'skotten siktar nedåt mot skeppet');
    });

    test('UFO-bossen i bana 2 laddar en siktlinje och skjuter laser rakt ner', () => {
        const g = calm({ search: '?level=2' });
        g.s.dist = 3000; g.run(0.05);
        const boss = g.s.boss;
        assert.equal(boss.ufo, true);
        assert.ok(g.tones.some(t => t.type === 'sine' && t.freq === 523), 'kuslig signal');
        g.run(6, () => boss.lz === 1);
        assert.equal(boss.lz, 1, 'laddar');
        const xAtCharge = boss.x;
        g.run(0.5);
        assert.equal(boss.x, xAtCharge, 'står still medan den laddar');
        g.s.x = boss.x;
        g.run(1, () => g.s.dead);
        assert.equal(g.s.dead, true, 'lasern dödar skeppet under UFO:t');
    });

    test('UFO-bossens laser missar skeppet om man står vid sidan', () => {
        const g = calm({ search: '?level=2' });
        g.s.dist = 3000; g.run(0.05);
        const boss = g.s.boss;
        g.run(6, () => boss.lz === 1);
        g.s.x = boss.x < 80 ? boss.x + 30 : boss.x - 30; // flytta undan medan den laddar
        g.run(1.5);
        assert.equal(boss.lz, 0, 'lasern har skjutit klart');
        assert.equal(g.s.dead, false);
    });
});

describe('fem världar', () => {
    test('typsnittet har alla tecken i världsnamn och meddelanden', () => {
        // Regression: text() hoppar tyst över okända tecken, så BLIZZARD! blev BLI  ARD!
        const has = vm.runInContext('ch => ch in FONT', loadGame().win);
        const source = fs.readFileSync(new URL('../../wwwroot/game.js', import.meta.url), 'utf8');
        const texts = [...source.matchAll(/'([A-Z][A-Z0-9 !:-]{2,})'/g)].map(m => m[1]);
        for (const t of ['BLIZZARD!', 'COSMIC CHRISTMAS', 'METEOR STORM']) assert.ok(texts.includes(t), t);
        for (const t of texts) assert.deepEqual([...t].filter(ch => ch !== ' ' && !has(ch)), [], t);
    });

    // Vilka hinder dyker upp på en bana; sträckan hålls vid 'at' så att banan inte tar slut
    function kinds(level, at = 0, seconds = 20) {
        const g = loadGame({ search: '?level=' + level, seed: 3 }).start().safe();
        const seen = new Set();
        g.run(seconds, () => { g.s.obs.forEach(o => seen.add(o.kind)); g.s.dist = g.s.lvStart + at; });
        return seen;
    }
    const BIO = ['pod', 'drone', 'leech', 'jelly', 'mimic'];

    test('världarna går runt: bana 5 är värld 5, bana 6 värld 1, bana 7 värld 2, bana 8 värld 3', () => {
        for (const level of [1, 6, 11]) {
            const seen = kinds(level, 0, 10);
            assert.ok(seen.has('planet') && !seen.has('alien') && !BIO.some(k => seen.has(k)), `bana ${level}`);
        }
        for (const level of [2, 7]) {
            const seen = kinds(level, 0, 10);
            assert.ok(seen.has('alien') && !seen.has('planet') && !BIO.some(k => seen.has(k)), `bana ${level}`);
        }
        for (const level of [3, 8]) {
            const seen = kinds(level, 0, 10);
            assert.ok(seen.has('pod') && !seen.has('planet') && !seen.has('alien') && !seen.has('meteor') && !seen.has('asteroid'), `bana ${level}`);
        }
        for (const level of [4, 9]) {
            const seen = kinds(level, 0, 10);
            assert.ok(seen.has('asteroid') && !seen.has('planet') && !seen.has('alien') && !BIO.some(k => seen.has(k)), `bana ${level}`);
        }
        for (const level of [5, 10]) {
            const seen = kinds(level, 0, 10);
            assert.ok(seen.has('flake') && !seen.has('planet') && !BIO.some(k => seen.has(k)), `bana ${level}`);
        }
    });

    test('värld 3 har alla fem nya fiender men varken stenar, planeter eller meteorer', () => {
        const seen = kinds(3, 1500, 30);
        for (const k of BIO) assert.ok(seen.has(k), k);
        assert.ok(!['asteroid', 'planet', 'satellite', 'alien', 'eufo', 'meteor'].some(k => seen.has(k)));
    });

    test('värld 3 börjar med sporkapslar; drönare först senare i mängd', () => {
        const early = kinds(3, 0, 10), mid = kinds(3, 1500, 10);
        assert.ok(early.has('pod') && !early.has('leech') && !early.has('jelly'));
        assert.ok(mid.has('leech') || mid.has('jelly'));
    });

    test('värld 3: slutet har bara sporer och drönare, insektsbossen kommer tills Void Queen finns', () => {
        const g = loadGame({ search: '?level=3', seed: 3 }).start().safe();
        g.s.dist = 3000;
        g.run(0.05);
        assert.equal(g.s.boss.ufo, false);
        g.s.obs = [];
        const seen = new Set();
        g.run(10, () => { g.s.obs.forEach(o => seen.add(o.kind)); });
        assert.deepEqual([...seen].filter(k => k !== 'sun').sort(), ['drone', 'pod', 'spore'].filter(k => seen.has(k)));
        assert.ok(seen.has('pod') && seen.has('drone'));
    });

    test('bana 4 har Magma Titan, bana 5 tomten, bana 6 insektsskeppet igen och bana 7 UFO-bossen', () => {
        for (const [level, ufo, magma, santa] of [[4, false, true, false], [5, false, false, true], [6, false, false, false], [7, true, false, false]]) {
            const g = calm({ search: '?level=' + level });
            g.s.dist = 3000; g.run(0.05);
            assert.equal(g.s.boss.ufo, ufo, `bana ${level}`);
            assert.equal(g.s.boss.magma, magma, `bana ${level}`);
            assert.equal(g.s.boss.santa, santa, `bana ${level}`);
        }
    });

    test('alla bossar patrullerar i sidled och vänder vid kanterna', () => {
        // Regression: rörelsen hamnade bakom en //-kommentar och bossarna stod still
        for (const level of [1, 2, 3, 4, 5]) {
            const g = calm({ search: '?level=' + level }).safe();
            g.s.dist = 3000; g.run(0.05);
            g.run(8, () => g.s.boss.y >= 40);
            const seen = [];
            g.run(12, () => { Object.assign(g.s.boss, { cool: 9 }); g.s.ebul = []; seen.push(g.s.boss.x); });
            assert.ok(Math.min(...seen) < 60 && Math.max(...seen) > 100, `bana ${level}: ${Math.min(...seen)}–${Math.max(...seen)}`);
            assert.ok(Math.min(...seen) > 10 && Math.max(...seen) < 150, `bana ${level} stannar på skärmen`);
        }
    });

    test('efter bana 3 kommer bana 4 med asteroidstormen', () => {
        const g = calm({ search: '?level=3' });
        g.s.dist = 3000; g.run(0.05);
        g.s.inv = 1e9; g.s.boss.hp = 1;
        hitBoss(g);
        g.run(10, () => !g.s.outro);
        assert.equal(g.s.level, 4);
        g.s.next = 0;
        g.run(0.05);
        assert.equal(g.s.obs[0].kind, 'asteroid');
        assert.equal(g.s.obs[0].ramp, 2, 'brinnande sten');
    });

    test('hjärtslaget hörs bara i värld 3 och blir snabbare under banan', () => {
        const beats = (level, at) => {
            const g = calm({ search: '?level=' + level });
            g.s.dist = at; g.s.lvStart = 0; g.tones.length = 0;
            g.run(5, () => { g.s.dist = at; });
            return g.tones.filter(t => t.type === 'triangle' && t.freq === 80).length;
        };
        assert.equal(beats(1, 0), 0);
        assert.equal(beats(2, 0), 0);
        const slow = beats(3, 0), fast = beats(3, 2900);
        assert.ok(slow >= 3 && fast > slow + 2, `${slow} -> ${fast}`);
    });
});

describe('värld 3: fiender', () => {
    const level3 = () => { const g = calm({ search: '?level=3' }); g.s.inv = 0; return g; };
    const at = (g, extra) => ({ x: g.s.x, y: g.s.y - 40, vx: 0, ...extra });
    // Skjut tills fienden dör; ger antalet skott
    function shotsToKill(g, o, max = 10) {
        g.s.obs.push(o);
        let n = 0;
        while (!o.hit && n < max) { o.x = g.s.x; o.y = g.s.y - 30; if (o.x0 !== undefined) { o.x0 = g.s.x; o.phase = 0; } g.key(' '); n++; g.run(0.25); }
        return n;
    }

    test('sporkapsel: 1 träff, 10 poäng och spricker i 4 sporer som dödar men inte ger poäng', () => {
        const g = level3();
        g.s.inv = 1e9;
        const pod = shootAt(g, { kind: 'pod', ...at(g), r: 5, vy: -15, hp: 1 }, 0.2);
        assert.ok(pod.hit);
        assert.equal(g.s.bonus, 10);
        const spores = g.s.obs.filter(o => o.kind === 'spore');
        assert.equal(spores.length, 4);
        assert.equal(new Set(spores.map(o => Math.sign(o.vx) + ',' + Math.sign(o.vy))).size, 4, 'åt fyra håll');
        g.key('Enter');
        assert.equal(g.s.bonus, 10, 'sporerna ger inga poäng');
        g.s.inv = 0;
        g.s.obs.push({ kind: 'spore', x: g.s.x, y: g.s.y - 2, r: 2, vx: 0, vy: 0, hp: 1, d: 0 });
        g.run(0.05);
        assert.equal(g.s.dead, true);
    });

    test('sporer är dödliga vid sprängningen och ofarligare ju längre bort de kommit, tills de försvinner', () => {
        const g = level3();
        const spore = d => ({ kind: 'spore', x: g.s.x, y: g.s.y - 2, r: 2, vx: 0, vy: 0, hp: 1, d });
        const dies = d => { g.s.dead = false; g.s.obs = [spore(d)]; g.run(1 / 60); return g.s.dead; };
        assert.equal(dies(0), true, 'precis vid sprängningen');
        const near = spore(0), far = spore(25);
        for (const [o, dx] of [[near, 3.5], [far, 3]]) { g.s.dead = false; o.x = g.s.x + dx; g.s.obs = [o]; g.run(1 / 60); assert.equal(g.s.dead, o === near, 'träffytan krymper med avståndet'); }
        g.s.dead = false; g.s.obs = [spore(31)]; g.run(1 / 60);
        assert.equal(g.s.dead, false, 'utanför räckvidd');
        assert.ok(g.s.obs.every(o => o.hit), 'sporen har försvunnit');
        assert.equal(g.s.bonus, 0);
    });

    test('Bio-Drone tål 2 träffar, Jelly Sentinel 3 och Mimic 2; alla ger 10 poäng', () => {
        const g = level3();
        g.s.inv = 1e9;
        assert.equal(shotsToKill(g, { kind: 'drone', ...at(g), r: 4, hp: 2 }), 2);
        assert.equal(shotsToKill(g, { kind: 'jelly', ...at(g), x0: 80, r: 6, vy: 15, hp: 3, phase: 0, drip: 99 }), 3);
        assert.equal(shotsToKill(g, { kind: 'mimic', ...at(g), r: 3, hp: 2, open: true }), 2);
        assert.equal(g.s.bonus, 30);
    });

    test('Jelly Sentinel är osårbar medan den lyser, även för lasern', () => {
        const g = level3();
        g.s.inv = 1e9;
        const lit = Math.PI; // sin(PI / 2) = 1: lyser
        const j = { kind: 'jelly', ...at(g), x0: g.s.x, r: 6, vy: 0, hp: 3, phase: lit, drip: 99 };
        g.s.obs.push(j);
        g.key(' '); g.run(0.03); j.phase = lit; j.y = g.s.y - 30; g.run(0.2);
        assert.equal(j.hp, 3);
        assert.equal(g.s.shots.length, 0, 'skottet förbrukades');
        g.s.laser = 5; g.run(0.25); j.phase = lit; j.x = g.s.x;
        g.key(' '); g.run(1 / 60);
        assert.ok(!j.hit);
    });

    test('Jelly Sentinel lämnar ett sticksspår som dödar och som skott går igenom', () => {
        const g = level3();
        g.s.inv = 1e9;
        const j = { kind: 'jelly', x: 40, x0: 40, y: 20, r: 6, vx: 0, vy: 15, hp: 3, phase: 0, drip: 0 };
        g.s.obs.push(j);
        g.run(1);
        const trail = g.s.obs.filter(o => o.kind === 'sting');
        assert.ok(trail.length >= 5);
        assert.ok(trail.every(t => t.y < j.y), 'spåret hamnar bakom (ovanför) maneten');
        g.s.obs = [];
        const sting = { kind: 'sting', x: g.s.x, y: g.s.y - 30, r: 1, vx: 0 };
        shootAt(g, sting, 0.3);
        assert.ok(!sting.hit && g.s.shots.length === 1 && g.s.shots[0].y < sting.y, 'skottet går igenom');
        g.s.inv = 0;
        g.s.obs = [{ kind: 'sting', x: g.s.x, y: g.s.y - 2, r: 1, vx: 0 }];
        g.run(0.05);
        assert.equal(g.s.dead, true);
    });

    test('Leech dödar inte: den suger fast och gör skeppet långsamt i sidled', () => {
        const g = level3();
        g.s.obs.push({ kind: 'leech', x: g.s.x, y: g.s.y - 2, r: 4, vx: 0, vy: 0, hp: 1 });
        g.run(0.05);
        assert.equal(g.s.dead, false);
        assert.ok(g.s.leech);
        assert.equal(g.s.msg, 'SHAKE!');
        const x = g.s.x;
        g.key('ArrowLeft'); g.run(0.5); g.key('ArrowLeft', 'keyup');
        assert.ok(x - g.s.x < 15, `långsam: ${x - g.s.x}`);
        assert.ok(g.s.leech, 'en riktning räcker inte');
    });

    test('Leech skakas loss genom att växla vänster och höger, och ger 10 poäng', () => {
        const g = level3();
        g.s.leech = { dir: 0, n: 0 };
        for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowLeft']) { g.key(k); g.run(0.1); g.key(k, 'keyup'); }
        assert.ok(g.s.leech, 'tre tryck räcker inte');
        g.key('ArrowRight'); g.run(0.1); g.key('ArrowRight', 'keyup');
        assert.equal(g.s.leech, null);
        assert.equal(g.s.bonus, 10);
        const x = g.s.x;
        g.key('ArrowLeft'); g.run(0.5);
        assert.ok(x - g.s.x > 30, 'full fart igen');
    });

    test('Leech tas av tvillingen eller en smart bomb, och kan skjutas med 1 träff', () => {
        const g = level3();
        g.s.leech = { dir: 0, n: 0 };
        g.s.twin = 10; g.run(0.05);
        assert.equal(g.s.leech, null, 'tvillingen');
        g.s.twin = 0; g.s.leech = { dir: 0, n: 0 };
        g.key('Enter');
        assert.equal(g.s.leech, null, 'smart bomb');
        g.s.inv = 1e9;
        assert.equal(shotsToKill(g, { kind: 'leech', ...at(g), r: 4, vy: 10, hp: 1 }), 1);
    });

    test('Mimic ser ut som en sol men svävar inte, förvandlas nära skeppet och plockas inte upp', () => {
        const g = level3();
        g.s.mimicNext = 0.01;
        g.run(0.05);
        const m = g.s.obs.find(o => o.kind === 'mimic');
        assert.ok(m);
        const x = m.x;
        g.s.x = x < 80 ? 150 : 10; // långt bort
        g.run(0.5);
        assert.equal(m.x, x, 'ingen sinusbana');
        assert.ok(!m.open);
        g.s.x = x; g.s.y = m.y + 45;
        g.run(0.3, () => m.open);
        assert.ok(m.open, 'förvandlad');
        g.run(2, () => g.s.dead);
        assert.equal(g.s.dead, true, 'biter i stället för att ge power-up');
        assert.ok(!(g.s.big > 0));
    });

    test('Mimic i solform plockas inte upp som en sol', () => {
        const g = level3();
        g.s.obs.push({ kind: 'mimic', x: g.s.x, y: g.s.y - 2, r: 3, vx: 0, hp: 2 });
        g.run(0.05);
        assert.equal(g.s.dead, true);
        assert.ok(!(g.s.big > 0));
    });

    test('högst två Mimic per bana', () => {
        const g = loadGame({ search: '?level=3', seed: 5 }).start().safe();
        Object.assign(g.s, { next: 1e9 });
        let n = 0;
        g.run(60, () => { for (const o of g.s.obs) if (o.kind === 'mimic' && !o.counted) { o.counted = true; n++; } g.s.dist = g.s.lvStart + 1000; });
        assert.equal(n, 2);
    });
});

describe('värld 3: eldhastighet', () => {
    test('i värld 3 skjuter skeppet nästan dubbelt så fort som i värld 1', () => {
        const fired = level => {
            const g = calm({ search: '?level=' + level }); g.s.inv = 1e9;
            let n = 0, prev = 0;
            g.press('fire');
            g.run(2, () => { if (g.s.cool > prev) n++; prev = g.s.cool; return false; });
            return n;
        };
        assert.ok(fired(3) >= fired(1) * 1.6, `${fired(3)} mot ${fired(1)}`);
    });
});

describe('värld 3: formationer', () => {
    test('V med 5 drönare, spetsen först', () => {
        const g = loadGame();
        const v = g.win.formation(0);
        assert.equal(v.length, 5);
        assert.ok(v.every(d => d.kind === 'drone' && d.hp === 2));
        const tip = v[0];
        assert.ok(v.slice(1).every(d => d.y < tip.y), 'spetsen längst ner');
        assert.deepEqual([...v.map(d => d.x - tip.x)].sort((a, b) => a - b), [-24, -12, 0, 12, 24]);
    });

    test('orm med 6 drönare som följer en sinusvåg', () => {
        const g = calm({ search: '?level=3' });
        g.s.inv = 1e9;
        const snake = [...g.win.formation(1)];
        assert.equal(snake.length, 6);
        snake.forEach(d => { d.y += 60; });
        g.s.obs.push(...snake);
        g.run(0.5);
        const xs = snake.map(d => Math.round(d.x));
        assert.ok(new Set(xs).size > 3, `olika x längs vågen: ${xs}`);
        assert.ok(snake.every(d => Math.abs(d.x - d.x0) <= 25));
    });

    test('tång: 3 drönare från varje sida som möts nära mitten', () => {
        const g = calm({ search: '?level=3' });
        g.s.inv = 1e9;
        const p = [...g.win.formation(2)];
        assert.equal(p.length, 6);
        assert.equal(p.filter(d => d.x < 0).length, 3);
        assert.equal(p.filter(d => d.x > 160).length, 3);
        g.s.obs.push(...p);
        g.run(3);
        assert.ok(p.every(d => d.x > 40 && d.x < 120), `nära mitten: ${p.map(d => Math.round(d.x))}`);
    });
});

describe('värld 4: asteroidstormen', () => {
    const level4 = () => { const g = calm({ search: '?level=4' }); g.s.inv = 1e9; return g; };
    const still = (g, o) => Object.assign(o, { vy: -g.s.speed }); // står still på skärmen
    const burning = (x, y, r, hp) => ({ ...rock(x, y, r), ramp: 2, hp, vy: 0 });
    const fireOnce = g => { g.key(' '); g.key(' ', 'keyup'); };

    test('bara brinnande stenar (och power-ups); några snett och några i vågor', () => {
        const g = loadGame({ search: '?level=4', seed: 3 }).start().safe();
        const rocks = new Set(), other = new Set();
        g.run(30, () => { for (const o of g.s.obs) if (o.kind === 'asteroid' && o.ramp === 2) rocks.add(o); else other.add(o.kind); g.s.dist = g.s.lvStart + 2000; });
        assert.deepEqual([...other].filter(k => k !== 'sun' && k !== 'ufo'), []);
        assert.ok([...rocks].some(o => o.vx !== 0), 'snett');
        assert.ok([...rocks].some(o => o.x0 !== undefined), 'i vågor');
        assert.ok([...rocks].every(o => o.r >= 4 && o.r <= 10));
    });

    test('små brinnande stenar tål 1 träff, stora upp till 3', () => {
        const g = level4();
        const small = shootAt(g, still(g, burning(g.s.x, g.s.y - 40, 5, 1)));
        assert.ok(small.hit);
        assert.equal(g.s.bonus, 10);
        const big = still(g, burning(g.s.x, g.s.y - 60, 9, 3));
        g.s.obs.push(big);
        for (let i = 0; i < 2; i++) { fireOnce(g); g.run(0.5); }
        assert.ok(!big.hit && big.hp === 1, 'två träffar räcker inte');
        fireOnce(g); g.run(0.5);
        assert.ok(big.hit);
    });

    test('halvvägs börjar meteorstormen: meddelande och tätare stenar', () => {
        const g = loadGame({ search: '?level=4', seed: 3 }).start().safe();
        const count = at => {
            const seen = new Set();
            g.run(30, () => { for (const o of g.s.obs) if (o.kind === 'asteroid') seen.add(o); g.s.dist = g.s.lvStart + at; });
            return seen.size;
        };
        const field = count(1400);
        assert.equal(g.s.storm, false);
        g.s.dist = g.s.lvStart + 1500; g.run(1 / 60);
        assert.equal(g.s.msg, 'METEOR STORM');
        const storm = count(1600);
        assert.ok(storm > field * 1.25, `${field} -> ${storm}`);
    });

    test('rättvist: det finns alltid en lucka bred nog för skeppet nära skeppets rad', () => {
        for (const seed of [1, 2, 3]) {
            const g = loadGame({ search: '?level=4', seed }).start().safe();
            g.run(50, () => {
                const iv = g.s.obs.filter(o => o.kind === 'asteroid' && Math.abs(o.y - g.s.y) < 12).map(o => [o.x - o.r - 3, o.x + o.r + 3]).sort((a, b) => a[0] - b[0]);
                let x = 5, gap = 0;
                for (const [a, b] of iv) { gap = Math.max(gap, a - x); x = Math.max(x, b); }
                gap = Math.max(gap, 160 - 5 - x);
                assert.ok(gap >= 14, `seed ${seed}: största luckan ${gap.toFixed(1)} px vid sträcka ${Math.round(g.s.dist)}`);
                return !!g.s.boss;
            });
        }
    });

    test('vapenkapslar ersätter gul sol, röd sol och kristall i värld 4, men inte i andra världar', () => {
        const g = level4();
        Object.assign(g.s, { sunNext: 0, redNext: 0, laserNext: 0 }); g.run(1 / 60);
        assert.deepEqual(Array.from(g.s.obs.filter(o => o.kind === 'sun'), o => o.weapon).sort(), ['double', 'heavy', 'spread']);
        assert.ok(!g.s.obs.some(o => o.red || o.laser));
        const g1 = calm();
        Object.assign(g1.s, { sunNext: 0, redNext: 0, laserNext: 0 }); g1.run(1 / 60);
        assert.ok(!g1.s.obs.some(o => o.weapon));
    });

    test('dubbelkanon ger två parallella skott, spridning fem; ett nytt vapen ersätter det förra och varar 10 s', () => {
        const g = level4();
        g.s.obs.push(powerup(g.s, { weapon: 'double' })); g.run(1 / 60);
        assert.equal(g.s.wpn, 'double');
        assert.ok(g.s.wpnT > 9.9);
        g.key(' ');
        assert.deepEqual(Array.from(g.s.shots, b => [b.x - g.s.x, b.vx]), [[-2, 0], [2, 0]]);
        g.run(0.3); g.s.shots = [];
        g.s.obs.push(powerup(g.s, { weapon: 'spread' })); g.run(1 / 60);
        assert.equal(g.s.wpn, 'spread');
        g.key(' ');
        assert.deepEqual(Array.from(g.s.shots, b => b.vx).sort((a, b) => a - b), [-80, -40, 0, 40, 80]);
        g.run(10.1); g.s.shots = [];
        g.key(' ');
        assert.equal(g.s.shots.length, 1, 'vanligt skott när tiden är slut');
    });

    test('vapnet försvinner vid ny omgång efter GAME OVER', () => {
        const g = level4();
        Object.assign(g.s, { wpn: 'heavy', wpnT: 8, inv: 0 });
        g.s.obs.push(burning(g.s.x, g.s.y - 2, 5, 1));
        g.run(0.1, () => g.s.dead);
        g.run(1);
        g.key(' ');
        assert.equal(g.s.dead, false);
        assert.deepEqual([g.s.wpn, g.s.wpnT], [null, 0]);
    });

    test('brinnande stenar som kommer snett studsar mot kanterna', () => {
        const g = level4();
        const o = burning(150, 60, 5, 1); o.vx = 40;
        g.s.obs.push(o);
        g.run(0.5);
        assert.ok(o.vx < 0 && o.x < 160 - 5);
    });

    test('tvillingen skjuter samma vapen', () => {
        const g = level4();
        Object.assign(g.s, { wpn: 'double', wpnT: 10, twin: 10 });
        g.key(' ');
        assert.equal(g.s.shots.length, 4);
    });

    test('tung laser: går igenom stenar den spränger och gör 4 i skada på bossen', () => {
        const g = level4();
        Object.assign(g.s, { wpn: 'heavy', wpnT: 1e9 });
        const a = still(g, burning(g.s.x, g.s.y - 30, 5, 1)), b = still(g, burning(g.s.x, g.s.y - 70, 9, 3));
        g.s.obs.push(a, b);
        fireOnce(g); g.run(1);
        assert.ok(a.hit && b.hit, 'båda stenarna sprängs av samma bult');
        g.s.shots = []; // bulten är kvar på skärmen och skulle annars träffa bossen när den kommer
        g.s.dist = 3000; g.run(0.05);
        g.run(8, () => g.s.boss.y >= 40);
        g.s.boss.cool = 99;
        hitBoss(g);
        assert.equal(g.s.boss.hp, 56);
    });

    describe('Magma Titan', () => {
        function titan() {
            const g = level4();
            g.s.dist = 3000; g.run(0.05);
            g.run(8, () => g.s.boss.y >= 40);
            Object.assign(g.s.boss, { atk: 0, rain: null, charge: 0 }); g.s.ebul = []; // den hann attackera på vägen ner; börja om från första attacken
            return [g, g.s.boss];
        }

        test('kommer med eget namn och 60 träffar', () => {
            const g = level4();
            g.s.dist = 3000; g.run(0.05);
            assert.equal(g.s.msg, 'MAGMA TITAN');
            assert.equal(g.s.boss.hp, 60);
            assert.equal(g.s.boss.max, 60);
        });

        test('attackerar i tur och ordning: lavaskur, meteorregn, kärnöverladdning', () => {
            const [g, bo] = titan();
            bo.cool = 0; g.s.ebul = []; g.run(1 / 60);
            assert.equal(g.s.ebul.length, 5, 'lavaskur med 5 klumpar i fas 1');
            assert.ok(g.s.ebul.every(e => e.lava && e.vy > 0));

            bo.cool = 0; const before = g.s.obs.length; g.run(1 / 60);
            assert.equal(bo.rain.length, 3, 'meteorregn med 3 stenar i fas 1');
            assert.equal(g.s.obs.length, before, 'varning först');
            g.run(0.7);
            assert.equal(bo.rain, null);
            assert.ok(g.s.obs.filter(o => o.ramp === 2).length >= 3);

            bo.cool = 0; g.s.ebul = []; g.run(1 / 60);
            assert.ok(bo.charge > 0, 'laddar');
            const x0 = bo.x;
            g.run(1);
            assert.equal(g.s.ebul.length, 0, 'inga skott medan den laddar');
            assert.equal(bo.x, x0, 'står still medan den laddar');
            g.run(0.3);
            assert.equal(g.s.ebul.length, 9, 'ring av 12 med en lucka på 3');
        });

        test('kärnöverladdningens lucka ligger snett nedåt på andra sidan om skeppet', () => {
            const [g, bo] = titan();
            for (const side of [-1, 1]) {
                g.s.x = bo.x + side * 30; bo.atk = 2; bo.cool = 0; g.s.ebul = [];
                g.run(1.3, () => g.s.ebul.length > 0);
                const gap = Math.PI / 2 + side * 0.7; // cos > 0 är åt höger: skepp till vänster ger lucka nere till höger
                const nearest = Math.min(...g.s.ebul.map(e => { const d = Math.abs(Math.atan2(e.vy, e.vx) - gap) % (Math.PI * 2); return Math.min(d, Math.PI * 2 - d); }));
                assert.ok(nearest > 0.9, `skepp på sidan ${side}: närmaste klump ${nearest.toFixed(2)} rad från luckan`);
            }
        });

        test('kärnöverladdning med skeppet tätt intill bossen: luckan hamnar där skeppet är', () => {
            const [g, bo] = titan();
            bo.vx = 0; g.s.x = bo.x - 15; g.s.y = bo.y + 25; bo.atk = 2; bo.cool = 0; g.s.ebul = [];
            g.run(1.3, () => g.s.ebul.length > 0);
            const toShip = Math.atan2(25, -15);
            const nearest = Math.min(...g.s.ebul.map(e => { const d = Math.abs(Math.atan2(e.vy, e.vx) - toShip) % (Math.PI * 2); return Math.min(d, Math.PI * 2 - d); }));
            assert.ok(nearest > 0.9, `närmaste klump ${nearest.toFixed(2)} rad från skeppet`);
        });

        test('fas 2 vid 2/3 och fas 3 vid 1/3: fler klumpar och kortare paus', () => {
            const [g, bo] = titan();
            for (const [hp, phase, n, msg] of [[39, 2, 7, 'PHASE 2'], [19, 3, 9, 'CRITICAL!']]) {
                bo.hp = hp; bo.atk = 0; bo.cool = 0; g.s.ebul = []; g.run(1 / 60);
                assert.equal(bo.phase, phase);
                assert.equal(g.s.msg, msg);
                assert.equal(g.s.ebul.length, n);
                assert.equal(bo.cool, [2.2, 1.6, 1.1][phase - 1]);
            }
        });

        test('lavaklumpar dödar skeppet', () => {
            const [g, bo] = titan();
            g.s.inv = 0; bo.cool = 99;
            g.s.ebul = [{ x: g.s.x, y: g.s.y - 10, vx: 0, vy: 60, lava: true }];
            g.run(1, () => g.s.dead);
            assert.equal(g.s.dead, true);
        });

        test('besegrad: +500, stor explosion, svart hål och bana 5 är julvärlden', () => {
            const [g, bo] = titan();
            bo.hp = 1; bo.cool = 99;
            const bonus = g.s.bonus;
            hitBoss(g);
            assert.equal(g.s.boss, null);
            assert.equal(g.s.bonus - bonus, 500);
            assert.ok(g.s.debris.length > 50);
            assert.equal(g.s.msg, 'LEVEL 4 CLEAR');
            g.run(10, () => !g.s.outro);
            assert.equal(g.s.level, 5);
            g.s.next = 0; g.run(0.05);
            assert.notEqual(g.s.obs[0].ramp, 2, 'inga brinnande stenar i värld 5');
        });
    });
});

describe('värld 5: julvärlden', () => {
    const level5 = () => { const g = calm({ search: '?level=5' }); g.s.inv = 1e9; return g; };
    const still = (g, o) => Object.assign(o, { vy: -g.s.speed }); // står still på skärmen
    const flake = (x, y) => ({ kind: 'flake', x, y, r: 6, vx: 0, vy: 0, hp: 2 });
    const all = (at, seconds, seed = 3) => { // allt som dyker upp medan sträckan hålls vid 'at'
        const g = loadGame({ search: '?level=5', seed }).start().safe(), seen = new Set();
        g.run(seconds, () => { g.s.obs.forEach(o => seen.add(o)); g.s.dist = g.s.lvStart + at; });
        return [...seen];
    };

    test('ismeteoriter, snöflingor, julgranskulor, aliens i tomteluva och renspann med Rudolf först', () => {
        const seen = all(1400, 40), of = kind => seen.filter(o => o.kind === kind);
        for (const kind of ['asteroid', 'flake', 'bauble', 'alien', 'deer']) assert.ok(of(kind).length, kind);
        assert.ok(of('asteroid').every(o => o.ramp === 3 && o.hp >= 1), 'is, och alla går att skjuta sönder');
        assert.ok(of('alien').every(o => o.hat));
        assert.equal(of('deer').length % 5, 0, 'fem renar per spann');
        assert.equal(of('deer').filter(o => o.rudolf).length, of('deer').length / 5);
        assert.deepEqual([...new Set(seen.map(o => o.kind))].filter(k => !['asteroid', 'flake', 'bauble', 'alien', 'deer', 'sun', 'ufo'].includes(k)), []);
    });

    test('stor snöflinga tål 2 träffar och spricker i tre små som inte ger poäng', () => {
        const g = level5(), big = still(g, flake(g.s.x, g.s.y - 50));
        shootAt(g, big);
        assert.ok(!big.hit);
        g.key(' '); g.run(1, () => big.hit);
        assert.ok(big.hit);
        assert.equal(g.s.bonus, 10);
        const small = g.s.obs.filter(o => o.tiny);
        assert.equal(small.length, 3);
        g.key('Enter');
        assert.ok(small.every(o => o.hit));
        assert.equal(g.s.bonus, 10);
    });

    test('en smart bomb tar även de små flingorna från en stor', () => {
        const g = level5();
        g.s.obs.push(flake(40, 60));
        g.key('Enter'); g.run(1 / 60);
        assert.equal(g.s.obs.filter(o => o.kind === 'flake').length, 0);
    });

    test('Rudolf tål 3 träffar, julgranskulan studsar mot kanterna', () => {
        const g = level5(), rudolf = still(g, { kind: 'deer', rudolf: true, x: g.s.x, y: g.s.y - 40, r: 5, vx: 0, hp: 3 });
        shootAt(g, rudolf); g.key(' '); g.run(0.5);
        assert.ok(!rudolf.hit && rudolf.hp === 1);
        g.key(' '); g.run(0.5);
        assert.ok(rudolf.hit);
        const ball = { kind: 'bauble', x: 150, y: 40, r: 5, vx: 40, vy: 0, hp: 2, color: 0 };
        g.s.obs.push(ball); g.run(0.5);
        assert.ok(ball.vx < 0 && ball.x < 155);
    });

    test('inslagna klappar i stället för solar och kristall: samma effekt som annars; bara i värld 5', () => {
        const g = level5();
        Object.assign(g.s, { sunNext: 0, redNext: 0, laserNext: 0 }); g.run(1 / 60);
        const gifts = g.s.obs.filter(o => o.kind === 'sun');
        assert.equal(gifts.length, 3);
        assert.ok(gifts.every(o => o.gift && !o.weapon));
        for (const [extra, key, msg] of [[{}, 'big', 'BIG SHOT!'], [{ red: true }, 'spread', 'SPREAD SHOT!'], [{ laser: true }, 'laser', 'LASER!']]) {
            g.s.obs = [powerup(g.s, { gift: true, ...extra })]; g.run(1 / 60);
            assert.ok(g.s[key] > 4, key);
            assert.equal(g.s.msg, msg);
        }
        const g1 = calm();
        g1.s.sunNext = 0; g1.run(1 / 60);
        assert.ok(!g1.s.obs.some(o => o.gift));
    });

    test('tomtens släde drar förbi i bakgrunden en gång, utan att bli ett hinder', () => {
        const g = level5();
        g.s.dist = 749; g.run(0.2);
        assert.equal(g.s.msg, 'HO HO HO!');
        assert.ok(g.s.fly > 0);
        assert.equal(g.s.obs.length, 0);
        g.s.msg = ''; g.run(3);
        assert.equal(g.s.msg, '');
    });

    test('snöstormen: byar åt båda hållen som skeppet alltid kan styra emot, slut vid bossen', () => {
        const g = level5();
        g.run(1); assert.equal(g.s.wind, 0);
        g.s.fly = 9; // släden har redan passerat
        g.s.dist = 1500; g.run(1 / 60);
        assert.equal(g.s.msg, 'BLIZZARD!');
        const winds = [];
        g.run(6, () => { winds.push(g.s.wind); g.s.dist = 1600; });
        assert.ok(Math.min(...winds) < -25 && Math.max(...winds) > 25);
        assert.ok(winds.every(w => Math.abs(w) < 35), 'högst halva skeppets fart');
        g.run(6, () => { g.s.dist = 1600; return g.s.wind < -27; });
        g.s.x = 80; g.key('ArrowRight'); g.run(0.3);
        assert.ok(g.s.x > 88, `styr emot byn: ${g.s.x}`);
        g.key('ArrowRight', 'keyup');
        g.s.dist = 3000; g.run(0.05);
        assert.equal(g.s.wind, 0);
        const x = g.s.x; g.run(1);
        assert.equal(g.s.x, x);
    });

    test('rättvist: det finns alltid en lucka bred nog för skeppet nära skeppets rad', () => {
        for (const seed of [1, 2, 3, 4]) {
            const g = loadGame({ search: '?level=5', seed }).start().safe();
            g.run(50, () => {
                const iv = g.s.obs.filter(o => o.kind !== 'sun' && o.kind !== 'ufo' && Math.abs(o.y - g.s.y) < 12).map(o => [o.x - o.r - 3, o.x + o.r + 3]).sort((a, b) => a[0] - b[0]);
                let x = 5, gap = 0;
                for (const [a, b] of iv) { gap = Math.max(gap, a - x); x = Math.max(x, b); }
                gap = Math.max(gap, 160 - 5 - x);
                assert.ok(gap >= 14, `seed ${seed}: största luckan ${gap.toFixed(1)} px vid sträcka ${Math.round(g.s.dist)}`);
                return !!g.s.boss;
            });
        }
    });

    test('snöstormen ger tätare hinder och melodin går snabbare mot slutet', () => {
        const spawns = at => { // hinderomgångar, räknade på hur ofta nedräkningen börjar om
            const g = loadGame({ search: '?level=5', seed: 3 }).start().safe(); let n = 0, prev = 0;
            g.run(40, () => { if (g.s.next > prev) n++; prev = g.s.next; g.s.dist = at; });
            return n;
        };
        const before = spawns(1490), storm = spawns(1510);
        assert.ok(storm > before * 1.1, `${before} -> ${storm}`);
        const notes = at => { const g = level5(); g.s.note = 0; g.run(10, () => { g.s.dist = at; }); return g.s.note; };
        assert.ok(notes(2900) > notes(0) * 1.2);
    });

    test('slutsträckan har bara små ismeteoriter och små snöflingor', () => {
        const g = loadGame({ search: '?level=5', seed: 3 }).start().safe();
        g.s.dist = 3000; g.run(0.05); g.s.obs = [];
        const seen = new Set();
        g.run(15, () => { g.s.boss.cool = 9; g.s.obs.forEach(o => seen.add(o)); });
        const hazards = [...seen].filter(o => o.kind !== 'sun' && o.kind !== 'ufo');
        assert.ok(hazards.some(o => o.kind === 'asteroid') && hazards.some(o => o.kind === 'flake'));
        assert.ok(hazards.every(o => o.r <= 5 && o.hp === 1));
    });

    test('Jingle Bells: börjar på E E E i dur, går i moll vid tomten och tystnar vid GAME OVER', () => {
        const g = level5();
        const melody = () => g.tones.filter(t => t.type === 'square' && [523, 587, 622, 659, 698, 784].includes(t.freq)).map(t => t.freq);
        g.s.note = 0; g.s.beat = 0; g.tones.length = 0; g.run(4.1);
        assert.deepEqual(melody().slice(0, 10), [659, 659, 659, 659, 659, 659, 659, 784, 523, 587]);
        g.s.dist = 3000; g.run(0.05); g.tones.length = 0; g.s.boss.cool = 99; g.run(3);
        assert.ok(melody().includes(622) && !melody().includes(659), 'E är sänkt i moll');
        g.s.inv = 0; g.s.obs.push(rock(g.s.x, g.s.y - 2)); g.run(0.1, () => g.s.dead);
        g.tones.length = 0; g.run(2);
        assert.deepEqual(melody(), []);
    });

    describe('tomten', () => {
        function santa(hp = 75) {
            const g = level5();
            g.s.dist = 3000; g.run(0.05);
            g.s.boss.cool = 99; g.run(8, () => g.s.boss.y >= 44);
            Object.assign(g.s.boss, { hp, phase: hp > 50 ? 1 : hp > 25 ? 2 : 3, atk: 0 }); g.s.ebul = [];
            return [g, g.s.boss];
        }
        const attack = (g, bo, atk) => { bo.atk = atk; bo.cool = 0; g.s.ebul = []; g.run(1 / 60); };

        test('kommer med eget namn och 75 träffar', () => {
            const g = level5();
            g.s.dist = 3000; g.run(0.05);
            assert.equal(g.s.msg, 'SANTA CLAUS');
            assert.deepEqual([g.s.boss.hp, g.s.boss.max], [75, 75]);
        });

        test('klappregn: 3 paket som spricker i fyra gnistor var', () => {
            const [g, bo] = santa();
            attack(g, bo, 0);
            assert.equal(g.s.ebul.length, 3);
            assert.ok(g.s.ebul.every(e => e.gift && e.vy > 0));
            bo.cool = 99; g.run(1.6);
            assert.equal(g.s.ebul.length, 12);
            assert.ok(g.s.ebul.every(e => !e.gift));
        });

        test('polkagrisbumeranger når skeppets höjd, vänder och försvinner upptill', () => {
            const [g, bo] = santa();
            attack(g, bo, 1);
            assert.equal(g.s.ebul.length, 2);
            bo.cool = 99;
            const cane = g.s.ebul[0]; let low = 0;
            g.run(4, () => { low = Math.max(low, cane.y); });
            assert.ok(low > g.s.y - 5 && low < 204, `vänder vid ${low}`);
            assert.ok(cane.vy < 0);
            g.run(3);
            assert.equal(g.s.ebul.length, 0);
        });

        test('renrusning: varning först, sedan renar i skilda filer varav en i skeppets', () => {
            const [g, bo] = santa(10);
            g.s.x = 60;
            attack(g, bo, 2);
            assert.equal(bo.rain.length, 5);
            assert.equal(g.s.obs.length, 0, 'varning först');
            const lanes = bo.rain.map(o => o.x).sort((a, b) => a - b);
            assert.ok(lanes.every((x, i) => !i || x - lanes[i - 1] >= 18), `${lanes}`);
            assert.ok(lanes.includes(60));
            bo.cool = 99; g.run(1);
            assert.equal(bo.rain, null);
            assert.equal(g.s.obs.filter(o => o.kind === 'deer').length, 5);
        });

        test('renrusningen träffar ett skepp som står still, var det än står', () => {
            for (const hp of [75, 10]) for (const x of [5, 26, 44, 62, 80, 98, 134, 155]) {
                const [g, bo] = santa(hp);
                g.s.x = x; attack(g, bo, 2); bo.cool = 99; g.s.inv = 0;
                assert.ok(g.run(4, () => g.s.dead), `hp ${hp}, x ${x}`);
            }
        });

        test('fas 3 kastar fyra käppar, som får svänga ut utanför kanten och tillbaka', () => {
            const [g, bo] = santa(10);
            bo.x = 25; bo.vx = 0; attack(g, bo, 1); bo.cool = 99;
            const canes = [...g.s.ebul]; let left = 0;
            assert.equal(canes.length, 4);
            g.run(3, () => { left = Math.min(left, ...canes.map(e => e.x)); });
            assert.ok(left < -10, `utanför: ${left}`);
            assert.ok(canes.every(e => g.s.ebul.includes(e)));
        });

        test('krock med släden: 18 px från mitten dödar, 22 px går fritt', () => {
            for (const [dx, dead] of [[18, true], [22, false]]) {
                const [g, bo] = santa();
                Object.assign(bo, { x: 80, vx: 0 }); Object.assign(g.s, { x: 80 + dx, y: bo.y, inv: 0 });
                g.run(0.1);
                assert.equal(g.s.dead, dead, `${dx} px`);
            }
        });

        test('slädattack först från fas 2: siktar, dyker rakt ner, åker upp och patrullerar vidare', () => {
            const [g1, b1] = santa();
            attack(g1, b1, 3);
            assert.equal(b1.dash, 0, 'inte i fas 1');
            const [g, bo] = santa(40);
            attack(g, bo, 3);
            assert.equal(bo.dash, 1);
            const x = bo.x, y = bo.y;
            g.run(0.8);
            assert.deepEqual([bo.x, bo.y], [x, y], 'står still medan han siktar');
            g.run(2, () => bo.dash === 3);
            assert.ok(bo.y >= 180 && bo.x === x, 'når ända ner, i samma fil');
            g.run(4, () => !bo.dash);
            assert.equal(bo.y, 44);
            g.run(0.5);
            assert.notEqual(bo.x, x);
        });

        test('slädattacken dödar i filen men går att hinna undan från mitten av den', () => {
            for (const dodge of [false, true]) {
                const [g, bo] = santa(40);
                bo.x = g.s.x; attack(g, bo, 3); g.s.inv = 0;
                if (dodge) g.key('ArrowRight');
                g.run(4, () => g.s.dead || !bo.dash);
                assert.equal(g.s.dead, !dodge);
            }
        });

        test('lasern träffar inte tomten när han är nedanför skeppet', () => {
            const [g, bo] = santa(40);
            Object.assign(bo, { x: g.s.x, y: 150, dash: 3 }); g.s.y = 60; g.s.laser = 5;
            g.key(' ');
            assert.equal(bo.hp, 40);
        });

        test('faserna ger fler paket och kortare paus', () => {
            const [g, bo] = santa();
            for (const [hp, phase, n, cool, msg] of [[50, 2, 4, 1.9, 'PHASE 2'], [25, 3, 5, 1.4, 'CRITICAL!']]) {
                bo.hp = hp; attack(g, bo, 0);
                assert.deepEqual([bo.phase, g.s.ebul.length, bo.cool, g.s.msg], [phase, n, cool, msg]);
            }
        });

        test('besegrad: +500, MERRY CHRISTMAS! och bana 6 är värld 1 igen', () => {
            const [g, bo] = santa();
            bo.hp = 1; bo.cool = 99;
            Object.assign(g.s, { fly: 9, storm: true, windT: 5, note: 7 }); // som efter en hel bana
            const bonus = g.s.bonus;
            hitBoss(g);
            assert.equal(g.s.boss, null);
            assert.equal(g.s.bonus - bonus, 500);
            assert.equal(g.s.msg, 'MERRY CHRISTMAS!');
            g.run(10, () => !g.s.outro);
            assert.equal(g.s.level, 6);
            assert.deepEqual([g.s.wind, g.s.fly, g.s.storm, g.s.windT, g.s.note], [0, 0, false, 0, 0]);
            g.s.next = 0; g.run(0.05);
            assert.ok(['asteroid', 'planet', 'satellite'].includes(g.s.obs[0].kind) && g.s.obs[0].ramp !== 3);
        });
    });
});

describe('smart bomb', () => {
    test('Enter spränger alla hinder på skärmen men inte power-ups, en bomb går åt', () => {
        const g = calm();
        const obs = [rock(30, 50, 9), planet(100, 80, 20), satellite(60, 120)];
        const sun = powerup({ x: 20, y: 40 });
        g.s.obs.push(...obs, sun);
        g.key('Enter');
        assert.ok(obs.every(o => o.hit));
        assert.ok(!sun.hit);
        assert.equal(g.s.bombs, 2);
        assert.deepEqual([...g.vibrations.at(-1)], [80, 40, 160]);
    });

    test('3 bomber, sedan tar de slut; ny bana fyller på till högst 3', () => {
        const g = calm();
        for (let i = 0; i < 4; i++) g.key('Enter');
        assert.equal(g.s.bombs, 0);
        g.s.obs.push(rock(30, 50));
        g.key('Enter');
        assert.ok(!g.s.obs[0].hit);
        g.s.dist = 3000; g.run(0.05);
        g.s.inv = 1e9; g.s.boss.hp = 1;
        hitBoss(g);
        g.run(10, () => !g.s.outro);
        assert.equal(g.s.level, 2);
        assert.equal(g.s.bombs, 3, 'påfyllt');
        g.key('Enter');
        g.s.dist = g.s.lvStart + 3000; g.run(0.05);
        g.s.boss.hp = 1;
        hitBoss(g);
        g.run(10, () => !g.s.outro);
        assert.equal(g.s.bombs, 3, 'aldrig fler än 3');
    });

    test('bossen tar 10 i skada och dess skott försvinner', () => {
        const g = calm();
        g.s.dist = 3000; g.run(0.05);
        g.s.ebul.push({ x: 10, y: 10, vx: 0, vy: 10 });
        g.key('Enter');
        assert.equal(g.s.boss.hp, 30);
        assert.equal(g.s.ebul.length, 0);
    });
});

describe('inställningar och ljud', () => {
    test('allt ljud går via huvudvolymen ut till högtalarna', () => {
        // Regression: huvudvolymen kopplades till sig själv och inget hördes
        const g = loadGame().start();
        assert.equal(g.destinations.length, 1);
        assert.ok(g.tones.length > 0, 'startmelodin spelades');
    });

    test('vanliga och stora skott hörs', () => {
        // Regression: ljudet hamnade bakom en //-kommentar
        const g = calm();
        g.tones.length = 0; g.key(' ');
        assert.ok(g.tones.some(t => t.freq === 1600), 'vanligt skott');
        g.run(0.3); g.s.big = 5; g.tones.length = 0; g.key(' ');
        assert.ok(g.tones.some(t => t.type === 'sawtooth' && t.freq === 500), 'stort skott');
    });

    test('volym från inställningarna styr huvudvolymen, även satt innan ljudet startat', () => {
        const g = loadGame();
        g.win.applySettings({ volume: 40 });
        g.start();
        assert.equal(g.destinations[0].gain.value, 0.4);
        g.win.applySettings({ volume: 0 });
        assert.equal(g.destinations[0].gain.value, 0);
    });

    test('vibration kan stängas av', () => {
        const g = calm();
        g.win.applySettings({ vibration: false });
        g.key('Enter');
        assert.deepEqual(g.vibrations, []);
    });

    test('pekknappar: alltid eller aldrig sätts som klasser på sidan', () => {
        const g = loadGame();
        g.win.applySettings({ buttons: 'always' });
        assert.ok(g.classes.has('btn-always') && !g.classes.has('btn-never'));
        g.win.applySettings({ buttons: 'never' });
        assert.ok(g.classes.has('btn-never') && !g.classes.has('btn-always'));
        g.win.applySettings({ buttons: 'auto' });
        assert.ok(!g.classes.has('btn-never') && !g.classes.has('btn-always'));
    });

    test('S på startsidan öppnar inställningarna i stället för att starta', () => {
        const g = loadGame();
        g.key('s');
        assert.equal(g.game.mode, 'title');
        assert.deepEqual(g.calls.at(-1), ['OnOpenSettings']);
    });
});

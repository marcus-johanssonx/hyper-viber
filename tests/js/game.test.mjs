// Enhetstester för spellogiken i wwwroot/game.js. Kör: node --test tests/js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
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
    Object.assign(g.s, { next: 1e9, sunNext: 1e9, redNext: 1e9, laserNext: 1e9, starNext: 1e9, ufoNext: 1e9, metNext: 1e9 });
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

    test('krasch avslutar spelet, vibrerar och skickar poäng och bana till Razor', () => {
        const g = calm();
        g.s.obs.push(rock(g.s.x, g.s.y - 2));
        g.run(0.1);
        assert.equal(g.s.dead, true);
        assert.deepEqual(g.vibrations, [300]);
        const [method, score, level] = g.calls.at(-1);
        assert.equal(method, 'OnGameOver');
        assert.ok(score > 0);
        assert.equal(level, 1);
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

    test('3 bomber per spel, nya banor ger inga fler', () => {
        const g = calm();
        for (let i = 0; i < 4; i++) g.key('Enter');
        assert.equal(g.s.bombs, 0);
        g.s.obs.push(rock(30, 50));
        g.key('Enter');
        assert.ok(!g.s.obs[0].hit);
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

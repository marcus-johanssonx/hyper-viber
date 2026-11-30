// Kör game.js i Node med fejkad webbläsare: canvas, Web Audio, DOM-händelser och simulerad tid.
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const GAME = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../wwwroot/game.js');
const source = fs.readFileSync(GAME, 'utf8');
const noop = () => { };

// Canvas-kontext som tar emot alla anrop utan att rita
const ctx2d = () => new Proxy({}, {
    get: (t, k) => k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : k in t ? t[k] : noop,
    set: (t, k, v) => (t[k] = v, true),
});

// Enkel deterministisk slump (mulberry32) så att testerna alltid beter sig likadant
function seeded(seed) {
    return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

class Listeners {
    map = {};
    // pilfunktioner: game.js anropar addEventListener utan objekt framför (som en global)
    addEventListener = (type, fn) => { (this.map[type] ??= []).push(fn); };
    dispatch = (type, e) => { for (const fn of this.map[type] ?? []) fn(e); };
}

export function loadGame({ search = '', seed = 1, best = 0, dotnet = true } = {}) {
    let now = 0, raf = null;
    const tones = [], vibrations = [], calls = [], destinations = [];
    const ids = new Set(); // element-id:n som "finns" i DOM:en (hs-name, settings)

    const param = osc => ({
        value: 0,
        setValueAtTime(v) { this.value = v; if (osc) tones.push({ type: osc.type, freq: v }); },
        exponentialRampToValueAtTime: noop, linearRampToValueAtTime: noop,
    });
    class AudioContextStub {
        currentTime = 0; state = 'running'; sampleRate = 44100; destination = { isDestination: true };
        connectTo(node) { node.connect = t => { if (t?.isDestination) destinations.push(node); return t; }; return node; }
        createOscillator() { const o = this.connectTo({ start: noop, stop: noop }); o.frequency = param(o); return o; }
        createGain() { return this.connectTo({ gain: param() }); }
        createBuffer() { return { getChannelData: () => new Float32Array(16) }; }
        createBufferSource() { return this.connectTo({ start: noop, stop: noop }); }
        createBiquadFilter() { return this.connectTo({ frequency: param() }); }
        resume() { this.state = 'running'; }
    }

    const classes = new Set();
    const screen = ctx2d(); // spelets canvas: räknar hur ofta hela skärmen fylls (= rensas) inför varje bildruta
    let clears = 0;
    screen.fillRect = (x, y, w, h) => { if (x === 0 && y === 0 && w === 160 && h === 200) clears++; };
    const canvas = Object.assign(new Listeners(), {
        getContext: () => screen, setPointerCapture: noop,
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 160, height: 200 }),
    });
    const button = k => {
        const b = Object.assign(new Listeners(), { dataset: { k }, setPointerCapture: noop, on: false });
        b.classList = { toggle: (_, on) => { b.on = on; } };
        return b;
    };
    const buttons = Object.fromEntries(['u', 'l', 'r', 'd', 'bomb', 'fire'].map(k => [k, button(k)]));
    const win = new Listeners();
    Object.assign(win, {
        AudioContext: AudioContextStub,
        document: {
            createElement: () => ({ getContext: ctx2d }),
            getElementById: id => id === 'game' ? canvas : ids.has(id) ? {} : null,
            querySelectorAll: () => Object.values(buttons),
            body: { classList: { add: c => classes.add(c), remove: c => classes.delete(c), toggle: (c, on) => on ? classes.add(c) : classes.delete(c) } },
        },
        navigator: { vibrate: p => vibrations.push(p) },
        location: { search },
        performance: { now: () => now },
        requestAnimationFrame: f => raf = f,
        HTMLInputElement: class { }, HTMLSelectElement: class { },
        URLSearchParams, Uint8ClampedArray, Float32Array, console,
        Math: Object.assign(Object.create(Math), { random: seeded(seed) }),
    });
    win.window = win;
    vm.createContext(win);
    vm.runInContext(source, win, { filename: GAME });

    const ref = dotnet ? { invokeMethodAsync: (m, ...a) => (calls.push([m, ...a]), Promise.resolve()) } : undefined;
    const game = win.startGame(ref, best);

    const ev = (extra = {}) => ({ preventDefault: noop, target: {}, pointerId: 1, pointerType: 'mouse', clientX: 80, clientY: 100, ...extra });
    const api = {
        game, win, tones, vibrations, calls, classes, buttons, destinations, ids,
        get s() { return game.state; },
        get clears() { return clears; },
        // Simulera tid i steg om 1/60 s; stannar tidigare om until() blir sann
        run(seconds, until) { for (let i = 0; i < seconds * 60; i++) { now += 1000 / 60; raf(now); if (until?.()) return true; } return false; },
        key(key, type = 'keydown') { win.dispatch(type, ev({ key })); },
        tap(x, y, extra) { canvas.dispatch('pointerdown', ev({ clientX: x, clientY: y, ...extra })); },
        press(k, down = true) { buttons[k].dispatch(down ? 'pointerdown' : 'pointerup', ev({ pointerType: 'touch' })); },
        touch() { win.dispatch('pointerdown', ev({ pointerType: 'touch' })); },
        start() { api.key('x'); api.run(1 / 60); return api; }, // startsidan -> spel
        // Låter spelet fortsätta utan att något kan krascha in i skeppet
        safe() { api.s.inv = 1e9; return api; },
    };
    return api;
}

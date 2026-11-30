import { env, SELF } from 'cloudflare:test';
import { beforeEach, describe, expect, test } from 'vitest';
import { plausible } from '../src/index';

const URL = 'https://api.test/api/scores';
const PAGES = 'https://marcus-johanssonx.github.io';

const post = (body: unknown, ip = '1.2.3.4', origin = PAGES) =>
    SELF.fetch(URL, { method: 'POST', body: JSON.stringify(body), headers: { Origin: origin, 'CF-Connecting-IP': ip } });
const ok = (name: string, score: number, ip?: string) => post({ name, score, level: 1, durationMs: 60_000 }, ip);

beforeEach(async () => { await env.DB.exec('DELETE FROM scores'); });

describe('GET /api/scores', () => {
    test('tom databas ger tom lista', async () => {
        const res = await SELF.fetch(URL, { headers: { Origin: PAGES } });
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual([]);
    });

    test('ger högst tio resultat, bäst först', async () => {
        for (let i = 0; i < 12; i++) await ok('A', 100 + i, `ip${i}`);
        const list = await (await SELF.fetch(URL)).json<any[]>();
        expect(list).toHaveLength(10);
        expect(list[0]).toMatchObject({ name: 'A', score: 111, level: 1 });
        expect(list[9].score).toBe(102);
    });
});

describe('POST /api/scores', () => {
    test('giltigt resultat sparas och får rätt plats', async () => {
        await ok('AAA', 500, 'a');
        await ok('BBB', 300, 'b');
        const res = await ok('ZED', 400, 'c');
        expect(res.status).toBe(201);
        expect(await res.json()).toEqual({ rank: 1 });
    });

    test('lika poäng hamnar efter det tidigare resultatet', async () => {
        await ok('AAA', 500, 'a');
        expect(await (await ok('BBB', 500, 'b')).json()).toEqual({ rank: 1 });
    });

    test('resultat utanför topp tio får plats -1', async () => {
        for (let i = 0; i < 10; i++) await ok('A', 1000, `ip${i}`);
        expect(await (await ok('B', 5, 'x')).json()).toEqual({ rank: -1 });
    });

    test.each([
        ['för långt namn', { name: 'ABCDEFGHI', score: 1, level: 1, durationMs: 1000 }],
        ['mellanslag i namnet', { name: 'A B', score: 1, level: 1, durationMs: 1000 }],
        ['för hög nivå', { name: 'A', score: 1, level: 101, durationMs: 1000 }],
        ['för lång tid', { name: 'A', score: 1, level: 1, durationMs: 7 * 3600_000 }],
        ['tomt namn', { name: '', score: 1, level: 1, durationMs: 1000 }],
        ['negativ poäng', { name: 'A', score: -1, level: 1, durationMs: 1000 }],
        ['decimaltal', { name: 'A', score: 1.5, level: 1, durationMs: 1000 }],
        ['nivå 0', { name: 'A', score: 1, level: 0, durationMs: 1000 }],
        ['saknad tid', { name: 'A', score: 1, level: 1 }],
    ])('ogiltigt: %s', async (_, body) => {
        expect((await post(body)).status).toBe(400);
    });

    test('å, ä, ö, siffror, ß och ??? (tomt namn) är tillåtna', async () => {
        expect((await ok('???', 10, 'q')).status).toBe(201);
        expect((await ok('ß', 10, 'r')).status).toBe(201);
        expect((await ok('ÅÄ1', 10)).status).toBe(201);
    });

    test('trasig json och för stor kropp nekas', async () => {
        const bad = await SELF.fetch(URL, { method: 'POST', body: '{inte json' });
        expect(bad.status).toBe(400);
        expect((await post({ name: 'A', pad: 'x'.repeat(2000) })).status).toBe(413);
    });

    test('orimlig poäng för speltiden nekas', async () => {
        const res = await post({ name: 'A', score: 100_000, level: 1, durationMs: 10_000 });
        expect(res.status).toBe(422);
        const list = await (await SELF.fetch(URL)).json<any[]>();
        expect(list).toEqual([]);
    });

    test('fler än fem resultat per minut från samma IP stoppas', async () => {
        for (let i = 0; i < 5; i++) expect((await ok('A', 10, 'samma')).status).toBe(201);
        expect((await ok('A', 10, 'samma')).status).toBe(429);
        expect((await ok('A', 10, 'annan')).status).toBe(201);
    });

    test('omskickat resultat med samma clientId sparas inte två gånger', async () => {
        const body = { name: 'ZED', score: 500, level: 1, durationMs: 60_000, clientId: '6f1c2a1e-0000-4000-8000-000000000001' };
        const first = await post(body);
        expect(first.status).toBe(201);
        const again = await post(body);
        expect(again.status).toBe(200);
        expect(await again.json()).toEqual({ rank: 0 });
        expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM scores').first('n')).toBe(1);
    });

    test('resultat utan clientId (äldre klient) tas fortfarande emot', async () => {
        expect((await ok('A', 10, 'x')).status).toBe(201);
        expect((await ok('A', 10, 'x')).status).toBe(201);
    });

    test('ogiltigt clientId nekas', async () => {
        expect((await post({ name: 'A', score: 1, level: 1, durationMs: 1000, clientId: 'inte-ett-guid' })).status).toBe(400);
    });

    test('IP-adressen sparas bara hashad', async () => {
        await ok('A', 10, '9.9.9.9');
        const row = await env.DB.prepare('SELECT ip_hash FROM scores').first<string>('ip_hash');
        expect(row).toMatch(/^[0-9a-f]{64}$/);
    });
});

describe('rimlighetskontroll', () => {
    test('full fart en minut på bana 1 är rimligt', () => expect(plausible(110 * 60 + 500, 1, 60_000)).toBe(true));
    test('en miljon på tio sekunder är orimligt', () => expect(plausible(1_000_000, 1, 10_000)).toBe(false));
});

describe('CORS', () => {
    test('GitHub Pages och localhost får svar med CORS-huvud', async () => {
        for (const origin of [PAGES, 'http://localhost:5000']) {
            const res = await SELF.fetch(URL, { headers: { Origin: origin } });
            expect(res.headers.get('Access-Control-Allow-Origin')).toBe(origin);
        }
    });

    test('preflight svarar 204', async () => {
        const res = await SELF.fetch(URL, { method: 'OPTIONS', headers: { Origin: PAGES } });
        expect(res.status).toBe(204);
        expect(res.headers.get('Access-Control-Allow-Methods')).toContain('POST');
    });

    test('okänd domän nekas', async () => {
        const res = await SELF.fetch(URL, { headers: { Origin: 'https://evil.example' } });
        expect(res.status).toBe(403);
    });

    test('okänd sökväg ger 404', async () => {
        expect((await SELF.fetch('https://api.test/annat')).status).toBe(404);
    });
});

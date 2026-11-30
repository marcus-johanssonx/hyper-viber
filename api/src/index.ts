export interface Env {
    DB: D1Database;
    ALLOWED_ORIGINS: string;
    IP_SALT?: string;
}

// Rimlighetsgränser hämtade från game.js: sträckan växer med högst MAX_SPEED (110) per sekund,
// träffar ger 10 poäng och en boss 100 eller 500. Generöst tilltaget, det ska bara stoppa uppenbart fusk.
const MAX_DIST_PER_S = 110, MAX_BONUS_PER_S = 30, MAX_BOSS_BONUS = 600;
const TOP = 10, RATE_LIMIT = 5; // per minut och IP
const MAX_LEVEL = 100, MAX_DURATION_MS = 6 * 3600_000; // tak så att ett tillverkat anrop inte kan blåsa upp gränsen
// HighscoreList.razor släpper igenom char.IsLetterOrDigit (versaler, men t.ex. ß saknar versal) och "???" för tomt namn
const NAME = /^[\p{L}\p{N}?]{1,3}$/u;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const json = (body: unknown, status: number, headers: HeadersInit) =>
    new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } });

function corsHeaders(req: Request, env: Env): Record<string, string> | null {
    const origin = req.headers.get('Origin');
    if (!origin) return {}; // inte från en webbläsare (t.ex. curl): ingen CORS behövs
    const allowed = env.ALLOWED_ORIGINS.split(',').map(s => s.trim()).includes(origin)
        || /^http:\/\/localhost(:\d+)?$/.test(origin);
    if (!allowed) return null;
    return { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Vary': 'Origin' };
}

const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 1e9;

/** Kan poängen ha nåtts på den här tiden? */
export function plausible(score: number, level: number, durationMs: number): boolean {
    const s = durationMs / 1000;
    return score <= (MAX_DIST_PER_S + MAX_BONUS_PER_S) * s + MAX_BOSS_BONUS * level;
}

async function hashIp(ip: string, salt: string): Promise<string> {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ip));
    return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function top(env: Env) {
    const { results } = await env.DB.prepare('SELECT name, score, level, created_at AS date FROM scores ORDER BY score DESC, id ASC LIMIT ?').bind(TOP).all();
    return results;
}

async function post(req: Request, env: Env, cors: Record<string, string>): Promise<Response> {
    const text = await req.text();
    if (text.length > 1024) return json({ error: 'too large' }, 413, cors);
    let body: any;
    try { body = JSON.parse(text); } catch { return json({ error: 'bad json' }, 400, cors); }
    const { name, score, level, durationMs, clientId = null } = body ?? {};
    if (typeof name !== 'string' || !NAME.test(name) || !isCount(score) || !isCount(level) || level < 1 || level > MAX_LEVEL || !isCount(durationMs) || durationMs > MAX_DURATION_MS
        || (clientId !== null && (typeof clientId !== 'string' || !UUID.test(clientId))))
        return json({ error: 'invalid' }, 400, cors);
    if (!plausible(score, level, durationMs)) return json({ error: 'implausible' }, 422, cors);

    // Omskickat resultat (klienten fick aldrig svaret): svara med platsen igen i stället för att spara en dubblett
    if (clientId) {
        const old = await env.DB.prepare('SELECT id, score FROM scores WHERE client_id = ?').bind(clientId).first<{ id: number; score: number }>();
        if (old) return json({ rank: await rank(env, old.score, old.id) }, 200, cors);
    }

    if (!env.IP_SALT) return json({ error: 'IP_SALT saknas' }, 500, cors); // osaltad hash av en IP går att vända tillbaka
    const ip = await hashIp(req.headers.get('CF-Connecting-IP') ?? 'okänd', env.IP_SALT);
    const now = new Date();
    const since = new Date(now.getTime() - 60_000).toISOString();
    const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM scores WHERE ip_hash = ? AND created_at > ?').bind(ip, since).first<number>('n');
    if ((recent ?? 0) >= RATE_LIMIT) return json({ error: 'rate limited' }, 429, cors);

    const id = await env.DB.prepare('INSERT INTO scores (name, score, level, duration_ms, created_at, ip_hash, client_id) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id')
        .bind(name, score, level, durationMs, now.toISOString(), ip, clientId).first<number>('id');
    return json({ rank: await rank(env, score, id!) }, 201, cors);
}

/** Plats = antal bättre resultat, eller lika bra men inskickade tidigare (samma ordning som top()); -1 utanför listan. */
async function rank(env: Env, score: number, id: number): Promise<number> {
    const better = await env.DB.prepare('SELECT COUNT(*) AS n FROM scores WHERE score > ? OR (score = ? AND id < ?)').bind(score, score, id).first<number>('n') ?? 0;
    return better < TOP ? better : -1;
}

export default {
    async fetch(req: Request, env: Env): Promise<Response> {
        const cors = corsHeaders(req, env);
        if (!cors) return new Response('forbidden', { status: 403 });
        if (new URL(req.url).pathname !== '/api/scores') return json({ error: 'not found' }, 404, cors);
        if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
        if (req.method === 'GET') return json(await top(env), 200, cors);
        if (req.method === 'POST') return post(req, env, cors);
        return json({ error: 'method' }, 405, cors);
    },
};

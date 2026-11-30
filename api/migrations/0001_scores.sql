CREATE TABLE scores (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    score INTEGER NOT NULL,
    level INTEGER NOT NULL,
    duration_ms INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    ip_hash TEXT NOT NULL
);
CREATE INDEX scores_by_score ON scores (score DESC);
CREATE INDEX scores_by_ip ON scores (ip_hash, created_at);

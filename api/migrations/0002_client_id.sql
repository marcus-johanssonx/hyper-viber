-- Klientens id per resultat: ett omskickat resultat (svaret kom aldrig fram) sparas inte två gånger.
-- NULL för äldre klienter som inte skickar id; UNIQUE tillåter flera NULL.
ALTER TABLE scores ADD COLUMN client_id TEXT;
CREATE UNIQUE INDEX scores_by_client_id ON scores (client_id);

-- Konsult-MVP: datamodell (SQLite)
-- Tre entiteter: consultant, project, allocation. project_dependency är projektets lista med beroenden.
-- Schemaversion: 2 (PRAGMA user_version). Uppgradering från äldre versioner sker i src/server/db.ts.
-- Kör med: PRAGMA foreign_keys = ON;

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS consultant (
  id           INTEGER PRIMARY KEY,
  name         TEXT    NOT NULL,
  role         TEXT    NOT NULL,
  -- JSON-array med strängar, t.ex. '["TypeScript","React"]'
  skills       TEXT    NOT NULL DEFAULT '[]' CHECK (json_valid(skills) AND json_type(skills) = 'array'),
  -- Hur stor del av en vecka konsulten kan beläggas, 0–100.
  capacity_pct INTEGER NOT NULL DEFAULT 100 CHECK (capacity_pct BETWEEN 0 AND 100)
);

CREATE TABLE IF NOT EXISTS project (
  id          INTEGER PRIMARY KEY,
  name        TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100),
  -- planned = preliminärt, confirmed = bekräftat. Styr committed/planned i beräkningen.
  status      TEXT NOT NULL CHECK (status IN ('planned', 'confirmed')),
  -- Datum som YYYY-MM-DD. date(x) = x avvisar ogiltiga datum som 2027-02-30.
  start_date  TEXT NOT NULL CHECK (date(start_date) IS start_date),
  end_date    TEXT NOT NULL CHECK (date(end_date) IS end_date),
  description TEXT CHECK (description IS NULL OR length(description) <= 2000),
  CHECK (end_date >= start_date)
);

CREATE TABLE IF NOT EXISTS allocation (
  id             INTEGER PRIMARY KEY,
  consultant_id  INTEGER NOT NULL REFERENCES consultant(id) ON DELETE CASCADE,
  project_id     INTEGER NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  -- ISO 8601-vecka, format YYYY-WW med nollutfyllnad, t.ex. '2027-03'.
  week           TEXT    NOT NULL CHECK (week GLOB '[0-9][0-9][0-9][0-9]-[0-5][0-9]'
                                         AND CAST(substr(week, 6, 2) AS INTEGER) BETWEEN 1 AND 53),
  -- 0 % lagras aldrig: ta bort raden i stället.
  allocation_pct INTEGER NOT NULL CHECK (allocation_pct BETWEEN 1 AND 100),
  -- Att veckan ligger inom projektets period kontrolleras i src/server/db.ts.
  UNIQUE (consultant_id, project_id, week)
);

-- Projektets fält depends_on: projekt som måste vara klara innan projektet startar (Finish-to-Start).
-- Cirkulära beroenden avvisas i src/server/db.ts. Tas ett projekt bort försvinner dess kopplingar.
CREATE TABLE IF NOT EXISTS project_dependency (
  project_id    INTEGER NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  depends_on_id INTEGER NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  PRIMARY KEY (project_id, depends_on_id),
  CHECK (project_id <> depends_on_id)
);

CREATE INDEX IF NOT EXISTS idx_allocation_week ON allocation(week);
CREATE INDEX IF NOT EXISTS idx_allocation_consultant_week ON allocation(consultant_id, week);
CREATE INDEX IF NOT EXISTS idx_allocation_project ON allocation(project_id);

PRAGMA user_version = 2;

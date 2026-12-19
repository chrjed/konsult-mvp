-- Konsult-MVP: datamodell (SQLite)
-- Endast tre entiteter: consultant, assignment, allocation.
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

CREATE TABLE IF NOT EXISTS assignment (
  id     INTEGER PRIMARY KEY,
  name   TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('planned', 'confirmed'))
);

CREATE TABLE IF NOT EXISTS allocation (
  id             INTEGER PRIMARY KEY,
  consultant_id  INTEGER NOT NULL REFERENCES consultant(id) ON DELETE CASCADE,
  assignment_id  INTEGER NOT NULL REFERENCES assignment(id) ON DELETE CASCADE,
  -- ISO 8601-vecka, format YYYY-WW med nollutfyllnad, t.ex. '2027-03'.
  week           TEXT    NOT NULL CHECK (week GLOB '[0-9][0-9][0-9][0-9]-[0-5][0-9]'
                                         AND CAST(substr(week, 6, 2) AS INTEGER) BETWEEN 1 AND 53),
  -- 0 % lagras aldrig: ta bort raden i stället.
  allocation_pct INTEGER NOT NULL CHECK (allocation_pct BETWEEN 1 AND 100),
  UNIQUE (consultant_id, assignment_id, week)
);

CREATE INDEX IF NOT EXISTS idx_allocation_week ON allocation(week);
CREATE INDEX IF NOT EXISTS idx_allocation_consultant_week ON allocation(consultant_id, week);

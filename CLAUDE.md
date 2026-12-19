# Konsult-MVP: kapacitet, allokering, konflikter

Minimal app för att se och justera hur konsulter är belagda vecka för vecka,
och för att hitta överbeläggningar och ledig kapacitet.

## Avgränsningar (gör INTE detta)

- Inga användarkonton, ingen inloggning, inga behörigheter.
- Ingen frånvaro (semester, sjukdom, föräldraledighet).
- Ingen fakturering, inga timpriser, ingen tidrapportering.
- Inga fler entiteter än de tre nedan. Roll och skills är fält på konsulten,
  inte egna tabeller. Uppdrag har inga datum: perioden följer av allokeringarna.
- Ingen kalender på dagnivå. Minsta tidsenhet är en ISO-vecka.

Fråga innan du lägger till något utanför detta.

## Stack (ANTAGANDE, ej bekräftat)

> Användaren lämnade stacken som platshållare. Följande är antaget tills det bekräftas.

- TypeScript överallt, `strict: true`.
- Klient: React + Vite.
- Server: Node.js (minst 22.18) med Fastify och Nodes inbyggda `node:sqlite`.
  Servern körs direkt med `node src/server/index.ts` (Nodes inbyggda type stripping),
  utan tsx/esbuild. Därför: relativa importer skrivs med filändelse (`./db.ts`), och
  bara TypeScript-syntax som kan strykas (inga enum, namespace eller parameter properties;
  `erasableSyntaxOnly` i tsconfig kontrollerar det).
- **Produktionsberoenden är bara `fastify`.** Användaren kör Windows där en Application
  Control-policy blockerar native-binärer (`.node`-filer, t.ex. rolldown i Vite 8).
  `npm start` får därför aldrig kräva något native-paket. Vite, React och Vitest är
  devDependencies och används bara för att bygga och testa.
- Den byggda klienten (`dist/`) checkas in och levereras med. Kör `npm run build` efter
  varje ändring i `src/client/` eller `src/domain/` så att `dist/` är aktuell.
  Node skriver en `ExperimentalWarning` för SQLite vid start. Den är ofarlig.
- Databas: SQLite, en fil (`data/app.db`), schema i `db/schema.sql`, seed i `db/seed.sql`.
- Tester: Vitest.

## Arkitektur

```
db/
  schema.sql          tabeller + CHECK-regler (källan till sanning för datamodellen)
  seed.sql            demodata, 12 veckor
src/
  domain/
    types.ts          domäntyper, inga beroenden
    capacity.ts       REN beräkningsmodul: cellStatus, summarizeCell, buildMatrix, benchList
    capacity.test.ts  enhetstester
    week.ts           ISO-veckor: parseWeek, addWeeks, weekRange, weekOfDate, weeksInYear
    week.test.ts      enhetstester
tests/
  seed.test.ts        facit: seed-datan ska ge matrisen och bänkvyn i denna fil
    filter.ts         filter på roll/skill, listor för UI, standardvecka
  server/
    db.ts             öppna/seeda databasen, läsa allt, sätta en allokering
    app.ts            Fastify-rutter (se API nedan)
    static.ts         serverar dist/ (den byggda klienten)
    index.ts          startar servern på port 3001, med klienten om dist/ finns
  client/             React + Vite (port 5173, proxar /api/ till 3001)
    App.tsx           flikar, filter, veckonavigering, state
    Matrix.tsx        beläggningsmatris konsult x vecka
    SidePanel.tsx     justera allokeringar för en cell, med förhandsvisning av status
    Bench.tsx         bänkvy
```

Principer:

- **All affärslogik ligger i `src/domain/`** och är rena funktioner: indata är
  arrayer av `Consultant`, `Assignment`, `Allocation`, utdata är vanliga objekt.
  Ingen databas, ingen klocka, ingen I/O. "Nuvarande vecka" skickas in som argument.
- Servern läser och skriver rader, inget mer. Status beräknas aldrig i SQL.
- Klienten anropar domänmodulen för att räkna fram matrisen, så att samma regler
  gäller i UI och tester.

## Datamodell

Se `db/schema.sql` och `src/domain/types.ts`.

| Entitet | Fält | Regler |
|---|---|---|
| Consultant | id, name, role, skills, capacity_pct | `skills` är en JSON-array av strängar. `capacity_pct` 0–100 (t.ex. 80 för deltid). |
| Assignment | id, name, status | `status` är `planned` eller `confirmed`. |
| Allocation | id, consultant_id, assignment_id, week, allocation_pct | `week` = `YYYY-WW`. `allocation_pct` 1–100. Unik per (konsult, uppdrag, vecka). |

## Domänregler

### Veckor

- `week` är en **ISO 8601-vecka** i formatet `YYYY-WW`, nollutfylld (`2027-03`).
- `YYYY` är ISO-veckoåret, inte kalenderåret. 30 dec 2024 ligger i `2025-01`.
- Vissa år har vecka 53 (t.ex. 2026). Veckoaritmetik ska gå via `week.ts`,
  aldrig via strängjämförelse plus/minus.
- Strängar i formatet sorteras rätt lexikografiskt, så `ORDER BY week` fungerar.

### Allokering

- En allokering betyder "konsulten lägger X % av en heltidsvecka på uppdraget den veckan".
- 0 % sparas inte. Sätts en allokering till 0 tas raden bort.
- Samma konsult kan ha flera uppdrag samma vecka (en rad per uppdrag).
- En allokering ärver status från sitt uppdrag. Byter uppdraget status från
  `planned` till `confirmed` flyttas alla dess allokeringar från planned till committed.

### Beräkning per cell (konsult x vecka)

```
capacity  = consultant.capacity_pct
committed = summa allocation_pct för uppdrag med status confirmed
planned   = summa allocation_pct för uppdrag med status planned
total     = committed + planned
free      = max(0, capacity - total)
```

### Cellstatus

Utvärderas uppifrån och ned, första träff gäller:

| Status | Villkor | Betydelse |
|---|---|---|
| `OVERBOOKED` | `committed > capacity` | Bekräftat arbete ryms inte. Måste åtgärdas. |
| `RISK` | `total > capacity` | Bekräftat ryms, men planerat arbete skulle ge överbeläggning om det bekräftas. |
| `FULL` | `total == capacity` | Fullt belagd, inget utrymme. |
| `FREE` | `total < capacity` | Ledig kapacitet finns (`free > 0`). |

Specialfall:

- `capacity_pct = 0` och inga allokeringar ger `FULL` (inget att erbjuda).
- En vecka utan allokeringar ger `committed = planned = 0`, alltså `FREE` om kapacitet > 0.
- Överbeläggning räknas mot konsultens egen kapacitet, inte mot 100 %.
  80 % bekräftat för en konsult på 80 % är `FULL`, inte `FREE`.

### Bänkvy

- Visar konsulter sorterade på mest fri kapacitet de **kommande 4 veckorna**,
  räknat från en referensvecka som skickas in (standard: aktuell vecka).
- Mått: `summa free över de 4 veckorna` (0–400). Lika värde sorteras på namn.
- I UI:t är referensveckan samma som matrisens startvecka. Startveckan är aktuell
  vecka, men om all data ligger i framtiden hoppar den till första veckan med
  allokeringar (`defaultStartWeek`). Med seed-datan blir det `2027-01`.

## Seed-data

`db/seed.sql`: 10 konsulter, 5 uppdrag (3 confirmed, 2 planned), veckorna
`2027-01` till `2027-12`, 140 allokeringsrader.

Uppdrag: Kundportal 2.0 (confirmed), Dataplattform (confirmed), Molnmigrering
(planned), Mobilapp-pilot (planned), Integrationsnav (confirmed).

Förväntad status per cell. Använd som facit i tester av beräkningsmodulen.
`.` = FREE, `F` = FULL, `R` = RISK, `O` = OVERBOOKED.

```
konsult (kap.)        01 02 03 04 05 06 07 08 09 10 11 12
Anna Lindqvist (100)   .  .  O  O  .  .  .  .  .  .  .  .
Erik Johansson (100)   F  F  F  F  F  F  F  F  .  .  .  .
Sara Nilsson   (100)   R  R  R  R  R  R  R  R  .  .  .  .
Johan Berg     (100)   .  .  .  .  .  .  .  .  .  .  .  .
Maria Svensson  (80)   F  F  F  F  R  R  O  F  F  F  F  F
Ahmed Karimi   (100)   F  F  F  F  F  F  F  F  R  R  F  F
Lina Ek         (60)   F  F  F  F  F  F  F  F  F  R  R  F
Oskar Holm     (100)   F  F  F  F  R  R  R  R  O  O  .  .
Fatima Ali     (100)   .  .  .  .  .  .  .  .  .  .  .  .
Nils Ström     (100)   .  .  .  .  F  F  R  R  F  F  F  F
```

Medvetna konflikter:

- **Anna v3–4, OVERBOOKED:** 80 % Kundportal + 40 % Integrationsnav = 120 % bekräftat.
- **Maria v7, OVERBOOKED på deltid:** 60 % + 40 % = 100 % bekräftat mot kapacitet 80 %.
- **Oskar v9–10, OVERBOOKED:** 60 % Kundportal + 60 % Integrationsnav, plus 50 % planerat.
- **Sara v1–8, RISK:** 60 % bekräftat + 60 % planerad Molnmigrering.
- **Lina v1–9, FULL enbart på planerat:** 60 % planerad pilot mot kapacitet 60 %.
- **Bänkvy för 2027-01..04:** Fatima Ali och Nils Ström 400 (helt lediga),
  sedan Johan Berg 200 och Anna Lindqvist 40. Nils är belagd från v5,
  så bänken ser annorlunda ut om referensveckan flyttas.

## API

| Metod | Sökväg | Beskrivning |
|---|---|---|
| GET | `/api/data` | Alla konsulter, uppdrag och allokeringar. Klienten räknar matrisen själv. |
| PUT | `/api/allocations` | Body `{consultant_id, assignment_id, week, allocation_pct}`. Skapar eller uppdaterar; `0` tar bort. Svarar med all data. 400 vid ogiltig indata. |
| POST | `/api/reset` | Återställer databasen till seed-datan. |

Databasen skapas och seedas automatiskt i `data/app.db` första gången servern startar.
Ta bort filen (eller klicka "Återställ demodata") för att börja om.

## Kommandon

- `npm install --omit=dev` räcker för att köra appen.
- `npm start` kör appen (API + byggd klient) på http://localhost:3001. Kräver ingen Vite.
- `npm run dev` startar API och Vite med hot reload på http://localhost:5173.
  Kräver Vite, fungerar inte på användarens Windows-dator (se ovan).
- `npm run build` bygger klienten till `dist/`.
- `npm test` kör alla tester (Vitest). `tests/seed.test.ts` laddar seed-datan i SQLite
  och jämför mot statusmatrisen och bänkvyn nedan. Ändras seed eller regler måste facit uppdateras.
- `npm run typecheck` kör `tsc --noEmit`.

## Arbetssätt

- Bygg i steg och stanna för granskning efter varje steg:
  1. CLAUDE.md, datamodell, seed-data (klart)
  2. Beräkningsmodul med enhetstester (klart)
  3. Beläggningsmatris med filter på roll/skill, sidopanel för att justera
     allokeringar, bänkvy (klart)
- Ändras en domänregel: uppdatera denna fil, testerna och koden i samma ändring.
- Skriv UI-texter på svenska.

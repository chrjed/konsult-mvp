# Konsult-MVP: kapacitet, allokering, konflikter

Minimal app för att se och justera hur konsulter är belagda vecka för vecka,
och för att hitta överbeläggningar och ledig kapacitet.

## Avgränsningar (gör INTE detta)

- Inga användarkonton, ingen inloggning, inga behörigheter.
- Ingen frånvaro (semester, sjukdom, föräldraledighet).
- Ingen fakturering, inga timpriser, ingen tidrapportering.
- Inga fler entiteter än de tre nedan. Roll och skills är fält på konsulten,
  inte egna tabeller. Projektets beroenden (`depends_on`) är ett fält på projektet;
  tabellen `project_dependency` är bara lagringen av det fältet.
- Ingen kalender på dagnivå. Minsta tidsenhet är en ISO-vecka.

Fråga innan du lägger till något utanför detta.

## Stack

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
    week.ts           även datum: isValidDate, weekOfIsoDate, weekBounds, weeksBetween
    projects.ts       projekt: validateProject, projectPhase, isWeekInProject,
                      allocationsOutside, projectStats, projectAllocationView
    gantt.ts          tidslinje: ganttAxis (månader), ganttBar (stapel i %), ganttDayPct, ganttEdgePct
    dependencies.ts   projektberoenden: dependencyError (själv, okända, cirklar), cycleVia,
                      dependencyLinks, dependencyConflicts, linkedProjectIds
    filter.ts         filter på roll/skill, listor för UI, standardvecka
    consultants.ts    konsulter: validateConsultant, normalizeConsultant, parseSkills,
                      consultantStats, weeksOverCapacity
  server/
    db.ts             öppna/seeda/uppgradera databasen, läsa allt, allokeringar, projekt- och konsult-CRUD
    app.ts            Fastify-rutter (se API nedan)
    static.ts         serverar dist/ (den byggda klienten)
    index.ts          startar servern på port 3001, med klienten om dist/ finns
  client/             React + Vite (port 5173, proxar /api/ till 3001)
    App.tsx           flikar (Beläggning, Bänk, Projekt, Konsulter), filter, veckonavigering, state
    Matrix.tsx        beläggningsmatris konsult x vecka
    SidePanel.tsx     en konsults vecka: allokeringar per projekt, lägg till via projektlista
    Bench.tsx         bänkvy
    Projects.tsx      projektlista
    Gantt.tsx         projekt på tidslinje (växlas med Lista; valet sparas i localStorage)
    ProjectDetail.tsx allokering utifrån projekt: konsult x vecka för ett projekt
    ProjectForm.tsx   skapa, redigera och ta bort projekt, sektionen Beroenden
    Consultants.tsx   konsultlista med tillgänglig tid
    ConsultantForm.tsx skapa, redigera och ta bort konsult (även via namnet i matrisen)
tests/
  seed.test.ts        facit: seed-datan ska ge matrisen och bänkvyn i denna fil
  fixtures/           databas i schemaversion 0, för test av uppgraderingen
scripts/
  gen_seed.py         genererar db/seed.sql
```

Principer:

- **All affärslogik ligger i `src/domain/`** och är rena funktioner: indata är
  arrayer av `Consultant`, `Project`, `Allocation`, utdata är vanliga objekt.
  Ingen databas, ingen klocka, ingen I/O. "Nuvarande vecka" skickas in som argument.
- Servern läser och skriver rader, inget mer. Status beräknas aldrig i SQL.
- Klienten anropar domänmodulen för att räkna fram matrisen, så att samma regler
  gäller i UI och tester.

## Datamodell

Se `db/schema.sql` och `src/domain/types.ts`.

| Entitet | Fält | Regler |
|---|---|---|
| Consultant | id, name, role, skills, capacity_pct | `name` och `role` obligatoriska, 1–100 tecken. `skills` är en JSON-array av strängar (valfri, trimmas, dubbletter tas bort skiftlägesokänsligt, högst 30 st à 50 tecken). `capacity_pct` heltal 0–100 (t.ex. 80 för deltid), visas i UI som *Tillgänglig tid*. |
| Project | id, name, status, start_date, end_date, description, depends_on | `name` obligatoriskt, 1–100 tecken. `status` är `planned` (preliminärt) eller `confirmed` (bekräftat). Datum `YYYY-MM-DD`, båda obligatoriska, `end_date >= start_date`. `description` valfri, högst 2000 tecken. `depends_on` är id:n på projekt som måste vara klara först (lagras i `project_dependency`), se Beroenden. |
| Allocation | id, consultant_id, project_id, week, allocation_pct | `week` = `YYYY-WW`, måste ligga inom projektets period. `allocation_pct` 1–100. Unik per (konsult, projekt, vecka). |

Begrepp: ett **projekt** är själva arbetet. En **allokering** är en konsults koppling
till ett projekt en viss vecka, alltså hur stor del av veckan som går till projektet.
I koden hette projekt tidigare `Assignment` (uppdrag); schemaversion 1 bytte namn.

### Schemaversion och uppgradering

- `PRAGMA user_version` håller schemaversionen. Nuvarande: 2 (`SCHEMA_VERSION` i `db.ts`).
- En befintlig databas uppgraderas automatiskt i `openDb` (`migrate`), ett steg i taget.
  - Version 0 → 1: `assignment` blir `project`. Start- och slutdatum sätts till måndagen i
    första och söndagen i sista veckan med allokeringar (innevarande vecka om projektet saknar
    allokeringar). Steget skapar tabellerna enligt aktuell `schema.sql`.
  - Version 1 → 2: tabellen `project_dependency` läggs till. Befintliga projekt får inga beroenden.
- Ändras schemat igen: höj versionen, lägg till ett steg i `migrate` och ett test med en
  fixture i `tests/fixtures/`.

## Domänregler

### Veckor

- `week` är en **ISO 8601-vecka** i formatet `YYYY-WW`, nollutfylld (`2027-03`).
- `YYYY` är ISO-veckoåret, inte kalenderåret. 30 dec 2024 ligger i `2025-01`.
- Vissa år har vecka 53 (t.ex. 2026). Veckoaritmetik ska gå via `week.ts`,
  aldrig via strängjämförelse plus/minus.
- Strängar i formatet sorteras rätt lexikografiskt, så `ORDER BY week` fungerar.

### Allokering

- En allokering betyder "konsulten lägger X % av en heltidsvecka på projektet den veckan".
- 0 % sparas inte. Sätts en allokering till 0 tas raden bort.
- Samma konsult kan ha flera projekt samma vecka (en rad per projekt).
- En allokering ärver status från sitt projekt. Byter projektet status från
  `planned` till `confirmed` flyttas alla dess allokeringar från planned till committed.
- En allokering måste ligga inom projektets period: minst en dag i veckan ska ligga
  mellan `start_date` och `end_date` (`isWeekInProject`). Kontrolleras i servern.
  Att ta bort en allokering (0 %) är alltid tillåtet.
- Ett projekts period får inte ändras så att befintliga allokeringar hamnar utanför.
  Servern svarar då 400 och anger veckorna.
- Tas ett projekt bort försvinner dess allokeringar (`ON DELETE CASCADE`). UI:t frågar först.

### Projekt

- **Bekräftelse** (`status`): `confirmed` visas som *Bekräftat*, `planned` som *Preliminärt*.
  Det är bara bekräftelsen som påverkar cellstatus (committed eller planned).
- **Fas** räknas från dagens datum (`projectPhase`, "idag" skickas in):
  *Planerat* om idag < start, *Avslutat* om idag > slut, annars *Pågående*.
  Gränserna räknas som pågående. Fasen påverkar inte beläggningen.
- Ordet "planerat" betyder alltså två saker i koden: `planned` = preliminärt (bekräftelse)
  och fasen `UPCOMING` = Planerat i UI. Använd orden *Preliminärt* respektive *Planerat* i UI-text.
- Antal allokerade konsulter = antal olika konsulter med minst en allokering på projektet.

### Gantt-vy

- Projektfliken växlar mellan *Lista* och *Gantt*. Klick på stapel eller namn öppnar
  samma redigeringspanel (`ProjectForm`) som *Redigera* i listan.
- Tidsaxeln är 12 månader: antingen från innevarande månad (*12 månader framåt*) eller
  jan–dec (*Kalenderår*). Månadernas bredd följer antal dagar. Innevarande månad och
  dagens datum markeras.
- Staplar räknas i hela dagar, start- och slutdag inräknade. Staplar som fortsätter
  utanför axeln klipps och märks med ‹ eller ›. Projekt helt utanför axeln visas som text.
- Bekräftat = fylld stapel, preliminärt = randig. Avslutade projekt är nedtonade.
- Slutdatum är obligatoriskt i datamodellen, men `ganttBar` hanterar saknat slutdatum
  genom att låta stapeln löpa till axelns slut (`openEnded`).
- Ingen dagsnivå.
- Beroenden ritas som pilar i ett SVG-lager, från beroendets slut till det beroende
  projektets start. Krock = röd streckad pil, röd ram och ⚠ på stapeln och en rad under namnet.
  Pilar där båda ändarna ligger utanför axeln på samma sida ritas inte.
- Hover på en rad framhäver projektet och dess direkta kopplingar och tonar ned resten.
- Kryssrutan *Visa beroenden* döljer pilarna (sparas i localStorage). Varningarna syns ändå.

### Beroenden (Finish-to-Start)

- `depends_on` på ett projekt = projekt som måste vara klara innan det startar.
- Saknas fältet i data eller i ett API-anrop räknas det som inga beroenden. Vid PUT
  behålls de befintliga beroendena om fältet saknas; en tom lista tar bort alla.
- Ett projekt kan inte bero på sig självt. Cirkulära beroenden (A → B → A, även genom
  flera led) avvisas med 400 och kedjan i meddelandet. UI:t visar sådana projekt som
  ej valbara.
- **Krock** (`startsBeforeDone`): det beroende projektet startar samma dag som beroendets
  slutdatum eller tidigare (`start_date <= end_date`). Krock är bara en varning och
  stoppar inte sparandet.
- Beroenden påverkar inte beläggningen. Tas ett projekt bort försvinner dess kopplingar.

### Konsulter

- Konsulter skapas, ändras och tas bort i fliken *Konsulter*, eller via namnet i beläggningsmatrisen.
- *Tillgänglig tid* = `capacity_pct`, andel av en heltidsvecka som kan beläggas. Den gäller alla veckor
  (ingen kapacitet per vecka, ingen frånvaro).
- Sänks kapaciteten ligger allokeringarna kvar. Formuläret varnar för veckor som blir överbelagda
  (`weeksOverCapacity`), men sparandet stoppas inte; matrisen visar konflikten.
- Tas en konsult bort försvinner dess allokeringar (`ON DELETE CASCADE`). UI:t frågar först och anger antalet.

### Beräkning per cell (konsult x vecka)

```
capacity  = consultant.capacity_pct
committed = summa allocation_pct för projekt med status confirmed
planned   = summa allocation_pct för projekt med status planned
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

`db/seed.sql` (genereras av `scripts/gen_seed.py`): 10 konsulter, 6 projekt
(4 confirmed, 2 planned), veckorna `2027-01` till `2027-12`, 140 allokeringsrader.
Alla allokeringar ligger inom sina projekts perioder (kontrolleras i `tests/seed.test.ts`).

| Projekt | Bekräftelse | Period |
|---|---|---|
| Kundportal 2.0 | confirmed | 2026-11-02 – 2027-06-30 |
| Dataplattform | confirmed | 2026-09-01 – 2027-04-30 |
| Molnmigrering | planned | 2027-01-04 – 2027-03-31 |
| Mobilapp-pilot | planned | 2027-01-04 – 2027-04-30 |
| Integrationsnav | confirmed | 2027-01-04 – 2027-06-30 |
| Intranät | confirmed | 2026-03-02 – 2026-10-30 (avslutat, inga allokeringar) |

Beroenden: Kundportal 2.0 beror på Intranät (håller). Molnmigrering beror på
Dataplattform och startar före dess slut (krock, syns som varning i Gantt).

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
| GET | `/api/data` | Alla konsulter, projekt och allokeringar. Klienten räknar matrisen själv. |
| PUT | `/api/allocations` | Body `{consultant_id, project_id, week, allocation_pct}`. Skapar eller uppdaterar; `0` tar bort. Svarar med all data. 400 vid ogiltig indata eller vecka utanför projektet. |
| POST | `/api/projects` | Body `{name, status, start_date, end_date, description, depends_on?}`. Svarar med all data och `id`. 400 med `fields` (fältfel) vid ogiltig indata, eget projekt, okänt projekt eller cirkulärt beroende. |
| PUT | `/api/projects/:id` | Samma body. Utan `depends_on` behålls beroendena. 400 om befintliga allokeringar hamnar utanför den nya perioden. 404 om projektet saknas. |
| DELETE | `/api/projects/:id` | Tar bort projektet, dess allokeringar och kopplingar. 404 om det saknas. |
| POST | `/api/consultants` | Body `{name, role, skills?, capacity_pct}`. Svarar med all data och `id`. 400 med `fields` vid ogiltig indata. |
| PUT | `/api/consultants/:id` | Samma body. Allokeringarna behålls. 404 om konsulten saknas. |
| DELETE | `/api/consultants/:id` | Tar bort konsulten och dess allokeringar. 404 om den saknas. |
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
  4. Projekt som egen entitet med datum, projektflik och allokering per projekt (klart)
  5. Gantt-vy i projektfliken (klart)
  6. Projektberoenden (Finish-to-Start) i redigeringspanelen och Gantt-vyn (klart)
  7. Lägga till, ändra och ta bort konsulter med tillgänglig tid
- Ändras en domänregel: uppdatera denna fil, testerna och koden i samma ändring.
- Skriv UI-texter på svenska.

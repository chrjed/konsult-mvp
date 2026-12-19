# Konsultbeläggning (MVP)

Enkel app för att se och justera konsulters beläggning vecka för vecka:
beläggningsmatris med konfliktstatus, sidopanel för att ändra allokeringar, en bänkvy
och projekt med egen flik (lista eller Gantt) där man ser allokeringen per projekt.

![Matris och sidopanel](docs/screenshots/matris-och-sidopanel.png)

![Allokering utifrån projekt](docs/screenshots/projektvy.png)

![Projekt på tidslinje](docs/screenshots/gantt.png)

## Kör appen

Kräver Node.js 22.18 eller nyare.

```
npm install --omit=dev
npm start
```

Öppna http://localhost:3001. Databasen skapas med demodata i `data/app.db` första gången.
En databas från en äldre version uppgraderas automatiskt när servern startar.

I Windows PowerShell: skriv `npm.cmd` i stället för `npm` om skript är spärrade.

## Utveckling

```
npm install
npm test           # enhetstester
npm run dev        # hot reload på http://localhost:5173
npm run build      # bygger klienten till dist/ (checkas in)
```

Arkitektur, domänregler och avgränsningar finns i [CLAUDE.md](CLAUDE.md).

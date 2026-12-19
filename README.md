# Konsultbeläggning (MVP)

Enkel app för att se och justera konsulters beläggning vecka för vecka:
beläggningsmatris med konfliktstatus, sidopanel för att ändra allokeringar och en bänkvy.

![Matris och sidopanel](docs/screenshots/matris-och-sidopanel.png)

## Kör appen

Kräver Node.js 22.18 eller nyare.

```
npm install --omit=dev
npm start
```

Öppna http://localhost:3001. Databasen skapas med demodata i `data/app.db` första gången.

I Windows PowerShell: skriv `npm.cmd` i stället för `npm` om skript är spärrade.

## Utveckling

```
npm install
npm test           # enhetstester
npm run dev        # hot reload på http://localhost:5173
npm run build      # bygger klienten till dist/ (checkas in)
```

Arkitektur, domänregler och avgränsningar finns i [CLAUDE.md](CLAUDE.md).

# V-Guide Fullstack (real)

Node.js / Express Backend + statisches Frontend für deinen CN-Fans Sammelbestell-Service.

## Setup

```bash
npm install
cp .env.example .env
# .env bearbeiten und OPENAI_API_KEY + JWT_SECRET setzen
npm run start
```

Dann im Browser: http://localhost:3000

## Wichtige Hinweise

- GitHub ist nur für den Code, nicht die Datenbank.
- SQLite-DB liegt als vguide.db im Projektordner.
- Echte API-Keys NUR in .env, niemals in Git pushen.

# Vòng quay tên

```
src/app/core        models, RoomApi (HTTP + live stream)
src/app/features    home, room
src/app/shared      wheel, winner-dialog
server              Node server (no dependencies): rooms, spins, static files
```

Dev: `npm run dev:server` and `npm run dev` (two terminals), then open http://localhost:4200.
Production: `npm run build && npm start` (port 3000), or `docker build .`.
Test: `npm run build && npm test`.

Rooms live in memory and are lost on restart.

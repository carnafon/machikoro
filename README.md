# Tabletop Ander Games

Plataforma web multijugador en **3D ultrarealista (Three.js PBR)** para jugar a juegos de mesa en navegador con **ratón y pantalla táctil**, con salas públicas, salas privadas con enlace compartible (`?room=...`), bots IA y despliegue gratuito en **Render.com**.

---

## Juegos Incluidos

### 1. 🏙️ Machi Koro 2 (3D · 2–4 jugadores)
- Reglas oficiales completas: 3 mazos dinámicos (`1–6`, `7–12` y 20 Monumentos con costes progresivos), 3 rondas iniciales de construcción con 5 monedas, elección libre de 1 o 2 dados 3D físicos, orden de activación Rojo → Azul → Verde → Morado, intercambio con Centro de Negocios, relanzamiento con Torre de Radio y victoria con 3 Monumentos o la Plataforma Espacial.

### 2. 🃏 Trío (3D · 3–6 jugadores)
- Reglas oficiales de *Trío* (*Nana*, Kaya Miyano): baraja de 36 cartas (`1` al `12`, 3 copias de cada número), manos secretas ordenadas estrictamente de menor a mayor, cartas del centro en 3D interactivas con volteo a 180° al tocar/hacer clic, petición de **Menor ↓** o **Mayor ↑** a cualquier jugador (incluida tu propia mano), pausa de memorización al fallar y bots IA con memoria.
- **Modo Simple:** gana quien forme **3 Tríos** o el **Trío de 7 Dorado**.
- **Modo Picante 🌶️:** gana quien forme **2 Tríos conectados** (`a + b = 7` o `|a - b| = 7`, indicados en cada carta) o el **Trío de 7 Dorado**.

---

## Arquitectura Multi-Juego Extensible

```text
CloudGame/
├── shared/
│   ├── gamesRegistry.js     # Registro de juegos de Tabletop Ander Games
│   ├── cards.js             # Catálogo oficial de Machi Koro 2
│   ├── boardLayout.js       # Coordenadas 3D de Machi Koro 2
│   └── trioCards.js         # Baraja de 36 cartas y reglas Simple/Picante de Trío
├── server/
│   ├── index.js             # Servidor Express + WebSocket multi-juego
│   ├── RoomManager.js       # Salas multi-juego, gracia móvil de 5 min y reconexión
│   ├── MachiKoroGame.js     # Motor autoritativo de Machi Koro 2
│   └── TrioGame.js          # Motor autoritativo de Trío con privacidad de manos
├── client/
│   ├── index.html           # Home "Tabletop Ander Games" + Lobbies + HUDs
│   ├── public/manifest.json # Manifiesto PWA móvil
│   └── src/
│       ├── main.js          # Navegación Home ↔ Juegos, HUD Machi Koro 2 y HUD Trío
│       ├── styles/main.css
│       ├── network/GameClient.js
│       ├── controls/CameraController.js
│       └── graphics/
│           ├── ProceduralTextures.js
│           ├── MiniatureFactory.js
│           ├── TabletopScene.js   # Escena 3D de Machi Koro 2
│           └── TrioScene.js       # Escena 3D de Trío (terciopelo y cartas volteables)
├── render.yaml
└── package.json
```

Para añadir un tercer juego en el futuro basta con registrarlo en `shared/gamesRegistry.js`, añadir su motor en `server/` y su escena/HUD en `client/src/`.

---

## Ejecución Local y Despliegue en Render.com

```bash
npm install
npm run build
npm start
```

- **Local:** `http://127.0.0.1:3000` (salud en `/api/health`).
- **Render.com:** Conectado a GitHub mediante [`render.yaml`](render.yaml) (despliegue automático en cada `git push` a `main`).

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

### 3. 🗻 Fuji Flush (3D · 3–8 jugadores)
- Reglas oficiales de *Fuji Flush* (Friedemann Friese): baraja exacta de **90 cartas** del `2` al `20`, reparto de 6 cartas (3–6 jugadores) o 5 cartas (7–8 jugadores), **alianzas automáticas** sumando cartas iguales sobre la mesa (con rayos dorados 3D uniendo a los aliados!), barrido automático de grupos menores con robo de carta, supervivencia al volver tu turno y **victoria individual o compartida en alianza** al pasar tu última carta.

### 4. 🍺 Little Tavern (3D · 3–5 jugadores)
- Reglas oficiales de *Little Tavern* (Repos Production): 7 clanes fantásticos + **Billy Billy** (Elfos, Enanos, Goblins tacaños `-2🪙`, Billy Billy, Nobles exclusivos, Románticos en pareja, Brujas globales y Aventureros), mesas de roble 3D con 4 sillas interactivas, paso de turno al receptor del cliente, **5 Pergaminos de Evento** (`-1🪙`) y carrera de rondas hasta **25 monedas**.

### 5. 👑 Power Hungry Pets (3D · 2–6 jugadores)
- Reglas oficiales de *Power Hungry Pets* (Exploding Kittens): baraja exacta de **21 cartas** del `0` al `10`, 1 carta misteriosa apartada boca abajo (+ 2 cartas boca arriba en partidas de 2 jugadores), robo automático al iniciar tu turno, **regla obligatoria del Hámster (`7`)** si llevas `8` o `10`, escudo 3D traslúcido de **Tortuga (`4`)**, espionaje privado de **Ratón (`2`)**, trampa letal de **¡No es Mascota! (`9`)** que elimina al atacante, victoria del **Robot Aspirador (`0`)** sobre el **Rey Gato (`10`)** en desempate final, contador en vivo de las 21 cartas y Fichas de Corona (`3` fichas en 2–3p / `2` en 4–6p).

---

## Arquitectura Multi-Juego Extensible

```text
CloudGame/
├── shared/
│   ├── gamesRegistry.js     # Registro de juegos de Tabletop Ander Games
│   ├── cards.js             # Catálogo oficial de Machi Koro 2
│   ├── boardLayout.js       # Coordenadas 3D de Machi Koro 2
│   ├── trioCards.js         # Baraja de 36 cartas y reglas Simple/Picante de Trío
│   ├── fujiCards.js         # Baraja oficial de 90 cartas (2–20) de Fuji Flush
│   ├── tavernCards.js       # Clanes, propinas y eventos de Little Tavern
│   └── petsCards.js         # Baraja oficial de 21 cartas (0–10) de Power Hungry Pets
├── server/
│   ├── index.js                # Servidor Express + WebSocket multi-juego
│   ├── RoomManager.js          # Salas multi-juego, gracia móvil de 5 min y reconexión
│   ├── MachiKoroGame.js        # Motor autoritativo de Machi Koro 2
│   ├── TrioGame.js             # Motor autoritativo de Trío con privacidad de manos
│   ├── FujiFlushGame.js        # Motor autoritativo de Fuji Flush + IA táctica
│   ├── LittleTavernGame.js     # Motor autoritativo de Little Tavern + IA pícara
│   └── PowerHungryPetsGame.js  # Motor autoritativo de Power Hungry Pets + IA deductiva
├── client/
│   ├── index.html           # Home "Tabletop Ander Games" + Lobbies + HUDs
│   ├── public/manifest.json # Manifiesto PWA móvil
│   └── src/
│       ├── main.js          # Navegación Home ↔ Juegos, HUDs de los 5 juegos
│       ├── styles/main.css
│       ├── network/GameClient.js
│       ├── controls/CameraController.js
│       └── graphics/
│           ├── ProceduralTextures.js
│           ├── MiniatureFactory.js
│           ├── TabletopScene.js   # Escena 3D de Machi Koro 2
│           ├── TrioScene.js       # Escena 3D de Trío
│           ├── FujiScene.js       # Escena 3D de Fuji Flush
│           ├── TavernScene.js     # Escena 3D de Little Tavern (mesas de roble y taberna)
│           └── PetsScene.js       # Escena 3D de Power Hungry Pets (trono real, coronas y escudos)
├── render.yaml
└── package.json
```

Para añadir un nuevo juego en el futuro basta con registrarlo en `shared/gamesRegistry.js`, añadir su motor en `server/` y su escena/HUD en `client/src/`.

---

## Ejecución Local y Despliegue en Render.com

```bash
npm install
npm run build
npm start
```

- **Local:** `http://127.0.0.1:3000` (salud en `/api/health`).
- **Render.com:** Conectado a GitHub mediante [`render.yaml`](render.yaml) (despliegue automático en cada `git push` a `main`).

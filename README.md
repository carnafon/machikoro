# Machi Koro 2 — Tablero 3D Multijugador

Adaptación digital en **3D ultrarealista de tablero** de **Machi Koro 2** para navegador, con multijugador en tiempo real (WebSockets), bots IA inteligentes, controles nativos para **ratón y pantalla táctil** (con manifiesto PWA preparado para empaquetar en móvil) y despliegue gratuito en **Render.com**.

---

## Reglas Oficiales de Machi Koro 2 Implementadas

- **3 Mazos Oficiales en el Mercado:**
  - **Mazo 1–6** (Establecimientos bajos, hasta 5 pilas únicas visibles).
  - **Mazo 7–12** (Establecimientos altos, hasta 5 pilas únicas visibles).
  - **Mazo de Monumentos** (20 Monumentos únicos con costes progresivos según sea tu **1º, 2º o 3º monumento**, ej. `10 / 14 / 22`, y la icónica **Plataforma Espacial `45 / 38 / 22`** de victoria inmediata).
- **3 Rondas Iniciales de Construcción:** Todos los jugadores comienzan con **5 monedas** y construyen su ciudad inicial a medida durante 3 rondas antes de lanzar los dados.
- **Tirar 1 o 2 Dados desde el Turno 1:** Cualquier jugador elige libremente en cada turno si tira 1 o 2 dados 3D físicos en la arena central de fieltro.
- **Orden Oficial de Activación:**
  1. **Rojos ☕** (Restaurantes, sentido antihorario robando al jugador activo).
  2. **Azules 🌾⚙️** (Industria primaria, todos los jugadores cobran de la banca).
  3. **Verdes 🍞🏭** (Comercios y fábricas multiplicadoras, solo jugador activo).
  4. **Morados 🏢** (Estadio, Distrito Comercial, y Centro de Negocios con selector visual de intercambio).
- **Ayuda Municipal de 0 Monedas:** Si llegas a la fase de compra sin dinero, la banca te entrega automáticamente `+1🪙` (o `+3🪙` si está construido el *Ayuntamiento*).
- **Efectos Globales, Propios e Instantáneos de los 20 Monumentos:** *Parque de Atracciones* (turno extra en dobles), *Torre de Radio* (relanzar dados), *Aeropuerto* (+5🪙 al pasar), *Centro Comercial*, *Mercado Agrícola*, *Forja*, *Casa de Beneficencia*, *Observatorio*, *Parque Central* (reparto equitativo de monedas), *Estación de TV*, *Museo*, *Editorial*, *Templo*, *Plataforma Espacial* (victoria instantánea), etc.
- **Victoria:** Gana el primer jugador que construya **3 Monumentos** o la **Plataforma Espacial**.

---

## Experiencia Visual 3D y Controles

- **Mesa de Juego 3D PBR (Three.js):** Mesa de nogal lacado con aro de latón, arena de fieltro esmeralda para los dados 3D animados, 4 tableros de ciudad costera japonesa donde cada edificio y monumento aparece en miniatura 3D con animación elástica, pilas de monedas de oro 3D y monedas voladoras en cada cobro o robo.
- **Ratón + Táctil:**
  - **Ratón:** Arrastrar izquierdo mueve la cámara, clic derecho o `Shift` + arrastrar orbita, rueda para zoom, 1 clic para tirar dados y comprar cartas.
  - **Táctil:** 1 dedo desplaza la mesa, 2 dedos pellizco para zoom y giro para rotar, botones grandes en pantalla para tirar dados, cambiar de vista (*Tablero / Mi Ciudad / Dados*) y comprar en 1 toque.

---

## Arquitectura del Proyecto

```text
CloudGame/
├── shared/
│   ├── cards.js             # Catálogo completo de Machi Koro 2 (1–6, 7–12 y 20 Monumentos)
│   └── boardLayout.js       # Coordenadas de los 4 asientos y miniaturas 3D sobre la mesa
├── server/
│   ├── index.js             # Servidor Express + WebSocket (/ws y /api/health)
│   ├── RoomManager.js       # Salas públicas, salas privadas (MK2-XXXX) y modo Solo vs IA
│   └── MachiKoroGame.js     # Motor autoritativo de reglas oficiales + IA estratégica por EV
├── client/
│   ├── index.html           # Shell PWA, Lobby, Sala de Espera, HUD y Mercado 3 filas
│   ├── public/manifest.json # Manifiesto instalable para móvil
│   └── src/
│       ├── main.js          # Lógica UI, eventos 3D, intercambios y bucle 60 FPS
│       ├── styles/main.css  # Interfaz glassmorphism responsive
│       ├── network/GameClient.js
│       ├── controls/CameraController.js
│       └── graphics/
│           ├── ProceduralTextures.js
│           ├── MiniatureFactory.js
│           └── TabletopScene.js
├── render.yaml              # Blueprint gratuito para Render.com
├── vite.config.js
└── package.json
```

---

## Ejecución Local y Despliegue en Render.com

```bash
npm install
npm run build
npm start
```

- **Local:** `http://127.0.0.1:3000` (API salud en `/api/health`).
- **Render.com (Gratis):** Sube el repo a GitHub → en [render.com](https://render.com) elige **New + → Blueprint** y selecciona tu repositorio (`render.yaml` configura automáticamente Node.js, build de Vite y WebSockets en el plan Free).

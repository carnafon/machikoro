# MetroMall Tycoon 3D

Juego multijugador 3D en navegador de simulación y competencia de centros comerciales (estilo *RollerCoaster Tycoon*), diseñado desde el primer día para **ratón y pantalla táctil** (con soporte PWA listo para empaquetar como app móvil con Capacitor) y despliegue gratuito en **Render.com**.

---

## Características Principales

- **Ciudad Metropolitana 3D Ultrarealista (Three.js PBR):**
  - Suelos de mármol Carrara pulido, lucernarios y fachadas acristaladas con mapa de entorno PMREM, ciclo dinámico Día / Atardecer / Noche con iluminación urbana y rascacielos iluminados, Estación de Metro Central, tráfico animado y hasta 136 compradores 3D interpolados a 60 FPS.
- **Competencia Multijugador en Tiempo Real (WebSockets):**
  - 4 parcelas de centro comercial compitiendo por los mismos clientes de la ciudad.
  - **Salas Públicas** y **Salas Privadas con código compartible (`?room=MALL-XXXX`)**.
  - **Rivales IA inteligentes** (*Apex Galleria*, *Solstice Plaza*, *Velvet Heights*) ocupan automáticamente las plazas vacías y ceden su parcela cuando entran jugadores humanos.
- **Simulación Económica y de Clientes:**
  - Compite ajustando precios por tienda (`65%` rebajas agresivas a `150%` lujo) frente a la media de la ciudad, construye variedad comercial (Moda, Tech, Gastronomía, Joyería, Cine IMAX, Supermercado, Deporte, Belleza), cuida servicios (Aseos, Limpieza, Seguridad, Fuente & Jardín, Lounge Wi-Fi 6G, Clima Solar) y lanza campañas de Marketing para robar cuota de mercado.
  - Espía en tiempo real a los centros rivales tocando/haciendo clic sobre sus parcelas y lee pensamientos flotantes de los compradores al estilo RCT.
- **Controles Nativos Ratón + Táctil:**
  - **Ratón:** Clic para seleccionar/construir, arrastrar izquierdo para desplazar, clic derecho o `Shift` + arrastrar para orbitar, rueda para zoom, teclas `R` (girar edificio), `Q/E` (rotar cámara), `Esc` (cancelar).
  - **Táctil:** 1 dedo tocar para construir/inspeccionar, 1 dedo arrastrar para mover, 2 dedos pellizco para zoom y giro para rotar cámara, más botones rápidos ergonómicos en pantalla.

---

## Arquitectura del Proyecto

```text
CloudGame/
├── shared/
│   ├── catalog.js           # Catálogo de tiendas, estructuras, servicios y campañas
│   └── cityLayout.js        # Coordenadas de la ciudad 3D y las 4 parcelas
├── server/
│   ├── index.js             # Servidor Express + WebSocket (sirve dist/ y /ws)
│   ├── RoomManager.js       # Gestión de salas públicas y privadas con código
│   └── Simulation.js        # Motor autoritativo de economía, clientes e IA rival
├── client/
│   ├── index.html           # Shell PWA + HUD responsive
│   ├── public/manifest.json # Manifiesto instalable en móvil
│   └── src/
│       ├── main.js          # Estado UI, HUD, dock, inspector, chat y bucle 60 FPS
│       ├── styles/main.css  # Interfaz glassmorphism responsive (desktop + móvil)
│       ├── network/GameClient.js
│       ├── controls/CameraController.js
│       └── graphics/
│           ├── ProceduralTextures.js
│           ├── BuildingFactory.js
│           └── SceneManager.js
├── render.yaml              # Blueprint de despliegue gratuito en Render.com
├── vite.config.js
└── package.json
```

---

## Ejecución Local

```bash
npm install
npm run build
npm start
```

O en modo desarrollo con recarga automática:

```bash
npm run dev
```

- Servidor WebSocket / Producción: `http://127.0.0.1:3000`
- Cliente dev (Vite): `http://127.0.0.1:5173`
- Endpoint de salud: `GET /api/health`

---

## Despliegue Gratuito en la Nube (Render.com)

El proyecto incluye [`render.yaml`](render.yaml) configurado para el **plan Free de Render.com** (sin tarjeta de crédito, soporta Node.js + HTTPS + WebSockets en un solo servicio):

1. Sube este repositorio a GitHub.
2. Entra en [render.com](https://render.com) → **New +** → **Blueprint**.
3. Conecta tu repositorio de GitHub y Render detectará automáticamente `render.yaml`:
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
   - **Health Check:** `/api/health`
4. En ~2 minutos tendrás tu URL pública `https://metromall-tycoon-3d.onrender.com` lista para jugar en PC y móvil con amigos.

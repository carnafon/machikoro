/**
 * Instrucciones completas en español para los 30 juegos de Tabletop Ander Games.
 * Cada juego incluye: objective, setup, turnSteps, specialRules, victory y tip.
 */

export const GAME_RULES = {
  machikoro2: {
    objective: 'Sé el primero en levantar 3 Monumentos emblemáticos de Bilbao (o el Museo Guggenheim) usando los ingresos que generan tus locales bilbaínos con los dados.',
    setup: 'Cada jugador empieza en su barrio de la Ría con 5 monedas y 3 rondas iniciales de presupuesto para abrir sus primeros establecimientos del mercado compartido.',
    turnSteps: [
      'Lanza 1 o 2 dados según te convenga para activar los números de tus cartas de Bilbao.',
      'Se resuelven los efectos por color: primero Rojas (Hostelería y pintxos, cobran al jugador activo), luego Azules (Sector Primario, cobran todos), Verdes (Comercio e Industria, solo el jugador activo) y Moradas (Grandes Emblemas como San Mamés o Torre Iberdrola).',
      'Construye 1 establecimiento del mercado o 1 Monumento de Bilbao (o pasa para ahorrar monedas).'
    ],
    specialRules: [
      'Los Monumentos bilbaínos (como el Aeropuerto de Loiu, el Metro Fosterito, el Funicular de Artxanda o la Feria de Aste Nagusia) otorgan efectos permanentes globales o personales.',
      'Construir el Museo Guggenheim concede la victoria inmediata. Si te quedas con 0 monedas al ir a comprar, el Ayuntamiento te garantiza una ayuda municipal.'
    ],
    victory: 'Gana al instante el primer jugador que construya 3 Monumentos bilbaínos o el Museo Guggenheim.',
    tip: 'Al principio combina cartas azules y verdes de números bajos (1–6) como Baserri de Artxanda y Pastelería de Carolinas con 1 dado, y cuando tengas locales del 7–12 salta a 2 dados.'
  },

  trio: {
    objective: 'Reúne 3 Tríos de cartas del mismo número (o 2 Tríos conectados en modo Picante) o consigue el Trío ganador de 7s.',
    setup: 'Se reparten cartas a cada jugador ordenadas de menor a mayor en secreto, y el resto queda boca abajo en el centro de la mesa.',
    turnSteps: [
      'En tu turno revela cartas una a una eligiendo entre: una carta del centro de la mesa, la carta MÁS BAJA de un jugador (incluido tú) o la carta MÁS ALTA de un jugador.',
      'Si las cartas reveladas coinciden en número, puedes seguir revelando hasta reunir 3 iguales.',
      'Si revelas una carta diferente, todas se devuelven ocultas a su sitio y termina tu turno.'
    ],
    specialRules: [
      'Solo puedes pedir la carta más pequeña o la más grande de la mano de cada jugador, nunca una del medio.',
      'En modo Picante, las cartas muestran en su esquina con qué otro número conectan para ganar con solo 2 Tríos.'
    ],
    victory: 'Ganas inmediatamente al completar 3 Tríos (2 conectados en Picante) o el Trío de 7s.',
    tip: 'Memoriza las cartas que fallaron los rivales: saber dónde están las cartas de la mesa vale oro para cerrar tríos sin riesgo.'
  },

  fujiflush: {
    objective: 'Sé el primero en quedarte sin cartas en la mano logrando que tus cartas sobrevivan sin ser barridas hasta descartarse.',
    setup: 'Mazo oficial de 90 cartas (números del 2 al 20). De 3 a 6 jugadores se reparten 6 cartas iniciales; con 7 u 8 jugadores, 5 cartas.',
    turnSteps: [
      'Al empezar tu turno, si tu carta jugada sigue sobre la mesa, la descartas definitivamente sin robar... ¡y TODOS los aliados que tengan ese mismo número en la mesa también descartan la suya a la vez sin robar!',
      'Después juegas 1 carta cualquiera de tu mano boca arriba frente a ti (puede ser menor, igual o mayor que las que haya en mesa).',
      'Si tu carta (o la suma de tu alianza con otras cartas del mismo número) supera estrictamente a otras cartas/grupos en mesa, esos grupos menores son barridos al descarte y sus dueños roban 1 carta nueva en sentido horario.'
    ],
    specialRules: [
      '¡Alianzas automáticas! Solo se suman cartas con el MISMO número impreso (p. ej., dos 5 valen 10, pero un 10 suelto no se suma a ellos ni los barre por empate).',
      'Al dar la vuelta y descartarse el primer aliado, TODOS los aliados del mismo número descartan su carta sin robar, aunque todavía no fuera su turno.',
      '¡Victoria compartida o en turno ajeno! Si al descartarse un grupo uno o varios jugadores se quedan con 0 cartas en mano, ganan inmediatamente (o comparten la victoria).'
    ],
    victory: 'Gana al instante el primer jugador (o aliados simultáneos) que descarte su última carta sin ser barrida.',
    tip: 'Únete al número de alguien cuyo turno esté a punto de llegar: así te descartas de tu carta en menos de una vuelta... ¡pero cuidado con regalarle la victoria a un rival sin cartas!'
  },

  littletavern: {
    objective: 'Llena tu mesa con los clientes que dejen más propina, cuela goblins tacaños en las mesas rivales y sé el primero en alcanzar 25 monedas.',
    setup: 'Cada jugador dispone de una mesa con 4 sillas vacías y recibe sus primeros clientes/eventos.',
    turnSteps: [
      'Roba la carta superior del mazo de clientes.',
      'Decide si sentar a ese cliente en una silla libre de TU mesa o enviarlo a una silla libre de un RIVAL.',
      'Opcionalmente, gasta 1 moneda para activar un Pergamino de Evento (cambiar sillas, expulsar clientes, etc.).'
    ],
    specialRules: [
      'Cada especie tiene sinergias: Nobles dan grandes propinas, Enanos suman más si hay varios juntos, Elfos bonifican mesas variadas y los Goblins restan monedas.',
      'Cuando todas las mesas están llenas, se cobran las propinas de la ronda y se empieza una nueva.'
    ],
    victory: 'Al final de la ronda en que alguien llegue a 25 o más monedas, gana quien tenga más dinero.',
    tip: 'Guarda siempre 1 o 2 huecos libres al principio para poder colocar los Goblins en las mesas de quien vaya ganando.'
  },

  powerhungrypets: {
    objective: 'Sobrevive a la ronda con la mascota de mayor valor o elimina a todos los rivales para ganar Fichas de Corona.',
    setup: 'Baraja oficial de 21 mascotas del 0 al 10. Se aparta 1 carta boca abajo al inicio de cada ronda (+ 2 boca arriba en partidas de 2 jugadores) y cada jugador recibe 1 carta secreta.',
    turnSteps: [
      'Al empezar tu turno robas 1 carta del mazo (tendrás 2 cartas en la mano).',
      'Elige 1 de tus 2 cartas para jugarla boca arriba frente a ti y resuelve su poder oficial.',
      '0 Robot Aspirador (vence al 10 al final) · 1 Pez Bola Cristal (adivina rival ≠ 1) · 2 Ratón Trampero (espía la carta superior del mazo y escóndela donde quieras) · 3 Conejo Batalla (duelo: cae la menor) · 4 Tortuga Escudo (inmune a 1, 3, 5, 7, 8 y 9 hasta tu turno) · 5 Serpiente Maga (un rival descarta sin efecto y roba otra).'
    ],
    specialRules: [
      '6 Perro Excavador (mira la carta oculta apartada y elige si cambiarla) · 7 Hámster Malabarista (todos sin escudo devuelven su carta al mazo, se baraja y reciben nueva) · 8 Cangrejo Cambiazo (cambia mano con un rival) · 9 ¡No es Mascota! (si alguien sin escudo tiene al 10 Rey Gato, te lo tiene que cambiar por tu carta) · 10 Rey Gato (si cae boca arriba por cualquier motivo quedas eliminado).',
      'Si el mazo se vacía, todos revelan su carta: gana el valor más alto (el 0 vence al 10, pero a ninguna otra carta). En caso de empate en mano, gana quien tenga la carta boca arriba de mayor valor jugada frente a sí.'
    ],
    victory: 'Cada ronda ganada otorga 1 Ficha de Corona: gana quien consiga 3 fichas (2–3 jugadores) o 2 fichas (4–6 jugadores).',
    tip: 'Usa el Ratón Trampero (2) para enterrar cartas fuertes o dejarte un 10 justo para tu siguiente robo, y guarda el ¡No es Mascota! (9) o el Robot Aspirador (0) para emboscar al Rey Gato.'
  },

  camelup: {
    objective: 'Gana más dinero apostando por los camellos ganadores de cada etapa y de la carrera completa en el desierto.',
    setup: 'Los 5 camellos de colores y los 2 camellos locos se colocan en el circuito alrededor de la pirámide central.',
    turnSteps: [
      'En tu turno realiza exactamente 1 acción entre estas 4:',
      '1) Agitar la pirámide: sale 1 dado de color, mueve ese camello (y todos los que lleve encima) y ganas +1 moneda.',
      '2) Coger un boleto de apuesta de etapa por el camello que creas que irá primero al terminar los 5 dados.',
      '3) Colocar tu loseta de Oasis (+1 casilla) o Espejismo (-1 casilla) en el circuito, o hacer una apuesta final de Ganador/Perdedor de la carrera.'
    ],
    specialRules: [
      'Si un camello cae sobre otro, se sube encima formando una torre: cuando el de abajo se mueve, arrastra a los de arriba.',
      'Los camellos locos (blanco y negro) corren en sentido contrario y pueden transportar camellos normales hacia atrás.'
    ],
    victory: 'Cuando un camello cruza la línea de meta se pagan la última etapa y las apuestas finales. Gana quien tenga más monedas.',
    tip: 'Coger pronto un boleto de etapa da hasta 5 monedas, pero esperar a que queden 1 o 2 dados en la pirámide reduce mucho el riesgo.'
  },

  deadofwinter: {
    objective: 'Cumple el Objetivo Principal de la colonia Y tu Objetivo Secreto personal antes de que la moral llegue a 0... ¡a menos que seas el Traidor!',
    setup: 'Cada jugador controla supervivientes en la Colonia, recibe cartas de objeto y un Objetivo Secreto (Leal o Traidor).',
    turnSteps: [
      'Lanza tus dados de acción al principio de la ronda.',
      'Usa dados para Atacar zombis, Buscar objetos en localizaciones exteriores, construir Barricadas o Limpiar basura.',
      'Mueve supervivientes entre la Colonia y las localizaciones (cuidado con el dado de exposición al frío/mordisco) y aporta cartas secretas a la Crisis de la ronda.'
    ],
    specialRules: [
      'Algunas acciones disparan cartas de Encrucijada con dilemas morales para toda la colonia.',
      'Al final de cada ronda se comprueba la Crisis (si falla baja la moral), se alimenta a la colonia y llegan nuevos zombis.'
    ],
    victory: 'Si se completa el Objetivo Principal (o cae la moral en caso de Traidor), ganan todos los jugadores que además hayan cumplido su Objetivo Secreto.',
    tip: 'No descuides la comida ni la Crisis: perder 2 o 3 puntos de moral en una sola ronda puede condenar a toda la colonia.'
  },

  catan: {
    objective: 'Coloniza la isla hexagonal recolectando recursos y construyendo caminos, poblados y ciudades hasta llegar a 10 Puntos de Victoria.',
    setup: 'Cada jugador coloca 2 poblados y 2 carreteras iniciales en los cruces del tablero y cobra sus primeros recursos.',
    turnSteps: [
      'Tira los 2 dados: todos los poblados (1 recurso) y ciudades (2 recursos) adyacentes a los hexágonos con ese número producen.',
      'Si sale un 7, se mueve el Ladrón a un hexágono para bloquearlo y robar una carta a un jugador adyacente.',
      'Comercia con el banco/puertos (4:1 o mejores ratios) y construye carreteras, poblados (1 PV), ciudades (2 PV) o compra Cartas de Desarrollo.'
    ],
    specialRules: [
      'No puede haber dos poblados en vértices directamente adyacentes (regla de distancia).',
      'La Ruta Comercial más Larga (5+ carreteras) y el Mayor Ejército (3+ Caballeros) otorgan +2 PV adicionales.'
    ],
    victory: 'Gana el primer jugador que alcance 10 Puntos de Victoria en su turno.',
    tip: 'Prioriza números con alta probabilidad (6, 8, 5 y 9) y asegúrate acceso a Trigo y Piedra para poder subir a Ciudades rápido.'
  },

  iberia: {
    objective: 'Conecta ciudades de España y Portugal construyendo rutas ferroviarias y completando tus Billetes de Destino para sumar más puntos.',
    setup: 'Recibes vagones de tu color, 4 cartas de tren iniciales y eliges qué Billetes de Destino conservar.',
    turnSteps: [
      'En tu turno elige UNA de estas 3 acciones:',
      '1) Robar 2 cartas de tren (del mercado visible o del mazo; una Locomotora multicolor visible cuenta como las 2 cartas).',
      '2) Reclamar una ruta entre dos ciudades descartando tantas cartas del mismo color como casillas tenga la ruta.',
      '3) Robar nuevos Billetes de Destino y quedarte al menos con 1.'
    ],
    specialRules: [
      'Las rutas más largas dan muchísimos más puntos por vagón (una ruta de 6 vagones da 15 puntos).',
      'Al final de la partida, cada Billete de Destino completado SUMA sus puntos, pero los incompletos los RESTAN.'
    ],
    victory: 'Cuando a un jugador le quedan 2 o menos vagones se juega una última ronda y gana quien tenga mayor puntuación total.',
    tip: 'Asegura pronto los cuellos de botella (como Madrid o los enlaces hacia Lisboa/Barcelona) antes de que un rival te bloquee.'
  },

  kingoftokyo: {
    objective: 'Conquista Tokio como un monstruo gigante y sé el primero en sumar 20 Estrellas de Victoria (⭐) o el último Kaiju con vida.',
    setup: 'Cada jugador elige su monstruo con 10 puntos de Vida (❤️), 0 Estrellas y 0 Cubos de Energía (⚡).',
    turnSteps: [
      'Lanza los 6 dados de monstruo y haz hasta 2 relanzamientos guardando los dados que te interesen.',
      'Resuelve los resultados: tríos de 1/2/3 dan ⭐, ⚡ da energía, ❤️ cura (solo fuera de Tokio) y 🐾 ataca.',
      'Compra Cartas de Poder del mercado gastando Energía (⚡) o barre el mercado por 2⚡.'
    ],
    specialRules: [
      'Si estás en Tokio ganas +1⭐ al entrar y +2⭐ al empezar tu turno, y tus 🐾 golpean a TODOS los de fuera, pero NO puedes curarte con ❤️.',
      'Cuando recibes daño estando en Tokio puedes elegir ceder Tokio al atacante para poder curarte fuera.'
    ],
    victory: 'Gana el primero en llegar a 20⭐ o el último monstruo que quede en pie.',
    tip: 'Si bajas de 5 de vida dentro de Tokio, suele ser mejor ceder la ciudad cuando te ataquen para recuperarte con corazones.'
  },

  virus: {
    objective: 'Sé el primero en completar tu cuerpo con 4 órganos sanos de distinto color (Corazón, Cerebro, Hueso, Estómago o el Órgano Multicolor comodín).',
    setup: 'Baraja oficial de 68 cartas (21 Órganos, 17 Virus, 20 Medicinas y 10 Tratamientos). Cada jugador empieza con 3 cartas en la mano.',
    turnSteps: [
      'En tu turno elige UNA acción: jugar 1 carta de tu mano O descartar 1, 2 o 3 cartas de tu elección.',
      'Puedes bajar órganos a tu cuerpo (sin repetir color; el Órgano Multicolor permite hasta 5 órganos), curar/vacunar/inmunizar con Medicinas, infectar/extirpar órganos rivales con Virus o jugar un Tratamiento.',
      'Al terminar tu acción robas del mazo el mismo número de cartas jugadas o descartadas (volviendo siempre a tener 3 cartas en mano).'
    ],
    specialRules: [
      '1 Virus infecta un órgano sano (o quita una vacuna); 2 Virus lo extirpan al descarte. 1 Medicina cura un virus o vacuna un órgano sano; 2 Medicinas lo hacen INMUNE para siempre.',
      'Tratamientos: Trasplante (cambia un órgano no inmunizado entre dos jugadores cualesquiera sin duplicar color), Ladrón de Órganos (roba un órgano no inmunizado), Contagio (pasa tus virus a órganos libres rivales sin virus ni vacunas), Guante de Látex (todos los demás descartan su mano y pierden un turno robando) y Error Médico (intercambia TODO tu cuerpo, incluidos inmunizados, con otro jugador).'
    ],
    victory: 'Gana inmediatamente el primer jugador que tenga 4 órganos sanos de colores diferentes sobre la mesa.',
    tip: 'Vacuna cuanto antes tus órganos clave, usa el descarte selectivo (1–3 cartas) para no perder cartas buenas y guarda un Virus o Error Médico para frenar al rival con 3 órganos sanos.'
  },

  munchkin: {
    objective: 'Baja a la mazmorra, mata monstruos, equípate objetos absurdos, traiciona a tus rivales y sé el primero en llegar al Nivel 10.',
    setup: 'Antes de empezar podéis activar las expansiones deseadas en la sala. Todos empiezan en Nivel 1 con cartas de Puerta y Tesoro.',
    turnSteps: [
      'Equípate objetos, Razas o Clases desde tu mano para subir tu Fuerza de combate.',
      'Patea la Puerta: si sale un Monstruo debes combatirlo comparando tu Fuerza (Nivel + bonos) contra el nivel del monstruo.',
      'Si no hay monstruo, puedes Saquear la Habitación para robar otra carta.'
    ],
    specialRules: [
      'Límites oficiales de equipo: máx. 1 Cabeza, 1 Armadura, 1 Calzado, 1 Montura, 2 Manos en total (dos armas de 1 Mano o una de 2 Manos) y 1 Objeto Grande (los Enanos llevan Grandes sin límite). Puedes desequipar objetos en Tu Equipo fuera de combate.',
      'Durante el combate puedes usar pociones de un solo uso para subir tu fuerza (¡o los rivales pueden potenciar al monstruo!), pero no cambiarte el equipo.',
      'Si pierdes un combate debes Huir con el dado (5 o 6 escapas); si fallas sufres el Mal Rollo del monstruo.'
    ],
    victory: 'Gana el primero en alcanzar Nivel 10 (recuerda: el nivel 10 debe ganarse venciendo a un monstruo, no vendiendo objetos).',
    tip: 'Guarda potenciadores de un solo uso para el combate decisivo del Nivel 9 al 10.'
  },

  bang: {
    objective: 'Cumple la misión de tu Rol Secreto en el Salvaje Oeste: el Sheriff y Alguacil eliminan a Forajidos y Renegado; los Forajidos cazan al Sheriff; el Renegado quiere ser el último en pie.',
    setup: 'Al crear la sala se elige Modo Cartas (clásico) o Modo Dados. Solo el Sheriff revela su rol y empieza con +2 de vida.',
    turnSteps: [
      'En Modo Cartas: robas 2 cartas, juegas cartas de Bang! (disparo), Cerveza (curación), Equipo o Eventos y terminas tu turno.',
      'En Modo Dados: tiras los 5 dados hasta 3 veces resolviendo disparos a distancia 1 o 2, Cervezas, Dinamita, Flechas indias y Ametralladora.'
    ],
    specialRules: [
      'Cada pistolero tiene su vida y habilidad oficial adaptada al modo elegido (Cartas o Dados): por ejemplo, en Dados Willy activa Gatling con 2 dados, Calamity intercambia 🎯1 y 🎯2, Paul es inmune a Gatling, Rose dispara +1 más lejos, Bart cambia daño por Flechas, Slab dobla 1 disparo gastando 🍺 y Suzy cura +2❤️ si no saca disparos.',
      'En Modo Cartas solo puedes jugar 1 carta de ¡BANG! por turno (salvo con Volcanic o Willy) y necesitas ¡Fallaste! para esquivar.',
      'En Modo Cartas, si eliminas a un Forajido robas 3 cartas de recompensa.'
    ],
    victory: 'Gana el bando cuyo objetivo se cumpla primero (Sheriff + Alguaciles, Forajidos o Renegado en solitario).',
    tip: 'Si eres Renegado, ayuda sutilmente al Sheriff al principio para que no ganen los Forajidos demasiado pronto.'
  },

  sushigo: {
    objective: 'Consigue la mayor puntuación en 3 rondas de draft simultáneo formando los mejores menús de sushi.',
    setup: 'Se reparte una mano de cartas de sushi a cada jugador al inicio de cada una de las 3 rondas.',
    turnSteps: [
      'Todos los jugadores eligen en secreto 1 carta de su mano al mismo tiempo.',
      'Las cartas elegidas se revelan en la mesa y el resto de tu mano se pasa al jugador de al lado.',
      'Se repite hasta vaciar las manos y se puntúa la ronda.'
    ],
    specialRules: [
      'Tempura da 5 pts por pareja; Sashimi 10 pts por trío; Gyozas escalan (1/3/6/10/15); Wasabi triplica el valor del siguiente Nigiri.',
      'Makis premian a quien tenga más iconos al final de cada ronda; los Pudines se guardan hasta el final de las 3 rondas (+6 al mayor, -6 al menor).'
    ],
    victory: 'Al terminar la 3.ª ronda y sumar/restar los Pudines, gana el jugador con más puntos.',
    tip: 'Nunca ignores los Pudines: evitar la penalización de -6 puntos suele decidir partidas muy ajustadas.'
  },

  forbiddenisland: {
    objective: '¡Juego 100% COOPERATIVO! Reúne los 4 Tesoros Sagrados antes de que la isla se hunda y escapad todos juntos desde la Pista de Aterrizaje.',
    setup: 'Cada aventurero recibe un Rol con habilidad especial (Ingeniero, Piloto, Buzo, Explorador, Mensajero o Navegante) sobre 24 losetas.',
    turnSteps: [
      'Realiza hasta 3 acciones: Moverte a una loseta adyacente, Drenar una loseta inundada, Entregar una carta de tesoro a un compañero en tu misma casilla o Capturar un Tesoro.',
      'Para Capturar un Tesoro debes estar en su templo correspondiente con 4 cartas de ese mismo tesoro.',
      'Al acabar tu turno robas cartas de Tesoro (cuidado con "Las Aguas Suben") y se inundan losetas de la isla.'
    ],
    specialRules: [
      'Si una loseta ya inundada vuelve a salir en el mazo de inundación, se HUNDE para siempre.',
      'Perdéis todos si se hunden los 2 templos de un tesoro sin capturar, la Pista de Aterrizaje, si un jugador se ahoga sin escapatoria o si el nivel del agua llega a la calavera.'
    ],
    victory: 'Ganais todos juntos si conseguís los 4 Tesoros, os reunís en la Pista de Aterrizaje y usáis una carta de Helicóptero.',
    tip: 'Mantened siempre drenada la Pista de Aterrizaje y pasad cartas de tesoro pronto usando al Mensajero.'
  },

  hitster: {
    objective: 'Escucha temazos reales de 30 segundos (sin spoilers), adivina en qué año salieron y sé el primero (o el primer equipo) en colocar 10 canciones en orden cronológico.',
    setup: 'En la sala podéis elegir 17 paquetes musicales, de 2 a 10 jugadores, modo Online o Modo Local (pasando la tablet) y Equipos opcionales.',
    turnSteps: [
      'Cada jugador/equipo empieza con 1 canción inicial con año visible y 2 fichas Hitster.',
      'En tu turno pulsa Reproducir para escuchar el fragmento de la canción secreta.',
      'Elige el hueco correcto en tu línea temporal (antes, entre o después de tus años) para colocar la tarjeta.'
    ],
    specialRules: [
      'Si aciertas la posición cronológica (los empates de año también cuentan como acierto), te quedas la carta.',
      'Puedes gastar 1 ficha para cambiar de canción si no la conoces, o 3 fichas para comprar una carta directa para tu línea.'
    ],
    victory: 'Gana el primer jugador o equipo que alcance 10 canciones correctas en su línea temporal.',
    tip: 'Cuando tengas huecos muy amplios (por ejemplo 1985–2005), arriesga; cuando los años estén apretados, usa una ficha si dudas.'
  },

  awkwardguests: {
    objective: 'Descubre antes que los demás detectives quién asesinó al Sr. Walton, con qué arma y por qué motivo.',
    setup: 'El servidor genera un misterio único con pistas secretas repartidas entre los jugadores. Cada detective tiene su libreta de deducción.',
    turnSteps: [
      'En tu turno solicita pistas a un rival o investiga un tema concreto (Sospechoso, Arma, Móvil o Habitación).',
      'Analiza las respuestas en tu panel de pistas para ir tachando sospechosos con coartada, armas descartadas y motivos falsos.',
      'Cuando estés seguro de los 3 elementos, lanza tu Acusación Final.'
    ],
    specialRules: [
      'Las pistas se van acumulando automáticamente en tu cuaderno para que puedas cruzar datos sin perder detalle.',
      'Una acusación incorrecta te penaliza y permite a los demás acercarse a la solución.'
    ],
    victory: 'Gana el primer detective que acierte simultáneamente Asesino, Arma y Móvil.',
    tip: 'Alterna preguntas entre Sospechosos y Armas al principio; el Móvil suele quedar acorralado en cuanto conoces al culpable.'
  },

  splendor: {
    objective: 'Conviértete en el mercader de gemas más prestigioso del Renacimiento alcanzando 15 Puntos de Prestigio.',
    setup: 'Se despliegan 3 filas de cartas de desarrollo (Nivel I, II y III), los Nobles disponibles y las pilas de gemas.',
    turnSteps: [
      'En tu turno haz UNA de estas acciones:',
      '1) Coger 3 fichas de gemas de colores DISTINTOS, o 2 fichas del MISMO color (si quedan al menos 4 en la pila).',
      '2) Comprar 1 carta visible (o reservada) pagando su coste con tus fichas y descuentos permanentes.',
      '3) Reservar 1 carta en tu mano y ganar 1 ficha de Oro (comodín).'
    ],
    specialRules: [
      'Cada carta comprada otorga un descuento permanente de su color para futuras compras.',
      'Al acabar tu turno, si tus cartas cumplen los colores de un Noble, este te visita automáticamente (+3 PV gratis).'
    ],
    victory: 'Cuando un jugador llega a 15 PV se completa la ronda actual y gana quien tenga más puntos (desempate: menos cartas).',
    tip: 'Crea un motor barato de cartas de Nivel I que coincidan con los Nobles disponibles antes de lanzarte al Nivel III.'
  },

  codenames: {
    objective: 'Compite por equipos (Rojo vs Azul) para contactar con todos vuestros agentes secretos antes que el equipo rival, eligiendo Modo Palabras (5×5) o Modo Imágenes (5×4).',
    setup: 'Antes de empezar elegís Modo Palabras (25 palabras de un banco de 300: 9 Rojas y 8 Azules) o Modo Imágenes (20 ilustraciones surrealistas de un repertorio de 80: 8 Rojas y 7 Azules). Cada equipo tiene un Jefe de Espías (que ve la clave de colores) y Agentes de campo.',
    turnSteps: [
      'El Jefe de Espías da una pista de UNA sola palabra y un número (ej. "Océano · 2") que conecte varias palabras o imágenes de su color.',
      'Los Agentes tocan las cartas en el tablero 3D o abajo (en Imágenes puedes pulsar 🔍 para ampliar cualquier ilustración).',
      'Si aciertan su color pueden seguir intentando (hasta número + 1); si tocan un civil o agente rival, termina el turno.'
    ],
    specialRules: [
      '¡Cuidado con el ASESINO (carta negra)! Si cualquier equipo toca la carta del Asesino, PIERDE la partida al instante.',
      'En Modo Imágenes cada ilustración combina 2 o 3 conceptos visuales distintos para permitir pistas muy creativas.'
    ],
    victory: 'Gana el equipo que descubra todos sus agentes primero (o si el equipo contrario toca al Asesino).',
    tip: 'Como Jefe de Espías, comprueba siempre que tu pista no recuerde ni por asomo a la carta del Asesino.'
  },

  explodingkittens: {
    objective: 'Sobrevive a la ruleta rusa gatuna evitando robar un Exploding Kitten (o desactivándolo) hasta ser el último jugador en pie.',
    setup: 'Todos empiezan con 1 carta de Desactivación (Defuse) y cartas de acción. En el mazo se mezclan los gatitos explosivos.',
    turnSteps: [
      'Juega tantas cartas de acción como quieras (o ninguna): Saltar, Ataque, Ver el Futuro, Barajar, Favor o pareja de gatos para robar.',
      'Para terminar tu turno DEBES robar 1 carta de la parte superior del mazo (salvo que juegues Saltar o Ataque).',
      'Si robas un Exploding Kitten y tienes Defuse, lo desactivas y eliges en secreto a qué profundidad volver a esconder la bomba.'
    ],
    specialRules: [
      'Ataque termina tu turno sin robar y obliga al siguiente jugador a hacer 2 turnos seguidos.',
      'Si no tienes Defuse al robar una bomba, ¡explotas y quedas eliminado!'
    ],
    victory: 'Gana el último jugador que sobreviva sin explotar.',
    tip: 'Al principio ahorra tus cartas de Saltar, Ataque y Ver el Futuro: son vitales cuando quedan pocas cartas en el mazo.'
  },

  dixit: {
    objective: 'Usa tu creatividad para dar pistas sugerentes (ni demasiado obvias ni imposibles) y llegar primero a 30 puntos.',
    setup: 'Cada jugador recibe 6 cartas ilustradas únicas de un mazo de 48 escenas fantásticas.',
    turnSteps: [
      'El Cuentacuentos elige 1 carta de su mano en secreto y escribe una pista (una palabra, frase, película o sensación).',
      'Los demás jugadores eligen de su mano 1 carta señuelo que encaje con esa pista.',
      'Todas las cartas se barajan y se muestran boca arriba; todos (menos el Cuentacuentos) votan cuál creen que es la carta original.'
    ],
    specialRules: [
      'Si TODOS aciertan o NADIE acierta la carta del Cuentacuentos, este suma 0 pts y los demás +2 pts.',
      'En caso contrario, el Cuentacuentos y cada acertante suman +3 pts, y cada rival gana +1 pt extra por cada voto que atraiga su señuelo.'
    ],
    victory: 'Gana el primer jugador que alcance o supere los 30 puntos.',
    tip: 'Busca pistas intermedias: referencias que entienda parte de la mesa pero que permitan a los demás colar cartas parecidas.'
  },

  mus: {
    objective: 'Juego español clásico por parejas (2 vs 2) con Baraja Española a 8 reyes: gana los 4 lances y lleva a tu pareja hasta 40 piedras (amarracos).',
    setup: 'Se reparten 4 cartas a cada jugador (los 3 valen como Reyes y los 2 como Ases). Las parejas se sientan enfrentadas.',
    turnSteps: [
      'Fase de Mus: cada jugador decide si quiere "Mus" (descartar cartas) o "No hay Mus" (cortar y empezar a apostar).',
      'Se juegan los 4 lances en orden: GRANDE (cartas más altas), CHICA (más bajas), PARES (parejas/medias/duples) y JUEGO (sumar 31+, o Punto si nadie tiene juego).',
      'En cada lance puedes Pasar, Envidar (+2 o más piedras), Aceptar, Subir o lanzar un ¡ÓRDAGO! (a toda la partida).'
    ],
    specialRules: [
      'En Juego el orden de fuerza es: 31 (la mejor), 32, 40, 37, 36, 35, 34, 33.',
      'Al terminar los 4 lances se muestran las cartas y se reparten todas las piedras aceptadas y de deje.'
    ],
    victory: 'Gana la pareja que alcance antes las 40 piedras (o quien gane un Órdago aceptado).',
    tip: 'Si llevas 31 de mano (eres el primero en hablar) tienes ventaja de empate: ¡aprieta con envite fuerte en Juego!'
  },

  parchis: {
    objective: 'Recorre el tablero español de 68 casillas con tus 4 fichas, entra en tu pasillo de color y mete todas en la Meta central antes que nadie.',
    setup: 'Cada jugador empieza con sus 4 fichas en su Casa de color (Amarillo, Azul, Rojo o Verde).',
    turnSteps: [
      'Tira el dado en tu turno.',
      'Con un 5 sacas automáticamente una ficha de Casa a tu casilla de salida (si no está bloqueada).',
      'Elige qué ficha mover el número de casillas indicado.'
    ],
    specialRules: [
      'Si caes sobre una ficha rival fuera de una casilla Seguro (⭐), te la COMES (vuelve a su Casa) y avanzas +20 casillas con una ficha.',
      'Cuando metes una ficha en Meta avanzas +10 casillas con otra; sacar un 6 da tirada extra (3 seises seguidos envían tu última ficha a Casa).'
    ],
    victory: 'Gana el primer jugador que consiga introducir sus 4 fichas en la Meta central.',
    tip: 'Forma barreras con dos fichas tuyas en la misma casilla para frenar al rival que va en cabeza.'
  },

  domino: {
    objective: 'Coloca todas tus fichas doble-seis antes que tus rivales encadenando números iguales por ambos extremos hasta alcanzar 100 puntos.',
    setup: 'Se reparten 7 fichas a cada jugador del set clásico de 28 fichas; las sobrantes forman el Pozo.',
    turnSteps: [
      'En tu turno elige una ficha que coincida con el número del extremo izquierdo o derecho de la cadena.',
      'Si no tienes ninguna ficha jugable, robas del Pozo (o pasas si el pozo está vacío).'
    ],
    specialRules: [
      'Cuando un jugador se queda sin fichas gana la ronda y suma los puntos de todas las fichas que les quedaron a los rivales.',
      'Si nadie puede mover (juego cerrado/tranca), gana la ronda quien tenga MENOS puntos en su mano.'
    ],
    victory: 'Al acumular 100 o más puntos entre rondas ganas la partida.',
    tip: 'Despréndete pronto de los dobles altos (6|6, 5|5) para no quedarte atascado con muchos puntos si la mano se cierra.'
  },

  oca: {
    objective: 'Recorre el tablero en espiral desde la casilla 1 hasta el Jardín de la Oca (casilla 63 exacta) esquivando trampas y saltando de oca en oca.',
    setup: 'Todos los jugadores comienzan fuera del tablero (casilla 0) y tiran el dado por turnos.',
    turnSteps: [
      'Tira el dado en tu turno y tu ficha avanza automáticamente aplicando las reglas de la casilla en la que caigas.',
      '¡Si caes en una Oca (🦆) saltas a la siguiente Oca y vuelves a tirar!'
    ],
    specialRules: [
      'Puentes (6 ↔ 12) y Dados (26 ↔ 53) te teletransportan y repites tirada.',
      'Posada (19: -1 turno), Pozo (31: -2 turnos), Laberinto (42: vuelves a la 30), Cárcel (56: -3 turnos) y Calavera (58: vuelves a la casilla 1).',
      'Debes entrar en la 63 con tirada exacta; si te pasas, rebotas hacia atrás.'
    ],
    victory: 'Gana el primer jugador que llegue exactamente a la casilla 63 (El Jardín de la Oca).',
    tip: '¡Suerte con el dado y cuidado al acercarte a la temida casilla 58 (La Muerte)!'
  },

  continental: {
    objective: 'Supera las 7 rondas cumpliendo el contrato de tríos y escaleras de cada mano y acaba con la MENOR puntuación acumulada.',
    setup: 'Se juega con 2 barajas con comodines. Cada ronda aumenta el contrato: 1) 2 Tríos · 2) 1 Trío + 1 Escalera · 3) 2 Escaleras · 4) 3 Tríos · 5) 2 Tríos + 1 Escalera · 6) 1 Trío + 2 Escaleras · 7) 3 Escaleras.',
    turnSteps: [
      'Roba 1 carta del Mazo o coge la carta visible del Descarte.',
      'Si cumples el contrato de la ronda puedes pulsar "¡Bajarse a la mesa!" para desplegar tus combinaciones.',
      'Si ya estás bajado, puedes colocar cartas sueltas sobre cualquier combinación de la mesa. Termina descartando 1 carta.'
    ],
    specialRules: [
      'Cuando alguien se queda sin cartas termina la ronda y los demás suman el valor de las cartas que les quedan en mano (comodines y figuras penalizan mucho).',
      'Los comodines sustituyen cualquier carta dentro de un trío o escalera.'
    ],
    victory: 'Tras completar las 7 rondas, gana el jugador con MENOS puntos totales.',
    tip: 'Deshazte pronto de cartas altas (Ases, K, Q, J) que no encajen en tu contrato por si un rival cierra de golpe.'
  },

  kaboom: {
    objective: 'Eres un cazarrecompensas alienígena hace 66 millones de años: rescata las 5 especies de dinosaurios en tu plataforma de teletransporte y suma más Kréditos de Kroom antes de que caiga el asteroide ¡KABOOM!.',
    setup: 'Cada jugador empieza con 3 cartas seguras en la mano y una plataforma vacía de 5 plazas. La carta ¡KABOOM! se esconde en la mitad inferior del mazo.',
    turnSteps: [
      'En tu turno dispones de 2 acciones a elegir entre: Rescatar 1 dinosaurio (máx. 1 por turno), Jugar una carta de Acción, o Robar 1 carta del mazo (tu mano puede ampliarse temporalmente hasta 4 cartas durante tu turno).',
      'Al finalizar tu turno, si tienes más de 3 cartas en la mano debes elegir cuál descartar para quedarte con 3.',
      'Si al robar sale una Lluvia de Meteoritos, NO gasta acción: golpea al que la robó y a sus 2 vecinos lanzando el dado d12 de iconos por cada dinosaurio.'
    ],
    specialRules: [
      'Dado d12 de Meteoritos (12 caras con iconos): 6× ✨ Salvo (ileso), 4× ☄️ Impacto (1.er golpe hiere 🩹, 2.º extingue 💥) y 2× 💀 Calavera (extinción crítica directa).',
      '🛡️ Escudo Rebote (Reacción): juégalo fuera de turno SOLO ante una Lluvia de Meteoritos para salvar a TODOS tus dinosaurios y rebotar el meteorito al rival que elijas. Los Rayos Láser NO se pueden rebotar con Escudo.',
      '🔫 Rayo Láser hiere/extingue dinos rivales (sin rebote) · 🛸 Rayo Tractor roba un dino rival a tu plataforma · 🩹 Botiquín Alien cura todos tus dinos heridos.',
      'Kréditos al final de cada ronda (2 rondas): +1 por dinosaurio, +1 por especie única, +2 por pareja igual y +3 BONUS si reúnes las 5 especies distintas.'
    ],
    victory: 'Cada ronda acaba al instante si sale la carta ¡KABOOM! o si alguien reúne las 5 especies distintas. Tras 2 rondas gana quien acumule más Kréditos.',
    tip: 'Aprovecha el límite temporal de 4 cartas en tu turno para encadenar jugadas, pero conserva un Escudo Rebote entre tus 3 cartas finales si tienes varios dinosaurios.'
  },

  impostor: {
    objective: 'Deducción social: todos los Tripulantes conocen la Palabra Secreta menos el Impostor. ¡Desenmascáralo con pistas sutiles antes de que te engañe!',
    setup: 'Al empezar la ronda el servidor elige una palabra secreta en español y asigna en secreto a 1 jugador como el Impostor.',
    turnSteps: [
      'Fase de Pistas: por turnos, cada jugador escribe 1 pista breve relacionada con la palabra (sin ser demasiado obvio para no regalársela al Impostor).',
      'El Impostor lee las pistas anteriores e intenta improvisar una pista convincente para pasar desapercibido.',
      'Fase de Votación: todos votan quién creen que es el Impostor.'
    ],
    specialRules: [
      'Si el Impostor evita ser el más votado, gana la ronda automáticamente.',
      'Si el Impostor es descubierto, tiene una ÚLTIMA OPORTUNIDAD para adivinar la Palabra Secreta y robar la victoria.'
    ],
    victory: 'Se suman puntos por descubrir al Impostor o engañar a la mesa; gana quien lidere el marcador al terminar las rondas.',
    tip: 'Como Tripulante da pistas de nivel medio; si dices algo demasiado evidente el Impostor adivinará la palabra aunque lo votéis.'
  },

  sevenwonders: {
    objective: 'Dirige una civilización antigua durante 3 Eras de draft simultáneo: desarrolla recursos, ciencia, ejército y construye tu Maravilla para sumar más Puntos de Victoria.',
    setup: 'Cada jugador recibe una de las 7 Maravillas del Mundo (con recurso inicial propio) y 3 monedas.',
    turnSteps: [
      'En cada turno de la Era todos eligen simultáneamente 1 carta de su mano y deciden:',
      '🏗️ Construirla (pagando sus recursos o comprándoselos a vecinos), 🏛️ usarla para levantar la siguiente fase de su Maravilla, o 💰 venderla por +3 monedas.',
      'El resto de la mano pasa al vecino (izquierda en Eras I y III, derecha en Era II).'
    ],
    specialRules: [
      'Al final de cada Era comparas tus Escudos militares con tus 2 vecinos directos (+1/+3/+5 PV por victoria, -1 por derrota).',
      'Las cartas Verdes de Ciencia multiplican exponencialmente (n² por símbolo igual + 7 pts por cada trío distinto).'
    ],
    victory: 'Tras la Era III se suman puntos de Edificios Civiles, Maravilla, Ejército, Ciencia, Tesoro y Gremios. Gana la mayor puntuación.',
    tip: 'Invierte en recursos básicos (Madera, Piedra, Arcilla, Mineral) en la Era I para no pagar sobreprecios en las Eras II y III.'
  },

  citadels: {
    objective: 'Construye la ciudad medieval más gloriosa de 7 distritos eligiendo en secreto uno de los 8 Personajes en cada ronda.',
    setup: 'Cada jugador empieza con 2 monedas de oro y 4 cartas de distrito. Quien tiene la Corona elige personaje primero.',
    turnSteps: [
      '1) Elección Secreta de Personajes: por orden desde la Corona, cada jugador escoge 1 personaje en secreto (1–8) y pasa los restantes.',
      '2) Turnos por Rango (del #1 Asesino al #8 Condotiero): cuando llaman a tu personaje, cobra +2 monedas de oro O roba 1 carta de distrito.',
      '3) Usa el poder de tu personaje y construye hasta 1 distrito (3 si eres el Arquitecto) pagando su coste en oro.'
    ],
    specialRules: [
      'Los 8 Personajes: #1 Asesino (anula a otro rol), #2 Ladrón (roba oro), #3 Mago (cambia mano), #4 Rey (toma la Corona + oro por amarillos), #5 Obispo (inmune + azules), #6 Mercader (+1 oro + verdes), #7 Arquitecto (+2 cartas, construye 3), #8 Condotiero (destruye distritos + rojos).',
      'Bonus final: +4 pts al primero en llegar a 7 distritos (+2 los demás que completen) y +3 pts si tienes los 5 colores.'
    ],
    victory: 'Cuando alguien completa 7 distritos se termina la ronda actual y gana quien sume más puntos entre valor de distritos y bonificaciones.',
    tip: 'No seas predecible con tus personajes: si tienes mucho oro o 6 distritos, el Asesino y el Ladrón irán a por el Arquitecto o el Mercader.'
  }
};

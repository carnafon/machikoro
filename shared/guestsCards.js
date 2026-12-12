/**
 * Awkward Guests (Incómodos Invitados) — Logical Crime Generator & Clue Cards.
 * Murder of Mr. Walton in Walton Mansion: deduce Killer + Motive + Weapon!
 */

export const GUESTS_SUSPECTS = [
  { id: 'angelica', name: 'Angélica Albina', emoji: '👩🏼‍💼', color: '#f8fafc', role: 'Sobrina ambiciosa' },
  { id: 'bernardo', name: 'Bernardo Blanco', emoji: '🧔🏽‍♂️', color: '#f59e0b', role: 'Socio traicionado' },
  { id: 'gregorio', name: 'Gregorio Gaffney', emoji: '👨🏻‍🍳', color: '#22c55e', role: 'Mayordomo veterano' },
  { id: 'mortimer', name: 'Mortimer M. Morte', emoji: '🕵🏻‍♂️', color: '#a855f7', role: 'Abogado enigmático' },
  { id: 'susana', name: 'Susana Silvestre', emoji: '👩🏻‍🦰', color: '#ef4444', role: 'Actriz chantajeada' },
  { id: 'stanley', name: 'Stanley Smithe', emoji: '👨🏾‍🔬', color: '#38bdf8', role: 'Médico personal' }
];

export const GUESTS_WEAPONS = [
  { id: 'veneno', name: 'Veneno de Cianuro', emoji: '🧪' },
  { id: 'candelabro', name: 'Candelabro de Plata', emoji: '🕯️' },
  { id: 'puñal', name: 'Puñal Antiguo', emoji: '🗡️' },
  { id: 'cuerda', name: 'Cuerda de Cortina', emoji: '🪢' },
  { id: 'pistola', name: 'Pistola de Duelo', emoji: '🔫' },
  { id: 'estatuilla', name: 'Estatuilla de Bronce', emoji: '🗿' }
];

export const GUESTS_MOTIVES = [
  { id: 'herencia', name: 'Herencia Millonaria', emoji: '💰' },
  { id: 'chantaje', name: 'Silenciar Chantaje', emoji: '✉️' },
  { id: 'venganza', name: 'Venganza Familiar', emoji: '🔥' },
  { id: 'estafa', name: 'Ocultar Estafa', emoji: '📉' },
  { id: 'celos', name: 'Celos y Traición', emoji: '💔' },
  { id: 'secreto', name: 'Secreto del Pasado', emoji: '🗝️' }
];

export const GUESTS_ROOMS = [
  { id: 'despacho', name: 'Despacho Walton', emoji: '📚', x: -6.5, z: -5.5 },
  { id: 'salon', name: 'Salón de Baile', emoji: '🎻', x: 6.5, z: -5.5 },
  { id: 'cocina', name: 'Cocina', emoji: '🍳', x: -7.5, z: 2.5 },
  { id: 'biblioteca', name: 'Biblioteca', emoji: '🕯️', x: 7.5, z: 2.5 },
  { id: 'invernadero', name: 'Invernadero', emoji: '🌿', x: -4.5, z: 8.5 },
  { id: 'bodega', name: 'Bodega', emoji: '🍷', x: 4.5, z: 8.5 }
];

/**
 * Generates a 100% logically consistent Walton murder case & 36 deduction clue cards!
 * Every clue card eliminates a specific Innocent Suspect, Unused Weapon, or False Motive
 * (or gives a high-value 2-item deduction!) so players can logically deduce the unique triple.
 */
export function generateAwkwardGuestsCase() {
  const killer = GUESTS_SUSPECTS[Math.floor(Math.random() * GUESTS_SUSPECTS.length)];
  const weapon = GUESTS_WEAPONS[Math.floor(Math.random() * GUESTS_WEAPONS.length)];
  const motive = GUESTS_MOTIVES[Math.floor(Math.random() * GUESTS_MOTIVES.length)];
  const room = GUESTS_ROOMS[Math.floor(Math.random() * GUESTS_ROOMS.length)];

  const solution = {
    killerId: killer.id,
    weaponId: weapon.id,
    motiveId: motive.id,
    roomId: room.id
  };

  const innocentSuspects = GUESTS_SUSPECTS.filter((s) => s.id !== killer.id);
  const unusedWeapons = GUESTS_WEAPONS.filter((w) => w.id !== weapon.id);
  const falseMotives = GUESTS_MOTIVES.filter((m) => m.id !== motive.id);

  const clues = [];
  let uid = 1;

  // Coartadas directas de inocentes (2 copias de cada sospechoso inocente con distintas historias)
  for (const s of innocentSuspects) {
    const r1 = GUESTS_ROOMS[Math.floor(Math.random() * GUESTS_ROOMS.length)];
    clues.push({
      uid: `ag-${uid++}`,
      topic: 'suspect',
      refId: s.id,
      value: 2,
      title: `Coartada de ${s.name}`,
      icon: s.emoji,
      text: `✅ ${s.name} fue visto en ${r1.name} a la hora del crimen. NO es el asesino.`,
      eliminates: { type: 'suspect', id: s.id }
    });
    clues.push({
      uid: `ag-${uid++}`,
      topic: 'suspect',
      refId: s.id,
      value: 1,
      title: `Testimonio: ${s.name}`,
      icon: '📋',
      text: `✅ El informe policial descarta a ${s.name}: sus huellas no estaban en ${room.name}.`,
      eliminates: { type: 'suspect', id: s.id }
    });
  }

  // Armas descartadas (2 copias de cada arma no usada)
  for (const w of unusedWeapons) {
    clues.push({
      uid: `ag-${uid++}`,
      topic: 'weapon',
      refId: w.id,
      value: 2,
      title: `Peritaje: ${w.name}`,
      icon: w.emoji,
      text: `✅ ${w.name} estaba intacto y limpio bajo llave. NO fue el arma homicida.`,
      eliminates: { type: 'weapon', id: w.id }
    });
    clues.push({
      uid: `ag-${uid++}`,
      topic: 'weapon',
      refId: w.id,
      value: 1,
      title: `Inspección Forense`,
      icon: '🔬',
      text: `✅ Las heridas del Sr. Walton NO coinciden con ${w.name}.`,
      eliminates: { type: 'weapon', id: w.id }
    });
  }

  // Motivos descartados (2 copias de cada motivo falso)
  for (const m of falseMotives) {
    clues.push({
      uid: `ag-${uid++}`,
      topic: 'motive',
      refId: m.id,
      value: 2,
      title: `Diario de Walton`,
      icon: m.emoji,
      text: `✅ Documentos hallados prueban que NO hubo móvil de "${m.name}".`,
      eliminates: { type: 'motive', id: m.id }
    });
    clues.push({
      uid: `ag-${uid++}`,
      topic: 'motive',
      refId: m.id,
      value: 1,
      title: `Carta Interceptada`,
      icon: '📜',
      text: `✅ El abogado confirma que "${m.name}" quedó resuelto hace meses (móvil falso).`,
      eliminates: { type: 'motive', id: m.id }
    });
  }

  // 4 Super-pistas de valor 3 que descartan 2 elementos a la vez (una pista de sospechoso+arma o motivo)
  for (let i = 0; i < 4; i++) {
    const s = innocentSuspects[i % innocentSuspects.length];
    const w = unusedWeapons[i % unusedWeapons.length];
    clues.push({
      uid: `ag-${uid++}`,
      topic: 'suspect',
      refId: s.id,
      value: 3,
      title: `Informe Confidencial #${i + 1}`,
      icon: '🗂️',
      text: `🌟 Doble pista: ni ${s.name} ni ${w.name} tuvieron relación con el crimen.`,
      eliminates: { type: 'suspect', id: s.id },
      eliminates2: { type: 'weapon', id: w.id }
    });
  }

  return { solution, clues };
}

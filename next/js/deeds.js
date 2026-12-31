// Deeds: what each kind of dinosaur is known for. Four fit its way of life, one masters its own ability.
// A finished deed belongs to the bloodline for good. Deeds marked "in one life" count again from zero with each hatchling.
// Each deed hands the bloodline a trait (or, if it already has that trait, a burst of growth); the ability deed makes the ability recharge faster.

const SETS = {
  apex: [
    ['giant', 'Giant slayer', 'Bring down an animal heavier than you', 1, 0, 'jaws', (e, d) => e === 'kill' && d.mass >= d.myMass],
    ['rival', 'Rival', 'Kill another hunter', 1, 0, 'hide', (e, d) => e === 'kill' && d.meat && d.mass > 150],
    ['tyrant', 'Ruler of the valley', 'Make 6 kills in one life', 6, 1, 'hardy', e => e === 'kill'],
    ['patrol', 'Patrol', 'Find 5 landmarks in one life', 5, 1, 'swift', e => e === 'land'],
  ],
  pack: [
    ['ambush', 'Ambush', 'Make a kill straight out of hiding', 1, 0, 'jaws', (e, d) => e === 'kill' && d.hidden],
    ['bigger', 'Punch above your weight', 'Kill an animal more than twice your weight', 1, 0, 'hardy', (e, d) => e === 'kill' && d.mass >= d.myMass * 2],
    ['slip', 'Live to hunt again', 'Escape a bigger hunter that is chasing you, twice', 2, 0, 'swift', (e, d) => e === 'escape' && d.bigger],
    ['seasoned', 'Seasoned hunter', 'Make 10 kills in one life', 10, 1, 'lungs', e => e === 'kill'],
  ],
  flier: [
    ['fisher', 'Fisher', 'Catch 6 fish', 6, 0, 'thrift', e => e === 'fish'],
    ['skyroad', 'Sky road', 'Fly over 5 landmarks in one life', 5, 1, 'swift', (e, d) => e === 'land' && d.fly],
    ['thermal', 'Ride the thermals', 'Soar 120 metres above the ground', 1, 0, 'lungs', (e, d) => e === 'alt' && d.h >= 120],
    ['stoop', 'Strike from the sky', 'Make 3 kills', 3, 0, 'jaws', e => e === 'kill'],
  ],
  herd: [
    ['stand', 'Stand your ground', 'Use your ability with a hunter close by, 3 times', 3, 0, 'hide', (e, d) => e === 'ability' && d.hunterNear],
    ['bane', 'Hunter bane', 'Kill a hunter', 1, 0, 'jaws', (e, d) => e === 'kill' && d.meat && d.mass > 150],
    ['tastes', 'Wide tastes', 'Eat 4 kinds of plants in one life', 4, 1, 'growth', e => e === 'newplant'],
    ['survivor', 'Old survivor', 'Survive 3 nights in one life', 3, 1, 'hardy', e => e === 'night'],
  ],
  small: [
    ['outrun', 'Too quick to catch', 'Escape 3 hunters that are chasing you', 3, 0, 'swift', e => e === 'escape'],
    ['vanish', 'Vanish', 'Hide while a hunter is chasing you', 1, 0, 'nose', e => e === 'hidechase'],
    ['forager', 'Forager', 'Eat 4 kinds of plants in one life', 4, 1, 'thrift', e => e === 'newplant'],
    ['elder', 'Elder', 'Reach adulthood', 1, 0, 'hardy', e => e === 'adult'],
  ],
};

export const roleOf = sp => sp.gait === 'fly' ? 'flier' : sp.diet === 'meat' ? (sp.mass >= 1000 ? 'apex' : 'pack') : (sp.mass >= 1500 ? 'herd' : 'small');
export const ROLE_NAME = { apex: 'Deeds of an apex hunter', pack: 'Deeds of a quick hunter', flier: 'Deeds of a flier', herd: 'Deeds of a giant plant eater', small: 'Deeds of a small plant eater' };

export function deedsFor(sp) {
  const list = SETS[roleOf(sp)].map(([id, name, how, n, life, trait, on]) => ({ id, name, how, n, life, trait, on }));
  list.push({ id: 'sig', name: `Master of ${sp.ability}`, how: `Use ${sp.ability} with another animal close by, 8 times`, n: 8, life: 0, perk: 'sig', on: (e, d) => e === 'ability' && d.near });
  return list;
}

/** progress of one deed: [have, need] */
export const progress = (s, D) => [Math.min(D.n, (s.deeds?.[D.id] >= D.n ? D.n : D.life ? s.life?.[D.id] || 0 : s.deeds?.[D.id] || 0)), D.n];
export const done = (s, D) => (s.deeds?.[D.id] || 0) >= D.n;

/** advance every deed the event counts toward; returns the deeds that this event finished */
export function advance(list, s, e, d) {
  s.deeds ||= {}; s.life ||= {}; const fin = [];
  for (const D of list) {
    if (done(s, D) || !D.on(e, d)) continue;
    if (D.life) { s.life[D.id] = (s.life[D.id] || 0) + 1; if (s.life[D.id] >= D.n) s.deeds[D.id] = D.n; } else s.deeds[D.id] = (s.deeds[D.id] || 0) + 1;
    if (done(s, D)) fin.push(D);
  }
  return fin;
}

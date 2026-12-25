// node tests/engine.test.js : many made-up people, 130 days each, checked against rules that must always hold.
const assert = require('assert'), E = require('../engine.js');
let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, one = a => a[Math.floor(rnd() * a.length)], days7 = n => [0, 1, 2, 3, 4, 5, 6].sort(() => rnd() - 0.5).slice(0, n).sort();
const EQUIP = ['full gym', 'apartment or small gym', 'dumbbells at home', 'no equipment'];
for (let i = 0; i < 60; i++) {
  const sport = one(['none', ...Object.keys(E.SPORTS)]), weightLb = 100 + Math.round(rnd() * 200);
  const p = { sex: one(['male', 'female']), age: 14 + Math.round(rnd() * 50), heightIn: 58 + Math.round(rnd() * 18), weightLb, goalLb: weightLb - 30 + Math.round(rnd() * 50), pace: one(['standard', 'gentle']), job: one(['desk', 'mixed', 'feet']),
    liftDays: days7(Math.floor(rnd() * 7)), sport, soccerDays: sport === 'none' ? [] : days7(Math.floor(rnd() * 4)), soccerMin: 60, equipment: one(EQUIP), experience: one(['under 6 months', 'over 2 years']), ramadan: rnd() < 0.3, medical: rnd() < 0.1, creatine: rnd() < 0.5, trips: rnd() < 0.2 ? [{ name: 'Trip', from: '2027-02-01', to: '2027-02-06' }] : [] };
  E.setStart('2027-01-04');
  const days = {}, kg = weightLb * 0.4536, bmr = 10 * kg * 0.7 + 6.25 * p.heightIn * 2.54 - 5 * p.age - 161;
  for (let n = 0; n < 130; n++) {
    const d = E.shift(E.START, n), t = E.targetsOn(p, days, d), q = E.questsOn(p, days, d), w = E.workout(d, p, days);
    for (const k of ['kcal', 'protein', 'fat', 'carbs', 'tdee', 'burn']) assert(Number.isFinite(t[k]) && t[k] >= 0, `${k} is ${t[k]}`);
    assert(t.kcal >= (p.sex === 'male' ? 1600 : 1300) - 5 && t.kcal >= bmr * 0.7, `too low: ${t.kcal}`);
    if (p.age < 18 || p.medical) assert(t.deficit === 0, 'cut for someone who must not cut');
    assert.equal(q.length, 6); assert.equal(q.reduce((a, x) => a + x.xp, 0), 100);
    assert.equal(q.some(x => x.id === 'creatine'), p.creatine);
    const lines = E.moves(w, p); assert(lines.length && lines.every(x => x && !/undefined|NaN/.test(x)), w);
    if (p.equipment === 'no equipment') assert(!lines.some(x => /barbell|machine|cable|Bench press|Lat pull/i.test(x)), lines.join());
    if (!/^(Travel|Sport|Recovery)/.test(w)) for (const x of E.PROGRAM[w]) assert(E.options(x, p).length === new Set(E.options(x, p)).size, 'same option twice');
    for (const f of ['bossOn', 'specialOn', 'eventOn', 'chestOn', 'horizon', 'checkinDate']) f === 'checkinDate' ? E[f](d, p) : E[f](p, days, d);
    days[d] = { trained: rnd() < 0.7, ate: rnd() < 0.7, protein: rnd() < 0.6, creatine: rnd() < 0.8, veg: rnd() < 0.8, sleep: 5 + rnd() * 4, ...(rnd() < 0.7 ? { weight: Math.round((weightLb - n * 0.1 + rnd() * 3) * 10) / 10 } : {}), meals: rnd() < 0.7 ? [{ id: '1', name: 'Food', kcal: t.kcal + Math.round(rnd() * 400 - 200), protein: 120, at: 13 }] : [] };
    E.settle(p, days, d);
    if (n % 7 === 6) { const r = E.review(p, days, d, { energy: 1 + n % 5, hunger: 3, sore: 2 }); assert(r.facts && r.fix && !/undefined|NaN|null/.test(r.facts + r.fix), r.facts); }
    assert(E.nudge(t, E.eatenOn(days, d), 14, ['meat', 'fish']).match(/chicken|tuna/i) === null);
  }
  const g = E.progress(p, days, E.shift(E.START, 129)); assert(g.xp >= 0 && g.rank.letter && g.badges.every(b => b.name));
}
// things that once went wrong
const P = { sex: 'male', age: 30, heightIn: 70, weightLb: 190, goalLb: 172, pace: 'standard', job: 'desk', liftDays: [1, 2, 4, 5], sport: 'none', soccerDays: [], soccerMin: 60 };
const at = (p, lb) => E.targets(p, lb, '2027-01-05', 'rest').kcal;
E.setStart('2027-01-04');
// reaching the goal, from above or below, is a slope and not a jump
for (const goalLb of [172, 200]) for (let lb = 160; lb < 210; lb += 0.1) assert(Math.abs(at({ ...P, goalLb }, lb) - at({ ...P, goalLb }, lb + 0.1)) <= 40, `jump at ${lb} with goal ${goalLb}`);
assert(E.badges({ lost: 6 }, true).some(b => b.id === 'cut1') && !E.badges({ lost: 3 }, true).some(b => b.id === 'cut1'));
// half-logged food never becomes a cut for people who must not cut
for (const x of [{ age: 16 }, { medical: true }]) { const p = { ...P, ...x }; assert.equal(E.targets(p, 190, '2027-01-05', 'rest', 0, false, false, 0, -400).kcal, E.targets(p, 190, '2027-01-05', 'rest').kcal); }
// sixty steady days, then a new sport: calories must not fall
const log = {};
for (let n = 0; n < 60; n++) { const d = E.shift(E.START, n); log[d] = { weight: Math.round((190 - n * 0.17) * 10) / 10, creatine: true, meals: [{ id: '1', name: 'Food', kcal: E.targetsOn({ ...P, creatine: true }, log, d).kcal, protein: 170 }] }; }
const now = E.shift(E.START, 60), before = { ...P, creatine: true }, after = { ...before, sport: 'soccer', soccerDays: [0, 3, 6], soccerMin: 90, creatine: false };
const xp = E.progress(before, log, now).xp, lift = '2027-03-09', was = E.targetsOn(before, log, lift).kcal;
after.was = E.changed(before, after, now);
assert.equal(after.was.length, 1); assert.equal(E.changed(after, { ...after, job: 'feet' }, now).length, 1); assert.equal(E.changed(before, { ...before, goalLb: 170 }, now).length, 0);
assert(Math.abs(E.targetsOn(after, log, lift).kcal - was) <= 60, `new sport moved a gym day from ${was} to ${E.targetsOn(after, log, lift).kcal}`);
assert.equal(E.progress(after, log, now).xp, xp, 'changing answers rewrote past XP');
// today is not over, so breakfast alone is not a low day
log[now] = { meals: [{ id: '1', name: 'Eggs', kcal: 250, protein: 20 }] };
assert(E.review(before, log, now, null, now).facts.includes('On 6 logged days'));
// back after three weeks away: no "this week" from old weigh-ins
assert(/Not enough weigh-ins/.test(E.review(before, { ...log, [E.shift(now, 24)]: { weight: 172 } }, E.shift(now, 24)).facts));
// Ramadan counts in the second year too
assert(E.fasting('2028-02-01', { ramadan: true }));
console.log('engine ok');

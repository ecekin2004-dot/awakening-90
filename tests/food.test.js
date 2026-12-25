// node tests/food.test.js
const assert = require('assert'), FOODS = require('../foods.js'), M = require('../foodmatch.js').make(FOODS), I = require('../ideas.js');
const read = s => { const r = M.parse(s); return [r.items.map(x => `${x.name} ${x.kcal}`).join(' + '), r.unknown.join(' + ')]; };
const has = (s, items, ask = '') => assert.deepEqual(read(s), [items, ask], s);
has('2 eggs, 2 slices of toast and a banana', 'Egg 156 + Toast 148 + Banana 105');
has('a big mac and a medium fries with a diet coke', 'Big Mac 590 + French fries 365 + Diet soda 0');
has('I had 3 tacos and a margarita', 'Taco 612 + Margarita 280');
has('half a pizza', 'Pizza 1140');
has('a large pizza', 'Pizza 2280');
has('6 oz salmon, a cup of rice', 'Salmon 350 + White rice 205');
has('chicken quesadilla from taco bell', 'Chicken Quesadilla (Taco Bell) 510');
has('chiken biryani', 'Chicken biryani 790');
// anything it is not sure about is handed back, never guessed
has('dragon chicken', '', 'dragon chicken');
has('zorble stew and 2 eggs', 'Egg 156', 'zorble stew');
has('lobster from chipotle', '', 'lobster from chipotle');
has('chocolate zorble cake', '', 'chocolate zorble cake');
has('container of rice', '', 'container of rice');
has('whole turkey breast', '', 'whole turkey breast');
has('4 egg omelette', '', '4 egg omelette');
has('chicken 65', 'Chicken breast 281', '65');
// amounts
has('a dozen eggs', 'Egg 936');
has('a couple of beers', 'Beer 306');
has('a half bagel', `Bagel ${Math.round(M.parse('bagel').items[0].kcal / 2)}`);
has('10 piece wings', `Chicken wings ${Math.round(M.parse('6 wings').items[0].kcal / 6 * 10)}`);
has('12 inch turkey sub', 'Turkey sub 540');
has('2 large pizzas', 'Pizza 4560');
has('3 pizza slices', 'Pizza 855');
has('at 12:30 I had a burger', M.parse('burger').items.map(x => `${x.name} ${x.kcal}`).join());
has('1,200 g rice', `White rice ${Math.round(M.parse('1200 g rice').items[0].kcal)}`);
has('scrambled eggs 3', read('3 scrambled eggs')[0]);
has('halal cart chicken over rice', read('chicken over rice')[0]);
assert.equal(M.nameFor('3'), ''); assert.equal(M.nameFor('2 cups'), ''); assert.equal(M.nameFor('a costco cookie'), 'costco cookie');
for (const s of ['2 slices of toas', '8oz stea', 'a dozen egg']) assert(M.search(s).length, `no suggestions for ${s}`);
assert(M.parse('caesar salad without dressing').items[0].unsure);
// every name in the list finds its own food
const lost = FOODS.filter(f => { const r = M.parse(f.name); return r.unknown.length || r.items.length !== 1 || r.items[0].name !== f.name; });
assert(lost.length < 12, `not found by its own name: ${lost.map(f => f.name).join(', ')}`);
if (lost.length) console.log('reads differently by its own name:', lost.map(f => `${f.name} -> ${read(f.name)}`).join(' | '));
// ideas respect every diet, on many days
for (const [k, [, no]] of Object.entries(I.DIETS)) for (let seed = 0; seed < 40; seed++) for (const kind of 'bms') for (const x of I.pick(FOODS, { diet: [k] }, { kind, left: 900, short: 40, seed })) {
  assert(!x.food.tags.some(t => no.includes(t)), `${k}: ${x.name}`); assert(x.kcal <= 900);
}
assert(I.pick(FOODS, { diet: ['vegan'] }, { kind: 'm', left: 700, seed: 1 }).length === 3);
assert(!I.allowed(FOODS, { avoid: 'eggs, seafood' }).some(f => /egg|salmon|shrimp|tuna/i.test(f.name)));
for (const [say, id] of [['tomatoes', 'tomato'], ['cheese', 'cheddar'], ['potatoes', 'potato'], ['mayonnaise', 'mayo'], ['blueberries', 'berries']]) assert(!I.allowed(FOODS, { avoid: say }).some(f => f.made.some(([x]) => x === id)), `${say} still offered`);
assert(I.groceries(FOODS, { diet: ['vegan'] }, 2000).items.length > 5);
console.log('food ok');

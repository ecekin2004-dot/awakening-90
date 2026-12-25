// Meal ideas and grocery lists picked from the food list by rules. No DOM, no network. Tested by tests/food.test.js.
(root => {
  // Diet choices and the kinds of food each one leaves out.
  const DIETS = {
    halal: ['Halal', ['pork', 'alcohol']], vegetarian: ['Vegetarian', ['meat', 'fish']], vegan: ['Vegan', ['meat', 'fish', 'egg', 'dairy', 'honey']], pescatarian: ['Pescatarian', ['meat']],
    nopork: ['No pork', ['pork']], nobeef: ['No beef', ['beef']], nodairy: ['No dairy', ['dairy']], nogluten: ['No gluten', ['gluten']],
    nonuts: ['No nuts', ['nuts']], noeggs: ['No eggs', ['egg']], noshellfish: ['No shellfish', ['shellfish']], nosoy: ['No soy', ['soy']], nosesame: ['No sesame', ['sesame']],
  };
  const banned = p => [...new Set((p?.diet || []).flatMap(d => DIETS[d]?.[1] || []))];
  // id: [what to buy, section, unit, grams as eaten that one unit gives]
  const BUY = {
    egg: ['Eggs', 'Dairy and eggs', 'dozen', 600], eggwhite: ['Egg whites', 'Dairy and eggs', 'carton', 450], cheddar: ['Cheddar', 'Dairy and eggs', 'pack', 225], feta: ['Feta', 'Dairy and eggs', 'pack', 200], parmesan: ['Parmesan', 'Dairy and eggs', 'pack', 150], mozzarella: ['String cheese', 'Dairy and eggs', 'pack', 336], american: ['Sliced cheese', 'Dairy and eggs', 'pack', 340],
    butter: ['Butter', 'Dairy and eggs'], milk: ['Milk', 'Dairy and eggs', 'half gallon', 1900], greek: ['Plain Greek yogurt', 'Dairy and eggs', 'tub (32 oz)', 900], cottage: ['Cottage cheese', 'Dairy and eggs', 'tub (16 oz)', 450], yogurt: ['Plain yogurt', 'Dairy and eggs', 'tub', 900],
    chicken: ['Chicken breast', 'Meat and fish', 'lb', 330], thigh: ['Chicken thighs, boneless', 'Meat and fish', 'lb', 330], leanbeef: ['Lean ground beef (90%)', 'Meat and fish', 'lb', 340], gturkey: ['Ground turkey', 'Meat and fish', 'lb', 340], flank: ['Flank steak', 'Meat and fish', 'lb', 340], steak: ['Sirloin steak', 'Meat and fish', 'lb', 340], deliturkey: ['Sliced turkey', 'Meat and fish', 'pack', 225],
    salmon: ['Salmon', 'Meat and fish', 'lb', 360], tilapia: ['Tilapia or other white fish', 'Meat and fish', 'lb', 360], shrimp: ['Shrimp', 'Meat and fish', 'lb', 340], rawtuna: ['Sushi-grade tuna', 'Meat and fish', 'lb', 450], tuna: ['Canned tuna in water', 'Pantry', 'can', 113],
    tofu: ['Firm tofu', 'Fruit and vegetables', 'block', 400], edamame: ['Frozen edamame', 'Frozen', 'bag', 340], hummus: ['Hummus', 'Fruit and vegetables', 'tub', 280],
    spinach: ['Spinach', 'Fruit and vegetables', 'bag', 280], pepper: ['Bell peppers', 'Fruit and vegetables', '', 150], mushroom: ['Mushrooms', 'Fruit and vegetables', 'pack', 225], potato: ['Potatoes', 'Fruit and vegetables', 'lb', 430], tomato: ['Tomatoes', 'Fruit and vegetables', '', 123], onion: ['Onions', 'Fruit and vegetables', '', 130], carrots: ['Carrots', 'Fruit and vegetables', 'lb', 430], cucumber: ['Cucumbers', 'Fruit and vegetables', '', 300], lettuce: ['Romaine lettuce', 'Fruit and vegetables', 'head', 350], broccoli: ['Broccoli', 'Fruit and vegetables', 'lb', 400], veg: ['Frozen mixed vegetables', 'Frozen', 'bag', 340], avocado: ['Avocados', 'Fruit and vegetables', '', 136], berries: ['Berries, fresh or frozen', 'Fruit and vegetables', 'bag', 340], banana: ['Bananas', 'Fruit and vegetables', '', 118], apple: ['Apples', 'Fruit and vegetables', '', 182],
    rice: ['Rice', 'Pantry', 'lb', 1300], pasta: ['Pasta', 'Pantry', 'box', 1000], ricenoodle: ['Rice noodles', 'Pantry', 'pack', 900], quinoa: ['Quinoa', 'Pantry', 'bag', 1200], oats: ['Oats', 'Pantry', 'tub', 500], oatmeal: ['Oats', 'Pantry', 'tub', 2900], granola: ['Granola', 'Pantry', 'bag', 340], blackbeans: ['Black beans', 'Pantry', 'can', 250], kidney: ['Kidney beans', 'Pantry', 'can', 250], chickpeas: ['Chickpeas', 'Pantry', 'can', 250], lentils: ['Lentils', 'Pantry', 'lb', 1100],
    wheatbread: ['Whole wheat bread', 'Bakery', 'loaf', 640], bread: ['Bread', 'Bakery', 'loaf', 560], sourdough: ['Sourdough', 'Bakery', 'loaf', 500], englishmuffin: ['English muffins', 'Bakery', 'pack', 340], flourtortilla: ['Large flour tortillas', 'Bakery', 'pack', 560], corntortilla: ['Corn tortillas', 'Bakery', 'pack', 520], pita: ['Pita', 'Bakery', 'pack', 360], bun: ['Burger buns', 'Bakery', 'pack', 416],
    whey: ['Protein powder', 'Pantry'], peanutbutter: ['Peanut butter', 'Pantry'], almonds: ['Almonds', 'Pantry'], chia: ['Chia seeds', 'Pantry'], honey: ['Honey', 'Pantry'], oil: ['Olive oil', 'Pantry'], mayo: ['Light mayo', 'Pantry'], ketchup: ['Ketchup', 'Pantry'], soysauce: ['Soy sauce', 'Pantry'], teriyaki: ['Teriyaki sauce', 'Pantry'], salsa: ['Salsa', 'Pantry'], marinara: ['Marinara sauce', 'Pantry', 'jar', 650], caesar: ['Caesar dressing', 'Pantry'], vinaigrette: ['Italian dressing', 'Pantry'], broth: ['Broth', 'Pantry', 'carton', 950],
  };
  const SAME = { friedegg: 'egg', scrambled: 'egg' }; // bought as the same thing
  const stem = w => (w.length > 3 ? w.replace(/oes$/, 'o').replace(/ies$/, 'y').replace(/([^s])s$/, '$1') : w);
  const wordsOf = s => (String(s || '').toLowerCase().match(/[a-z]+/g) || []).map(stem).filter(w => w.length > 2 && !['and', 'the', 'any', 'not', 'like', 'none', 'nothing', 'with', 'food', 'anything', 'don', 'eat', 'hate'].includes(w));
  // a word someone may use for a whole kind of food, and the ingredients that hold it
  const LIKE = { nut: ['nuts'], seafood: ['fish', 'shellfish'], shrimp: ['shrimp'], cheese: ['cheddar', 'feta', 'parmesan', 'mozzarella', 'cottage'], lactose: ['dairy'], milk: ['dairy'], wheat: ['gluten'], bread: ['wheatbread', 'bread', 'bun', 'sourdough', 'pita', 'muffin'], mayonnaise: ['mayo'], blueberry: ['berry'], strawberry: ['berry'], raspberry: ['berry'], tuna: ['tuna'], poultry: ['chicken', 'turkey'], bean: ['bean', 'chickpea', 'kidney'], soya: ['soy'], pasta: ['pasta', 'spaghetti'] };
  const shows = f => [f.name, ...f.also, ...(f.made || []).flatMap(([id]) => [id, BUY[SAME[id] || id]?.[0] || ''])].join(' ');
  // everything this person could be offered: known ingredients, inside their diet, without what they will not eat
  function allowed(foods, p) {
    const avoid = wordsOf(p?.avoid).flatMap(w => (LIKE[w] ? [w, ...LIKE[w]] : [w])), no = [...banned(p), ...avoid];
    return foods.filter(f => f.ideas && !f.tags.some(t => no.includes(t)) && !wordsOf(shows(f)).some(w => avoid.includes(w)));
  }
  const noise = (s, seed) => { let h = 2166136261 ^ seed; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
  const SIZES = [0.75, 1, 1.25, 1.5];
  // kind: b breakfast, m meal, s snack. left and short: calories and protein still open today
  function pick(foods, p, { kind, left, short = 0, seed = 0, aim, max = 3 }) {
    const usual = wordsOf(p?.foods), have = (p?.pantry || []).filter(x => x.have).flatMap(x => wordsOf(x.name));
    const target = Math.min(left, aim || { b: 420, m: 620, s: 200 }[kind]);
    const list = allowed(foods, p).filter(f => f.ideas.includes(kind)).map(f => {
      const size = SIZES.filter(x => f.kcal * x <= left).sort((a, b) => Math.abs(f.kcal * a - target) - Math.abs(f.kcal * b - target))[0];
      if (!size) return null;
      const kcal = Math.round(f.kcal * size), protein = Math.round(f.protein * size), words = wordsOf(shows(f));
      const lean = Math.min(1, protein * 4 / kcal / 0.4);
      return { name: f.name, label: f.label, size, kcal, protein, food: f,
        score: noise(f.name, seed) * 1.1 - Math.abs(kcal - target) / target + lean * (short > 20 ? 1 : 0.4) + (words.some(w => usual.includes(w)) ? 0.35 : 0) + (words.some(w => have.includes(w)) ? 0.5 : 0) };
    }).filter(Boolean).sort((a, b) => b.score - a.score);
    // three different ideas, not three plates of chicken and rice
    const out = [], main = x => x.food.made.slice().sort((a, b) => b[1] - a[1]).map(([id]) => SAME[id] || id).find(id => !['water', 'lettuce', 'rice', 'veg', 'tomato', 'broth'].includes(id));
    for (const x of list) if (out.length < max && !out.some(y => main(y) === main(x))) out.push(x);
    for (const x of list) if (out.length < max && !out.includes(x)) out.push(x);
    return out;
  }
  // a week of food for one person: two breakfasts, four meals and two snacks on repeat, turned into things to buy
  function groceries(foods, p, kcal, seed = 0) {
    const grams = {}, chosen = [], own = (p?.pantry || []).filter(x => x.have).map(x => x.name.toLowerCase());
    const add = (kind, max, times, aim) => pick(foods, p, { kind, left: aim * 1.3, short: 40, seed, aim, max }).forEach((x, i) => {
      chosen.push(x.name);
      const n = Math.ceil(times / max) - (i >= (times % max || max) ? 1 : 0);
      x.food.made.forEach(([id, g]) => { const k = SAME[id] || id; if (BUY[k]) grams[k] = (grams[k] || 0) + g * x.size * n; });
    });
    add('b', 2, 7, kcal * 0.24); add('m', 4, 14, kcal * 0.33); add('s', 2, 7, kcal * 0.1);
    const items = Object.entries(grams).map(([id, g]) => {
      const [name, section, unit, per] = BUY[id], n = per ? Math.max(1, Math.ceil(g / per * (unit === 'lb' ? 2 : 1) - 0.15) / (unit === 'lb' ? 2 : 1)) : 0;
      return { name, section, amount: !per ? 'if you are out' : [n, unit && n > 1 && !/lb|dozen|half/.test(unit) ? unit.replace(/^\w+/, u => (u === 'loaf' ? 'loaves' : /x$/.test(u) ? `${u}es` : `${u}s`)) : unit].filter(Boolean).join(' ') };
    }).filter((x, i, all) => all.findIndex(y => y.name === x.name) === i && !own.includes(x.name.toLowerCase()));
    return { items, meals: chosen };
  }
  const api = { DIETS, BUY, banned, allowed, pick, groceries };
  if (typeof module !== 'undefined') module.exports = api; else root.Ideas = api;
})(this);

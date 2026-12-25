// Reads a typed meal and adds up calories from the built-in food list. No AI and no network.
// The rule: it only counts food it recognizes. Anything else is handed back so the person can type the calories in.
(root => {
  const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, dozen: 12, half: 0.5, quarter: 0.25, couple: 2, few: 3 };
  const SIZE = { small: 0.75, little: 0.75, mini: 0.5, medium: 1, regular: 1, large: 1.35, big: 1.35, huge: 1.6, footlong: 2 };
  const GRAMS = { g: 1, gram: 1, oz: 28.35, ounce: 28.35, lb: 453.6, pound: 453.6, kg: 1000 };
  const UNIT = { tablespoon: 'tbsp', teaspoon: 'tsp', pc: 'piece', pcs: 'piece', cups: 'cup', lbs: 'lb', kilo: 'kg' };
  const JOIN = new Set(['and', 'with', 'plus', 'then', 'also', 'of', 'on', 'in', 'the', 'n', 'w']);
  // words that never change which food it is
  const SKIP = new Set(('i had ate eat eating some my for from at last night to today yesterday breakfast lunch dinner snack leftover fresh homemade home made warm hot cold just about around like really good nice plain cooked ' +
    'to it was were is this that bit side serving portion order restaurant crispy spicy organic grilled baked roasted steamed boiled seasoned juicy lean').split(' '));
  const NOT = new Set(['no', 'without', 'minus', 'hold']);

  const stem = w => (/^(hummus|couscous|asparagus|swiss|bass|molasses|octopus|citrus)$/.test(w) || w.length < 4 ? w : w.replace(/^(.)ies$/, '$1ie').replace(/(..)(ies|ie)$/, '$1y').replace(/(ch|sh|x|ss|to)es$/, '$1').replace(/([^s])s$/, '$1'));
  const clean = s => String(s).toLowerCase().replace(/yoghurt/g, 'yogurt').replace(/[’']/g, '').replace(/½/g, ' 1/2').replace(/¼/g, ' 1/4').replace(/¾/g, ' 3/4')
    // clock times are not amounts, "1,200" is one number, and so is "2,5"
    .replace(/\b(at )?\d{1,2}:\d{2}( ?[ap]\.?m\b\.?)?/g, ' ').replace(/\b(at )?\d{1,2} ?[ap]\.?m\b\.?/g, ' ').replace(/(\d),(?=\d{3}(\D|$))/g, '$1').replace(/(\d),(?=\d\b)/g, '$1.').replace(/(\d) ?["”″]/g, '$1 inch ')
    .replace(/\bw\//g, ' with ').replace(/((?:[a-z]+ )?)foot ?longs?/g, ' footlong $1').replace(/(\d)\s*[x×]\s+(?=[a-z])/g, '$1 ').replace(/(\d)([a-z])/g, '$1 $2').replace(/[+&]/g, ' and ').replace(/[(),;:\n]|\.(?!\d)/g, ' , ').replace(/-/g, ' ').replace(/[^a-z0-9.,/% ]/g, ' ');
  const DIGIT = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10' };
  const words = s => clean(s).split(/\s+/).filter(Boolean).map(w => DIGIT[w] || stem(w));
  const key = s => words(s).filter(w => !JOIN.has(w) && w !== ',').join(' ');

  // Two spellings this close are treated as the same word: first letter equal, one slip, or two in a long word.
  function near(a, b) {
    const most = a.length >= 8 ? 2 : 1;
    if (a.length < 5 || a[0] !== b[0] || Math.abs(a.length - b.length) > most) return false;
    let row = Array.from({ length: b.length + 1 }, (_, i) => i), old = row;
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) {
        next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], old[j - 2] + 1);
      }
      old = row; row = next;
    }
    // in a short word a different letter is often a different food (mochi, mocha), so only missing, extra or swapped letters pass
    if (a.length === 5 && b.length === 5 && [...a].sort().join() !== [...b].sort().join()) return false;
    return row[b.length] <= most;
  }

  // foods: { name, also: [], label: '1 cup', g, kcal, protein, units: { cup: grams, x: grams of one } }
  function make(foods) {
    const index = new Map(), vocab = new Set();
    const chains = new Map();
    let longest = 1;
    const add = (f, first) => {
      for (const a of [f.name, ...(f.also || [])]) {
        const k = key(a);
        if (!k || (index.has(k) && !first)) continue;
        index.set(k, f);
        k.split(' ').forEach(w => vocab.add(w));
        longest = Math.max(longest, k.split(' ').length);
      }
    };
    foods.forEach(f => { add(f); if (f.chain) { const k = key(f.chain); chains.set(k, f.chain); k.split(' ').forEach(w => vocab.add(w)); } });

    const fix = w => {
      if (vocab.has(w) || SKIP.has(w) || JOIN.has(w) || NOT.has(w) || w in NUM || w in SIZE || /\d/.test(w)) return w;
      const close = [...vocab].filter(v => near(w, v));
      return close.length === 1 ? close[0] : w; // two candidates means it is a guess, so leave it alone
    };
    // grams in one of this unit for this food, or 0 when the food is not measured that way
    const sizeOf = (f, unit) => {
      if (GRAMS[unit]) return GRAMS[unit];
      if (f.units?.[unit]) return f.units[unit];
      const m = f.label.match(/^(\d+(?:\.\d+)?) (.+?)(?: \(|$)/);
      if (m && m[2].split(' ').map(stem).includes(unit)) return f.g / +m[1];
      if (unit === 'tsp' && f.units?.tbsp) return f.units.tbsp / 3;
      return unit === 'tbsp' && f.units?.cup ? f.units.cup / 16 : 0;
    };
    const one = f => f.units?.x || f.g / (+(f.label.match(/^\d+(?:\.\d+)?/) || [1])[0] || 1);
    const line = (f, g, extra = {}) => ({ name: f.name, label: f.label, times: g / f.g, kcal: Math.round(f.kcal * g / f.g), protein: Math.round(f.protein * g / f.g), food: f, ...extra });
    const count = f => +(f.label.match(/^\d+(?:\.\d+)?/) || [1])[0] || 1;
    // foods where one serving is one thing you can pick up, so "a piece" of it is a serving
    const single = f => /^1 .*\b(slice|piece|breast|thigh|drumstick|fillet|chop|roll|bar|cookie|patty|skewer|square|link|strip|spear|wedge)\b/.test(f.label);
    const measure = f => /^[\d./]+ (tbsp|tsp|oz|cups?|g|scoops?)\b/.test(f.label);
    const LOOSE = new Set(['cup', 'bowl', 'plate', 'glass', 'mug', 'bottle', 'can']); // close enough to a serving to count with a warning; any other unknown measure is asked about
    const UNITS = new Set(['cup', 'bowl', 'plate', 'slice', 'tbsp', 'tsp', 'scoop', 'can', 'piece', 'handful', 'glass', 'bottle', 'mug', 'roll', 'ball', 'bar', 'bag', 'stick', 'inch', 'pack', 'container', 'strip', 'shot', 'pint', 'link', 'patty', 'breast', 'fillet']);

    function parse(text) {
      const plain = clean(text).split(/\s+/).filter(Boolean), raw = words(text), t = raw.map(fix), items = [], unknown = [];
      let i = 0, lost = [];
      const drop = () => { if (lost.length) unknown.push(lost.join(' ')); lost = []; };
      const amount = at => {
        const w = t[at];
        if (w === undefined) return null;
        const frac = x => { const m = /^(\d+)\/(\d+)$/.exec(x || ''); return m && +m[2] ? m[1] / m[2] : null; };
        if (/^\d+(\.\d+)?$/.test(w)) { const f = frac(t[at + 1]); return f ? [+w + f, 2] : [+w, 1]; }
        if (frac(w)) return [frac(w), 1];
        if (w in NUM) { const n = NUM[t[at + 1]]; return n && (w === 'a' || w === 'half') && t[at + 1] !== 'a' && t[at + 1] !== 'an' ? [w === 'a' ? n : n / 2, 2] : [NUM[w], w === 'half' && /^an?$/.test(t[at + 1]) ? 2 : 1]; }
        return null;
      };
      // the restaurant named at this spot, as [name, words]
      const chainAt = at => { for (let n = 4; n > 0; n--) { const c = chains.get(t.slice(at, at + n).join(' ')); if (c && at + n <= t.length) return [c, n]; } return null; };
      const food = (at, whole = true) => {
        for (let len = longest + 3; len > 0; len--) {
          const part = t.slice(at, at + len);
          if (!whole && part.some(w => JOIN.has(w))) continue;
          if (part.length < len || part.includes(',') || JOIN.has(part[0]) || JOIN.has(part[len - 1])) continue;
          const f = index.get(part.filter(w => !JOIN.has(w)).join(' '));
          if (f) return [f, len];
        }
        return null;
      };
      while (i < t.length) {
        if (t[i] === ',' || JOIN.has(t[i])) { drop(); i++; continue; }
        if (SKIP.has(t[i]) && !food(i)) { i++; continue; }
        if (NOT.has(t[i])) {
          drop(); i++;
          const f = food(i), n = f ? f[1] : 1, last = items[items.length - 1];
          if (last) last.unsure = `May still include the ${raw.slice(i, i + n).join(' ')}`;
          i += n; continue;
        }
        const hit0 = food(i); // "7 up" and "2% milk" are foods, not amounts
        let at = i, n = null, unit = '', size = 1, sized = false;
        if (!hit0) {
          const a = amount(at);
          // "a big bowl" on its own describes the food before it
          let k = at + (a ? a[1] : 0), s = 1;
          while (t[k] in SIZE) s *= SIZE[t[k++]];
          if (items.length && !lost.length && /^(bowl|plate|serving|portion)$/.test(t[k]) && (k + 1 >= t.length || t[k + 1] === ',')) { const x = items.pop(); items.push(line(x.food, x.times * x.food.g * s * (a && a[0] > 0 ? a[0] : 1))); i = k + 1; continue; }
          if (a) { n = a[0]; at += a[1]; }
          while (!food(at) && (t[at] in SIZE || SKIP.has(t[at]) || t[at] === 'of')) { sized = sized || t[at] in SIZE; size *= SIZE[t[at]] || 1; at++; }
          const u = UNIT[t[at]] || t[at];
          if (((GRAMS[u] && n !== null) || UNITS.has(u)) && (!food(at) || t[at + 1] === 'of')) { unit = u; at++; }
          while (!food(at) && ((sized = sized || t[at] in SIZE, t[at] in SIZE) || SKIP.has(t[at]) || t[at] === 'of' || t[at] === 'the' || t[at] === 'whole' || (unit && UNITS.has(t[at]) && t[at + 1] === 'of'))) { size *= SIZE[t[at]] || 1; at++; }
        }
        let hit = hit0 || food(at);
        // "2 tbsp peanut butter on toast": the amount belongs to the first food, not to the whole dish
        if (hit && unit && !sizeOf(hit[0], unit)) { const first = food(at, false); if (first && sizeOf(first[0], unit)) hit = first; }
        if (!hit) {
          // an amount with an unknown food stays together, so the person sees what was not understood
          if (at > i) { if (at >= t.length || t[at] === ',') { if (n !== null) lost.push(...raw.slice(i, at)); i = at; } else { lost.push(...raw.slice(i, at + 1).filter(w => !SKIP.has(w))); i = at + 1; } } else { lost.push(raw[i]); i++; }
          continue;
        }
        let [f, len] = hit;
        const from = hit0 ? i : at;
        at = from + len;
        if (t[at] === 'from' || t[at] === 'at') {
          const c = chainAt(at + 1);
          if (c && f.chain !== c[0]) {
            const said = t.slice(from, at).filter(w => !JOIN.has(w)), its = foods.filter(x => x.chain === c[0] && said.every(w => [x.name, ...x.also].some(a => key(a).split(' ').includes(w))));
            if (its.length !== 1) { lost.push(...raw.slice(i, at + 1 + c[1])); drop(); i = at + 1 + c[1]; continue; } // that menu item is not in the list
            f = its[0];
          }
          if (c) at += 1 + c[1];
        }
        // "chicken breast 8 oz", "rice (1 cup)"
        if (n === null) {
          const k = t[at] === ',' ? at + 1 : at, b = amount(k), u = b && (UNIT[t[k + b[1]]] || t[k + b[1]]);
          const after = b && t[k + b[1] + 1];
          if (b && (GRAMS[u] || UNITS.has(u)) && (after === undefined || after === ',' || after === 'and')) { n = b[0]; unit = u; at = k + b[1] + 1; }
        // "scrambled eggs 3"
        else if (b && b[0] <= 12 && k === at && (t[k + b[1]] === undefined || t[k + b[1]] === ',')) { n = b[0]; at = k + b[1]; }
        }
        // "3 pizza slices"
        if (n !== null && !unit && UNITS.has(t[at]) && sizeOf(f, t[at]) && (t[at + 1] === undefined || t[at + 1] === ',' || JOIN.has(t[at + 1]))) unit = t[at++];
        let g = 0, unsure = '', whole = false;
        if (unit) { const per = sizeOf(f, unit); 
          if (per) g = (n ?? 1) * per;
          else if (/^(piece|strip|slice)$/.test(unit) && (f.units?.x || (count(f) > 1 && !measure(f)))) g = (n ?? 1) * one(f);
          else if (/^(piece|strip)$/.test(unit) && single(f)) g = (n ?? 1) * f.g;
          else if (unit === 'inch' && /\(6 inch\)/.test(f.label)) g = (n ?? 6) / 6 * f.g;
          else if (LOOSE.has(unit)) { g = (n ?? 1) * f.g; unsure = `Counted as ${n && n !== 1 ? `${n} × ` : ''}${f.label}`; }
        }
        else if (f.units?.whole && !t.slice(from, at).includes('slice') && (n !== null || sized || t.slice(i, from).includes('whole'))) {
          g = (n || 1) * f.units.whole; whole = true;
          if (n >= 1 && !sized && !t.slice(i, from).includes('whole')) unsure = 'Counted as whole, not slices';
        } else if (t.slice(i, from).includes('whole') && !(count(f) === 1 && /^1 /.test(f.label) && !/serving|cup|slice|plate|bowl|oz/.test(f.label))) g = 0; // "whole chicken" is far more than a serving
        else if (n !== null && f.units?.roll && raw[at - 1] === 'roll') g = n * f.units.roll;
        else if (n !== null && n < 1 && !f.units?.x && (measure(f) || /^1 serving/.test(f.label) || t.slice(from, at).join(' ') === 'chicken')) g = 0; // half of what?
        else if (n === 1 && /^an?$/.test(t[i])) g = sized || (measure(f) && !f.units?.x) || /s$/.test(plain[at - 1]) ? f.g : one(f);
        else g = n === null || sized ? f.g * (sized && n ? n : 1) : n * one(f);
        // "eggs" with no number
        if (n === null && !unit && !sized && /[^s]s$/.test(plain[at - 1]) && count(f) === 1 && words(f.label).includes(t[at - 1])) unsure = `How many? Counted as ${f.label}`;
        // a slip like "chicken 65", or a number that belongs to something else
        if (!unit && n > 40 && !f.units?.x) g = 0;
        // eggs in an omelette are part of it, not a number of omelettes
        if (/omelette/i.test(f.name) && n > 1 && t[from] === 'egg') g = 0;
        // two foods side by side with nothing between them ("chocolate donut") may be one food that is not in the list, and
        // an unknown word touching the food may change what the food is ("dragon chicken"), so the whole phrase is asked about
        const tail = [];
        while (at + tail.length < t.length) { const w = t[at + tail.length]; if (w === ',' || JOIN.has(w) || NOT.has(w) || SKIP.has(w) || amount(at + tail.length) || w in SIZE || (UNITS.has(w) && !/^(breast|fillet|patty|roll|bar|ball|stick)$/.test(w))) break; tail.push(raw[at + tail.length]); }
        if (!g || lost.length || tail.length) { lost.push(...raw.slice(i, at), ...tail); drop(); i = at + tail.length; continue; }
        // "1 large egg" is already the large one, and a whole pizza is a whole pizza
        if (size > 1 && (/large/.test(f.label) || whole)) size = 1;
        const last = items[items.length - 1];
        if (f.name === 'Egg' && t[i - 1] === 'with' && /omelette/i.test(last?.name)) { items.pop(); unknown.push(`${last.name.toLowerCase()} with ${raw.slice(i, at).join(' ')}`); i = at; continue; }
        items.push(line(f, g * size, unsure ? { unsure } : {}));
        i = at;
      }
      drop();
      return { items, unknown: [...new Set(unknown)] };
    }
    // foods whose words start with what has been typed so far
    function search(text, max = 6) {
      const all = key(text).split(' ').filter(w => w && !(w in NUM) && !SKIP.has(w)), rest = all.slice();
      while (rest.length > 1 && (/^[\d./]+$/.test(rest[0]) || rest[0] in SIZE || GRAMS[rest[0]] || UNITS.has(UNIT[rest[0]] || rest[0]))) rest.shift();
      const found = find(all, max);
      return found.length || rest.length === all.length ? found : find(rest, max);
    }
    function find(q, max) {
      if (!q.length || !/[a-z]/.test(q.join(''))) return [];
      const seen = new Map();
      for (const [k, f] of index) {
        const have = k.split(' ');
        if (!q.every(w => have.some(h => h.startsWith(w)))) continue;
        const score = (have[0].startsWith(q[0]) ? 0 : 3) + have.length - q.length;
        if (!seen.has(f) || seen.get(f) > score) seen.set(f, score);
      }
      return [...seen].sort((a, b) => a[1] - b[1]).slice(0, max).map(x => x[0]);
    }
    // what to remember a typed food as; nothing when the words are only an amount ("3", "2 cups")
    const nameFor = s => {
      const w = words(s).filter(x => x !== ',' && !JOIN.has(x));
      if (!w.some(x => /[a-z]/.test(x) && !(x in NUM) && !(x in SIZE) && !SKIP.has(x) && !GRAMS[UNIT[x] || x] && !UNITS.has(UNIT[x] || x))) return '';
      return String(s).trim().replace(/^(1|an?|one) +(?=\S)/i, '');
    };
    return { parse, search, line, nameFor, add: f => add(f, true), foods };
  }
  const api = { make, key };
  if (typeof module !== 'undefined') module.exports = api; else root.FoodMatch = api;
})(this);

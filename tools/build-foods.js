// Turns ingredients.txt, meals.txt and chains.txt into foods.js.
// usage: node tools/build-foods.js <usda-foods.csv>   (USDA SR Legacy, public domain; columns code,name,source,cal,protein_g)
const fs = require('fs'), path = require('path'), here = f => path.join(__dirname, f);
const lines = f => fs.readFileSync(here(f), 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('#'));
const usda = fs.readFileSync(process.argv[2], 'utf8').split('\n').slice(1).filter(Boolean).map(l => {
  const c = (l.match(/("([^"]|"")*"|[^,]*)(,|$)/g) || []).map(x => x.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"'));
  return { name: c[1], kcal: +c[3], protein: +c[4] };
});
const bad = [];
const row = (want, where) => {
  const hits = usda.filter(x => x.name.toLowerCase().startsWith(want.trim().toLowerCase())).sort((a, b) => a.name.length - b.name.length);
  if (!hits.length) bad.push(`${where}: no USDA row "${want}"`);
  return hits[0] || { kcal: NaN, protein: NaN };
};
const parts = {};
for (const l of lines('ingredients.txt')) {
  const [id, tags, src] = l.split('|').map(x => x.trim());
  const m = /^=([\d.]+),([\d.]+)/.exec(src);
  parts[id] = { tags: tags.split(' ').filter(Boolean), ...(m ? { kcal: +m[1], protein: +m[2] } : (({ kcal, protein }) => ({ kcal, protein }))(row(src, id))) };
}
const units = s => Object.fromEntries((s || '').split(',').map(x => x.trim()).filter(Boolean).map(x => { const [k, v] = x.split('='); return [k, +v]; }));
const also = s => (s || '').split(',').map(x => x.trim()).filter(Boolean);
const out = [];
for (const l of lines('meals.txt')) {
  const [name, names, label, recipe, u, ideas] = l.split(';').map(x => x.trim());
  let [body, extra] = recipe.split(' #'), g = 0, kcal = 0, protein = 0;
  const tags = new Set((extra || '').split(' ').filter(Boolean)), made = [], fixed = /^=([\d.]+),([\d.]+),([\d.]+)$/.exec(body.trim());
  if (fixed) [kcal, protein, g] = fixed.slice(1).map(Number);
  else {
    // USDA names hold commas, so an entry ends at a number followed by a comma or the end
    for (const [, what, n] of body.matchAll(/\s*(.+?) (\d+(?:\.\d+)?)(?:,(?= *[@a-z])|\s*$)/g)) {
      const p = what.startsWith('@') ? { ...row(what.slice(1), name), tags: [] } : parts[what];
      if (!p) { bad.push(`${name}: no ingredient "${what}"`); continue; }
      g += +n; kcal += p.kcal * n / 100; protein += p.protein * n / 100; p.tags.forEach(t => tags.add(t));
      if (!what.startsWith('@')) made.push([what, +n]);
    }
  }
  if (!(kcal >= 0) || !g || !label) bad.push(`${name}: could not be worked out`);
  out.push({ name, also: also(names), label, g: Math.round(g * 10) / 10, kcal: Math.round(kcal), protein: Math.round(protein * 10) / 10, units: units(u), tags: [...tags], ...(ideas ? { ideas, made } : {}) });
}
for (const l of lines('chains.txt')) {
  const [chain, name, names, label, v, u] = l.split(';').map(x => x.trim()), [, kcal, protein, g] = /^=([\d.]+),([\d.]+),([\d.]+)$/.exec(v).map(Number);
  out.push({ name, also: also(names), label, g, kcal, protein, units: units(u), tags: [], chain });
}
// two foods must never claim the same words
const { key } = require('../foodmatch.js'), seen = {};
for (const f of out) for (const a of new Set([f.name, ...f.also].map(key))) { if (seen[a]) bad.push(`"${a}" is both ${seen[a]} and ${f.name}`); seen[a] = f.name; }
for (const f of out) if (f.protein * 4 > f.kcal * 1.12 + 6) bad.push(`${f.name}: ${f.protein} g protein does not fit in ${f.kcal} calories`);
if (bad.length) { console.error(bad.join('\n')); process.exitCode = 1; }
fs.writeFileSync(here('../foods.js'), `// Built by tools/build-foods.js. Change the lists in tools/, not this file.\n(root => {\n  const FOODS = [\n${out.map(f => '    ' + JSON.stringify(f)).join(',\n')},\n  ];\n  if (typeof module !== 'undefined') module.exports = FOODS; else root.FOODS = FOODS;\n})(this);\n`);
console.log(out.length, 'foods,', Object.keys(seen).length, 'ways to say them');

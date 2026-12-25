// Pure calculations: no DOM, no storage. Tested by engine.test.js.
(function (root) {
  // Day 1 belongs to the person: it is saved on the profile and set here when the app loads.
  let START = '2027-01-04';
  const DAYS = 90;
  // Estimated dates, a day either way when the moon is sighted. Add later years here.
  const RAMADANS = [['2027-02-08', '2027-03-09'], ['2028-01-28', '2028-02-25'], ['2029-01-16', '2029-02-13'], ['2030-01-05', '2030-02-03']];
  let RAMADAN = RAMADANS[0];
  function setStart(date) {
    START = date;
    RAMADAN = RAMADANS.find(x => x[1] >= date) || RAMADANS[RAMADANS.length - 1];
  }
  const DEFAULT_TRIPS = [];
  // Sports: name, calories per kg per hour above rest (Compendium of Physical Activities, about), and whether goals are counted.
  const SPORTS = {
    soccer: ['Soccer', 6, true], basketball: ['Basketball', 5.5, false], football: ['Football or rugby', 7, false], hockey: ['Hockey', 7, true], tennis: ['Tennis or padel', 6, false],
    volleyball: ['Volleyball', 3.5, false], running: ['Running', 7, false], cycling: ['Cycling', 6, false], swimming: ['Swimming', 5, false], martial: ['Boxing or martial arts', 7, false], other: ['Another sport', 5, false],
  };
  const sportOf = p => SPORTS[p?.sport] || SPORTS.other;
  const RANKS = [
    ['E', 'Unawakened', 0], ['D', 'Kindled', 600], ['C', 'Adept', 1700],
    ['B', 'Elite', 5000], ['A', 'Vanguard', 11000], ['S', 'Final Awakening', 17000], // S also needs the goal weight: see gate()
  ];
  const day = s => Math.round(Date.parse(s + 'T00:00:00Z') / 864e5);
  const dayNumber = date => day(date) - day(START) + 1;
  const weekday = date => new Date(date + 'T00:00:00Z').getUTCDay();
  const inRange = (d, a, b) => d >= a && d <= b;
  // The first 90 days are the plan's arc; the run itself goes on until S rank, which is saved on the profile as sRank.
  const running = (date, p) => date >= START && !(p?.sRank && date > p.sRank);
  const round10 = n => Math.round(n / 10) * 10;

  const trip = (date, p) => (p.trips || DEFAULT_TRIPS).find(t => inRange(date, t.from, t.to));
  const fasting = (date, p) => !!p.ramadan && RAMADANS.some(x => inRange(date, x[0], x[1]));
  // The answers in force on a date. When someone changes their week, the old one is kept in p.was with its last day,
  // so past days are still judged by the life they were lived in.
  const HABITS = ['job', 'liftDays', 'sport', 'soccerDays', 'soccerMin', 'creatine'];
  const then = (p, date) => { const old = (p.was || []).find(x => date <= x.until); return old ? { ...p, ...old } : p; };
  function changed(old, next, today) {
    const was = old.was || [], until = shift(today, -1);
    if (HABITS.every(k => JSON.stringify(old[k]) === JSON.stringify(next[k])) || was[was.length - 1]?.until === until) return was;
    return [...was, { until, ...Object.fromEntries(HABITS.map(k => [k, old[k] ?? null])) }].slice(-40);
  }

  // Sport days from the weekly pattern, plus any set by hand.
  const playing = (date, p, days) => days?.[date]?.type ? /soccer|double/.test(days[date].type) : (p.soccerDays || []).includes(weekday(date)) || (p.soccerDates || []).includes(date);
  
  function dayType(date, p, override) {
    if (override) return override;
    const s = playing(date, p), l = (p.liftDays || []).includes(weekday(date));
    return s ? 'soccer' : l ? 'lift' : 'rest'; // a match replaces that day's lifting; 'double' is only ever picked by hand
  }

  // The day's type once hand-made changes are counted. An extra gym day takes the place of the next planned one
  // that week (Sunday to Saturday), unless a match or a day off already made room, so the week keeps its number of gym days.
  function typeOn(date, p, days = {}) {
    const type = d => dayType(d, p, days[d]?.type), gym = d => /lift|double/.test(type(d));
    if (days[date]?.type || type(date) !== 'lift') return type(date);
    const week = Array.from({ length: 7 }, (_, i) => shift(date, i - weekday(date)));
    let over = week.filter(gym).length - (p.liftDays || []).length, extra = 0;
    for (const d of week) {
      if (days[d]?.type) { if (gym(d) && !(p.liftDays || []).includes(weekday(d))) extra++; }
      else if (gym(d) && extra > 0 && over > 0) { if (d === date) return 'rest'; extra--; over--; }
    }
    return 'lift';
  }

  function targets(p, lb, date, override, adjust = 0, cheatDay = false, earnedMeal, owed = 0, learned = 0, matchMin = 0) {
    const kg = lb * 0.45359237, cm = p.heightIn * 2.54, male = p.sex !== 'female';
    const bmr = 10 * kg + 6.25 * cm - 5 * p.age + (male ? 5 : -161);
    if (p.medical || p.age < 18) learned = Math.max(0, learned); // half-logged food must never turn into a cut for them
    const base = bmr * ({ desk: 1.3, mixed: 1.45, feet: 1.6 }[p.job] || 1.3) + learned;
    const met = sportOf(p)[1], lift = 4 * kg, played = min => Math.min(1800, met * kg * min / 60), usual = played(p.soccerMin || 75), soccer = matchMin ? played(matchMin) : usual; // a logged match counts its real minutes, that day only
    const ex = { lift, soccer, double: lift + soccer, rest: 0 };
    const type = dayType(date, p, override);
    const weekly = (p.liftDays || []).length * lift + (p.soccerDays || []).length * usual;
    const tdee = base + weekly / 7;
    const bmi = kg / (cm / 100) ** 2;
    const goalKg = (p.goalLb || lb) * 0.45359237;
    const noCut = bmi < 20 || goalKg >= kg || !!p.medical || p.age < 18; // nobody under 18 gets a calorie cut here
    const gain = goalKg > kg + 0.2 && !p.medical && p.age >= 18;
    const travelling = !!trip(date, p), ram = fasting(date, p);
    const rate = p.pace === 'gentle' ? 0.005 : 0.007;
    const cheat = !!cheatDay && !travelling; // a cheat day is maintenance, not a free-for-all
    let deficit = noCut || travelling || cheat ? 0 : Math.min(kg * rate * 7700 / 7, tdee * 0.25);
    // easing in over the last pounds, so reaching the goal is a slope and not a jump
    const full = deficit;
    deficit = Math.min(deficit, Math.max(0, kg - goalKg) * 7700 / 14);
    if (full) adjust *= deficit / full;
    if (ram) deficit *= 0.6;
    // building up: a small surplus, about a tenth above what is burned
    if (gain && !travelling && !cheat && !ram) deficit = -Math.min(350, tdee * 0.1, (goalKg - kg - 0.2) * 7700 / 14);
    const floor = Math.max(male ? 1600 : 1300, bmr);
    // an earned cheat meal gives back part of today's cut, never more than maintenance
    const meal = earnedMeal ? round10(Math.max(0, Math.min(500, deficit))) : 0;
    const planned = round10(Math.max(floor, base + (ex[type] || 0) - deficit + (deficit > 0 ? adjust : 0)));
    // balancing a cheat meal: a little less for a few days, never under the floor, never around a match or on a fast
    const spare = noCut || travelling || cheat || ram || playing(date, p) || playing(shift(date, 1), p) ? 0 : owed;
    const payback = Math.floor(Math.max(0, Math.min(spare, planned - floor)) / 10) * 10; // round down, never past the floor
    const kcal = planned + meal - payback;
    const ref = Math.min(kg, Math.max(goalKg * 1.1, 25 * (cm / 100) ** 2));
    const per = p.proteinPerKg || (noCut ? 1.8 : 2.2), protein = Math.round(ref * per); // more while eating less, to keep muscle
    const fat = Math.round(Math.max(ref * 0.8, kcal * 0.2 / 9));
    const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
    return { kcal, protein, per, fat, carbs, type, deficit: Math.round(deficit), tdee: round10(tdee), noCut, gain, creatine: !!p.creatine, travelling, ramadan: ram, cheat, meal, payback, burn: base + (ex[type] || 0), learned: round10(learned) };
  }

  // weights: [{date, lb}] sorted. Exponential smoothing, the trend the user should judge.
  function trend(weights) {
    let t = null, prev = null;
    return weights.map(w => {
      const gap = prev ? Math.max(1, day(w.date) - day(prev)) : 1;
      t = t === null ? w.lb : t + (1 - 0.85 ** gap) * (w.lb - t);
      prev = w.date;
      return { date: w.date, lb: w.lb, trend: t };
    });
  }

  // Calorie correction from the last 14 days of weigh-ins (least-squares slope).
  function adjustment(weights, p, today, cheats = [], creatineSince) {
    const w = weights.filter(x => day(today) - day(x.date) < 14 && x.date <= today && !trip(x.date, p) && !fasting(x.date, p)
      // the morning after a cheat day is water, not fat
      && !cheats.includes(x.date) && !cheats.includes(shift(x.date, -1)));
    if (w.length < 6 || day(w[w.length - 1].date) - day(w[0].date) < 10) return 0;
    const mx = w.reduce((a, x) => a + day(x.date), 0) / w.length, my = w.reduce((a, x) => a + x.lb, 0) / w.length;
    const slope = w.reduce((a, x) => a + (day(x.date) - mx) * (x.lb - my), 0) / w.reduce((a, x) => a + (day(x.date) - mx) ** 2, 0);
    const lossPerWeek = -slope * 7 / my, want = p.pace === 'gentle' ? 0.005 : 0.007;
    // creatine adds a few pounds of water in its first weeks, so a slow scale then is no reason to cut food
    const water = creatineSince && day(today) - day(creatineSince) < 28;
    return lossPerWeek < want / 2 && !water ? -150 : lossPerWeek > 0.01 ? 150 : 0;
  }

  // What this body really burns, next to what the formula says: calories eaten minus the energy that left as weight.
  // Returns the calories a day to add to the formula, or null until there is enough to judge.
  // A steady logging error cancels out, because the limit is spent in the same logged calories.
  function learnedBurn(p, days, date) {
    const RAMADAN = RAMADANS.filter(x => x[0] <= date && x[1] >= START).pop();
    if (!p.ramadan || !RAMADAN) return measuredBurn(p, days, date);
    // fasting moves water and meal times, so keep what was learned before it until there is enough after it
    const after = date > RAMADAN[1] ? measuredBurn(p, days, date, shift(RAMADAN[1], 7)) : null;
    return after ?? measuredBurn(p, days, RAMADAN[0]);
  }
  function measuredBurn(p, days, date, since = '') {
    const all = Object.keys(days).sort(), first = all.find(d => days[d].weight), creatine = all.find(d => days[d].creatine);
    if (!first) return null;
    // the first week of a cut and the first two weeks of creatine move water, not fat
    const from = [shift(date, -28), shift(first, 7), creatine ? shift(creatine, 14) : '', since].sort().pop();
    const w = weights(days).filter(x => x.date >= from && x.date <= date && !days[shift(x.date, -1)]?.cheat && !days[shift(x.date, -1)]?.meal);
    if (w.length < 10 || day(w[w.length - 1].date) - day(w[0].date) < 14) return null;
    const mx = w.reduce((a, x) => a + day(x.date), 0) / w.length, lb = w.reduce((a, x) => a + x.lb, 0) / w.length;
    const sxx = w.reduce((a, x) => a + (day(x.date) - mx) ** 2, 0), slope = w.reduce((a, x) => a + (day(x.date) - mx) * (x.lb - lb), 0) / sxx;
    const span = [];
    for (let d = w[0].date; d < w[w.length - 1].date; d = shift(d, 1)) span.push({ ...targets(then(p, d), lb, d, typeOn(d, then(p, d), days), 0, false, false, 0, 0, days[d]?.match?.min), ate: eatenOn(days, d).kcal });
    // shortcut: under 1,200 calories counts as a half-logged day; ask "was that everything?" if real days ever go that low
    const full = span.filter(x => x.ate >= 1200), mean = (list, k) => list.reduce((a, x) => a + x[k], 0) / list.length;
    if (full.length < span.length * 0.8) return null;
    const gap = mean(full, 'ate') - slope * 3500 - mean(span, 'burn');
    // scales wobble about 1.5 lb a day and the formula is off by about 250 a day, so trust the logs more as they grow
    const trust = 250 ** 2 / (250 ** 2 + (1.5 * 3500) ** 2 / sxx);
    return Math.max(-400, Math.min(400, gap * trust));
  }

  // Lifts live in another app, so quests are what can be ticked or weighed here.
  function quests(d, t) {
    return [
      { id: 'weigh', label: 'Weigh in', xp: 10, done: !!d.weight, auto: true },
      { id: 'trained', label: t.type === 'rest' ? '8,000+ steps or a long walk' : t.type === 'soccer' ? 'Play your sport' : 'Finish your training', xp: 30, done: !!d.trained },
      t.cheat ? { id: 'ate', label: `Cheat day: up to ${t.kcal} calories`, xp: 25, done: true, auto: true }
        : { id: 'ate', label: t.gain ? `Eat about ${t.kcal} calories` : `Stay within ${t.kcal} calories`, xp: 25, done: !!d.ate },
      { id: 'protein', label: `Hit ${t.protein} g protein`, xp: 20, done: !!d.protein },
      !t.creatine ? { id: 'veg', label: 'Eat 3 servings of vegetables or fruit', xp: 5, done: !!d.veg }
        : t.travelling ? { id: 'creatine', label: 'Creatine: excused while travelling', xp: 5, done: true, auto: true }
          : { id: 'creatine', label: 'Take creatine (3-5 g)', xp: 5, done: !!d.creatine },
      { id: 'sleep', label: 'Sleep 7 hours', xp: 10, done: +d.sleep >= 7, auto: true },
    ];
  }

  // Exercise lists. Every line is "name sets x reps", so a line can be swapped or shortened without breaking anything.
  const SPEED = 'First, about 10 minutes after a warm-up: broad jump 3x3, box jump 3x3, 4 sprints of 20 m, resting fully between. Skip it if your legs are sore';
  const PROGRAM = {
    // Upper A: horizontal press and pull, heavier; side delts and rear delts (front delts already get every press)
    'Upper A': ['Bench press 4x6-10', 'Row 3x8-12', 'Lat pulldown 3x8-12', 'Lateral raise 3x12-20', 'Rear delt fly 2x12-20', 'Curls + pushdowns 2x10-15', 'Cable crunch 3x10-15'],
    // Upper B: incline and vertical pull, a second vertical press, side delts
    'Upper B': ['Incline dumbbell press 3x8-12', 'Pull-up or assisted 3x6-10', 'Cable row 3x8-12', 'Dumbbell shoulder press 3x8-12', 'Lateral raise 3x12-20', 'Curls + overhead extensions 2x10-15', 'Hanging knee raise 3x8-15'],
    // Upper C: overhead strength, chest from a new angle, rear delts and upper back, arms
    'Upper C': ['Overhead press 3x6-10', 'Chest-supported row 3x8-12', 'Dips or cable fly 3x8-12', 'Face pull or rear delt fly 3x12-20', 'Lateral raise 2x12-20', 'Hammer curls + skull crushers 2x10-15', 'Pallof press 3x10 each side'],
    // the one leg day of a sport week carries all of it: quads, hamstrings (hip and knee), glutes, adductors and abductors, calves
    'Lower': [SPEED, 'Squat 4x6-10', 'Romanian deadlift 3x8-10', 'Bulgarian split squat 3x8-12 each leg', 'Leg curl 3x10-15', 'Nordic hamstring curl 2x3-6, lower slowly (2x3 for the first two weeks)', 'Hip adduction machine 2x10-15', 'Hip abduction machine 2x12-20', 'Calf raise 4x10-15'],
    // two leg days a week, for people without a sport in the way
    'Lower A': ['Squat 4x6-10', 'Romanian deadlift 3x8-10', 'Leg press 3x10-15', 'Leg curl 3x10-15', 'Calf raise 3x10-15', 'Cable crunch 3x10-15'],
    'Lower B': ['Deadlift 3x5-8', 'Bulgarian split squat 3x8-12 each leg', 'Leg extension 3x12-15', 'Hip thrust 3x8-12', 'Calf raise 3x10-15', 'Hanging knee raise 3x8-15'],
    // three days a week or fewer: the whole body each time, so every muscle still gets trained about twice
    'Full A': ['Squat 3x6-10', 'Bench press 3x6-10', 'Row 3x8-12', 'Leg curl 2x10-15', 'Lateral raise 2x12-20', 'Curls + pushdowns 2x10-15', 'Plank 3x30-60s'],
    'Full B': ['Romanian deadlift 3x8-10', 'Overhead press 3x6-10', 'Lat pulldown 3x8-12', 'Leg press 3x10-15', 'Rear delt fly 2x12-20', 'Calf raise 3x10-15', 'Cable crunch 3x10-15'],
    'Full C': ['Bulgarian split squat 3x8-12 each leg', 'Incline dumbbell press 3x8-12', 'Cable row 3x8-12', 'Hip thrust 3x8-12', 'Lateral raise 2x12-20', 'Hammer curls + skull crushers 2x10-15', 'Hanging knee raise 3x8-15'],
    'Travel A': ['Push-up 4 sets, stop 2 reps short', 'Pike push-up 3x6-12', 'Backpack row 4x10-20', 'Chair dip 3x8-15', 'Plank 3x30-60s', 'Beat last time by a rep or two'],
    'Travel B': ['Air squat 4x15-30', 'Split squat 3x10-15 each leg', 'Single-leg hip thrust 3x10-20', 'Push-up 3 sets', 'Hollow hold 3x20-40s', 'Beat last time by a rep or two'],
    'Sport day': ['Warm up 10 to 15 minutes: easy movement, then drills that look like your sport', 'Play or train', 'Protein and carbs within a couple of hours after'],
    'Recovery': ['8,000+ steps or a 30 minute walk', '10 minutes of stretching'],
  };
  const SOCCER_DAY = ['FIFA 11+ warm-up, about 20 minutes: easy running, core, balance, Nordic curls, jumps and cuts', 'Play', 'Protein and carbs within a couple of hours after'];
  // The same movement with less equipment: [small gym, dumbbells at home, nothing]. '' keeps the line as it is.
  const GEAR = {
    'Bench press': ['Dumbbell bench press', 'Dumbbell floor press', 'Push-up (feet up when easy)'],
    'Row': ['One-arm dumbbell row', 'One-arm dumbbell row', 'Backpack row'],
    'Lat pulldown': ['', 'Dumbbell pullover', 'Towel row on a sturdy door or table row'],
    'Lateral raise': ['', '', 'Lateral raise with water bottles'],
    'Rear delt fly': ['', '', 'Prone Y raise'],
    'Curls + pushdowns': ['Curls + overhead extensions', 'Curls + overhead extensions', 'Backpack curls + chair dips'],
    'Cable crunch': ['Weighted crunch', 'Weighted crunch', 'Slow crunch'],
    'Incline dumbbell press': ['', 'Push-up with feet up', 'Push-up with feet up'],
    'Pull-up or assisted': ['', 'Dumbbell pullover', 'Table row'],
    'Cable row': ['One-arm dumbbell row', 'Bent-over dumbbell row', 'Backpack row'],
    'Dumbbell shoulder press': ['', '', 'Pike push-up'],
    'Curls + overhead extensions': ['', '', 'Backpack curls + chair dips'],
    'Hanging knee raise': ['', 'Lying leg raise', 'Lying leg raise'],
    'Overhead press': ['Dumbbell shoulder press', 'Dumbbell shoulder press', 'Pike push-up'],
    'Chest-supported row': ['Dumbbell row lying on a bench', 'Bent-over dumbbell row', 'Table row'],
    'Dips or cable fly': ['Dumbbell fly', 'Dumbbell floor fly', 'Chair dip'],
    'Face pull or rear delt fly': ['Rear delt fly', 'Rear delt fly', 'Prone Y raise'],
    'Hammer curls + skull crushers': ['', '', 'Backpack curls + close-hand push-ups'],
    'Pallof press': ['Side plank', 'Side plank', 'Side plank'],
    'Squat': ['Goblet squat', 'Goblet squat', 'Air squat, 3 seconds down'],
    'Romanian deadlift': ['Dumbbell Romanian deadlift', 'Dumbbell Romanian deadlift', 'Single-leg Romanian deadlift with a backpack'],
    'Bulgarian split squat': ['', '', ''],
    'Leg curl': ['', 'Sliding leg curl on a towel', 'Sliding leg curl on a towel'],
    'Hip adduction machine': ['Copenhagen plank', 'Copenhagen plank', 'Copenhagen plank'],
    'Hip abduction machine': ['Side-lying leg raise', 'Side-lying leg raise', 'Side-lying leg raise'],
    'Leg press': ['', 'Dumbbell step-up', 'Step-up'],
    'Leg extension': ['', 'Heels-raised goblet squat', 'Wall sit'],
    'Deadlift': ['Dumbbell deadlift', 'Dumbbell deadlift', 'Backpack good morning'],
    'Hip thrust': ['', 'Dumbbell hip thrust', 'Single-leg hip thrust'],
  };
  const GEAR_AT = { 'apartment or small gym': 0, 'dumbbells at home': 1, 'no equipment': 2 };
  const REPS = { 'Side plank': '3x30s each side', 'Copenhagen plank': '2x15-30s each side', 'Push-up (feet up when easy)': '4 sets, stop 2 reps short', 'Push-up with feet up': '3 sets, stop 2 reps short', 'Air squat, 3 seconds down': '4x15-25', 'Single-leg hip thrust': '3x10-20 each side', 'Wall sit': '3x30-60s' };
  const nameOfMove = x => x.replace(/ \d+x.*$| \d+ sets.*$/, '');
  // What else trains the same thing. The Swap button walks down the list.
  const SAME = [
    ['Bench press', 'Dumbbell bench press', 'Machine chest press', 'Dumbbell floor press', 'Push-up'], ['Incline dumbbell press', 'Incline bench press', 'Incline machine press', 'Push-up with feet up'],
    ['Overhead press', 'Dumbbell shoulder press', 'Machine shoulder press', 'Landmine press', 'Pike push-up'], ['Dips or cable fly', 'Dumbbell fly', 'Machine fly', 'Chair dip'],
    ['Row', 'Cable row', 'Chest-supported row', 'One-arm dumbbell row', 'Machine row', 'Backpack row'], ['Lat pulldown', 'Pull-up or assisted', 'Straight-arm pulldown', 'Dumbbell pullover'],
    ['Lateral raise', 'Cable lateral raise', 'Machine lateral raise', 'Band lateral raise'], ['Rear delt fly', 'Face pull', 'Reverse machine fly', 'Prone Y raise'],
    ['Curls + pushdowns', 'Hammer curls + skull crushers', 'Curls + overhead extensions', 'Curls + close-hand push-ups'],
    ['Cable crunch', 'Hanging knee raise', 'Weighted crunch', 'Dead bug', 'Plank', 'Ab wheel'], ['Pallof press', 'Side plank', 'Suitcase carry', 'Dead bug'],
    ['Squat', 'Goblet squat', 'Leg press', 'Hack squat', 'Box squat', 'Step-up'], ['Romanian deadlift', 'Dumbbell Romanian deadlift', 'Hip thrust', 'Back extension', 'Glute bridge'],
    ['Deadlift', 'Trap bar deadlift', 'Dumbbell deadlift', 'Hip thrust', 'Back extension'], ['Bulgarian split squat', 'Reverse lunge', 'Step-up', 'Leg press'], ['Leg curl', 'Seated leg curl', 'Sliding leg curl on a towel', 'Glute bridge'],
    ['Leg extension', 'Heels-raised goblet squat', 'Wall sit'], ['Leg press', 'Step-up', 'Goblet squat', 'Hack squat'], ['Hip thrust', 'Glute bridge', 'Cable kickback', 'Back extension'],
    ['Nordic hamstring curl', 'Sliding leg curl on a towel', 'Leg curl'], ['Hip adduction machine', 'Copenhagen plank', 'Cable adduction'], ['Hip abduction machine', 'Side-lying leg raise', 'Band walk'], ['Calf raise', 'Seated calf raise', 'Single-leg calf raise'],
  ];
  const TIMED = { 'Side plank': '3x30s each side', 'Plank': '3x30-60s', 'Copenhagen plank': '2x15-30s each side', 'Wall sit': '3x30-60s', 'Suitcase carry': '3x30 m each side', 'Band walk': '2x15 steps each way', 'Dead bug': '3x8-12 each side', 'Push-up': '3 sets, stop 2 reps short' };
  // one line for this person's equipment and experience, before any swap of their own
  function fit(x, p) {
    const at = GEAR_AT[p.equipment], name = nameOfMove(x), other = at === undefined ? '' : GEAR[name]?.[at];
    let line = other ? `${other} ${REPS[other] || x.slice(name.length + 1).replace(/ each leg$/, '')}` : x;
    // new lifters grow on fewer sets, and need less recovery while they learn the moves
    if (p.experience === 'under 6 months' && x !== SPEED) line = line.replace(/ ([34])x/, (_, n) => ` ${n - 1}x`);
    return line;
  }
  // swaps are saved against the original line, so they survive a change of gym
  const swap = (x, p) => p.moves?.[x] || null;
  const base = (w, p) => (w === 'Sport day' && p.sport === 'soccer' ? SOCCER_DAY : PROGRAM[w]);
  const moves = (w, p) => base(w, p).map(x => swap(x, p) || fit(x, p));
  // what a line can become, starting with what it is by default
  function options(x, p) {
    const line = fit(x, p), name = nameOfMove(line), group = SAME.find(g => g[0] === nameOfMove(x)) || SAME.find(g => g.includes(name));
    if (!group) return [line];
    const plain = (p.experience === 'under 6 months' ? x.replace(/ ([34])x/, (_, n) => ` ${n - 1}x`) : x).match(/\d+x\d+(-\d+)?/)?.[0] || '3x8-12';
    return [line, ...group.filter(n => n !== name).map(n => `${n} ${TIMED[n] || plain}`)];
  }
  const MINIMUM = ['Squat of any kind 2x10-15', 'Push-up 2x8-15', 'Row of any kind 2x8-12'];
  const shift = (date, n) => new Date((day(date) + n) * 864e5).toISOString().slice(0, 10);


  // Which split this person gets. Deterministic, so every screen always names the same workout.
  //  full:  three gym days a week or fewer, the whole body each time
  //  sport: four or more gym days and a weekly sport: three upper days and one leg day kept clear of the sport
  //  half:  four or more gym days and no sport: upper and lower take turns
  const splitOf = p => ((p.liftDays || []).length < 4 ? 'full' : (p.soccerDays || []).length ? 'sport' : 'half');

  // Sport weeks: the leg day is the first gym day of the Monday-to-Sunday week clear of sport on both sides; failing that,
  // one clear of the sport day and the day before. Days changed by hand count, so a skipped leg day moves to the next clear one.
  const weekOf = d => shift(d, -((weekday(d) + 6) % 7));
  function legDayOf(monday, p, days) {
    const gym = Array.from({ length: 7 }, (_, i) => shift(monday, i)).filter(d => typeOn(d, p, days) === 'lift' && !trip(d, p));
    const clear = d => !playing(d, p, days) && !playing(shift(d, 1), p, days) && !playing(shift(d, -1), p, days);
    const near = d => playing(d, p, days) || playing(shift(d, 1), p, days) || (!!p.legRest && playing(shift(d, -1), p, days));
    return gym.find(clear) || gym.find(d => !near(d)) || null;
  }
  function workout(date, p, days) {
    const type = typeOn(date, p, days), split = splitOf(p);
    if (type === 'soccer') return 'Sport day';
    if (type === 'rest') return 'Recovery';
    const legs = {}, legDay = d => (legs[weekOf(d)] ??= legDayOf(weekOf(d), p, days));
    let upper = 0, travel = 0, gym = 0;
    for (let d = START; d < date; d = shift(d, 1)) {
      if (!/lift|double/.test(typeOn(d, p, days))) continue;
      if (trip(d, p)) { travel++; continue; }
      gym++;
      if (legDay(d) !== d) upper++;
    }
    if (trip(date, p)) return travel % 2 && type !== 'double' ? 'Travel B' : 'Travel A';
    if (split === 'full') {
      // nothing heavy for the legs on the day of a sport or the day before
      if (type === 'double' || playing(shift(date, 1), p, days)) return ['Upper A', 'Upper B', 'Upper C'][gym % 3];
      return ['Full A', 'Full B', 'Full C'][gym % 3];
    }
    if (split === 'half') {
      if (type === 'double') return ['Upper A', 'Upper B', 'Upper C'][gym % 3];
      return gym % 2 ? ['Lower A', 'Lower B'][(gym - 1) / 2 % 2] : ['Upper A', 'Upper B', 'Upper C'][gym / 2 % 3];
    }
    if (legDay(date) === date) return 'Lower';
    return ['Upper A', 'Upper B', 'Upper C'][upper % 3];
  }

  // A bad day (under 50 XP) costs a penalty quest the next day. Never paid in food.
  const PENALTY_XP = 30;
  const badDay = (p, days, d, today) => {
    const first = Object.keys(days).filter(k => k >= START).sort()[0];
    return !!first && d >= first && d < today && running(d, p) && xpOn(p, days, d) < 50;
  };
  const penaltyDue = (p, days, today) => badDay(p, days, shift(today, -1), today) && !days[today]?.penance;
  const penaltyQuest = (p, date, days) => (playing(date, p, days) || playing(shift(date, 1), p, days)) ? '20 minute easy walk (your sport is close, legs stay fresh)' : '3 rounds: 10 push-ups, 15 squats, 30s plank (or a 20 minute walk)';
  function lostXp(p, days, today) {
    let lost = 0;
    for (let d = START; shift(d, 1) < today && running(d, p); d = shift(d, 1)) if (badDay(p, days, d, today) && !days[shift(d, 1)]?.penance) lost += PENALTY_XP;
    return lost;
  }

  // Surprise challenges. load: hard = never near a match or on rest days, train = not on rest days, light = skipped when hurt.
  // [id, name, xp, load, task]
  const EVENTS = [
    ['sprint', 'Sprint Gate', 100, 'hard', 'Warm up 10 minutes, then 8 x 20 second hard runs with 70 seconds of walking between'],
    ['shuttle', 'Shuttle Trial', 100, 'hard', 'Warm up, then 8 rounds of 5-10-5 yard shuttles at full speed, resting fully between'],
    ['push', 'Hundred Fists', 75, 'train', '100 push-ups with good form, in as few sets as you can'],
    ['beast', 'Beast Set', 75, 'train', 'Beat your last session: one more rep or 5 lb on the first two exercises'],
    ['core', 'Core Domain', 75, 'train', '4 rounds: 45s plank, 30s side plank each side, 30s hollow hold'],
    ['weak', 'Weak Foot Oath', 75, 'light', '150 clean wall passes with your weak foot'],
    ['juggle', 'Juggling Trial', 50, 'light', '15 minutes of juggling and beat your best count'],
    ['supple', 'Supple Body', 50, 'light', '20 minutes of hips, hamstrings and ankle mobility'],
    ['colors', 'Five Colors', 50, '', 'Eat 5 servings of vegetables and fruit'],
    ['water', 'Pure Water', 50, '', 'Only water, milk, coffee or tea without sugar all day'],
    ['early', 'Early Fuel', 50, '', 'Get half of your protein in by 2 PM'],
    ['sleep', 'Deep Sleep', 75, '', 'Be in bed for 8 full hours with your phone across the room'],
    ['silent', 'Silent Hour', 50, '', 'No phone for the last hour before bed'],
    // inside two hours
    ['chase', 'Shadow Chase', 100, 'hard', 'Warm up 10 minutes, then run up a hill or stairs hard 6 times. Walk down to recover'],
    ['cards', 'Deck of Fate', 75, 'train', 'Shuffle a deck and draw 15 cards. Red is push-ups, black is squats, the number is your reps, face cards are 10'],
    ['coin', 'Coin of Fate', 50, 'train', 'Flip a coin 10 times. Heads: 10 push-ups. Tails: 15 squats. No re-flips'],
    ['opening', 'Opening Theme', 50, 'train', 'Play your favorite anime opening or hype song and hold a plank until it ends. Drop to your knees if you must, but stay up'],
    ['stone', 'Wall of Stone', 75, 'train', 'Collect 5 minutes of wall sit in total, in as few rounds as you can'],
    ['shadow', 'Shadow Duel', 75, 'train', '5 rounds of 2 minutes shadow boxing, 1 minute of rest between. Keep your feet moving'],
    ['hang', 'Dead Hang Trial', 50, 'train', '3 dead hangs from a bar. Write down your best time and beat it next visit'],
    ['mark', 'Marked Target', 75, 'light', 'Pick one spot on a wall and hit it 30 times with a ball, 15 each foot. Count your misses'],
    ['feet', 'Thunder Feet', 75, 'light', '15 minutes of fast footwork: toe taps, inside-outside, sole rolls, both feet'],
    ['crane', 'Crane Stance', 50, 'light', 'Balance on one leg for 45 seconds, 3 times each side. Last round with your eyes closed'],
    ['patrol', 'Night Patrol', 50, '', 'A 25 minute walk with your phone in your pocket the whole time'],
    ['ally', 'Summon an Ally', 50, '', 'Call someone you have not talked to in a while. Ten minutes, no texting'],
    ['cleanse', 'Cleanse the Domain', 50, '', 'Set a 15 minute timer and reset your room. Stop when it rings'],
    ['scroll', 'Forbidden Scroll', 50, '', 'Read 20 pages of a real book'],
    // any time that day
    ['ten', 'Ten Thousand Steps', 75, 'light', 'Reach 10,000 steps before midnight'],
    ['stairs', 'No Elevators', 50, 'light', 'Take the stairs every single time today'],
    ['chef', 'New Recipe Unlocked', 75, '', 'Cook one high protein meal you have never made before'],
    ['party', 'Party Quest', 75, '', 'Train, walk or play with at least one other person today'],
    ['light', 'First Light', 50, '', 'Spend 10 minutes outside in daylight with no screen'],
    ['kindness', 'Hidden Kindness', 50, '', 'Do one good thing for someone and do not tell anyone about it'],
    ['record', 'Hunter’s Record', 50, '', 'Before bed, write down 3 wins from today, however small'],
    // only on a trip
    ['map', 'Uncharted Map', 75, 'light', 'Walk 30 minutes through a neighborhood you have never been in'],
    ['local', 'Local Legend', 50, '', 'Find one food this place is known for. Sit down and enjoy it, protein first'],
    ['view', 'Proof of Passage', 75, 'light', 'Find the best view of the day, do 20 squats there and take a photo'],
  ];
  const SOCCER_ONLY = ['weak', 'juggle', 'mark', 'feet'], HOME_ONLY = ['beast', 'weak', 'juggle', 'hang', 'mark', 'feet', 'chef'], TRIP_ONLY = ['map', 'local', 'view'];
  const QUICK = ['sprint', 'shuttle', 'push', 'core', 'weak', 'juggle', 'supple', 'chase', 'cards', 'coin', 'opening', 'stone', 'shadow', 'hang', 'mark', 'feet', 'crane', 'patrol', 'ally', 'cleanse', 'scroll'], GATE_HOURS = 2;
  const gateOpen = (b, hour) => !b.timed || (hour >= b.from && hour < b.from + GATE_HOURS);
  const clock = h => `${h % 12 || 12} ${h < 12 || h >= 24 ? 'AM' : 'PM'}`;
  // Same date, same answer every time the app opens. Everyone gets the same events on the same date.
  const hash = s => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
  const spin = (date, salt) => hash(salt + date + salt) >>> 7;

  // "None" or "all good except the occasional knock" is not an injury to work around; anything specific is.
  const HEALTHY = /^\s*(none|no|nope|nothing|n\/a|no injuries|all good|all good,? except (for )?(the |an |some )?(odd|occasional)\b.*)[\s.]*$/i;
  const injured = p => !!p.medical || !!(p.injuries && !HEALTHY.test(p.injuries));

  function bonus(p, days, date, depth = 3) {
    if (!running(date, p) || spin(date, 'gate') % 100 >= 50) return null;
    const type = typeOn(date, p, days), ram = fasting(date, p);
    const hurt = injured(p), match = playing(date, p, days) || playing(shift(date, 1), p, days) || type === 'soccer';
    // A cheat meal is only on the table when it has been earned: a real lifting day after a near-full day.
    const t = targetsOn(p, { ...days, [date]: { ...days[date], meal: false } }, date), before = [1, 2, 3, 4, 5, 6].map(n => shift(date, -n));
    // best timing: a lifting day that refills carbs for tomorrow's match or leg day, the leg day itself, or the last session before a rest day
    const next = shift(date, 1), timely = playing(next, p, days) || /^Lower/.test(workout(date, p, days)) || /^Lower/.test(workout(next, p, days)) || typeOn(next, p, days) === 'rest';
    // never where the days after cannot pay it back: fasting and trips
    const clear = [0, 1, 2, 3].every(n => !trip(shift(date, n), p) && !fasting(shift(date, n), p));
    const earned = clear && timely && /lift|double/.test(type) && !t.cheat && !t.noCut && !t.travelling && !!days[shift(date, -1)]
      && xpOn(p, days, shift(date, -1)) >= 80 && !penaltyDue(p, days, date) && !before.some(d => days[d]?.meal);
    const away = !!trip(date, p);
    // two in three events are timed gates: something that can be done inside two hours
    const timed = !hurt && spin(date, 'timed') % 3 !== 0, from_ = ram ? 20 : timed ? [12, 16, 18, 19][spin(date, 'hour') % 4] : 9;
    const pool = EVENTS.filter(([id, , , load]) => !(load && hurt) && !(SOCCER_ONLY.includes(id) && p.sport !== 'soccer')
      && !(load === 'hard' && (match || type === 'rest')) && !(load === 'train' && type === 'rest')
      && !(away ? HOME_ONLY : TRIP_ONLY).includes(id)
      && !(id === 'beast' && !/lift|double/.test(type)) && !(id === 'early' && ram) && QUICK.includes(id) === timed);
    // the meal is only ever the prize for a physically hard event
    // never the same event two days running (yesterday's cleared one, else what it would have been)
    const prev = shift(date, -1), last = days[prev]?.bonus?.id || (depth > 0 && bonus(p, days, prev, depth - 1)?.id);
    const seen = before.map(d => days[d]?.bonus?.id).filter(Boolean); // nor one cleared in the last six days, while others are left
    const without = (l, ids) => l.some(e => !ids.includes(e[0])) ? l.filter(e => !ids.includes(e[0])) : l, fresh = l => without(without(l, [last]), [last, ...seen]);
    const tough = fresh(pool.filter(e => e[3] === 'hard' || e[3] === 'train')), meal = earned && tough.length > 0, from = meal ? tough : fresh(pool);
    let choice = from[spin(date, 'pick') % from.length];
    // a relic can swap the event once: another from the same safe list, at the same hours
    if (days[date]?.power?.kind === 'swap') { const rest = from.filter(e => e !== choice); if (rest.length) choice = rest[spin(date, 'swap') % rest.length]; }
    const [id, name, xp, load, task] = choice;
    return { id, name, xp: meal ? 25 : xp, meal, timed, from: from_, task: ram && load ? `${task} (after iftar)` : task };
  }
  // What to show and log: once cleared, the stored event, so later changes cannot swap it.
  function eventOn(p, days, date) {
    const done = days[date]?.bonus, saved = done && EVENTS.find(e => e[0] === done.id);
    return saved ? { id: done.id, name: saved[1], task: saved[4], xp: done.xp, meal: !!done.meal } : bonus(p, days, date);
  }
  // The meal needs the challenge and the day's training. Call after anything on a day changes.
  function settle(p, days, date) {
    const d = days[date];
    if (!d) return;
    const meal = !!(d.bonus?.meal && d.trained && /lift|double/.test(typeOn(date, p, days)));
    if (meal || d.meal) d.meal = meal;
    // only ticks, never unticks: a manual tick without logged food must survive
    if (!d.protein && d.meals?.length && eatenOn(days, date).protein >= targetsOn(p, days, date).protein) d.protein = true;
  }
  // The XP is stored when cleared, so later edits to the list never rewrite history. It does not count toward a good day.
  const bonusXp = (days, keys) => keys.reduce((a, k) => a + (days[k].bonus?.xp || 0) + (days[k].special?.xp || 0) + (days[k].chest?.xp || 0) + (days[k].checkin?.xp || 0), 0);

  // Bosses: fixed days of the run. The day's own quest XP is the damage, so there is nothing extra to do or tick.
  // [day of the run, glyph, name, hp, xp, taunt]
  const BOSSES = [
    [14, '怠', 'Comfort', 75, 60, 'The part of you that wants to stay where it is easy.'],
    [24, '疑', 'Doubt', 75, 60, 'The part of you that says this will not last.'],
    [34, '飢', 'Craving', 80, 70, 'The part of you that wants it now and regrets it later.'],
    [45, '壁', 'The Wall', 85, 100, 'Halfway. This is where most people stop.'],
    [55, '逃', 'Excuses', 80, 70, 'The part of you that always has a good reason.'],
    [66, '疲', 'Fatigue', 80, 80, 'The part of you that says you have done enough.'],
    [77, '昔', 'The Old You', 85, 90, 'Everything you were before this started.'],
    [90, '影', 'Your Shadow', 85, 150, 'Day 90. The last thing in the way is you.'],
  ];
  // After day 90 one more comes every 11 days, in turn, until S rank.
  const LATER_BOSSES = [
    [0, '静', 'The Silence', 75, 70, 'Nobody is counting the days for you now.'],
    [0, '慢', 'Pride', 80, 80, 'The part of you that thinks the work is done.'],
    [0, '霧', 'The Fog', 75, 70, 'You cannot see the end from here. Walk anyway.'],
    [0, '甘', 'Sweet Talk', 80, 70, 'Just this once, it says. Every time.'],
    [0, '鏡', 'The Mirror', 80, 80, 'It shows you what is missing and hides what changed.'],
    [0, '夏', 'The Heat', 80, 80, 'Everything is harder in the heat. That includes quitting.'],
    [0, '重', 'The Last Pounds', 85, 90, 'They hold on longest because they know they are leaving.'],
    [0, '門', 'The Gatekeeper', 85, 100, 'It has never opened for someone in a hurry.'],
  ];
  const bossDay = (date, p) => {
    const n = dayNumber(date);
    if (n <= DAYS) return BOSSES.find(x => x[0] === n);
    return running(date, p) && (n - DAYS) % 11 === 0 ? LATER_BOSSES[((n - DAYS) / 11 - 1) % LATER_BOSSES.length] : undefined;
  };
  function bossOn(p, days, date) {
    const b = bossDay(date, p);
    if (!b) return null;
    const hit = xpOn(p, days, date);
    return { glyph: b[1], name: b[2], hp: b[3], xp: b[4], taunt: b[5], hit, left: Math.max(0, b[3] - hit), beaten: hit >= b[3] };
  }
  const bossXp = (p, days, keys) => keys.reduce((a, k) => { const b = bossOn(p, days, k); return a + (b?.beaten ? b.xp : 0); }, 0);

  // One-time events: some on a day of the run, some on a day of the year, plus each full moon.
  // [id, glyph, name, xp, task]
  const ON_DAY = {
    30: ['third', '写', 'The First Third', 75, 'Day 30. Take a progress photo in the same light and spot you will use on day 60 and day 90'],
    60: ['second', '写', 'The Second Third', 75, 'Day 60. Same light, same spot, second progress photo. Put it next to the first one'],
  };
  const ON_DATE = {
    '12-21': ['solstice', '夜', 'The Longest Night', 75, 'Around now the nights are the longest of the year up north. Take a 10 minute walk in the dark, then write one line: what do you want the light to find when it comes back?'],
    '12-31': ['lastlight', '暮', 'Last Light', 50, 'Before midnight, write down the best thing you did this year and one thing you are leaving in it'],
    '01-01': ['newarc', '始', 'New Arc', 75, 'First day of the year. Move for 20 minutes before you open any social app, then name this arc'],
    '06-21': ['midsummer', '陽', 'The Longest Day', 75, 'Around now the days are the longest of the year up north. Be outside for 30 minutes after dinner, no headphones'],
  };
  const MOON = ['moon', '月', 'Full Moon Hunt', 50, 'The moon is full tonight, or within a day of it. Go outside, find it, and walk under it for 15 minutes'];
  // average length of a lunar month, counted from the full moon of 2000-01-21; within about a day
  const MONTH = 29.530588, fullMoon = date => { const n = (day(date) - (Date.UTC(2000, 0, 21) / 864e5) - 0.2) / MONTH; return Math.floor(n + 1 / MONTH) > Math.floor(n); };
  function specialFor(p, date) {
    if (!running(date, p)) return null;
    if (p?.ramadan && date === shift(RAMADAN[0], -1)) return ['eve', '宵', 'The Night Before', 50, 'The fast is about to begin. Set out your suhoor and choose the days you will train'];
    if (p?.ramadan && date === shift(RAMADAN[1], 1)) return ['feast', '祝', 'The Feast', 75, 'You made it through the month. Share a meal with people you love and take one photo together'];
    return ON_DAY[dayNumber(date)] || ON_DATE[date.slice(5)] || (fullMoon(date) ? MOON : null);
  }
  function specialOn(p, days, date) {
    const s = specialFor(p, date);
    return s ? { id: s[0], glyph: s[1], name: s[2], xp: days[date]?.special?.xp || s[3], task: s[4], done: !!days[date]?.special } : null;
  }

  // Sealed chests: some days hold one. Three cleared quests break the seal; inside is a relic not owned yet.
  // [id, glyph, name, rarity 0-2, story]
  const RARITY = [['Common', 10], ['Rare', 20], ['Legendary', 40]], CHEST_QUESTS = 3;
  const RELICS = [
    ['lantern', '灯', 'Lantern of the First Day', 0, 'It only lights the next step. That was always enough.'],
    ['bell', '鈴', 'Cracked Bell', 0, 'It rings when you are about to make an excuse.'],
    ['boots', '靴', 'Worn Boots', 0, 'Whoever wore these did not stop when it rained.'],
    ['thread', '糸', 'Red Thread', 0, 'Tied to the people who want you to win.'],
    ['stone', '石', 'River Stone', 0, 'Smooth because the river came back every day.'],
    ['talisman', '札', 'Blank Talisman', 0, 'The words appear once you have earned them.'],
    ['bowl', '椀', 'Empty Bowl', 0, 'A reminder that strength is also built at the table.'],
    ['key', '鍵', 'Rusted Key', 0, 'It fits a door you walked past in week one.'],
    ['feather', '羽', 'Crow Feather', 0, 'The crow says it is not his. The crow is lying.'],
    ['inkstone', '墨', 'Dry Inkstone', 0, 'Your story is only half written on it.'],
    ['water', '水', 'Pilgrim’s Water', 0, 'Never runs out for someone who keeps walking.'],
    ['rope', '縄', 'Frayed Rope', 0, 'It held. It always holds a little longer than you think.'],
    ['mask', '面', 'Split Mask', 1, 'One half smiles, one half means it.'],
    ['mirror', '鏡', 'Black Mirror', 1, 'Shows you three months from now, if you keep going.'],
    ['blade', '刀', 'Unnamed Blade', 1, 'It is waiting to hear what you call yourself.'],
    ['crown', '冠', 'Crown of the Idle', 1, 'Heavy, comfortable and worth nothing.'],
    ['bone', '骨', 'Dragon Bone', 1, 'Dense from carrying more than it should have.'],
    ['fang', '牙', 'Wolf Fang', 1, 'From the one who hunted alone, then learned not to.'],
    ['thunder', '雷', 'Bottled Thunder', 1, 'Open it on the first sprint. Not before.'],
    ['moon', '月', 'Moon Shard', 1, 'Cold in the hand, bright on the nights you train late.'],
    ['shadow', '影', 'Your Own Shadow', 2, 'It used to walk ahead of you. Now it follows.'],
    ['dragon', '龍', 'Sleeping Dragon', 2, 'It opened one eye when you did not skip.'],
    ['flame', '炎', 'The Cold Flame', 2, 'Motivation burns out. This does not.'],
    ['seal', '王', 'Seal of the Last Day', 2, 'Only pressed into the hands of those who finish what they start.'],
  ];
  const relic = r => ({ id: r[0], glyph: r[1], name: r[2], rarity: RARITY[r[3]][0], level: r[3], xp: RARITY[r[3]][1], story: r[4] });
  const relics = days => Object.keys(days).sort().filter(d => days[d].chest?.id).map(d => ({ ...relic(RELICS.find(r => r[0] === days[d].chest.id) || RELICS[0]), date: d }));
  function chestOn(p, days, date) {
    const got = days[date]?.chest;
    if (got) { const r = RELICS.find(x => x[0] === got.id); const c = RELICS.find(x => x[0] === got.recharge); return { open: true, ready: true, need: 0, item: r ? relic(r) : null, recharge: c ? relic(c) : null, xp: got.xp }; }
    if (!running(date, p) || bossDay(date, p) || spin(date, 'chest') % 100 >= 45) return null;
    const cleared = questsOn(p, days, date).filter(q => q.done).length, need = Math.max(0, CHEST_QUESTS - cleared);
    const owned = new Set(relics(days).map(r => r.id)), left = RELICS.filter(r => !owned.has(r[0]));
    const roll = spin(date, 'rarity') % 100, want = roll < 55 ? 0 : roll < 88 ? 1 : 2;
    const pool = [want, 1, 0, 2].map(l => left.filter(r => r[3] === l)).find(l => l.length), item = pool ? relic(pool[spin(date, 'relic') % pool.length]) : null;
    // every relic found: the chest gives a spent power back instead
    const spent = item ? [] : RELICS.filter(r => POWERS[r[0]] && owned.has(r[0]) && charges(days, r[0]) < 1);
    return { open: false, ready: !need, need, item, recharge: spent.length ? relic(spent[spin(date, 'relic') % spent.length]) : null, xp: item ? item.xp : 20 };
  }

  // Six relics can do something, once each: the day's power is saved on that day as { id, kind }. One power a day.
  const POWERS = { stone: 'shield', rope: 'shield', key: 'swap', mask: 'swap', thunder: 'double', flame: 'double' };
  const POWER_TEXT = {
    shield: 'Saves your streak from yesterday’s miss. A penalty quest still has to be paid.',
    swap: 'Swaps today’s bonus event for a different one.',
    double: 'Doubles today’s quest XP, up to 100 extra. It does not count toward bosses.',
  };
  function charges(days, id) {
    let n = 0;
    for (const d of Object.values(days)) n += (d.chest?.id === id) + (d.chest?.recharge === id) - (d.power?.id === id);
    return n;
  }
  // '' when it can be used now, otherwise the reason in plain words. hour is the local clock.
  function powerBlock(p, days, date, id, hour) {
    const kind = POWERS[id], y = shift(date, -1), before = shift(date, -2);
    if (!kind) return 'This relic has no power.';
    if (charges(days, id) < 1) return 'Its power is spent.';
    if (!running(date, p)) return 'The run is over.';
    if (days[date]?.power) return 'You already used a power today.';
    if (kind === 'shield') {
      if (y < START || xpOn(p, days, y) >= 50 || days[y]?.shield) return 'Your streak is safe. Use it the day after a miss.';
      if (xpOn(p, days, before) < 50 && !days[before]?.shield) return 'There was no streak to save yesterday.';
    }
    if (kind === 'swap') {
      const b = bonus(p, days, date);
      if (!b || days[date]?.bonus) return days[date]?.bonus ? 'Today’s bonus event is already cleared.' : 'There is no bonus event today.';
      if (b.timed && hour >= b.from + GATE_HOURS) return 'Today’s gate has already closed.';
      if (bonus(p, { ...days, [date]: { ...days[date], power: { id, kind } } }, date)?.id === b.id) return 'There is nothing to swap it with today.';
    }
    return '';
  }
  // Uses it and returns the dates that changed, or null when it is not allowed.
  function usePower(p, days, date, id, hour) {
    if (powerBlock(p, days, date, id, hour)) return null;
    const kind = POWERS[id], y = shift(date, -1);
    days[date] = { ...days[date], power: { id, kind } };
    if (kind !== 'shield') return [date];
    days[y] = { ...days[y], shield: id };
    return [y, date];
  }
  const powerXp = (p, days, keys) => keys.reduce((a, k) => a + (days[k].power?.kind === 'double' ? Math.min(100, xpOn(p, days, k)) : 0), 0);

  // Weekly check-in: opens on Sunday, stays through Monday, saved on the Sunday. Never a penalty for skipping.
  const CHECKIN_XP = 40;
  const checkinDate = (date, p) => { const w = weekday(date), d = w === 0 ? date : w === 1 ? shift(date, -1) : null; return d && running(d, p) ? d : null; };

  // Every logged match, newest first, and the totals.
  function season(days) {
    const list = Object.keys(days).filter(d => days[d].match).sort().reverse().map(date => ({ date, ...days[date].match })), sum = k => list.reduce((a, m) => a + (+m[k] || 0), 0);
    const legs = list.filter(m => m.legs);
    return { list, played: list.length, min: sum('min'), goals: sum('goals'), assists: sum('assists'), legs: legs.length ? Math.round(legs.reduce((a, m) => a + m.legs, 0) / legs.length * 10) / 10 : null };
  }
  const fights = (p, days, today) => Object.keys(days).sort().filter(d => d <= today).map(d => ({ date: d, ...bossOn(p, days, d) })).filter(b => b.name);

  // The next boss or special within a few days, so there is something to look forward to.
  function horizon(p, days, date, within = 5) {
    for (let i = 1; i <= within; i++) {
      const d = shift(date, i), b = bossOn(p, days, d), s = specialOn(p, days, d);
      if (b || s) return { days: i, boss: !!b, glyph: (b || s).glyph, name: b ? b.name : s.name };
    }
    return null;
  }
  // S rank waits for the goal weight, judged by the trend and never by one light morning.
  // Where the plan has no cut (medical flag, goal not below the start, already lean), XP alone is enough.
  function gate(p, days, date) {
    const start = Math.max(+p.weightLb || 0, weights(days)[0]?.lb || 0), now = weightOn(p, days, date), goal = +p.goalLb || 0;
    const bmi = now * 0.45359237 / (p.heightIn * 0.0254) ** 2;
    const free = !!p.medical || p.age < 18 || !goal || goal >= start || bmi < 20, left = free ? 0 : Math.max(0, Math.round((now - goal - 0.5) * 10) / 10);
    return { open: !left, left, start, now, goal, free };
  }
  function rank(xp, { open = true, left = 0, crowned = false } = {}) {
    let i = 0;
    while (i + 1 < RANKS.length && xp >= RANKS[i + 1][2]) i++;
    const top = RANKS.length - 1;
    if (crowned) i = top;
    else if (i === top && !open) return { letter: RANKS[top - 1][0], title: RANKS[top - 1][1], level: top - 1, next: 0, pct: 1, final: true, lb: left };
    const next = RANKS[i + 1];
    return { letter: RANKS[i][0], title: RANKS[i][1], level: i, next: next ? next[2] - xp : 0, pct: next ? (xp - RANKS[i][2]) / (next[2] - RANKS[i][2]) : 1 };
  }

  // Badges only read totals that never go down, so a missed day cannot take a reward back.
  // [id, name, stat, need, reward, what to do]
  const BADGES = [
    ['spark', 'First Spark', 'trained', 3, 'loot', 'Finish 3 workouts or sport days'],
    ['week', 'Six Seals', 'good', 6, 'cheat', 'Have 6 days with 50+ XP'],
    ['iron', 'Iron Pact', 'trained', 12, 'loot', 'Finish 12 workouts or sport days'],
    ['chain', 'Unbroken Chain', 'best', 10, 'cheat', 'Reach a 10 day streak'],
    ['oath', 'Scale Oath', 'weighs', 30, 'loot', 'Weigh in 30 times'],
    ['blood', 'Protein Blood', 'protein', 30, 'cheat', 'Hit protein on 30 days'],
    ['cut1', 'First Cut', 'lost', 5, 'loot', 'Bring your trend weight down 5 lb'],
    ['fiend', 'Training Fiend', 'trained', 40, 'cheat', 'Finish 40 workouts or sport days'],
    ['domain', 'Domain Held', 'best', 30, 'loot', 'Reach a 30 day streak'],
    ['cut2', 'Second Cut', 'lost', 10, 'loot', 'Bring your trend weight down 10 lb'],
    ['ascend', 'Ascension', 'good', 70, 'loot', 'Have 70 days with 50+ XP'],
  ];
  const badges = (stats, noCut) => BADGES.filter(b => !(noCut && b[2] === 'lost' && (stats.lost || 0) < b[3])) // an earned one stays
    .map(([id, name, stat, need, reward, how]) => ({ id, name, need, reward, how, have: Math.min(need, Math.floor(stats[stat] || 0)), earned: (stats[stat] || 0) >= need }));
  function bestStreak(dates) {
    let best = 0, n = 0, prev = null;
    for (const d of [...dates].sort()) { n = prev && shift(prev, 1) === d ? n + 1 : 1; prev = d; best = Math.max(best, n); }
    return best;
  }

  // One place turns stored data into the day's plan, so the app and the daily run never disagree.
    const weights = days => Object.keys(days).sort().filter(d => days[d].weight).map(d => ({ date: d, lb: +days[d].weight }));
  // the smoothed trend, not one morning's reading: salt and water must not move the calorie limit
  const weightOn = (p, days, date) => { const w = trend(weights(days).filter(x => x.date <= date)); return w.length ? Math.round(w[w.length - 1].trend * 10) / 10 : +p.weightLb; };
  // A cheat meal (the extra allowance plus anything over it) is paid back a little at a time
  // over the next six days, on whichever of them have room above the floor.
  function owedOn(p, days, date) {
    const back = [1, 2, 3, 4, 5, 6].find(n => days[shift(date, -n)]?.meal);
    if (!back) return 0;
    const d = shift(date, -back), t = targetsOn(p, days, d);
    let left = t.meal + Math.max(0, eatenOn(days, d).kcal - t.kcal);
    left = Math.min(left, 600);
    for (let x = shift(d, 1); x < date; x = shift(x, 1)) left -= targetsOn(p, days, x).payback;
    return Math.max(0, Math.min(200, left));
  }
  const targetsOn = (now, days, date) => {
    const learned = learnedBurn(now, days, date), p = then(now, date); // the rough 150 step is only for when food is not fully logged
    return targets(p, weightOn(p, days, date), date, typeOn(date, p, days), learned !== null ? 0 : adjustment(weights(days), p, date, Object.keys(days).filter(d => days[d].cheat || days[d].meal), Object.keys(days).filter(d => days[d].creatine).sort()[0]), !!days[date]?.cheat, !!days[date]?.meal, playing(date, p, days) || playing(shift(date, 1), p, days) ? 0 : owedOn(p, days, date), learned || 0, days[date]?.match?.min);
  };
  const questsOn = (p, days, date) => quests(days[date] || {}, targetsOn(p, days, date));
  // XP never depends on the calorie numbers, so skip working them out (this runs for every day, many times).
  const xpOn = (now, days, date) => {
    const p = then(now, date), d = days[date] || {}, away = !!trip(date, p);
    return quests(d, { type: typeOn(date, p, days), cheat: !!d.cheat && !away, travelling: away, creatine: !!p.creatine }).reduce((a, q) => a + (q.done ? q.xp : 0), 0);
  };
  function progress(p, days, today) {
    const keys = Object.keys(days).filter(d => d >= START && d <= today), count = f => keys.filter(k => f(days[k])).length;
    const good = keys.filter(k => xpOn(p, days, k) >= 50), line = trend(weights(days).filter(w => w.date >= START)).map(x => x.trend);
    const xp = Math.max(0, keys.reduce((a, d) => a + xpOn(p, days, d), 0) + bonusXp(days, keys) + bossXp(p, days, keys) + powerXp(p, days, keys) - lostXp(p, days, today));
    const list = badges({
      good: good.length, best: bestStreak([...good, ...keys.filter(k => days[k].shield && !good.includes(k))]), trained: count(d => d.trained), weighs: count(d => d.weight), protein: count(d => d.protein),
      lost: line.length ? line[0] - Math.min(...line) : 0,
    }, targetsOn(p, days, today).noCut);
    const cheats = list.filter(b => b.earned && b.reward === 'cheat').length - Object.keys(days).filter(d => days[d].cheat).length;
    return { xp, rank: rank(xp, { ...gate(p, days, today), crowned: !!p.sRank && p.sRank <= today }), badges: list, cheats };
  }

  // Only food the person said they ate counts, never a lookup they were just asking about.
  function eatenOn(days, date) {
    const list = days[date]?.meals || [];
    return { list, kcal: list.reduce((a, m) => a + m.kcal, 0), protein: list.reduce((a, m) => a + m.protein, 0) };
  }

  // A logged food eaten in part (half the mandi): calories and protein follow the portion. The full amount stays in base,
  // so the portion can be changed again or set back to 1 without drift. Meals without a portion read exactly as before.
  const PORTIONS = [0.5, 0.75, 1, 1.5];
  function portion(m, f) {
    if (!m || !PORTIONS.includes(f)) return m;
    const base = m.base || { kcal: m.kcal, protein: m.protein }, out = { ...m };
    delete out.base; delete out.portion;
    if (f === 1) return { ...out, kcal: base.kcal, protein: base.protein };
    return { ...out, base, portion: f, kcal: Math.round(base.kcal * f), protein: Math.round(base.protein * f) };
  }

  // Protein catch-up: from 5 PM (7 PM in Ramadan, after iftar), when 20+ g protein is still to go, offer up to 3 foods eaten in
  // the last two weeks that are mostly protein and fit inside the calories left, kitchen first. Never anything that goes over the limit.
  function catchUp(p, days, date, hour, t) {
    const e = eatenOn(days, date), short = t.protein - e.protein, left = t.kcal - e.kcal, none = { short: Math.max(0, short), left, list: [] };
    if (hour === null || hour === undefined || hour < (t.ramadan ? 19 : 17) || short < 20 || left < 100) return none;
    const words = s => String(s).toLowerCase().match(/[a-z0-9]+/g) || [];
    const have = (p?.pantry || []).filter(x => x.have && x.name).map(x => String(x.name).toLowerCase());
    const inKitchen = name => { const n = String(name).toLowerCase(), b = words(n); return have.some(h => n.includes(h) || h.includes(n.trim()) || words(h).filter(w => w.length > 3 && b.includes(w)).length >= 2); };
    const found = {};
    for (let n = 0; n <= 14; n++) for (const m of eatenOn(days, shift(date, -n)).list) {
      const key = String(m.name || '').trim().toLowerCase();
      if (!key || !(m.kcal > 0) || !(m.protein >= 15) || m.protein * 4 < m.kcal * 0.35 || m.kcal > left) continue;
      const x = found[key] || (found[key] = { name: String(m.name).trim(), kcal: m.kcal, protein: m.protein, times: 0, kitchen: inKitchen(m.name) });
      x.times++;
    }
    const list = Object.values(found).sort((a, b) => (b.kitchen - a.kitchen) || (b.protein / b.kcal - a.protein / a.kcal) || (b.times - a.times)).slice(0, 3);
    return { short, left, list };
  }

  // Foods worth offering again: eaten in the last two weeks, best first by how recent, how often and how close to this hour.
  // hour is null when filling in an earlier day. shortcut: only the same name counts as the same meal, match on words if the list fills with near-twins
  function again(days, date, hour, max = 5) {
    const had = new Set(eatenOn(days, date).list.map(m => m.name.trim().toLowerCase())), found = {};
    for (let n = 1; n <= 14; n++) {
      const d = shift(date, -n);
      for (const m of eatenOn(days, d).list) {
        const key = m.name.trim().toLowerCase(), gap = hour === null || m.at === undefined ? null : Math.abs(m.at - hour);
        if (had.has(key) || !(m.kcal > 0)) continue;
        const x = found[key] || (found[key] = { name: m.name, kcal: m.kcal, protein: m.protein, at: m.at, last: d, score: 0 });
        x.score += 0.85 ** n * (gap === null ? 0.5 : gap <= 2.5 ? 1 : 0.2);
      }
    }
    return Object.values(found).sort((a, b) => b.score - a.score).slice(0, max);
  }

  // Groceries: what was asked for, what is on the list, what is in the kitchen. One record per food, kept after it runs out.
  // need = add to the list, got = bought, out = used up, drop = off the list, list = suggested by the app
  function stock(p, op, items, date) {
    const key = s => s.trim().toLowerCase().replace(/s$/, '');
    p.pantry = p.pantry || [];
    let done = 0;
    for (const item of items) {
      let x = p.pantry.find(y => key(y.name) === key(item.name));
      if (!x) {
        if (op === 'out' || op === 'drop') continue;
        p.pantry.push(x = { name: item.name.trim().slice(0, 60) });
      }
      if (op === 'need') { x.want = x.mine = true; x.asked = (x.asked || 0) + 1; }
      else if (op === 'list') { x.want = true; x.amount = item.amount; x.section = item.section; }
      else if (op === 'got') { delete x.want; delete x.mine; x.have = date; x.bought = (x.bought || 0) + 1; }
      else if (op === 'out') delete x.have;
      else { delete x.want; delete x.mine; if (!x.asked && !x.bought) x.passed = (x.passed || 0) + 1; }
      done++;
    }
    // keep the memory small: let go of the oldest things that were only ever suggested
    while (p.pantry.length > 200) { const i = p.pantry.findIndex(x => !x.want && !x.have && !x.bought && !x.asked); p.pantry.splice(Math.max(0, i), 1); }
    return done;
  }
  // What to say after food is logged. e = eaten today, hour = local clock. diet: what this person leaves out.
  function nudge(t, e, hour, diet = []) {
    const left = t.kcal - e.kcal, short = Math.max(0, t.protein - e.protein), no = x => diet.includes(x), plants = no('meat') && no('fish');
    const big = !no('meat') ? '6 oz chicken breast (about 280 cal, 53 g protein)' : !no('fish') ? 'two cans of tuna in water (about 220 cal, 48 g protein)' : no('soy') ? 'two scoops of protein powder and a cup of lentils (about 470 cal, 66 g protein)' : 'a big tofu stir-fry with edamame (about 450 cal, 45 g protein)';
    const mid = !no('dairy') ? 'a Greek yogurt bowl with berries (about 200 cal, 25 g protein)' : !no('fish') ? (no('gluten') ? 'a can of tuna with a little rice (about 210 cal, 26 g protein)' : 'a can of tuna on toast (about 200 cal, 28 g protein)') : 'a cup and a half of lentils (about 340 cal, 27 g protein)';
    const small = plants && no('dairy') ? 'a plant protein shake (about 120 cal, 22 g protein)' : no('dairy') ? 'a dairy-free protein shake (about 120 cal, 22 g protein)' : 'a protein shake (about 120 cal, 24 g protein)';
    const picks = [[45, plants ? 470 : 280, big], [25, plants ? 340 : 250, mid], [0, 120, small]], pick = picks.find(([min, kcal]) => short >= min && kcal <= left) || picks[2];
    if (left < 0) return t.gain ? `You hit your calories for today. ${short ? `${short} g of protein still to go.` : 'Protein is done too.'}`
      : `You are ${-left} calories over. ${short > 30 ? 'If you eat again, keep it to lean protein like a shake.' : 'Call it for food today.'} Tomorrow is a normal day, so do not skip meals.`;
    if (left < 150 && !t.gain) return short > 20 ? `Only ${left} calories left and ${short} g protein to go: finish with ${small}.` : 'You are at your limit. Water or tea from here.';
    if (!short) return `Protein is done. ${left} calories left, spend them how you like.`;
    if (short * 100 / left > 12) return `Eat more protein: ${short} g to go with ${left} calories left. Have ${pick[2]} and keep the rest lean.`;
    const day = !t.ramadan && !t.cheat; // the clock means nothing on a fast
    if (day && !t.gain && hour < 17 && e.kcal > t.kcal * 0.65) return `Dial it back at dinner: ${left} calories left. Lean protein and vegetables, easy on oil, bread and rice.`;
    if (day && e.protein < t.protein * (hour < 12 ? 0 : hour < 16 ? 0.3 : hour < 20 ? 0.5 : 0.75)) return `You are behind on protein: ${short} g to go. Next, have ${pick[2]}.`;
    if (day && hour >= 20 && left > 500) return `You still have ${left} calories. Eat a proper meal; going far under costs muscle.`;
    return `On track: ${left} calories and ${short} g protein to go. Aim for ${Math.min(short, 40)} g in your next meal.`;
  }

  // A plain read of the seven days ending on a date: what happened, and the one thing worth fixing. Missing logs mean unknown, not zero.
  // open: today, still being lived, so its half-logged food and undone training say nothing yet.
  function review(p, days, end, feel, open) {
    const list = Array.from({ length: 7 }, (_, i) => shift(end, i - 6)).filter(d => d >= START), avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
    const fed = list.filter(d => d !== open && eatenOn(days, d).kcal), ate = avg(fed.map(d => eatenOn(days, d).kcal)), limit = avg(fed.map(d => targetsOn(p, days, d).kcal));
    const protein = avg(fed.map(d => eatenOn(days, d).protein)), goal = avg(fed.map(d => targetsOn(p, days, d).protein)), sleeps = list.map(d => +days[d]?.sleep).filter(Boolean), sleep = avg(sleeps);
    const planned = list.filter(d => typeOn(d, then(p, d), days) !== 'rest' && (d !== open || days[d]?.trained)).length, trained = list.filter(d => typeOn(d, then(p, d), days) !== 'rest' && days[d]?.trained).length;
    const weighed = weights(days).filter(w => w.date <= end), t = targetsOn(p, days, end), before = weighed.some(w => w.date <= shift(end, -6) && w.date >= shift(end, -11)); // after a break, months of change are not this week's
    const moved = before && weighed.some(w => w.date > shift(end, -7)) ? weightOn(p, days, end) - weightOn(p, days, shift(end, -7)) : null, pct = moved === null ? 0 : moved / weightOn(p, days, end) * 100;
    const facts = [
      moved === null ? 'Not enough weigh-ins yet to see where your weight is going.' : `Your trend weight went ${Math.abs(moved) < 0.15 ? 'nowhere' : `${moved < 0 ? 'down' : 'up'} ${Math.abs(moved).toFixed(1)} lb`} this week.`,
      planned ? `You trained on ${trained} of ${planned} planned day${planned === 1 ? '' : 's'}.` : '',
      ate === null ? 'No finished day has food logged yet.' : `On ${fed.length} logged day${fed.length === 1 ? '' : 's'} you averaged ${Math.round(ate)} calories against ${Math.round(limit)}, and ${Math.round(protein)} g protein against ${Math.round(goal)}.`,
      sleep === null ? '' : `Sleep averaged ${(Math.round(sleep * 10) / 10)} hours.`,
    ].filter(Boolean);
    const fix = feel?.energy <= 2 && feel?.hunger >= 4 ? 'You are running low and hungry. Protect sleep, eat your full calories, and take the lighter version of a workout if you need it.'
      : feel?.sore >= 5 ? 'You are wrecked. Drop one set from every exercise next week and let your body catch up.'
        : moved !== null && !t.noCut && pct < -1.2 && list.length > 6 && dayNumber(end) > 14 ? 'You are losing fast. Eat up to your calorie number every day so the weight you lose is not muscle.'
          : fed.length < 4 ? 'Log your food on at least 5 days. Everything else gets easier to steer once the app can see it.'
            : weighed.filter(w => w.date > shift(end, -7)).length < 3 ? 'Weigh in on at least 4 mornings. One reading means little, a trend tells the truth.'
              : protein < goal * 0.85 ? `Protein is the gap. Add one more serving a day, about ${Math.round(Math.min(40, goal - protein))} g.`
                : trained < planned * 0.7 ? 'Show up more. Do the short version on the days you do not feel like it: three exercises, two sets each.'
                  : sleep !== null && sleep < 6.7 ? 'Go to bed 30 minutes earlier. Short sleep makes you hungrier and costs muscle.'
                    : !t.noCut && ate > limit * 1.07 ? 'You are eating a bit over. Measure oil, sauces and drinks first; that is where it hides.'
                      : t.gain && ate < limit * 0.93 ? 'You are eating under your number, so there is little to build with. Add a snack every day.'
                        : 'Change nothing. This is working, so do the same week again.';
    return { facts: facts.join(' '), fix };
  }

  const api = { running, gate, bossDay, fights, POWERS, POWER_TEXT, charges, powerBlock, usePower, CHECKIN_XP, checkinDate, season, RANKS, BOSSES, bossOn, specialOn, RELICS, RARITY, relics, chestOn, horizon, injured, catchUp, PORTIONS, portion, typeOn, again, stock, moves, learnedBurn, nudge, owedOn, GATE_HOURS, gateOpen, clock, EVENTS, eventOn, bonus, settle, eatenOn, playing, penaltyDue, penaltyQuest, PENALTY_XP, progress, questsOn, xpOn, weights, weightOn, targetsOn, badges, bestStreak, get START() { return START; }, get RAMADAN() { return RAMADAN; }, setStart, changed, then, SPORTS, sportOf, review, options, DAYS, DEFAULT_TRIPS, day, dayNumber, weekday, trip, fasting, dayType, targets, trend, adjustment, quests, rank, shift, workout, PROGRAM, MINIMUM, swap };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(this);

// The Science screen: why the plan is what it is.
// Loads after app.js and uses its state and helpers. Every study here was read (abstract) before it was cited.
(() => {
  // key: [short name, what it was, DOI or link]
  const STUDIES = {
    garthe: ['Garthe 2011', 'trial, 24 elite athletes', '10.1123/ijsnem.21.2.97'],
    murphy: ['Murphy 2022', 'pooled trials', '10.1111/sms.14075'],
    witard: ['Witard 2019', 'review', '10.1123/ijsnem.2018-0267'],
    leidy: ['Leidy 2015', 'review', '10.3945/ajcn.114.084038'],
    whittaker: ['Whittaker 2021', '6 trials, 206 men', '10.1016/j.jsbmb.2021.105878'],
    hulton: ['Hulton 2022', 'review, male soccer players', '10.3390/nu14030657'],
    fernandes: ['Fernandes 2020', 'review, elite players', '10.1007/s13668-020-00338-w'],
    kreitzman: ['Kreitzman 1992', '11 people on a very low calorie diet', '10.1093/ajcn/56.1.292S'],
    damas: ['Damas 2016', '10 young men', '10.1113/JP272472'],
    trexler: ['Trexler 2014', 'review, athletes', '10.1186/1550-2783-11-7'],
    peos: ['Peos 2021', '26 trained athletes', '10.1371/journal.pone.0247292'],
    correia: ['Correia 2021', '66 studies', '10.3389/fnut.2020.625240'],
    keenan: ['Keenan 2020', '8 studies', '10.3390/nu12082349'],
    often: ['Schoenfeld 2016', '10 studies', '10.1007/s40279-016-0543-8'],
    equal: ['Schoenfeld 2019', '25 studies', '10.1080/02640414.2018.1555906'],
    pelland: ['Pelland 2026', '67 studies', '10.1007/s40279-025-02344-w'],
    robinson: ['Robinson 2024', 'pooled studies, exploratory', '10.1007/s40279-024-02069-2'],
    plotkin: ['Plotkin 2022', 'trial, 43 trained people', '10.7717/peerj.14142'],
    schumann: ['Schumann 2022', '43 studies', '10.1007/s40279-021-01587-7'],
    lundberg: ['Lundberg 2022', '15 studies', '10.1007/s40279-022-01688-x'],
    silva: ['Silva 2018', '77 studies, 1,105 players', '10.1007/s40279-017-0798-8'],
    milanovic: ['Milanović 2015', '17 studies', '10.1007/s40279-015-0361-4'],
    thapa: ['Thapa 2021', '10 studies, male players', '10.3389/fpsyg.2020.627869'],
    vandyk: ['van Dyk 2019', '15 studies, 8,459 athletes', '10.1136/bjsports-2018-100045'],
    thorborg: ['Thorborg 2017', '6 trials, soccer players', '10.1136/bjsports-2016-097066'],
    nedelec: ['Nédélec 2013', 'review, soccer recovery', '10.1007/s40279-012-0002-0'],
    eales: ['Eales 2016', '22 papers', '10.1038/ijo.2015.202'],
    onni: ['Onni 2025', 'review of reviews', 'https://consensus.app/papers/details/w:5dd9eb7e-12f7-48c2-a242-a161fd9b16bd/'],
    kreider: ['Kreider 2017', 'expert position paper', '10.1186/s12970-017-0173-z'],
    nedeltcheva: ['Nedeltcheva 2010', '10 people', '10.7326/0003-4819-153-7-201010050-00006'],
  };
  const url = at => (at.startsWith('https://') ? at : `https://doi.org/${at}`);
  const link = (at, text) => `<a href="${esc(url(at))}" target="_blank" rel="noopener">${esc(text)}</a>`;
  const PROOF = { strong: 'Strong: many studies agree', fair: 'Fair: some studies, or not quite people like you', weak: 'Weak: small or early studies' };
  // one point: the claim is the line you tap, the reasons and studies are inside
  const point = (id, claim, proof, keys, body) => `<details class="point" id="sci-${id}"><summary>${claim}</summary><p>${body}</p>
    <p class="small soft">${PROOF[proof]}. ${keys.map(k => `${link(STUDIES[k][2], STUDIES[k][0])} (${STUDIES[k][1]})`).join('; ')}</p></details>`;

  // ---------- what the body is doing, by date ----------
  function phases() {
    const p = state.profile, last = E.shift(E.START, E.DAYS - 1), [ram, eid] = E.RAMADAN, at = n => E.shift(E.START, n - 1);
    const list = targetsFor(today()).noCut ? [
      { from: at(1), to: at(21), name: 'Your muscles settle in', proof: 'weak', keys: ['damas'],
        body: 'New exercises cause soreness and small muscle damage. In young men this was worst in week 1, lower by week 3 and tiny by week 10, and only then did the repair work line up with growth. So sore does not mean growing. The more you have trained before, the less of this you get.' },
      { from: at(22), to: last, name: 'Building', proof: 'fair', keys: ['damas', 'often'],
        body: 'With steady training, enough food and enough protein, muscle comes slowly, over months. The scale says little about it from week to week, so judge this part by your lifts, your waist and your photos.' },
      { from: at(91), to: '', name: 'The long road', proof: 'fair', keys: ['often'],
        body: 'Day 90 is behind you. The same things keep working: train each muscle about twice a week, add a rep or a little weight when you can, eat and sleep enough.' },
    ] : [
      { from: at(1), to: at(7), name: 'Water drops first', proof: 'fair', keys: ['kreitzman'],
        body: 'Eating less drains some of your stored carbs (glycogen). Each gram is stored with 3 to 4 parts water, so the scale can fall fast this week. Most of that quick drop is water, not fat. It also works backwards: a salty or carb-heavy day can add pounds overnight that are not fat.' },
      { from: at(8), to: at(21), name: 'Your muscles settle in', proof: 'weak', keys: ['damas', 'kreider'],
        body: 'New exercises cause soreness and small muscle damage. In young men this was worst in week 1, lower by week 3 and tiny by week 10, and only then did the repair work line up with growth. So sore does not mean growing. The more you have lifted before, the less of this you get. ' + (p.creatine ? ' Creatine can also hold some extra water in your muscles about now.' : '') },
      { from: at(22), to: p.ramadan ? E.shift(ram, -1) : last, name: 'The steady cut', proof: 'fair', keys: ['trexler', 'garthe'],
        body: 'This is where most of the fat goes. Your body also pushes back: as you get lighter and eat less, you burn fewer calories and hunger hormones rise. That is normal, not failure. It is why your limit moves with your weight and your logs, and why this run loses weight slowly.' },
      ...(p.ramadan ? [{ from: ram, to: eid < last ? eid : last, name: 'Ramadan', proof: 'fair', keys: ['correia', 'keenan'],
        body: 'Across studies, people lost a little weight in Ramadan and were often dehydrated. When people lifted while fasting, they mostly kept their muscle. So the cut gets smaller, protein stays up, and lifting moves to after iftar. Those three choices are sensible steps, not something one study tested.' }] : []),
      ...(p.ramadan && eid < last ? [{ from: E.shift(eid, 1), to: last, name: 'The last days', proof: 'fair', keys: ['kreitzman'],
        body: 'Normal meals refill your stored carbs and water, so the scale may jump a few pounds. Judge the run by your trend line, waist and lifts, not by one morning.' }] : []),
      { from: at(91), to: '', name: 'The long road', proof: 'fair', keys: ['trexler', 'peos'],
        body: 'Day 90 is behind you and the slow cut goes on until your goal weight. The lighter you get, the fewer calories you burn, so the last pounds come off slower than the first. If hunger or tiredness piles up, a week at maintenance is a fair choice. In trained athletes a break like that did not burn extra fat, but it did ease hunger and irritability.' },
    ].filter(x => !x.to || x.from <= x.to);
    for (const t of p.trips || E.DEFAULT_TRIPS) if (t.to >= E.START) list.push({ from: t.from, to: t.to, trip: true, name: esc(t.name), proof: 'fair', keys: ['peos'],
      body: 'You eat at maintenance here, which works as a break from the diet. In trained athletes a 1 week break did not burn extra fat, but they were less hungry and less irritable after it, and their legs lasted longer. The scale rose about 1.3 lb with no change in fat. Then the cut starts again.' });
    return list.sort((a, b) => (a.from < b.from ? -1 : 1));
  }
  function bodyWindow() {
    const d = today(), list = phases(), here = list.filter(x => x.from <= d && (!x.to || d <= x.to)), dates = x => (x.to ? `${nice(x.from)} to ${nice(x.to)}` : `From ${nice(x.from)}`), now = here.find(x => x.trip) || here[0];
    const study = x => `<p class="small soft">${PROOF[x.proof]}. ${x.keys.map(k => `${link(STUDIES[k][2], STUDIES[k][0])} (${STUDIES[k][1]})`).join('; ')}</p>`;
    return win('Your body now', `${now ? `<h3>${now.name}</h3><p class="small soft">${dates(now)}</p><p>${now.body}</p>${study(now)}` : '<p>The run is not on today. Here is what each part does.</p>'}
      ${list.filter(x => x !== now).map(x => `<details class="point" id="sci-${x.from}"><summary>${x.name} <span class="small soft">${dates(x)}</span></summary><p>${x.body}</p>${study(x)}</details>`).join('')}`);
  }

  // ---------- the screen ----------
  function legDays() {
    const from = today() > E.shift(E.START, 22) ? today() : E.shift(E.START, 22); // a stretch with no trip in it
    const count = p => Array.from({ length: 28 }, (_, i) => E.shift(from, i)).filter(d => /^Lower/.test(E.workout(d, p)));
    const is = count({ ...state.profile, legRest: 0 }), rested = count({ ...state.profile, legRest: 1 });
    const week = n => { const x = Math.round(n / 4 * 2) / 2; return `${x} leg day${x === 1 ? '' : 's'} a week`; };
    return { now: week(is.length), rested: week(rested.length), after: is.filter(d => E.playing(E.shift(d, -1), state.profile)).length, all: is.length };
  }
  const no = tag => Ideas.banned(state.profile).includes(tag);
  function viewScience() {
    const p = state.profile, t = targetsFor(today()), per = t.per, sport = (p.soccerDays || []).length && p.sport !== 'none', soccer = sport && p.sport === 'soccer', lifts = (p.liftDays || []).length, name = game().toLowerCase();
    const L = legDays(), cut = Math.round((t.burn - t.kcal) / 10) * 10;
    return `${splash('Science')}
    ${bodyWindow()}
    ${win('Why these macros', `<p class="num">Today: ${t.kcal} calories, ${t.protein} g protein, ${t.carbs} g carbs, ${t.fat} g fat.</p>
      ${t.deficit && cut > 0 ? point('cut', `About ${cut} calories under what you burn, to lose fat slowly`, 'fair', ['garthe', 'murphy'], 'In elite athletes who lifted, losing 0.7% of body weight a week went with gaining a little muscle, while losing it faster did not. Your pace is set close to that slow group. But be realistic: across trials, a cut of about 500 calories a day stopped muscle gain, while strength still went up. So the aim is to lose fat, keep your muscle and get stronger. Big muscle gains come after the cut.')
        : t.gain ? point('cut', 'A little above what you burn, to build', 'fair', ['murphy'], 'Trials show that eating well under what you burn gets in the way of building muscle, so to gain weight on purpose you eat about a tenth more than you burn. A small surplus is a judgement call: it keeps most of the gain from being fat.')
        : point('cut', 'No calorie cut today', 'fair', ['peos', 'murphy'], 'Today you eat at about what you burn. That gives your body and your head a break, and you can still train hard.')}
      ${point('protein', `${t.protein} g protein, to keep muscle`, 'strong', ['witard', 'leidy', 'murphy'], `Lifting tells your body to keep muscle and protein gives it the material. Reviews land near 1.6 g per kg of body weight, and higher when you are eating less. Yours is ${per} g per kg${per > 1.6 ? ', above that on purpose as a safety margin; the exact extra is a judgement call' : ''}. Meals with 25 to 30 g or more also keep you fuller.`)}
      ${point('carbs', `${t.carbs} g carbs, to fuel ${sport ? 'your sport and ' : ''}hard sets`, 'fair', ['hulton', 'fernandes'], 'Carbs are stored in your muscles as glycogen, and running low on it is a big part of getting tired late in a match or a hard session. The advice for soccer players, the best studied group, is to eat more carbs around hard days and less on easy days, which is why your limit goes up on those days. The very high amounts in those papers are for professionals who are not cutting, so do not copy them.')}
      ${point('fat', `${t.fat} g fat, for hormones and vitamins`, 'weak', ['whittaker'], 'Fat helps you absorb vitamins A, D, E and K. In a small group of trials, men on low-fat diets had slightly lower testosterone, so your fat has a minimum instead of being cut to almost nothing. That research is small and later needed a correction, so it is a reason for care, not for eating extra.')}`)}
    ${win('Why this split', `
      ${lifts < 4 ? point('split', 'The whole body every time', 'strong', ['often', 'equal'], 'Training a muscle twice a week grew it more than once a week. With three gym days or fewer, the only way to get there is to train everything each time. Once the total number of hard sets is the same, how you spread them matters much less.')
        : sport ? point('split', 'Three upper days and one leg day, every muscle hit', 'strong', ['often', 'equal'], `Training a muscle twice a week grew it more than once a week, and once the total number of hard sets is the same, how you spread them matters much less. Your upper body gets most of the gym days, and legs get one big day kept clear of ${name}. The honest trade-off: one leg day a week is enough to keep leg muscle and build strength, but it is not the fastest way to grow legs. Your sport adds leg work on top, which is why the plan can get away with it.`)
          : point('split', 'Upper and lower take turns, every muscle about twice a week', 'strong', ['often', 'equal'], 'Training a muscle twice a week grew it more than once a week. Taking turns between upper and lower body gets you there with four or more gym days, and gives each half a rest in between. Once the total number of hard sets is the same, how you spread them matters much less.')}
      ${point('sets', 'Enough hard sets, but not endless ones', 'strong', ['pelland'], 'More weekly sets means more growth, but each extra set gives you less. Recovery is limited, most of all while you eat less or play a sport, so the plan stays in the middle. New lifters start with fewer.')}
      ${point('failure', 'Stop 1 to 3 reps before you fail', 'fair', ['robinson'], 'Going closer to failure grew more muscle, but made little difference to strength. Stopping just short gets you most of the growth with less to recover from. Taking the last set to the limit is fine.')}
      ${point('reps', 'Add reps first, then weight', 'fair', ['plotkin'], 'In trained people over 8 weeks, adding reps and adding weight worked about equally well. Doing both in turn gives you a clear goal every session.')}`)}
    ${sport ? win(`Sport and the gym`, `
      ${point('mix', 'Your sport will not cancel your muscle', 'fair', ['schumann', 'lundberg'], 'Across 43 studies, adding cardio did not hurt muscle size or max strength. It did slightly reduce explosive strength, mostly when both were done in the same session, so keep them at least 3 hours apart when you can. A closer look at single muscle fibers found a small loss in growth, maybe more with running, so the effect is small but not zero.')}
      ${soccer ? point('heart', 'Soccer gives you the cardio', 'strong', ['milanovic'], 'Playing soccer regularly raised fitness (VO2max) more than strength training and somewhat more than steady running. That is why there is no extra cardio in your plan.') : ''}
      ${point('speed', 'The gym helps you play', 'fair', ['thapa'], 'Soccer players who added strength and jump work got better at sprinting, jumping and changing direction, mostly after 8 weeks or more. The gains were clearer in under-18s and professionals than in adult amateurs. That is why leg day starts with a few jumps and short sprints, while your legs are fresh.')}
      ${point('injury', 'Nordic curls and a real warm-up, to stay in the game', 'strong', ['vandyk', 'thorborg'], `Programs with Nordic curls about halved hamstring injuries. The FIFA 11+ warm-up cut soccer injuries by about 39%.${soccer ? ' It is the best 20 minutes you can spend before a match.' : ' For other sports the exact number is unknown, but warming up with your sport’s own movements is a sensible bet.'}`)}
      ${lifts > 3 ? point('legs', 'Legs near your sport: the real trade-off', soccer ? 'strong' : 'fair', ['silva', 'often'], `A soccer match tires the legs for longer than it feels: after 72 hours, hamstring strength and soreness were still not back to normal.${soccer ? '' : ' Your sport may be easier or harder on them.'} The plan never puts legs on a sport day or the day before. ${p.legRest ? `It also skips the day after, so your legs get time to recover. That leaves about ${L.rested}${L.rested === L.now ? '' : `, instead of ${L.now}. You get fresher legs and give up a bit of leg growth`}.` : L.after ? `But ${L.after === L.all ? 'right now your leg days all land' : `${L.after} of your next ${L.all} leg days land`} the day after you play. ${L.rested === L.now ? `Keeping that day free would still leave ${L.now}, so it costs you nothing.` : `Keeping that day free would leave about ${L.rested} instead of ${L.now}. Fresher legs, or more leg growth: both are fair choices, so it is yours to make.`} If your legs feel heavy or a hamstring is tight, skip that day.` : 'Your next leg days are clear of it.'}`) : ''}
      ${lifts > 3 && (p.legRest || L.after) ? `<div class="row"><button data-legrest="${p.legRest ? 0 : 1}">${p.legRest ? 'Allow legs the day after I play' : 'Keep legs off the day after I play'}</button></div>` : ''}`) : ''}
    ${win('What your food does', `
      ${no('dairy') ? '' : point('yogurt', 'Greek yogurt and shakes: easy protein', 'fair', ['eales', 'leidy'], 'They are a cheap way to reach your protein. People who eat yogurt also tend to weigh less and have smaller waists, but the trials are too small to say the yogurt is the cause. Toppings are where the calories hide.')}
      ${point('plants', `Beans, whole grains, fruit, vegetables${no('fish') ? '' : ', fish'}`, 'fair', ['onni'], 'Diets built on these go with better long-term health, while a lot of processed meat and sugary drinks go with worse. They also fill you up for few calories, which is what makes a cut bearable.')}
      ${point('after', 'A real meal after hard sessions', 'fair', ['nedelec'], 'In soccer recovery research, the things with good support are food, fluids and sleep: a meal with carbs and protein soon after works well. Stretching and massage have much less behind them.')}
      ${point('creatine', 'Creatine: a bit more power in hard sets', 'strong', ['kreider'], 'It is one of the best tested supplements for strength and repeated hard efforts. 3 to 5 g a day is usually enough. It can add a pound or two of water. It is optional, and if you have a kidney condition, ask your doctor first.')}
      ${point('sleep', 'Sleep decides what you lose', 'weak', ['nedeltcheva'], 'On the same diet, people given 5.5 hours in bed lost less than half as much fat, and more lean mass, than when they had 8.5 hours. It was only 10 people for 2 weeks, but it is a strong reason to protect your 7 hours.')}`)}
    ${win('What is not proven', `<p>Some parts of this app are judgement, not study results: how many calories exercise burns, the lowest limit it allows, the smaller Ramadan cut, the exact sets, the food estimates, XP and ranks.</p>
      <p class="small soft" style="margin-top:8px">Based on the study summaries (abstracts), not every full paper. This is not medical advice.</p>`)}`;
  }
  VIEWS.science = viewScience;

  document.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const { legrest } = b.dataset;
    if (legrest) { change(() => { state.profile.legRest = +legrest; saveProfile(); }); toast('Plan updated.'); }
  });

  const style = document.createElement('style');
  style.textContent = `
  .point{margin:0;border-top:1px solid var(--line)}
  .point:first-of-type{margin-top:12px}
  .point>summary{color:var(--ink);font-size:1rem;padding:12px 0;min-height:44px;overflow-wrap:anywhere}
  .point>summary::marker{color:var(--c)}
  .point>p{margin-bottom:12px}
  .point>.ai{margin-top:0}
  .win a{color:var(--sys);text-underline-offset:3px}
  .papers{padding-left:1.4em;margin:6px 0 14px}
  .papers li{overflow-wrap:anywhere;padding:4px 0}
  .win>h3+p{margin:2px 0 8px}
  .win>p+p.small{margin:8px 0 14px}`;
  document.head.append(style);
})();

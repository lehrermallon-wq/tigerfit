'use strict';
{
const $ = s => document.querySelector(s), { DAYS, ALT, amountText, estimate, phases, mmss, span } = Plan;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const copy = o => JSON.parse(JSON.stringify(o));

// ---------- Datum ----------
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const day0 = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const plus = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const wday = d => (d.getDay() + 6) % 7;
const monday = d => plus(d, -wday(d));
const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const kw = d => { const t = plus(d, 3 - wday(d)), j = new Date(t.getFullYear(), 0, 4); return 1 + Math.round((t - plus(j, 3 - wday(j))) / 6048e5); };

// ---------- Speicher ----------
const KEY = 'tigerfit';
const EXTRAS = [
  ['widget', 'Trainings-Widget', 'Woche, Quartal und Serie auf „Heute“, mit ehrlichem Spruch', true],
  ['ton', 'Signaltöne', 'Start, Ende und die letzten 3 Sekunden', true],
  ['vibration', 'Vibration', 'Bei Start, Ende und Seitenwechsel', true],
  ['saetze', 'Ergebnis pro Satz', 'Nach jedem Satz steht das Ziel da, Plus und Minus ändern es', true],
  ['werte', 'Kommentare', 'Fragt nach jeder Übung, wie es war, und zeigt den letzten Kommentar', true],
  ['finger', 'Finger-Schutz', 'Taste „Zug im Finger“ und Erinnerung an entlastete Füße in den ersten 3 Wochen', true],
  ['hinweis', 'Verschiebe-Hinweis', 'Meldet sich, wenn das Fingerboard ungünstig liegt', true],
  ['sprache', 'Sprachansage', 'Sagt Übung, Satz und Seitenwechsel an', false],
  ['kurz', 'Kurzprogramm', 'Bietet beim Start 20 oder 30 Minuten an', false],
  ['geraete', 'Geräteliste', 'Zeigt vor dem Start, was bereitliegen muss', false],
  ['steigerung', 'Steigerung', 'Schlägt mehr vor, wenn es zweimal leicht war', false],
  ['streifen', 'Tigerstreifen', 'Ein Streifen für jeden Trainingstag im Monat', false],
];
const blank = () => ({ v: 1, ex: {}, base: Array.from({ length: 8 }, () => []), weeks: {}, log: {}, vals: {}, notes: [], archive: [], set: Object.fromEntries(EXTRAS.map(e => [e[0], e[3]])), abFlip: 0, session: null, tri: null, spruch: null, sick: {}, ill: '', events: [] });
let S = blank(), saveOk = true;
const valid = o => o && o.v === 1 && o.ex && Array.isArray(o.base) && o.base.length === 8;
const fill = o => ({ ...blank(), ...o, set: { ...blank().set, ...o.set } });
function load() { try { const o = JSON.parse(localStorage.getItem(KEY)); if (valid(o)) { S = fill(o); return true; } } catch { } return false; }
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); saveOk = true; } catch { if (saveOk) toast('Speichern geht gerade nicht. Bitte eine Sicherung anlegen.'); saveOk = false; } }

// Eigene Videos liegen getrennt, weil sie groß sind
const vids = {};
const idb = () => new Promise((ok, no) => { const r = indexedDB.open('tigerfit', 1); r.onupgradeneeded = () => r.result.createObjectStore('video'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const store = async (mode, fn) => { const db = await idb(); return new Promise((ok, no) => { const t = db.transaction('video', mode), r = fn(t.objectStore('video')); t.oncomplete = () => { db.close(); ok(r?.result); }; t.onerror = t.onabort = () => { db.close(); no(t.error); }; }); };
async function loadVids() { try { const k = await store('readonly', s => s.getAllKeys()); for (const id of k) vids[id] = URL.createObjectURL(await store('readonly', s => s.get(id))); } catch { } }
const media = e => vids[e.id] ? `<video src="${vids[e.id]}" autoplay loop muted playsinline></video>` : `<svg data-fig="${esc(e.fig)}" role="img" aria-label="${esc(e.name)} wird vorgemacht"></svg>`;
const thumb = e => vids[e.id] ? `<video src="${vids[e.id]}" muted playsinline preload="metadata"></video>` : Fig.still(e.fig);
const animate = root => root.querySelectorAll('svg[data-fig]').forEach(s => Fig.play(s, s.dataset.fig));

// ---------- Plan lesen und ändern ----------
let off = 0; // angezeigte Woche, 0 = diese
const wk = (o = off) => iso(plus(monday(new Date()), 7 * o));
const lists = w => S.weeks[w]?.d || S.base;
const isAlt = w => !!S.weeks[w]?.alt;
const abOf = w => ((Math.round(day0(w).getTime() / 6048e5) + S.abFlip) % 2 + 2) % 2 ? 'B' : 'A';
const show = (id, w) => S.ex[id] && (!S.ex[id].ab || S.ex[id].ab === abOf(w));
const column = (w, d) => d === 2 && isAlt(w) ? ALT : d;
const items = (w, d) => lists(w)[column(w, d)].filter(id => show(id, w)).map(id => S.ex[id]);
function doneIn(w) { const s = new Set(); for (let i = 0; i < 7; i++) for (const x of S.log[iso(plus(day0(w), i))]?.done || []) s.add(x.id); return s; }
function week(w) { const o = S.weeks[w] ||= {}; return o; }
function own(w) { const o = week(w); o.d ||= copy(S.base); return o.d; }
let undo = null;
const remember = () => { undo = copy({ ex: S.ex, base: S.base, weeks: S.weeks, notes: S.notes, archive: S.archive }); };
function doUndo() { if (!undo) return; Object.assign(S, undo); undo = null; save(); render(); toast('Rückgängig gemacht.'); }
function place(l, id, to, before) { for (const c of l) { const i = c.indexOf(id); if (i >= 0) c.splice(i, 1); } if (to === null) return; const i = before ? l[to].indexOf(before) : -1; l[to].splice(i < 0 ? l[to].length : i, 0, id); }
function apply(w, always, fn) {
  if (always) { fn(S.base); for (const [k, o] of Object.entries(S.weeks)) if (o.d && k >= wk(0)) fn(o.d); } else fn(own(w));
}
const PULL = ['klimmzug', 'negativ', 'ringrudern', 'australisch', 'iso', 'scapklimm', 'knieheben', 'handtuch'];
function advice(id, w, to, before) {
  if (!S.set.hinweis) return '';
  const l = copy(lists(w)); place(l, id, to, before);
  const ids = l[to].filter(i => show(i, w)).map(i => S.ex[i].fig), fin = ids.findLastIndex(f => Fig.F[f]?.fin), pull = ids.findIndex(f => PULL.includes(f));
  if (fin < 0 || !(Fig.F[S.ex[id].fig]?.fin || PULL.includes(S.ex[id].fig) || S.ex[id].fig === 'bouldern')) return '';
  if (ids.includes('bouldern')) return 'An diesem Tag wird gebouldert. Das Fingerboard dann nur kurz und vor dem Bouldern, sonst fehlt die Griffkraft.';
  if (pull >= 0 && pull < fin) return 'Das Fingerboard liegt jetzt hinter einer Zugübung. Besser ist es davor, solange die Finger frisch sind.';
  return '';
}
function askScope(title, text, fn, never = 'Immer') {
  dialog(`<div class="stack"><h2>${esc(title)}</h2>${text ? `<p class="note">${esc(text)}</p>` : ''}<div class="two"><button class="btn big" data-s="0">Nur diese Woche</button><button class="btn big" data-s="1">${esc(never)}</button></div><button class="btn" data-close>Abbrechen</button></div>`, d => {
    d.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { d.close(); remember(); fn(b.dataset.s === '1'); save(); render(); toast('Geändert.', true); });
  }, render);
}
function move(id, w, to, before) {
  const cur = lists(w), from = cur.findIndex(c => c.includes(id));
  if (from === to) { const vis = cur[to].filter(i => show(i, w)), i = vis.indexOf(id); if ((vis[i + 1] || null) === (before || null) || before === id) return render(); }
  const n = to === ALT ? 'Mittwoch (Alternative)' : DAYS[to];
  askScope(from === to ? 'Neue Reihenfolge übernehmen?' : `„${S.ex[id].name}“ auf ${n} verschieben?`, advice(id, w, to, before), a => apply(w, a, l => place(l, id, to, before)));
}

// ---------- Oberfläche ----------
const TIGER = `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="23" cy="24" r="14" fill="#241a28"/><circle cx="77" cy="24" r="14" fill="#241a28"/><circle cx="24" cy="25" r="7" fill="#ffd9ba"/><circle cx="76" cy="25" r="7" fill="#ffd9ba"/><path d="M50 12C78 12 90 32 88 56C86 80 68 92 50 92S14 80 12 56C10 32 22 12 50 12Z" fill="#fff"/><path d="M50 12C78 12 90 32 88 54C80 66 66 58 62 50C57 42 43 42 38 50C34 58 20 66 12 54C10 32 22 12 50 12Z" fill="#ff7a14"/><path d="M50 13L45 34H55ZM36 15L36 32L42 30ZM64 15L64 32L58 30ZM13 46L29 47L13 54ZM87 46L71 47L87 54ZM17 68L31 63L22 77ZM83 68L69 63L78 77Z" fill="#241a28"/><circle cx="35" cy="49" r="5.5" fill="#241a28"/><circle cx="65" cy="49" r="5.5" fill="#241a28"/><path d="M42 62H58L50 71Z" fill="#241a28"/><path d="M50 70V76M50 76Q44 83 37 78M50 76Q56 83 63 78" stroke="#241a28" stroke-width="3.4" fill="none" stroke-linecap="round"/></svg>`;
let tab = 'heute', pick = null, calM = 0;
function render() {
  sickFill();
  const t = { heute: 'Heute', woche: 'Woche', kalender: 'Kalender', menue: 'Menü' };
  $('#nav').innerHTML = TIGER + '<b>Tigerfit</b>' + Object.entries(t).map(([k, n]) => `<button data-tab="${k}" ${tab === k || (tab === 'verlauf' && k === 'kalender') ? 'aria-current="page"' : ''}>${n}</button>`).join('');
  const has = S.base.some(l => l.length);
  $('#main').innerHTML = !has && !['menue', 'plan', 'verlauf'].includes(tab) ? hello() : ({ heute: today, woche: weekView, kalender: calendar, menue: menu, plan: importer, verlauf: history })[tab]();
  animate($('#main'));
}
const go = t => { tab = t; render(); scrollTo(0, 0); if (t === 'heute' && mammutToday()) hearts(); };
const hello = () => `<div class="hero"><div class="wrap"><div class="txt"><h1>Dein Plan fehlt noch</h1><p>Kopiere deinen Trainingsplan als Tabelle und füge ihn hier ein. Tigerfit macht daraus Übungen mit Figur, Uhr und Erholung.</p><button class="btn main big" data-act="import">Plan einfügen</button><button class="btn" data-act="restore">Sicherung zurückholen</button></div><div class="fig"><svg data-fig="klimmzug"></svg></div></div></div>`;

const abChip = (w, l) => l.some(id => S.ex[id]?.ab) ? `<button class="btn" data-act="ab">Woche ${abOf(w)} · wechseln</button>` : '';
const wed = w => `<div class="seg" role="group" aria-label="Mittwoch"><button data-wed="0" data-w="${w}" aria-pressed="${!isAlt(w)}">Bouldern</button><button data-wed="1" data-w="${w}" aria-pressed="${isAlt(w)}">Alternative</button></div>`;
function card(e, done) {
  return `<article class="card ${done ? 'done' : ''}" data-id="${e.id}"><button class="thumb" data-open="${e.id}" aria-label="${esc(e.name)} ansehen">${thumb(e)}</button><button class="nm" data-open="${e.id}"><b>${esc(e.name)}</b><span>${esc(amountText(e))}</span></button><button class="tick" data-tick="${e.id}" aria-pressed="${!!done}" aria-label="${esc(e.name)} abhaken"><i></i></button><button class="grip" aria-label="${esc(e.name)} ziehen"></button></article>`;
}
const altEmpty = '<div class="note"><b>Platz für das Alternativprogramm</b><p>Füge hier die Übungen für einen Mittwoch ohne Bouldern ein, als Tabelle oder einzeln.</p><div class="row" style="margin-top:10px"><button class="btn main" data-act="importalt">Programm einfügen</button></div></div>';
const isT0 = d => d === wday(new Date());
function today() {
  const n = new Date(), w = wk(0), d = pick ?? wday(n), l = items(w, d), dn = doneIn(w), open = l.filter(e => !dn.has(e.id)), min = Math.round(open.reduce((s, e) => s + estimate(e), 0) / 60);
  const ill = isT0(d) && !!S.ill, ev = isT0(d) && !ill ? evOn(iso(n)) : null, evDone = ev?.phase === 'event' && S.log[iso(n)]?.done?.some(x => x.id === 'event:' + ev.e.id), ses = S.session, first = open[0] || l[0], isT = d === wday(n);
  return `<div class="hero"><div class="wrap"><div class="txt"><h1>${DAYS[d]}${isT ? '' : ' vorziehen oder nachholen'}</h1>
  <p>${ill ? 'Du bist krank gemeldet. Heute zählt nur Erholung, das Soll pausiert.' : ev ? (ev.phase === 'vor' ? `Sportfrei. ${ev.x === 1 ? 'Morgen ist' : `Noch ${ev.x} Tage bis`} ${esc(ev.e.n)}.` : ev.phase === 'nach' ? `Sportfrei. Erholung nach ${esc(ev.e.n)}.` : `${esc(ev.e.n)}. ${evDone ? 'Geschafft!' : 'Viel Erfolg!'}`) : !l.length ? 'Kein Training geplant.' : open.length ? `${open.length} ${open.length === 1 ? 'Übung' : 'Übungen'}, etwa ${min} Minuten` : 'Alles geschafft.'}</p>${d === 2 ? wed(w) : ''}
  <div class="row">${ill ? '<button class="btn main big" data-act="fit">Wieder fit</button>' : ''}${ev?.phase === 'event' && !evDone ? '<button class="btn main big" data-act="evdone">Event geschafft</button>' : ''}${ses ? `<button class="btn main big" data-act="resume">Weitermachen</button>` : open.length ? `<button class="btn ${ill || ev ? '' : 'main big'}" data-act="start">${ill || ev ? 'Trotzdem trainieren' : 'Training starten'}</button>` : ''}${ses ? '<button class="btn" data-act="drop">Training beenden</button>' : ''}${abChip(w, lists(w)[column(w, d)])}${isT && !S.ill ? '<button class="btn" data-act="krank">Krank melden</button>' : ''}${isT ? '' : '<button class="btn" data-pick="">Zurück zu heute</button>'}</div></div>
  <div class="fig">${first ? media(first) : '<svg data-fig="aushaengen"></svg>'}</div></div></div>
  <div class="wrap">${fresh ? '<div class="note row" style="margin-top:18px"><span class="grow"><b>Ein neuer Trainingsplan liegt bereit.</b><br>Der bisherige bleibt im Menü gespeichert.</span><button class="btn main" data-act="fresh">Ansehen und übernehmen</button><button class="btn" data-act="freshno">Nicht jetzt</button></div>' : ''}${S.set.widget ? widget() : ''}${S.set.streifen ? stripes() : ''}<div class="list drop" data-day="${column(w, d)}" data-w="${w}">${l.map(e => card(e, dn.has(e.id))).join('')}</div>${d === 2 && isAlt(w) && !lists(w)[ALT].length ? altEmpty : ''}
  <div class="row"><button class="btn" data-add="${column(w, d)}">Übung hinzufügen</button><label class="row dim" style="display:flex">Anderer Tag <select data-daysel style="width:auto">${DAYS.map((x, i) => `<option value="${i}" ${i === d ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div></div>`;
}
function weekView() {
  const w = wk(), dn = doneIn(w), m = day0(w), t = iso(new Date());
  const name = off === 0 ? 'Diese Woche' : off === 1 ? 'Nächste Woche' : off === -1 ? 'Letzte Woche' : `Kalenderwoche ${kw(m)}`;
  return `<div class="wrap"><div class="head"><h1>${name}</h1>${undo ? '<button class="btn" data-act="undo">Rückgängig</button>' : ''}${S.weeks[w]?.d ? '<button class="btn" data-act="reset">Auf Grundplan zurücksetzen</button>' : ''}<button class="btn" data-off="-1" aria-label="Woche zurück">‹</button>${off ? '<button class="btn" data-off="0">Heute</button>' : ''}<button class="btn" data-off="1" aria-label="Woche vor">›</button></div><p class="dim" style="padding-top:8px">Karte gedrückt halten oder am Griff ziehen. Antippen öffnet die Übung.</p></div>
  <div class="week" style="padding-inline:max(20px,env(safe-area-inset-left,0px))">${DAYS.map((n, d) => {
    const dt = plus(m, d), c = column(w, d), l = items(w, d), min = Math.round(l.reduce((s, e) => s + estimate(e), 0) / 60);
    const evd = evOn(iso(dt));
    return `<section class="col ${iso(dt) === t ? 'now' : ''} ${evd ? 'frei' : ''}"><header><b>${n}</b><span>${dt.getDate()}. ${MON[dt.getMonth()].slice(0, 3)}${S.sick[iso(dt)] ? ' · krank' : evd ? (evd.phase === 'event' ? ` · ${esc(evd.e.n)}` : ' · sportfrei') : l.length ? ` · ${min} Min.` : ''}</span>${d === 2 ? wed(w) : lists(w)[c].some(id => S.ex[id]?.ab) ? `<button class="btn" style="font-size:14px;padding:4px 10px;margin-top:6px" aria-label="Woche ${abOf(w)}, wechseln" data-act="ab">Woche ${abOf(w)} ⇄</button>` : ''}</header><div class="drop" data-day="${c}" data-w="${w}">${l.map(e => card(e, dn.has(e.id))).join('')}</div>${d === 2 && isAlt(w) && !lists(w)[ALT].length ? '<button class="btn" data-act="importalt">Programm einfügen</button>' : ''}<button class="btn" data-add="${c}">+ Übung</button></section>`;
  }).join('')}</div>`;
}
const kind = l => ({ tr: l?.done?.some(x => x.fig !== 'bouldern'), bo: l?.done?.some(x => x.fig === 'bouldern') });
function calendar() {
  const n = new Date(), f = new Date(n.getFullYear(), n.getMonth() + calM, 1), days = new Date(f.getFullYear(), f.getMonth() + 1, 0).getDate();
  let tr = 0, bo = 0, si = 0, h = DAYS.map(d => `<span>${d.slice(0, 2)}</span>`).join('') + '<i></i>'.repeat(wday(f));
  for (let i = 1; i <= days; i++) { const k = iso(new Date(f.getFullYear(), f.getMonth(), i)), x = kind(S.log[k]); if (x.tr) tr++; if (x.bo) bo++; const il = S.sick[k], v = x.tr || x.bo || il ? null : evOn(k), own = S.log[k]?.done?.some(q => q.fig === 'event') ? evOn(k) : null, vv = own?.phase === 'event' ? own : v; if (il) si++; h += `<button data-date="${k}" class="${x.tr ? 'tr' : ''} ${x.bo ? 'bo' : ''} ${il ? 'si' : ''} ${vv ? 'ev' : ''} ${k === iso(n) ? 'today' : ''}"${vv ? ` style="${evStyle(vv)}"` : ''}>${i}${vv ? `<small>${vv.phase === 'event' ? esc(vv.e.n) : 'frei'}</small>` : x.tr || x.bo || il ? `<small>${x.tr && x.bo ? 'Beides' : x.bo ? 'Bouldern' : x.tr ? 'Training' : 'Krank'}</small>` : ''}</button>`; }
  return `<div class="wrap"><div class="head"><h1>${MON[f.getMonth()]} ${f.getFullYear()}</h1><button class="btn" data-act="verlauf">Kommentare und Verlauf</button><button class="btn" data-cal="-1" aria-label="Monat zurück">‹</button>${calM ? '<button class="btn" data-cal="0">Heute</button>' : ''}<button class="btn" data-cal="1" aria-label="Monat vor">›</button></div><p style="padding-top:8px">${tr} ${tr === 1 ? 'Trainingstag' : 'Trainingstage'}, ${bo}-mal gebouldert${si ? `, ${si} ${si === 1 ? 'Krankheitstag' : 'Krankheitstage'}` : ''}</p><div class="cal">${h}</div><p class="key"><i class="tr"></i>Training<i class="bo"></i>Bouldern<i class="si"></i>Krank<i class="ek"></i>Event, davor und danach sportfrei</p>${evList()}<p class="dim">Tag antippen, um etwas einzutragen. Geplant wird in der Woche.</p></div>`;
}
// ---------- Krank ----------
// S.sick = kranke Tage, S.ill = nächster Tag, der noch einzutragen ist, solange sie krank gemeldet ist
function sickFill() { if (!S.ill) return; const t = iso(new Date()); let ch = false; while (S.ill <= t) { S.sick[S.ill] = 1; S.ill = iso(plus(day0(S.ill), 1)); ch = true; } if (ch) save(); }
function sickSet(k, on) {
  const t = iso(new Date()); if (on) { S.sick[k] = 1; if (k === t) S.ill = iso(plus(new Date(), 1)); } else { delete S.sick[k]; if (k === t) S.ill = ''; }
  save(); render();
}

// ---------- Events ----------
const evOn = k => Widget.eventOn(S.events, k);
// Vor dem Event wird das Rot Tag für Tag kräftiger, danach blasser. Jeder Tag trägt seinen Teil des Verlaufs
const red = v => `color-mix(in srgb,#c8102e ${Math.round(v * 100)}%,var(--soft))`;
const evStyle = v => `background:linear-gradient(90deg,${red(v.a)},${red(v.b)});color:${(v.a + v.b) / 2 > .7 ? '#fff' : 'var(--ink)'}`;
const evDate = e => { const a = day0(e.d), b = plus(a, e.len - 1); return e.len > 1 ? `${a.getDate()}. ${a.getMonth() !== b.getMonth() ? MON[a.getMonth()] + ' ' : ''}bis ${b.getDate()}. ${MON[b.getMonth()]} ${b.getFullYear()}` : `${DAYS[wday(a)]}, ${a.getDate()}. ${MON[a.getMonth()]} ${a.getFullYear()}`; };
function evList() {
  const t = iso(new Date()), l = S.events.toSorted((a, b) => a.d < b.d ? -1 : 1).filter(e => iso(plus(day0(e.d), e.len - 1 + e.post)) >= t || day0(e.d).getMonth() === new Date(new Date().getFullYear(), new Date().getMonth() + calM, 1).getMonth());
  return `<h2 style="padding-top:18px">Events</h2>${l.map(e => `<button class="opt" data-ev="${e.id}"><i class="evdot"></i><span><b>${esc(e.n)}</b><small>${evDate(e)}, sportfrei ${e.pre} ${e.pre === 1 ? 'Tag' : 'Tage'} davor und ${e.post} danach</small></span></button>`).join('')}<div class="row" style="padding:12px 0"><button class="btn" data-act="evneu">Event eintragen</button></div>`;
}
// Mammutmarsch: Tigerherzen und schwarze Herzen steigen langsam auf
const HEART = 'M50 88C20 64 8 48 8 31C8 17 18 9 29 9C39 9 46 15 50 23C54 15 61 9 71 9C82 9 92 17 92 31C92 48 80 64 50 88Z';
const heart = t => `<svg viewBox="0 0 100 96" aria-hidden="true"><path d="${HEART}" fill="${t ? '#ff7a14' : '#17101a'}"/>${t ? '<path d="M50 23L44 44L50 40L56 44ZM11 24L34 34L10 38ZM89 24L66 34L90 38ZM16 50L40 53L25 62ZM84 50L60 53L75 62ZM34 74L50 64L66 74L50 71Z" fill="#17101a"/>' : '<path d="M22 27Q25 18 33 18" stroke="#ffffff70" stroke-width="5" fill="none" stroke-linecap="round"/>'}</svg>`;
function hearts() {
  document.querySelector('.hearts')?.remove(); const h = document.createElement('div'), r = (a, b) => a + Math.random() * (b - a); h.className = 'hearts';
  h.innerHTML = Array.from({ length: 18 }, (_, i) => `<span style="left:${(i * 37 % 90 + r(1, 8)).toFixed(1)}%;width:${r(26, 58).toFixed(0)}px;--sway:${r(-46, 46).toFixed(0)}px;--turn:${r(-16, 16).toFixed(0)}deg;animation-delay:${(i * .32).toFixed(2)}s;animation-duration:${r(6, 9).toFixed(1)}s">${heart(i % 2 === 0)}</span>`).join('');
  ($('#dlg').open ? $('#dlg') : document.body).append(h); setTimeout(() => h.remove(), 15000);
}
const mammutToday = () => { const v = evOn(iso(new Date())); return v?.phase === 'event' && v.e.kind === 'mammut' && !S.ill; };
function evEdit(id, day) {
  const old = S.events.find(e => e.id === id), l = S.events.at(-1), e = old || { n: '', kind: 'mammut', x: '', d: day || iso(new Date()), len: 1, pre: l?.pre ?? 3, post: l?.post ?? 3 };
  const num = (i, t, v, min, max) => `<label>${t}<input id="${i}" type="number" inputmode="numeric" min="${min}" max="${max}" required value="${v}"></label>`;
  dialog(`<form method="dialog"><div class="row"><h2 class="grow">${old ? 'Event ändern' : 'Event eintragen'}</h2><button type="button" class="x" data-close aria-label="Schließen">×</button></div><div class="seg evk" role="group" aria-label="Art"><button type="button" data-k="mammut">Mammutmarsch</button><button type="button" data-k="">Sonstiges</button></div><label id="v-nl">Name<input id="v-n" maxlength="60" value="${esc(e.kind === 'mammut' ? '' : e.n)}" placeholder="z. B. Boulder-Cup"></label><label id="v-xl">Ort oder Strecke, wenn du magst<input id="v-x" maxlength="40" value="${esc(e.x || '')}" placeholder="z. B. 55 km"></label><div class="two"><label>Datum<input id="v-d" type="date" required value="${e.d}"></label>${num('v-len', 'Dauer in Tagen', e.len, 1, 14)}${num('v-pre', 'Ruhetage davor', e.pre, 0, 28)}${num('v-post', 'Ruhetage danach', e.post, 0, 28)}</div><p class="dim">Ruhetage sind sportfrei. Dann pausieren Soll und Serie.</p><button class="btn main big">Speichern</button>${old ? '<button type="button" class="btn red" id="v-del">Event löschen</button>' : ''}</form>`, d => {
    const g = i => d.querySelector(i).value.trim(); let k = e.kind || '';
    const show = () => { d.querySelectorAll('[data-k]').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k)); d.querySelector('#v-nl').hidden = !!k; d.querySelector('#v-n').required = !k; d.querySelector('#v-xl').hidden = !k; };
    show(); if (old && k) hearts(); d.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { k = b.dataset.k; show(); if (k) hearts(); else d.querySelector('.hearts')?.remove(); });
    d.querySelector('form').onsubmit = ev => { ev.preventDefault(); if (!k && !g('#v-n')) return; const n = { id: old?.id || Plan.uid(), kind: k, x: k ? g('#v-x') : '', n: k ? ('Mammutmarsch ' + g('#v-x')).trim() : g('#v-n'), d: g('#v-d'), len: +g('#v-len'), pre: +g('#v-pre'), post: +g('#v-post') }; if (old) S.events[S.events.indexOf(old)] = n; else S.events.push(n); save(); d.close(); render(); toast('Event gespeichert.'); if (k) hearts(); };
    if (old) d.querySelector('#v-del').onclick = () => { S.events = S.events.filter(q => q !== old); save(); d.close(); render(); toast('Event gelöscht.'); };
  });
}

// ---------- Widget ----------
const ICO = { cal: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8 3v4M16 3v4"/>', ziel: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><path d="M12 12L20 4"/>', feuer: '<path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-3.500 2-4.500 0 2 1 3 2 3 1.500-2 0-5 2-9.500Z"/>' };
const ico = (n, c = '') => `<i class="ico ${c}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICO[n]}</svg></i>`;
const triDay = k => { const d = day0(k); return `${d.getDate()}. ${MON[d.getMonth()]}`; };
function numbers() {
  const t = iso(new Date()); if (!S.tri) { S.tri = Widget.begin(t); save(); }
  // Früher waren es Trimester mit vier Monaten. Ziel, Beginn und alle Einträge bleiben
  if (S.tri.months) { delete S.tri.months; save(); }
  const hurt = Object.values(S.vals).flat().filter(v => v.feel === HURT).map(v => v.d).sort().at(-1) || '';
  return Widget.stats(Object.keys(S.log).filter(k => S.log[k].done?.length), S.tri, t, hurt, Object.keys(S.sick), S.events);
}
function widget(force) {
  const o = numbers(), q = Widget.pick(o, S.spruch, iso(new Date()), force); if (q.mem !== S.spruch) { S.spruch = q.mem; save(); }
  return `<section class="wid ${o.mood}" aria-label="Trainings-Widget"><button data-act="widcal"><span class="wh">${ico('cal')}Woche</span><b class="wn">${o.w} von 7</b><span class="wdays">${o.week.map((x, i) => `<span class="${x ? 'on' : o.ills[i] ? (S.sick[iso(plus(monday(new Date()), i))] ? 'ill' : 'evd') : ''} ${i === o.wd ? 'now' : ''}"><i></i>${DAYS[i][0]}</span>`).join('')}</span></button>
  <button data-act="widtri"><span class="wh">${ico('ziel')}Quartal gesamt</span><span><b class="wn">${o.done}</b> <small>${o.done === 1 ? 'Workout' : 'Workouts'}</small></span><span class="wbar"><i style="width:${Math.min(100, 100 * o.done / o.goal)}%"></i></span><span class="chip">${o.soon ? `Startet am ${triDay(o.from)}` : o.done >= o.goal ? `Ziel ${o.goal} geschafft` : `Ziel ${o.goal} im Blick`}</span></button>
  <div><span class="wh">${ico('feuer', 'hot')}<span>Streak & Motivation<br>Dein Flow</span>${o.sick ? `<em class="kr">Krank · Tag ${o.sick}</em>` : o.ev ? `<em class="kr evb">${o.ev.phase === 'vor' ? (o.ev.x === 1 ? 'Morgen' : `Noch ${o.ev.x} Tage`) : o.ev.phase === 'nach' ? 'Erholung' : 'Event'}</em>` : ''}</span><span class="wflow"><b class="wn">${o.streak}</b><b>${o.streak === 1 ? 'Tag' : 'Tage'} in Folge<br>${o.weeks} ${o.weeks === 1 ? 'Woche' : 'Wochen'}</b></span><button class="wsay" data-act="widsay" aria-label="${esc(q.text)} Anderen Spruch zeigen"><b>${esc(q.text)}</b><small>${esc(o.fact)}</small></button><button class="wplus" data-act="widadd" aria-label="Training eintragen">+</button></div></section>`;
}
function triEdit() {
  const o = numbers(), t = S.tri;
  dialog(`<form method="dialog"><div class="row"><h2 class="grow">Quartal</h2><button type="button" class="x" data-close aria-label="Schließen">×</button></div><p>${triDay(o.from)} bis ${triDay(iso(plus(day0(o.end), -1)))}. ${o.soon ? '' : `Soll bis heute: ${o.due}, geschafft: ${o.done}.`}</p><p class="dim">Es zählt jeder Tag mit mindestens einer erledigten Übung. Eine Woche zählt für die Serie ab 5 Trainingstagen. Neue Quartale beginnen im Januar, April, Juli und Oktober.</p>
  <div class="two"><label>Zählen ab<input id="t-from" type="date" required value="${t.from}"></label><label>Workouts pro Quartal<input id="t-goal" type="number" min="1" max="130" required value="${t.goal}"></label><label>Schon vor der App geschafft<input id="t-pri" type="number" min="0" max="130" value="${t.prior}"></label></div><button class="btn main big">Speichern</button></form>`, d => {
    d.querySelector('form').onsubmit = ev => { ev.preventDefault(); const g = i => d.querySelector(i).value; Object.assign(t, { from: g('#t-from'), goal: +g('#t-goal'), prior: +g('#t-pri') || 0 }); save(); d.close(); render(); };
  });
}
function addTraining() {
  const t = iso(new Date());
  dialog(`<form method="dialog"><div class="row"><h2 class="grow">Training eintragen</h2><button type="button" class="x" data-close aria-label="Schließen">×</button></div>${S.ill ? '<p class="note"><b>Du bist krank gemeldet.</b> Trotzdem eintragen?</p>' : ''}<p class="dim">Für Einheiten außerhalb des Plans oder zum Nachtragen.</p><label>Was war es?<input id="a-name" required list="a-list" value="Bouldern"><datalist id="a-list"><option>Bouldern<option>Laufen<option>Wandern<option>Radfahren<option>Yoga</datalist></label><label>Tag<input id="a-day" type="date" required max="${t}" value="${t}"></label><button class="btn main big">Eintragen</button></form>`, d => {
    d.querySelector('form').onsubmit = ev => {
      ev.preventDefault(); const n = d.querySelector('#a-name').value.trim(), k = d.querySelector('#a-day').value; if (!n || !k || k > t) return;
      const bo = /^bouldern$/i.test(n), b = bo && Object.values(S.ex).find(q => q.fig === 'bouldern'), l = S.log[k] ||= { done: [] }, id = b ? b.id : bo ? 'bouldern' : 'frei:' + n.toLowerCase();
      l.done = l.done.filter(x => x.id !== id); l.done.push({ id, n: b?.name || n, fig: bo ? 'bouldern' : 'frei', a: '' }); save(); d.close(); render(); toast('Eingetragen.');
    };
  });
}
function stripes() {
  const m = iso(new Date()).slice(0, 7), n = Object.entries(S.log).filter(([k, l]) => k.startsWith(m) && l.done?.length).length;
  const s = Array.from({ length: n }, (_, i) => `<path d="M${150 + i * 24} 14q9 14 2 30q-9 -14 -2 -30Z" fill="#241a28"/>`).join('');
  return `<div class="tigerbar"><svg viewBox="0 0 960 84" role="img" aria-label="${n} Tigerstreifen in diesem Monat"><path d="M905 34q40 -4 34 -28" stroke="#ff7a14" stroke-width="12" fill="none" stroke-linecap="round"/><path d="M160 50v26M205 50v26M850 50v26M890 50v26" stroke="#d95700" stroke-width="17" stroke-linecap="round"/><rect x="96" y="12" width="818" height="50" rx="25" fill="#ff7a14"/>${s}<svg x="24" y="0" width="84" height="84" viewBox="0 0 100 100">${TIGER.replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg></svg><p class="dim">${n} Streifen im ${MON[new Date().getMonth()]}</p></div>`;
}
function menu() {
  return `<div class="wrap"><div class="head"><h1>Menü</h1></div>
  <h2 style="padding-top:26px">Extras</h2><div class="menu">${EXTRAS.map(([k, n, t]) => `<button class="opt" role="switch" aria-checked="${!!S.set[k]}" data-set="${k}"><span><b>${n}</b><small>${t}</small></span><i class="sw"></i></button>`).join('')}</div>
  <div class="row"><button class="btn" data-act="testton">Ton und Vibration prüfen</button><span class="dim">Kein Ton? Dann die Medienlautstärke am Gerät hochdrehen.</span></div>
  <h2 style="padding-top:34px">Plan</h2><div class="row" style="padding:12px 0"><button class="btn main" data-act="import">Neuen Plan einfügen</button><button class="btn" data-act="importalt">Alternative für Mittwoch einfügen</button></div>
  ${S.notes.length ? `<div class="note"><b>Hinweise zum Plan</b>${S.notes.map(n => `<p>${esc(n)}</p>`).join('')}</div>` : ''}
  ${S.archive.map((a, i) => `<div class="opt"><span><b>Früherer Plan</b><small>bis ${day0(a.date).getDate()}. ${MON[day0(a.date).getMonth()]} ${day0(a.date).getFullYear()}, ${Object.keys(a.ex).length} Übungen</small></span><button class="btn" data-arch="${i}">Zurückholen</button></div>`).join('')}
  ${HOSTED ? `<h2 style="padding-top:34px">App</h2><p class="dim" style="padding:6px 0 12px" id="fassung">${verText()}</p><div class="row">${installer ? '<button class="btn main" data-act="install">Auf dem Startbildschirm installieren</button>' : ''}<button class="btn" data-act="neu">Nach neuer Fassung suchen</button></div>` : ''}
  <h2 style="padding-top:34px">Sicherung</h2><p class="dim" style="padding:6px 0 12px">Plan und Fortschritt liegen nur auf diesem Gerät. Eine Sicherung ab und zu schützt vor Verlust. Eigene Videos sind nicht enthalten.</p><div class="row"><button class="btn" data-act="backup">Sicherung anlegen</button><button class="btn" data-act="restore">Sicherung zurückholen</button></div></div>`;
}

// ---------- Dialoge ----------
function dialog(html, wire, onclose) {
  const d = $('#dlg'); if (d.open) { d.onclose = null; d.close(); }
  d.innerHTML = html; d.onclose = () => { if (d.open) return; d.onclose = null; d.innerHTML = ''; onclose?.(); };
  d.showModal(); d.scrollTop = 0; d.querySelectorAll('[data-close]').forEach(b => b.onclick = () => d.close()); animate(d); wire?.(d);
}
let toastT;
function toast(t, un) { const e = $('#toast'); e.innerHTML = `<span style="padding:8px 0">${esc(t)}</span>${un && undo ? '<button data-act="undo">Rückgängig</button>' : ''}`; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => e.hidden = true, un ? 9000 : 4000); }

const figOpts = f => Object.keys(Fig.F).map(k => `<option value="${k}" ${k === f ? 'selected' : ''}>${esc(FIGN[k] || k)}</option>`).join('');
const FIGN = { armkreisen: 'Armkreisen', pullapart: 'Band Pull-Apart', aussenrotation: 'Außenrotation', handgelenk: 'Handgelenke', kompression: 'Compression Hold', langsitzheben: 'Pike Leg Lifts', einbein: 'Beinheben einzeln im Sitz', blockkompression: 'Compression Lifts erhöht', gehen: 'Gehen Laufband', laufen: 'Laufen Laufband', scapliegestuetz: 'Scapular Push-Up', liegestuetz: 'Liegestütz', handstand: 'Handstand an der Wand', abgang: 'Handstand-Abgang', elefant: 'Elephant Walk', pikegehen: 'Pike Walk', schultertippen: 'Shoulder Taps', pikeliegestuetz: 'Pike Push-Up', dips: 'Dips', beinheben: 'Beinheben liegend', superman: 'Superman', bouldern: 'Bouldern', birddog: 'Bird-Dog', goblet: 'Kniebeuge', rdl: 'Einbeiniges Kreuzheben', bruecke: 'Glute Bridge', wandgleiten: 'Wall Slides', kraehe: 'Krähe', pressexzentrik: 'Press-Exzentrik', wallwalk: 'Wall-Walks', leiste: 'Fingerboard Leiste', drag: 'Fingerboard offener Griff', repeaters: 'Fingerboard Repeaters', scapklimm: 'Scapular Pull-Up', klimmzug: 'Klimmzug', negativ: 'Negativer Klimmzug', iso: 'Klimmzug halten', aushaengen: 'Aushängen', knieheben: 'Knieheben im Hang', ringrudern: 'Ringrudern', australisch: 'Australian Pull-Up', tucklsit: 'Tuck L-Sit', einbeinlsit: 'L-Sit einbeinig', lsitdruecken: 'L-Sit hochdrücken', pallof: 'Pallof Press', seitstuetz: 'Seitstütz', hollow: 'Hollow Hold', handtuch: 'Hängen am Handtuch', trizeps: 'Trizeps über Kopf', renegade: 'Renegade Row', diamant: 'Enge Liegestütz', allgemein: 'Allgemeine Figur' };
const dayOpts = d => [...DAYS, 'Mittwoch (Alternative)'].map((n, i) => `<option value="${i}" ${i === d ? 'selected' : ''}>${n}</option>`).join('');

function openEx(id, w) {
  const e = S.ex[id], at = lists(w).findIndex(l => l.includes(id)), v = last(e);
  dialog(`<div class="stack"><div class="row"><h2 class="grow">${esc(e.name)}</h2><button class="x" data-close aria-label="Schließen">×</button></div><div class="show">${media(e)}</div>
  <p><b>${esc(amountText(e))}</b>${e.sets > 1 && e.rest ? `, ${span(e.rest)} Erholung` : ''}</p><p>${esc(e.detail)}</p>${v ? `<p class="dim">${esc(v)}</p>` : ''}
  <div class="row"><button class="btn main" data-x="go">Nur diese Übung starten</button><button class="btn" data-x="edit">Bearbeiten</button><button class="btn red" data-x="del">Entfernen</button></div>
  <label>Kommentar von heute<textarea id="kom" rows="2" placeholder="z. B. 3 von 10 geschafft">${esc(entry(e.name)?.note)}</textarea></label><button class="btn" data-x="hist">Verlauf zeigen</button>
  <label>Verschieben nach<select id="mv">${dayOpts(at)}</select></label></div>`, d => {
    d.querySelector('[data-x=go]').onclick = () => { d.close(); begin([e]); };
    d.querySelector('[data-x=edit]').onclick = () => editEx(id, null, w);
    d.querySelector('[data-x=del]').onclick = () => askScope(`„${e.name}“ weglassen?`, '', a => apply(w, a, l => place(l, id, null)), 'Ganz entfernen');
    d.querySelector('#kom').oninput = ev => comment(e, entry(e.name)?.feel || '', ev.target.value);
    d.querySelector('[data-x=hist]').onclick = () => { d.close(); H = { n: e.name, z: '0', on: true }; go('verlauf'); };
    d.querySelector('#mv').onchange = ev => move(id, w, +ev.target.value, null);
  });
}
function editEx(id, day, w) {
  const e = id ? S.ex[id] : { name: '', raw: '3 × 10 Wdh.', detail: '', rest: 60, fig: '' };
  let file, wipe = false;
  dialog(`<form method="dialog"><div class="row"><h2 class="grow">${id ? 'Übung bearbeiten' : 'Neue Übung'}</h2><button type="button" class="x" data-close aria-label="Schließen">×</button></div>
  <label>Name<input id="e-name" required value="${esc(e.name)}"></label><div class="two"><label>Umfang<input id="e-am" required value="${esc(e.raw)}" placeholder="3 × 10 Wdh. oder 4 × 20 Sek./Seite"></label><label>Erholung in Sekunden<input id="e-rest" type="number" min="0" max="900" value="${e.rest}"></label></div>
  <label>Ausführung<textarea id="e-det" rows="3">${esc(e.detail)}</textarea></label><label>Figur<select id="e-fig"><option value="">Automatisch nach Name</option>${figOpts(e.fig)}</select></label>
  <label>Eigenes Video statt Figur<input id="e-vid" type="file" accept="video/*"></label>${id && vids[id] ? '<button type="button" class="btn" id="e-wipe">Video entfernen</button>' : ''}<p id="e-msg" role="alert"></p><button class="btn main big">Speichern</button></form>`, d => {
    d.querySelector('#e-vid').onchange = ev => file = ev.target.files[0];
    const wp = d.querySelector('#e-wipe'); if (wp) wp.onclick = () => { wipe = true; wp.textContent = 'Video wird beim Speichern entfernt'; };
    d.querySelector('form').onsubmit = async ev => {
      ev.preventDefault();
      const g = i => d.querySelector(i).value.trim(), n = Plan.makeEx(g('#e-name'), g('#e-am'), g('#e-det'), (g('#e-fig') !== e.fig || g('#e-name') === e.name ? g('#e-fig') : '') || undefined);
      if (n.bad) { d.querySelector('#e-msg').textContent = 'Den Umfang verstehe ich nicht. Beispiele: 3 × 10 Wdh., 4 × 20 Sek./Seite, 5 Min.'; return; }
      const r = parseInt(g('#e-rest'), 10); n.rest = r >= 0 ? Math.min(900, r) : 60; delete n.guess;
      remember(); if (id) n.id = id; S.ex[n.id] = n; if (!id) apply(w, true, l => place(l, n.id, day));
      save();
      try { if (wipe) { await store('readwrite', s => s.delete(n.id)); delete vids[n.id]; } if (file) { await store('readwrite', s => s.put(file, n.id)); vids[n.id] = URL.createObjectURL(file); } } catch { toast('Das Video ließ sich nicht speichern.'); }
      d.close(); render(); toast('Gespeichert.', true);
    };
  });
}

// ---------- Kommentare und Verlauf ----------
// Ein Eintrag je Übung und Tag: d Datum, feel, note, a Umfang, hi und u Ziel an diesem Tag
const HURT = 'Zug im Finger';
const entry = (n, d = iso(new Date())) => S.vals[n]?.find(v => v.d === d && v.feel !== HURT);
function comment(e, feel, note) {
  const o = entry(e.name); note = note.trim();
  if (!feel && !note && !o?.r) { if (o) { S.vals[e.name] = S.vals[e.name].filter(v => v !== o); if (!S.vals[e.name].length) delete S.vals[e.name]; save(); } return; }
  if (o) Object.assign(o, { feel, note }); else { const a = S.vals[e.name] ||= []; a.push({ d: iso(new Date()), feel, note, a: amountText(e), hi: e.hi, u: e.unit }); if (a.length > 200) a.shift(); }
  save();
}
// Geschaffte Sätze eines Tages, z. B. r = [10, 8, 6]
function record(e, r) {
  if (!S.set.saetze || !r?.length || !r.some(x => x > 0)) return; const o = entry(e.name), v = { r: [...r], g: target(e), k: e.kind, a: amountText(e), hi: e.hi, u: e.unit };
  if (o) Object.assign(o, v); else { const a = S.vals[e.name] ||= []; a.push({ d: iso(new Date()), feel: '', note: '', ...v }); if (a.length > 200) a.shift(); }
  save();
}
const target = e => e.kind === 'int' ? e.n : e.hi;
const setUnit = (k, u) => k === 'int' ? 'Hänge' : k === 'time' ? 'Sek.' : u;
const sets = v => v.r ? `${v.r.join(', ')} ${setUnit(v.k, v.u)}` : '';
// Zahl für den Verlauf. Steht im Kommentar eine andere Zahl und die Sätze sind unverändert, zählt der Kommentar
function result(v) {
  const q = Plan.readNote(v.note, v); if (!v.r || (q && v.r.every(x => x === v.g))) return q;
  return { got: v.r.reduce((a, b) => a + b, 0), goal: v.g * v.r.length, unit: setUnit(v.k, v.u) + (v.r.length > 1 ? ' gesamt' : '') };
}
let H = { n: '', z: '0', on: false };
const dm = k => { const d = day0(k); return `${d.getDate()}. ${MON[d.getMonth()].slice(0, 3)}${d.getFullYear() === new Date().getFullYear() ? '' : ' ' + d.getFullYear()}`; };
const got = q => `${String(q.got).replace('.', ',')}${q.goal ? ' von ' + String(q.goal).replace('.', ',') : ''} ${q.unit}`.trim();
function history() {
  const names = Object.keys(S.vals).filter(n => S.vals[n].length).sort((a, b) => a.localeCompare(b, 'de')), all = H.n && !names.includes(H.n) ? [H.n, ...names] : names;
  const opt = (v, t, c) => `<option value="${esc(v)}" ${v === c ? 'selected' : ''}>${esc(t)}</option>`, from = +H.z ? iso(plus(new Date(), -H.z)) : '';
  const out = (H.n ? [H.n] : names).map(n => histOne(n, from)).join('');
  return `<div class="wrap"><div class="head"><h1>Verlauf</h1><button class="btn" data-tab="kalender">Zum Kalender</button></div>${names.length || H.n ? `<div class="hform"><label>Übung<select data-hist="n">${opt('', 'Alle mit Einträgen', H.n)}${all.map(n => opt(n, n, H.n)).join('')}</select></label><label>Zeitraum<select data-hist="z">${opt('0', 'Alles', H.z)}${opt('28', 'Letzte 4 Wochen', H.z)}${opt('91', 'Letzte 3 Monate', H.z)}</select></label>${H.on ? '' : '<button class="btn main big" data-act="auswerten">Verlauf zeigen</button>'}</div>${H.on ? out || '<p>In diesem Zeitraum gibt es keine Einträge.</p>' : ''}` : '<p style="padding-top:18px">Noch keine Einträge. Schreib nach einer Übung oder in der geöffneten Übung einen dazu, zum Beispiel „3 von 10 geschafft“.</p>'}</div>`;
}
function histOne(n, from) {
  const v = (S.vals[n] || []).map((x, i) => ({ ...x, i, q: result(x) })).filter(x => x.d >= from);
  if (!v.length) return H.n ? `<p>Zu „${esc(n)}“ gibt es in diesem Zeitraum keine Einträge.</p>` : '';
  const units = {}; for (const x of v) if (x.q) (units[x.q.unit] ||= []).push(x);
  const m = Object.values(units).sort((a, b) => b.length - a.length)[0] || [], cnt = ['leicht', 'passt', 'schwer'].map(f => [f, v.filter(x => x.feel === f).length]).filter(x => x[1]);
  const days = Object.entries(S.log).filter(([k, l]) => k >= from && l.done.some(x => x.n === n)).length;
  const facts = [`${v.length} ${v.length === 1 ? 'Eintrag' : 'Einträge'}`, days && `an ${days} ${days === 1 ? 'Tag' : 'Tagen'} abgehakt`, m.length > 1 && `zuerst ${got(m[0].q)}, zuletzt ${got(m.at(-1).q)}`, ...cnt.map(([f, c]) => `${c}-mal ${f}`)].filter(Boolean);
  return `<section class="hist"><h2>${esc(n)}</h2><p class="dim">${esc(facts.join(' · '))}</p>${m.length > 1 ? curve(m) : ''}<ul>${v.toReversed().map(x => `<li><button data-entry="${x.i}" data-n="${esc(n)}" aria-label="Eintrag vom ${dm(x.d)} ändern"><time>${dm(x.d)}</time><b>${x.q ? esc(got(x.q)) : ''}</b><span>${esc([x.r?.length > 1 && sets(x), x.note, x.feel].filter(Boolean).join(' · '))}${x.a ? `<small>Geplant: ${esc(x.a)}</small>` : ''}</span></button></li>`).join('')}</ul></section>`;
}
// Punkte = erreicht, kurze Striche = Ziel an dem Tag
function curve(m) {
  const W = 720, T = 26, B = 172, t0 = +day0(m[0].d), t1 = +day0(m.at(-1).d), top = Math.max(...m.map(x => Math.max(x.q.got, x.q.goal || 0))) || 1;
  const X = x => 56 + (W - 112) * (t1 > t0 ? (day0(x.d) - t0) / (t1 - t0) : .5), Y = v => B - (B - T) * v / top, goal = m.some(x => x.q.goal), tx = (x, y, t, c = '') => `<text x="${x}" y="${y}" text-anchor="middle" ${c}>${t}</text>`;
  const ends = [m[0], m.at(-1)];
  return `<figure><svg viewBox="0 0 ${W} 204" role="img" aria-label="Verlauf: ${esc(m.map(x => dm(x.d) + ' ' + got(x.q)).join(', '))}"><path d="M24 ${B}H${W - 24}" class="ax"/>${m.map(x => x.q.goal ? `<path d="M${X(x) - 13} ${Y(x.q.goal)}h26" class="goal"/>` : '').join('')}<polyline points="${m.map(x => X(x) + ',' + Y(x.q.got)).join(' ')}" class="ln"/>${m.map(x => `<circle cx="${X(x)}" cy="${Y(x.q.got)}" r="6" class="pt"><title>${dm(x.d)}: ${esc(got(x.q))}</title></circle>`).join('')}${ends.map(x => tx(X(x), Y(x.q.got) + (Y(x.q.got) - Y(x.q.goal || top) < 48 ? 30 : -13), String(x.q.got).replace('.', ','), 'class="v"') + `<text x="${x === m[0] ? 24 : W - 24}" y="198" text-anchor="${x === m[0] ? 'start' : 'end'}">${dm(x.d)}</text>`).join('')}</svg><figcaption class="dim"><i class="k1"></i>Erreicht${m[0].q.unit ? ' in ' + esc(m[0].q.unit) : ''}${goal ? '<i class="k2"></i>Ziel' : ''}</figcaption></figure>`;
}
function editEntry(n, i) {
  const a = S.vals[n], x = a[i];
  dialog(`<form method="dialog"><h2>${esc(n)}, ${dm(x.d)}</h2><label>Kommentar<textarea id="k-txt" rows="3">${esc(x.note)}</textarea></label><div class="row"><button class="btn main">Speichern</button><button type="button" class="btn red" id="k-del">Eintrag löschen</button><button type="button" class="btn" data-close>Abbrechen</button></div></form>`, d => {
    const end = () => { if (!a.length) delete S.vals[n]; save(); d.close(); render(); };
    d.querySelector('form').onsubmit = ev => { ev.preventDefault(); x.note = d.querySelector('#k-txt').value.trim(); if (!x.note && !x.feel && !x.r) a.splice(i, 1); end(); };
    d.querySelector('#k-del').onclick = () => { a.splice(i, 1); end(); };
  });
}

// ---------- Import ----------
let imp = null, impText = '', impOnly, fresh = '';
const mark = t => { let h = 7; for (const c of t) h = (h * 31 + c.charCodeAt(0)) | 0; return h; };
function importer() {
  if (!imp) return `<div class="wrap"><div class="head"><h1>${impOnly === ALT ? 'Alternative für Mittwoch' : 'Plan einfügen'}</h1><button class="btn" data-act="impx">Abbrechen</button></div><p style="padding:12px 0">${impOnly === ALT ? 'Füge die Übungen als Tabelle ein. Eine Spalte für den Tag ist nicht nötig.' : 'Füge die ganze Tabelle ein, mit Tag, Übung, Sätzen oder Dauer und Ausführung.'}</p><textarea class="paste" id="paste" aria-label="Plan" placeholder="| Tag | Übung | Sätze | Ausführung |&#10;| Montag | Dead Hang | 2 × 40 Sek. | Entspannt aushängen |">${esc(impText)}</textarea><div class="row" style="padding:14px 0"><button class="btn main big" data-act="parse">Plan erkennen</button></div></div>`;
  const bad = imp.rows.filter(r => r.warn.length).length, g = imp.rows.filter(r => r.ex.guess).length, days = [...new Set(imp.rows.map(r => r.day))].sort((a, b) => a - b);
  return `<div class="wrap"><div class="head"><h1>${imp.rows.length} Übungen erkannt</h1><button class="btn" data-act="impback">Zurück zum Text</button></div>
  <p style="padding:12px 0">${bad ? `${bad} ${bad === 1 ? 'Zeile ist' : 'Zeilen sind'} gelb markiert und ${bad === 1 ? 'braucht' : 'brauchen'} einen Blick. ` : 'Alles eindeutig. '}${g ? `Bei ${g} Übungen stand keine Pause, dort ist ein Vorschlag eingetragen.` : ''}</p>
  ${days.map(d => `<h2 style="padding-top:18px">${d < 0 ? 'Ohne Tag' : d === ALT ? 'Mittwoch (Alternative)' : DAYS[d]}</h2>${imp.rows.map((r, i) => r.day !== d ? '' : `<div class="imp ${r.warn.length ? 'warn' : ''}"><div class="thumb">${Fig.still(r.ex.fig)}</div><input data-imp="name" data-i="${i}" value="${esc(r.ex.name)}" aria-label="Name"><input data-imp="raw" data-i="${i}" value="${esc(r.ex.raw)}" aria-label="Umfang"><select data-imp="day" data-i="${i}" aria-label="Tag">${d < 0 ? '<option value="-1">Tag wählen</option>' : ''}${dayOpts(d)}</select><input data-imp="rest" data-i="${i}" type="number" min="0" value="${r.ex.rest}" aria-label="Erholung in Sekunden"><button class="x" data-impdel="${i}" aria-label="Zeile löschen">×</button>${r.warn.length ? `<em>${esc(r.warn.join(', '))}</em>` : ''}</div>`).join('')}`).join('')}
  ${imp.notes.length ? `<div class="note" style="margin-top:20px"><b>Hinweise aus dem Text</b>${imp.notes.map(n => `<p>${esc(n)}</p>`).join('')}</div>` : ''}
  <div class="row" style="padding:22px 0">${impOnly === ALT ? '' : '<button class="btn main big" data-act="impall">Ganzen Plan übernehmen</button>'}<button class="btn ${impOnly === ALT ? 'main ' : ''}big" data-act="impdays">${impOnly === ALT ? 'Übernehmen' : 'Nur diese Tage ersetzen'}</button></div></div>`;
}
function impApply(all) {
  if (!imp.rows.length) return toast('Es ist keine Übung übrig.');
  if (imp.rows.some(r => r.day < 0)) return toast('Bitte erst allen Übungen einen Tag geben.');
  if (imp.rows.some(r => r.ex.bad)) return toast('Bitte erst den Umfang der gelben Zeilen eintragen, zum Beispiel 3 × 10 Wdh.');
  remember();
  if (Object.keys(S.ex).length) { S.archive.unshift(copy({ date: iso(new Date()), ex: S.ex, base: S.base, notes: S.notes })); S.archive.length = Math.min(5, S.archive.length); }
  // Gleiche Übung am gleichen Tag behält ihre Kennung, damit Häkchen und Videos erhalten bleiben
  const used = new Set();
  for (const r of imp.rows) { const o = S.base[r.day].find(id => !used.has(id) && S.ex[id]?.name === r.ex.name); if (o) { r.ex.id = o; used.add(o); } }
  const days = new Set(imp.rows.map(r => r.day)), keepAlt = S.base[ALT];
  if (all) { S.base = blank().base; if (!days.has(ALT)) S.base[ALT] = keepAlt; for (const k of Object.keys(S.weeks)) if (k >= wk(0)) delete S.weeks[k].d; S.notes = imp.notes; }
  else { for (const d of days) { S.base[d] = []; for (const [k, o] of Object.entries(S.weeks)) if (o.d && k >= wk(0)) o.d[d] = []; } S.notes = [...new Set([...S.notes, ...imp.notes])]; }
  for (const r of imp.rows) { S.ex[r.ex.id] = r.ex; S.base[r.day].push(r.ex.id); if (!all) for (const [k, o] of Object.entries(S.weeks)) if (o.d && k >= wk(0)) o.d[r.day].push(r.ex.id); }
  if (fresh && impText === fresh) { S.seed = mark(fresh); fresh = ''; }
  prune(); S.session = null; imp = null; impText = ''; save(); go(impOnly === ALT ? 'woche' : 'heute'); toast('Plan übernommen.', true);
}
function prune() { const u = new Set([...S.base, ...Object.values(S.weeks).flatMap(o => o.d || [])].flat()); for (const id of Object.keys(S.ex)) if (!u.has(id)) delete S.ex[id]; }

// ---------- Ton, Sprache, Display ----------
let ac, lock;
const wake = () => { try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume(); } catch { } };
function beep(f = 880, d = .12, v = .5, at = 0) { if (!S.set.ton || !ac) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.frequency.value = f; o.type = 'triangle'; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + .02); }
const buzz = p => { if (S.set.vibration) try { navigator.vibrate?.(p); } catch { } };
const SND = { turn: () => { beep(784, .18, .6); beep(1047, .3, .6, .2); buzz([90, 70, 90, 70, 90]); }, work: () => { buzz(350); beep(1175, .45, .7); }, rest: () => { buzz([160, 90, 160]); beep(784, .18, .6); beep(523, .4, .6, .2); }, tick: () => beep(740, .1, .45), mark: () => { beep(988, .12); beep(1319, .2, .5, .13); }, fin: () => { buzz([200, 100, 200, 100, 500]); beep(659, .16); beep(784, .16, .5, .16); beep(1047, .5, .6, .32); } };
function say(t) { if (!S.set.sprache || !window.speechSynthesis) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'de-DE'; speechSynthesis.speak(u); }
// Display anlassen: Android nimmt die Sperre beim App-Wechsel oder im Energiesparmodus weg, darum fragt watch() im Training immer wieder nach
let wantLock = false, asking = false, warned = false, seen = 0;
async function awake(on) {
  wantLock = on; if (!on) { const l = lock; lock = null; try { await l?.release(); } catch { } return; }
  if (asking || document.hidden || (lock && !lock.released)) return; asking = true;
  try { const l = await navigator.wakeLock.request('screen'); if (wantLock) { lock = l; warned = false; } else l.release(); }
  catch { if (wantLock && !warned && !document.hidden) { warned = true; toast('Das Display könnte ausgehen. Schalte dafür den Energiesparmodus aus.'); } }
  asking = false;
}
const watch = () => { if (Date.now() - seen > 2000) { seen = Date.now(); if (!document.hidden) awake(true); } };

// ---------- Training ----------
// R.mode: look (vormachen), run (läuft), between (Erholung vor der nächsten Übung), end
let R = null, timer;
const cur = () => R.list[R.i], isFin = e => Fig.F[e.fig]?.fin;
const last = e => { const v = S.vals[e.name]?.at(-1); return S.set.werte && v ? `Letztes Mal: ${[sets(v), v.note, v.feel].filter(Boolean).join(', ')}` : ''; };
function startDay() {
  const w = wk(0), d = pick ?? wday(new Date()), dn = doneIn(w), l = items(w, d).filter(e => !dn.has(e.id));
  const gear = [...new Set(l.flatMap(e => (Fig.F[e.fig]?.g || '').split(/,\s*/)).filter(Boolean))];
  if (!S.set.kurz && !(S.set.geraete && gear.length)) return begin(l);
  dialog(`<div class="stack"><h2>Bevor es losgeht</h2>${S.set.geraete && gear.length ? `<div class="note"><b>Bereitlegen</b><p>${esc(gear.join(', '))}</p></div>` : ''}<div class="row"><button class="btn main big" data-m="0">${S.set.kurz ? 'Ganzes Programm' : 'Los'}</button>${S.set.kurz ? '<button class="btn big" data-m="30">30 Minuten</button><button class="btn big" data-m="20">20 Minuten</button>' : ''}</div><button class="btn" data-close>Abbrechen</button></div>`,
    x => x.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { x.close(); begin(+b.dataset.m ? shorten(l, +b.dataset.m) : l); }));
}
function shorten(l, min) {
  let left = min * 60; const out = [];
  for (const e of l) { const c = copy(e); if (c.kind === 'check') continue; c.sets = Math.min(2, c.sets); if (c.kind === 'time' && c.hi > left / 2) c.lo = c.hi = Math.max(60, Math.floor(left / 120) * 60); const t = estimate(c); if (t <= left) { out.push(c); left -= t; } }
  return out.length ? out : l;
}
function begin(l) { if (!l.length) return; wake(); R = { list: copy(l), i: 0, k: 0, mode: 'look', left: 0, held: false, res: [], sel: 0 }; openPlayer(); }
function resume() {
  wake(); R = copy(S.session); R.res ||= []; const at = R.endAt; R.endAt = 0;
  if (at && resting()) { R.held = false; R.end = at; R.tick = 99; openPlayer(); return back(); }
  R.held = R.mode === 'between' || (R.mode === 'run' && !!R.ph[R.k].dur); openPlayer();
}
const resting = () => R.mode === 'between' || (R.mode === 'run' && R.ph[R.k].p === 'rest');
// Rückkehr aus einer anderen App oder der Sperre: Die Erholung ist weitergelaufen. War sie schon um, startet nichts ohne sie
function back() {
  if (!R || R.held || !R.end || !resting() || remaining() > 0) return;
  if (R.mode === 'between') toLook(R.i); else if (!R.ph[R.k + 1].dur) enter(R.k + 1); else { R.end = 0; R.left = 5; R.held = true; keep(); draw(); }
  toast('Die Erholung ist schon um.');
}
function openPlayer() { $('#toast').hidden = true; $('#player').hidden = false; document.body.style.overflow = 'hidden'; awake(true); clearInterval(timer); timer = setInterval(beat, 100); draw(); }
function keep() { R.left = remaining(); S.session = R.mode === 'end' ? null : copy({ ...R, end: 0, endAt: R.end && resting() ? R.end : 0 }); save(); }
function quit(store = true) { if (store) keep(); clearInterval(timer); R = null; awake(false); window.speechSynthesis?.cancel(); $('#player').hidden = true; $('#player').innerHTML = ''; document.body.style.overflow = ''; render(); }
const remaining = () => R.held ? R.left : R.end ? (R.end - Date.now()) / 1000 : R.left || 0;
function clockTo(s) { R.left = s; R.total = Math.max(s, R.total || 0); R.end = R.held ? 0 : Date.now() + s * 1000; R.tick = 99; }
// Ergebnis je Satz: erst einmal das Ziel. Wer überspringt, bekommt nur, was bis dahin geschafft war
function credit(q, cut) {
  const e = cur(), i = q.set - 1, t = target(e); R.sel = i;
  if (e.kind === 'int') { R.res[i] ??= t; if (cut !== undefined) R.res[i]--; }
  else R.res[i] = Math.min(R.res[i] ?? t, cut === undefined ? t : e.kind === 'time' ? Math.max(0, Math.floor(cut)) : 0);
}
const counts = e => S.set.saetze && e.kind !== 'check' && !(e.kind === 'time' && e.sets === 1 && e.hi >= 120);
function steps(e, r) {
  return !counts(e) || !r?.length ? '' : `<div class="res"><span>Geschafft${e.side && e.kind !== 'int' ? ' je Seite' : ''} <small>${esc(setUnit(e.kind, e.unit))}</small></span><button class="btn" data-p="less" aria-label="Weniger">−</button><div>${r.map((v, i) => `<button data-chip="${i}" aria-pressed="${i === R.sel}" aria-label="Satz ${i + 1}: ${v}">${v}</button>`).join('')}</div><button class="btn" data-p="more" aria-label="Mehr">+</button></div>`;
}
function adjust(n) {
  const after = R.mode === 'between' || R.mode === 'end', e = after ? R.prev : cur(), r = after ? R.done : R.res, st = e.kind !== 'time' || e.hi < 15 ? 1 : e.hi >= 300 ? 60 : 5;
  r[R.sel] = Math.max(0, Math.min(e.kind === 'int' ? e.n : 9999, r[R.sel] + n * st)); if (after) record(e, r); if (R.mode !== 'end') keep(); draw();
}
function enter(k) {
  const was = R.ph?.[R.k], cut = R.cut; delete R.cut; if (was && k === R.k + 1 && ['work', 'reps'].includes(was.p)) credit(was, cut);
  const e = cur(); R.ph ||= phases(e); R.k = k; R.held = false; R.lo = false;
  if (k >= R.ph.length) return finish();
  const p = R.ph[k]; R.mode = 'run'; if (['work', 'reps'].includes(p.p) && !(p.rep > 1) && p.side !== 2) R.res.length = Math.min(R.res.length, p.set - 1); R.total = 0; R.end = 0; R.left = 0;
  if (p.dur) clockTo(p.dur);
  if (p.p === 'work' || p.p === 'reps') { SND.work(); if (!(p.rep > 1)) say(p.side === 2 ? 'Los' : `Satz ${p.set}. Los`); }
  if (p.p === 'rest' || p.p === 'off') { SND.rest(); if (p.p === 'rest') say('Erholung'); }
  if (p.p === 'switch') { SND.turn(); say('Seite wechseln'); }
  if (p.p === 'ready') say(`${e.name}. Bereit machen`);
  if (isFin(e) && !S.fingerStart) S.fingerStart = iso(new Date());
  keep(); if (!R.held && p.dur) R.end = Date.now() + p.dur * 1000; draw();
}
function log(e, add = true, date = iso(new Date())) {
  const l = S.log[date] ||= { done: [] }; l.done = l.done.filter(x => x.id !== e.id); if (add) l.done.push({ id: e.id, n: e.name, fig: e.fig, a: amountText(e) }); if (!l.done.length) delete S.log[date];
}
function finish() {
  const e = cur(); log(e); R.prev = e; R.done = counts(e) ? R.res : []; R.res = []; R.sel = R.done.length - 1; record(e, R.done); const was = entry(e.name); R.feel = was?.feel || ''; R.note = was?.note || ''; R.ph = null; R.k = 0; R.i++; R.total = 0;
  if (R.i >= R.list.length) { R.mode = 'end'; R.end = 0; SND.fin(); say('Geschafft'); S.session = null; save(); return draw(); }
  SND.rest(); R.mode = 'between'; clockTo(e.kind === 'check' ? 30 : Math.min(90, Math.max(30, e.rest))); say(`Erholung. Als Nächstes ${cur().name}`); const end = R.end; keep(); R.end = end; draw();
}
function toLook(i) { R.i = i; R.res = []; R.ph = null; R.k = 0; R.mode = 'look'; R.held = false; R.end = 0; R.left = 0; keep(); draw(); }
function beat() {
  if (R) watch();
  if (!R || R.held || !R.end) return;
  const s = remaining(), c = Math.ceil(s), p = R.mode === 'run' ? R.ph[R.k] : null;
  if (s <= 0 && document.hidden) { if (!R.rang) { R.rang = true; SND.work(); } return; }
  R.rang = false;
  if (s <= 0) return p ? enter(R.k + 1) : (SND.mark(), toLook(R.i));
  if (c !== R.tick) {
    if (c <= 3 && c < R.tick && !(p && p.p === 'off') && !(p && p.p === 'work' && p.dur <= 7)) SND.tick();
    if (p?.p === 'rest' && c === 10 && p.dur > 15) { SND.mark(); say('Bereit machen'); }
    if (p?.lo && !R.lo && p.dur - c >= p.lo) { R.lo = true; SND.mark(); const x = $('#hint'); if (x) x.textContent = 'Ziel erreicht, weiter bis ' + p.dur; }
    R.tick = c; const x = $('#num'); if (x) { const t = mmss(s); x.textContent = t; $('#clock').classList.toggle('long', t.length > 2); }
  }
  const b = $('#bar'); if (b) b.style.transform = `scaleX(${Math.max(0, Math.min(1, s / R.total))})`;
}
function hold(on = !R.held) {
  if (R.mode === 'look' || R.mode === 'end') return;
  if (on) { R.left = remaining(); R.held = true; R.end = 0; window.speechSynthesis?.cancel(); } else { wake(); awake(true); R.held = false; const p = R.mode === 'run' ? R.ph[R.k] : null; if (!p || p.dur) R.end = Date.now() + R.left * 1000; }
  keep(); if (!R.held && R.left > 0) R.end = Date.now() + R.left * 1000; draw();
}
const saveFeel = () => { if (R?.prev) comment(R.prev, R.feel, R.note); };
function raise(e) {
  if (!S.set.steigerung || !S.ex[e.id] || !['time', 'reps'].includes(e.kind)) return null;
  const v = (S.vals[e.name] || []).filter(x => x.feel).slice(-2); if (v.length < 2 || v.some(x => x.feel !== 'leicht')) return null;
  if (e.every) return null; const st = e.kind === 'reps' ? 1 : e.hi >= 300 ? 60 : isFin(e) ? 1 : 5; return { lo: e.lo + st, hi: e.hi + st, t: e.kind === 'reps' ? '1 Wiederholung' : span(st) };
}
const feel = () => !R.prev ? '' : steps(R.prev, R.done) + (!S.set.werte ? '' : `<div><p style="margin-bottom:8px;font-weight:650">Wie war ${esc(R.prev.name)}?</p><div class="feel">${['leicht', 'passt', 'schwer'].map(f => `<button class="btn" data-feel="${f}" aria-pressed="${R.feel === f}">${f}</button>`).join('')}<input id="note" value="${esc(R.note)}" placeholder="Kommentar, z. B. 3 von 10 geschafft" aria-label="Kommentar" autocomplete="off"></div></div>`);

let shown = '';
function draw() {
  const P = $('#player'), m = R.mode, e = m === 'end' ? R.prev : cur(), p = m === 'run' ? R.ph[R.k] : null, n = R.list.length;
  const look = m === 'look' || m === 'end' || p?.p === 'check';
  P.className = (look ? 'look' : p?.p === 'ready' || p?.p === 'switch' ? 'ready' : m === 'between' || p?.p === 'rest' || p?.p === 'off' ? 'rest' : 'work') + (R.held ? ' held' : '');
  const early = isFin(e) && S.set.finger && (!S.fingerStart || new Date() - day0(S.fingerStart) < 21 * 864e5);
  const later = e.later && iso(new Date()) >= e.later.from ? `<p class="note"><b>Ab jetzt:</b> ${esc(e.later.text)}</p>` : '';
  const safe = early ? '<p class="note"><b>Füße entlasten:</b> In den ersten 3 Wochen bleiben die Füße leicht auf dem Boden oder Stuhl. Daumen nicht über die Finger legen.</p>' : '';
  const hurt = isFin(e) && S.set.finger && m !== 'end' ? '<button class="btn hurt" data-p="hurt">Zug im Finger</button>' : '';
  let side;
  if (m === 'end') side = `<h1>Geschafft!</h1><p class="amt">${R.list.length === 1 ? 'Übung erledigt' : 'Training erledigt'}</p>${feel()}<button class="pause" data-p="quit">Fertig</button>`;
  else if (m === 'look') { const u = raise(e); side = `<h1>${esc(e.name)}</h1><p class="amt">${esc(amountText(e))}</p>${e.sets > 1 && e.rest ? `<p>${span(e.rest)} Erholung zwischen den ${e.kind === 'int' ? 'Runden' : 'Sätzen'}</p>` : ''}${last(e) ? `<p>${esc(last(e))}</p>` : ''}${later}${safe}${u ? `<div class="note row"><span class="grow">Zweimal leicht. Lust auf ${u.t} mehr?</span><button class="btn main" data-p="raise">Übernehmen</button></div>` : ''}<button class="pause" data-p="go">Start</button><div class="ctl"><button class="btn" data-p="prevx" ${R.i ? '' : 'disabled'}>Vorige</button><button class="btn" data-p="nextx">Auslassen</button>${hurt}</div>`; }
  else if (p?.p === 'check') side = `<h1>${esc(e.name)}</h1><p class="amt">${esc(amountText(e))}</p><button class="pause" data-p="ok">Erledigt</button><div class="ctl"><button class="btn" data-p="back">Zurück</button></div>`;
  else {
    const L = m === 'between' ? 'Erholung' : { ready: 'Bereit machen', work: e.kind === 'int' ? 'Hängen' : 'Los', off: 'Lösen', rest: e.fig === 'laufen' ? 'Gehen' : 'Erholung', switch: 'Seite wechseln', reps: 'Los' }[p.p];
    const s = remaining(), t = p?.p === 'reps' ? (e.lo === e.hi ? String(e.hi) : `${e.lo}–${e.hi}`) : mmss(s);
    const R2 = m === 'between' ? `noch ${n - R.i} ${n - R.i === 1 ? 'Übung' : 'Übungen'}` : e.sets < 2 ? '' : `${p.p === 'rest' ? 'gleich ' : ''}${e.kind === 'int' ? 'Runde' : 'Satz'} ${p.p === 'rest' ? p.set + 1 : p.set} von ${e.sets}`;
    const sm = p?.p === 'reps' ? `${esc(e.unit)}${e.side ? ' je Seite' : ''}` : p?.rep ? `Hang ${p.p === 'off' ? p.rep + 1 : p.rep} von ${e.n}` : p?.side ? `Seite ${p.side} von 2` : p?.em ? `${e.lo === e.hi ? e.hi : `${e.lo}–${e.hi}`} ${esc(e.unit)}, dann ausruhen` : p?.lo ? `Ziel ab ${p.lo}` : '';
    side = `<div class="lbl"><b>${R.held ? 'Angehalten' : L}</b><span>${R2}</span></div><div class="clock ${t.length > 2 ? 'long' : ''}" id="clock" role="timer"><span id="num">${t}</span>${sm ? `<small id="hint">${sm}</small>` : ''}</div>${p?.p === 'reps' ? '' : `<div class="prog"><i id="bar" style="transform:scaleX(${Math.min(1, s / (R.total || 1))})"></i></div>`}${m === 'between' ? feel() : p.p === 'rest' ? steps(e, R.res) : ''}
    ${p?.p === 'reps' ? '<button class="pause" data-p="set">Satz fertig</button>' : `<button class="pause" data-p="hold">${R.held ? 'Weiter' : 'Pause'}</button>`}
    <div class="ctl"><button class="btn" data-p="back">Zurück</button>${m === 'between' || p.p === 'rest' ? '<button class="btn" data-p="plus">+15 Sek.</button>' : ''}<button class="btn" data-p="skip">${m === 'between' || p.p === 'rest' ? 'Weiter' : 'Überspringen'}</button>${hurt}</div>`;
  }
  const cap = m === 'between' ? `Als Nächstes: ${e.name}` : e.name, top = `<button class="btn" data-p="close">Schließen</button><span class="grow" style="text-align:right">${m === 'end' ? '' : `Übung ${R.i + 1} von ${n}`}</span>`;
  const key = e.id + '|' + look + cap;
  // Die Figur läuft weiter, solange dieselbe Übung zu sehen ist
  if (shown === key && P.querySelector('.stage')) { P.querySelector('.top').innerHTML = top; P.querySelector('.side').innerHTML = side; }
  else { shown = key; P.innerHTML = `<div class="top">${top}</div><div class="stage"><div class="mv">${media(e)}</div><div class="cap"><h2>${esc(cap)}</h2>${look ? '' : `<b class="dose">${esc(amountText(e))}</b>`}<p>${esc(e.detail)}</p></div></div><div class="side">${side}</div>`; animate(P); }
}
const ACT = {
  go: () => { wake(); awake(true); enter(0); }, set: () => enter(R.k + 1), ok: () => enter(R.k + 1), hold: () => hold(),
  less: () => adjust(-1), more: () => adjust(1),
  skip: () => { if (R.mode === 'between') return toLook(R.i); const p = R.ph[R.k]; if (['work', 'reps'].includes(p.p)) R.cut = p.dur ? p.dur - remaining() : 0; enter(R.k + 1); }, plus: () => { const s = remaining() + 15; R.total = Math.max(R.total, s); if (R.held) R.left = s; else R.end += 15000; R.tick = 99; draw(); },
  back: () => { if (R.mode === 'between') return toLook(R.i - 1); let k = R.k - 1; while (k >= 0 && !['work', 'reps'].includes(R.ph[k].p)) k--; k < 0 ? toLook(R.i) : enter(k); },
  prevx: () => toLook(R.i - 1), nextx: () => R.i + 1 < R.list.length ? toLook(R.i + 1) : (S.session = null, save(), quit(false)),
  close: () => { if (R.mode === 'end') { saveFeel(); return quit(false); } if (R.mode !== 'look' && !R.held) hold(true); quit(); toast('Unterbrochen. „Weitermachen“ setzt genau hier fort.'); },
  quit: () => { saveFeel(); quit(false); },
  hurt: () => { const j = R.list.findIndex((x, i) => i > R.i && !isFin(x)); const e = cur(); (S.vals[e.name] ||= []).push({ d: iso(new Date()), feel: HURT, note: 'abgebrochen' }); save(); if (j < 0) { S.session = null; save(); quit(false); } else toLook(j); toast('Fingerboard beendet. Beim nächsten Mal nur weiter, wenn die Finger schmerzfrei sind.'); },
  raise: () => { const e = cur(), u = raise(e); for (const x of [e, S.ex[e.id]]) { x.lo = u.lo; x.hi = u.hi; x.raw = amountText(x).replace(' je Seite', '/Seite'); } S.vals[e.name].findLast(x => x.feel).feel = 'gesteigert'; save(); draw(); },
};
document.addEventListener('visibilitychange', () => { if (!R) return; if (document.hidden) { if (R.end && !resting()) hold(true); else keep(); } else { seen = 0; watch(); back(); } });
addEventListener('focus', () => { if (R) { seen = 0; watch(); } });

// ---------- Ziehen ----------
let D = null, ate = 0;
const ZONE = '.drop';
document.addEventListener('pointerdown', ev => {
  const c = ev.target.closest('.card'); if (!c || ev.button || !c.closest(ZONE) || D) return;
  const grip = ev.target.closest('.grip'); D = { c, id: c.dataset.id, x: ev.clientX, y: ev.clientY, pid: ev.pointerId };
  if (grip) lift(); else D.t = setTimeout(lift, 380);
});
function lift() {
  const r = D.c.getBoundingClientRect(), g = D.c.cloneNode(true); D.on = true; D.dx = D.x - r.left; D.dy = D.y - r.top; g.classList.add('ghost'); g.style.width = r.width + 'px'; const box = document.createElement('div'); if (D.c.closest('.col')) box.className = 'mini'; box.append(g); document.body.append(box); D.g = g; D.box = box; D.c.classList.add('lift');
  D.m = document.createElement('div'); D.m.className = 'mark'; D.zone = D.c.parentElement; D.home = [D.zone, D.c.nextElementSibling]; follow(); D.raf = requestAnimationFrame(edge);
}
function follow() {
  D.g.style.left = D.x - D.dx + 'px'; D.g.style.top = D.y - D.dy + 'px';
  const at = document.elementsFromPoint(D.x, D.y), z = at.find(n => n.matches?.(ZONE)) || at.find(n => n.matches?.('.col'))?.querySelector(ZONE); if (!z) return;
  const cards = [...z.querySelectorAll('.card')].filter(c => c !== D.c), grid = getComputedStyle(z).display === 'grid';
  D.before = cards.find(c => { const r = c.getBoundingClientRect(); return grid ? D.y < r.top || (D.y < r.bottom && D.x < r.left + r.width / 2) : D.y < r.top + r.height / 2; }) || null; D.zone = z;
  z.insertBefore(D.m, D.before);
}
function edge() { if (!D?.on) return; const w = D.zone.closest('.week'), v = innerHeight; if (D.y > v - 90) scrollBy(0, 9); else if (D.y < 120) scrollBy(0, -9); if (w) { if (D.x > innerWidth - 60) w.scrollLeft += 9; else if (D.x < 60) w.scrollLeft -= 9; } follow(); D.raf = requestAnimationFrame(edge); }
document.addEventListener('pointermove', ev => { if (!D || ev.pointerId !== D.pid) return; if (!D.on) { if (Math.hypot(ev.clientX - D.x, ev.clientY - D.y) > 9) stop(); return; } D.x = ev.clientX; D.y = ev.clientY; });
document.addEventListener('touchmove', ev => { if (D?.on) ev.preventDefault(); }, { passive: false });
function stop() { if (!D) return; clearTimeout(D.t); cancelAnimationFrame(D.raf); D.box?.remove(); D.m?.remove(); D.c.classList.remove('lift'); D = null; }
document.addEventListener('pointerup', ev => { if (!D || ev.pointerId !== D.pid) return; const d = D; if (d.on) follow(); stop(); if (d.on) { ate = Date.now(); move(d.id, d.zone.dataset.w, +d.zone.dataset.day, d.before?.dataset.id || null); } });
document.addEventListener('pointercancel', stop);
document.addEventListener('contextmenu', ev => { if (ev.target.closest('.card')) ev.preventDefault(); });

// ---------- Tippen ----------
const DO = {
  start: startDay, resume, drop: () => { S.session = null; save(); render(); }, undo: () => { $('#toast').hidden = true; doUndo(); },
  ab: () => { S.abFlip = S.abFlip ? 0 : 1; save(); render(); }, reset: () => { remember(); delete S.weeks[wk()].d; prune(); save(); render(); toast('Diese Woche folgt wieder dem Grundplan.', true); },
  import: () => { imp = null; impOnly = undefined; go('plan'); }, importalt: () => { imp = null; impOnly = ALT; go('plan'); }, impx: () => { impText = ''; go('heute'); }, impback: () => { imp = null; render(); },
  parse: () => { impText = $('#paste').value; const r = Plan.parsePlan(impText, impOnly); if (!r.rows.length) return toast('Darin ist keine Tabelle mit Übungen zu erkennen.'); imp = r; go('plan'); },
  impall: () => impApply(true), impdays: () => impApply(false), testton: () => { wake(); const t = S.set.ton, v = S.set.vibration; S.set.ton = S.set.vibration = true; SND.fin(); S.set.ton = t; S.set.vibration = v; },
  neu: lookNew, install: async () => { const i = installer; installer = null; await i.prompt(); render(); },
  evneu: () => evEdit(), evdone: () => { const k = iso(new Date()), e = evOn(k).e; (S.log[k] ||= { done: [] }).done.push({ id: 'event:' + e.id, n: e.n, fig: 'event', a: '' }); save(); render(); toast('Stark. Jetzt ausruhen.'); if (e.kind === 'mammut') hearts(); },
  krank: () => { sickSet(iso(new Date()), true); toast('Krank gemeldet. Gute Besserung!'); }, fit: () => { sickSet(iso(new Date()), false); toast('Schön, dass du wieder da bist.'); },
  widcal: () => { calM = 0; go('kalender'); }, widtri: triEdit, widadd: addTraining, widsay: () => { $('.wid').outerHTML = widget(true); },
  backup, restore, verlauf: () => { H = { n: '', z: '0', on: false }; go('verlauf'); }, auswerten: () => { H.on = true; render(); },
  fresh: () => { impOnly = undefined; impText = fresh; imp = Plan.parsePlan(fresh); go('plan'); }, freshno: () => { S.seed = mark(fresh); fresh = ''; save(); render(); },
};
document.addEventListener('click', ev => {
  if (Date.now() - ate < 350) { ev.preventDefault(); return; }
  const b = ev.target.closest('button'); if (!b || b.closest('dialog')) return; const d = b.dataset, w = b.closest('[data-w]')?.dataset.w || (tab === 'heute' ? wk(0) : wk());
  if (d.p) return ACT[d.p]?.();
  if (d.chip) { R.sel = +d.chip; return draw(); }
  if (d.feel) { R.feel = R.feel === d.feel ? '' : d.feel; R.note = $('#note').value; saveFeel(); b.parentElement.querySelectorAll('[data-feel]').forEach(x => x.setAttribute('aria-pressed', x.dataset.feel === R.feel)); return; }
  if (d.act) return DO[d.act]?.();
  if (d.tab) { if (d.tab === 'heute') pick = null; off = 0; return go(d.tab); }
  if (d.wed) { week(d.w).alt = d.wed === '1'; save(); return render(); }
  if (d.set) { S.set[d.set] = !S.set[d.set]; save(); return render(); }
  if (d.off) { off = +d.off ? off + +d.off : 0; return render(); }
  if (d.cal) { calM = +d.cal ? calM + +d.cal : 0; return render(); }
  if (d.pick !== undefined) { pick = null; return render(); }
  if (d.open) return openEx(d.open, w);
  if (d.add) return editEx(null, +d.add, w);
  if (d.tick) { const e = S.ex[d.tick], was = doneIn(w).has(e.id); if (was) for (let i = 0; i < 7; i++) { const k = iso(plus(day0(w), i)); if (S.log[k]) log(e, false, k); } else log(e); save(); return render(); }
  if (d.impdel) { imp.rows.splice(+d.impdel, 1); return render(); }
  if (d.arch) { remember(); const a = S.archive.splice(+d.arch, 1)[0]; S.archive.unshift(copy({ date: iso(new Date()), ex: S.ex, base: S.base, notes: S.notes })); S.ex = a.ex; S.base = a.base; S.notes = a.notes; for (const k of Object.keys(S.weeks)) delete S.weeks[k].d; S.session = null; save(); go('heute'); return toast('Früherer Plan ist wieder da.', true); }
  if (d.ev) return evEdit(d.ev);
  if (d.entry) return editEntry(d.n, +d.entry);
  if (d.date) return dayInfo(d.date);
});
document.addEventListener('input', ev => { if (ev.target.id === 'note' && R) { R.note = ev.target.value; saveFeel(); } if (ev.target.id === 'paste') impText = ev.target.value; });
// Wer in der Erholung schreibt, hält die Uhr an. Ohne Neuzeichnen, sonst verschwindet die Tastatur
document.addEventListener('focusin', ev => {
  if (ev.target.id !== 'note' || R?.mode !== 'between' || R.held) return;
  R.left = remaining(); R.held = true; R.end = 0; keep(); $('#player').classList.add('held'); $('#player .pause').textContent = 'Weiter'; $('#player .lbl b').textContent = 'Angehalten';
});
document.addEventListener('change', ev => {
  const t = ev.target, d = t.dataset;
  if (d.hist) { H[d.hist] = t.value; return render(); }
  if (d.daysel !== undefined) { pick = +t.value === wday(new Date()) ? null : +t.value; return render(); }
  if (!d.imp) return; const r = imp.rows[+d.i];
  if (d.imp === 'day') r.day = +t.value; else if (d.imp === 'rest') { r.ex.rest = Math.max(0, parseInt(t.value, 10) || 0); delete r.ex.guess; r.touched = true; return; }
  else { const e = Plan.makeEx(d.imp === 'name' ? t.value : r.ex.name, d.imp === 'raw' ? t.value : r.ex.raw, r.ex.detail); if (r.touched) { e.rest = r.ex.rest; delete e.guess; } r.ex = e; }
  r.warn = [r.day < 0 && 'Tag nicht erkannt', r.ex.bad && 'Umfang nicht erkannt', r.ex.fig === 'allgemein' && 'keine passende Figur'].filter(Boolean); const y = scrollY; render(); scrollTo(0, y);
});
function dayInfo(k) {
  const l = S.log[k], d = day0(k), fut = k > iso(new Date()), bo = kind(l).bo;
  dialog(`<div class="stack"><div class="row"><h2 class="grow">${DAYS[wday(d)]}, ${d.getDate()}. ${MON[d.getMonth()]}</h2><button class="x" data-close aria-label="Schließen">×</button></div>${l ? `<div>${l.done.map(x => `<p><b>${esc(x.n)}</b> <span class="dim">${esc(x.a || '')}</span>${x.fig === 'frei' || x.fig === 'event' ? ` <button class="btn" data-frei="${esc(x.id)}">Austragen</button>` : ''}</p>`).join('')}</div>` : `<p>${fut ? 'Liegt noch vor dir.' : 'Nichts eingetragen.'}</p>`}${evOn(k) ? `<p class="note"><b>${esc(evOn(k).e.n)}</b><br>${evOn(k).phase === 'event' ? 'Event' : 'Sportfrei'}</p>` : ''}<button class="btn" id="evb">${evOn(k) ? 'Event ändern' : 'Event an diesem Tag eintragen'}</button>${fut ? '' : `<button class="btn" id="bo">${bo ? 'Bouldern austragen' : 'Bouldern eintragen'}</button><button class="btn" id="si">${S.sick[k] ? 'Doch nicht krank' : 'Als krank eintragen'}</button>`}</div>`, x => {
    x.querySelector('#evb').onclick = () => evEdit(evOn(k)?.e.id, k);
    const kr = x.querySelector('#si'); if (kr) kr.onclick = () => { x.close(); sickSet(k, !S.sick[k]); };
    x.querySelectorAll('[data-frei]').forEach(f => f.onclick = () => { S.log[k].done = S.log[k].done.filter(q => q.id !== f.dataset.frei); if (!S.log[k].done.length) delete S.log[k]; save(); x.close(); render(); });
    const b = x.querySelector('#bo'); if (b) b.onclick = () => { const o = S.log[k] ||= { done: [] }; if (bo) o.done = o.done.filter(q => q.fig !== 'bouldern'); else { const e = Object.values(S.ex).find(q => q.fig === 'bouldern'); o.done.push({ id: e?.id || 'bouldern', n: e?.name || 'Bouldern', fig: 'bouldern', a: '' }); } if (!o.done.length) delete S.log[k]; save(); x.close(); render(); };
  });
}

// ---------- Installieren und Aktualisieren ----------
const HOSTED = 'serviceWorker' in navigator && window.top === window.self && (location.protocol === 'https:' || location.search.includes('pwa'));
let installer = null, ver = 0;
const verText = () => `${ver ? `Fassung ${ver}. ` : ''}${navigator.serviceWorker.controller ? 'Läuft ohne Internet. ' : ''}Es ändert sich nur etwas, wenn du hier aktualisierst.`;
if (HOSTED) {
  addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); installer = ev; if (tab === 'menue' && !R) render(); });
  addEventListener('appinstalled', () => { installer = null; if (tab === 'menue' && !R) render(); });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(() => navigator.serviceWorker.ready).then(() => fetch('version.json')).then(r => r.json()).then(x => { ver = x.v; const f = $('#fassung'); if (f) f.textContent = verText(); }).catch(() => { });
}
async function lookNew() {
  let x; try { x = await (await fetch('version.json?neu=' + Date.now(), { cache: 'no-store' })).json(); } catch { return toast('Keine Verbindung. Die App läuft trotzdem weiter.'); }
  if (x.v <= ver) return toast('Du hast schon die neueste Fassung.');
  dialog(`<div class="stack"><h2>Neue Fassung ${x.v}</h2><ul style="margin:0;padding-left:22px">${x.neu.map(t => `<li>${esc(t)}</li>`).join('')}</ul><p class="dim">Dein Plan, deine Kommentare und dein Fortschritt bleiben erhalten.</p><p id="n-msg" role="alert"></p><button class="btn main big" id="n-go">Aktualisieren</button><button class="btn" data-close>Später</button></div>`, d => {
    d.querySelector('#n-go').onclick = ev => {
      const b = ev.target, m = new MessageChannel(), fail = () => { b.disabled = false; b.textContent = 'Nochmal versuchen'; d.querySelector('#n-msg').textContent = 'Das hat noch nicht geklappt, die bisherige Fassung bleibt. Direkt nach einer Änderung dauert es manchmal zehn Minuten.'; };
      b.disabled = true; b.textContent = 'Lädt …'; m.port1.onmessage = q => q.data === 'ok' ? location.reload() : fail();
      const sw = navigator.serviceWorker.controller; if (!sw) return fail(); sw.postMessage('aktualisieren', [m.port2]);
    };
  });
}
// Zurück-Geste von Android: schließt erst Fenster, Training oder Unterseite, statt die App zu verlassen
let guard = false;
const deep = () => $('#dlg').open || R || tab !== 'heute';
if (window.top === window.self) {
  addEventListener('click', () => { if (!guard && deep()) { window.history.pushState({ tiger: 1 }, ''); guard = true; } });
  addEventListener('popstate', () => {
    guard = false; if ($('#dlg').open) $('#dlg').close(); else if (R) ACT.close(); else if (tab !== 'heute') { pick = null; off = 0; go('heute'); }
    if (deep()) { window.history.pushState({ tiger: 1 }, ''); guard = true; }
  });
}

// ---------- Sicherung ----------
function backup() {
  const txt = JSON.stringify({ ...S, session: null }), name = `Tigerfit-Sicherung-${iso(new Date())}.json`, file = new File([txt], name, { type: 'application/json' });
  const share = navigator.canShare?.({ files: [file] });
  dialog(`<div class="stack"><h2>Sicherung anlegen</h2><p>Lege die Datei zum Beispiel in „Dateien“ ab oder schicke sie dir per Mail.</p><button class="btn main big" id="b-file">${share ? 'Datei teilen' : 'Datei speichern'}</button><button class="btn" id="b-copy">Als Text kopieren</button><p id="b-msg" role="status"></p><button class="btn" data-close>Schließen</button></div>`, d => {
    d.querySelector('#b-file').onclick = async () => { try { if (share) await navigator.share({ files: [file] }); else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); } } catch (e) { if (e.name !== 'AbortError') d.querySelector('#b-msg').textContent = 'Das ging nicht. Nimm „Als Text kopieren“.'; } };
    d.querySelector('#b-copy').onclick = async () => { try { await navigator.clipboard.writeText(txt); d.querySelector('#b-msg').textContent = 'Kopiert. Füge den Text zum Beispiel in eine Notiz ein.'; } catch { d.querySelector('#b-msg').textContent = 'Kopieren ist hier nicht erlaubt.'; } };
  });
}
function restore() {
  dialog(`<form method="dialog"><h2>Sicherung zurückholen</h2><p>Der jetzige Stand wird dabei ersetzt.</p><label>Datei wählen<input type="file" id="r-file" accept=".json,application/json,text/plain"></label><label>oder Text einfügen<textarea id="r-txt" rows="4"></textarea></label><p id="r-msg" role="alert"></p><div class="row"><button class="btn main">Zurückholen</button><button type="button" class="btn" data-close>Abbrechen</button></div></form>`, d => {
    d.querySelector('form').onsubmit = async ev => { ev.preventDefault(); try { const f = d.querySelector('#r-file').files[0], o = JSON.parse(f ? await f.text() : d.querySelector('#r-txt').value); if (!valid(o)) throw 0; S = fill(o); undo = null; save(); d.close(); go('heute'); toast('Sicherung ist zurück.'); } catch { d.querySelector('#r-msg').textContent = 'Das ist keine Tigerfit-Sicherung.'; } };
  });
}

// ---------- Start ----------
(async () => {
  load(); await loadVids();
  // Liegt ein Startplan neben der App, wird er beim ersten Öffnen eingelesen. Ändert er sich später, bietet die App ihn an
try {
    const r = await fetch('startplan.txt', { cache: 'no-cache' }), t = r.ok ? await r.text() : '', x = /^\s*\|/.test(t) ? Plan.parsePlan(t) : null;
    if (x?.rows.length) {
      if (!S.base.some(l => l.length)) { for (const q of x.rows) { S.ex[q.ex.id] = q.ex; S.base[q.day].push(q.ex.id); } S.notes = x.notes; S.seed = mark(t); save(); }
      else if (S.seed !== mark(t)) fresh = t;
    }
  } catch { }
  render(); if (mammutToday()) hearts(); navigator.storage?.persist?.().catch(() => { });
})();
let dayNow = iso(new Date()); setInterval(() => { const n = iso(new Date()); if (n !== dayNow) { dayNow = n; if (!R && !$('#dlg').open && tab !== 'plan') render(); } }, 30000);
}

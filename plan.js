// Tigerfit: liest einen eingefügten Trainingsplan. Reine Funktionen ohne Oberfläche.
(() => {
  const DAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
  const ALT = 7; // achte Spalte: Alternativprogramm für Mittwoch
  const MONTHS = ['jan', 'feb', 'mär', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dez'];
  const num = s => parseFloat(String(s).replace(',', '.'));
  const secs = (n, u) => Math.round(num(n) * (/^m/i.test(u) ? 60 : /^(h|st)/i.test(u) ? 3600 : 1));

  function dayOf(s) {
    const t = s.toLowerCase().replace(/[*_.:]/g, '').trim();
    if (!t) return -1;
    const i = DAYS.findIndex(d => t.startsWith(d.toLowerCase()) || t === d.slice(0, 2).toLowerCase() || t.startsWith(d.slice(0, 2).toLowerCase() + ' '));
    if (i === 2 && /alt|ersatz|ohne/.test(t)) return ALT;
    return i < 0 && /^alternativ/.test(t) ? ALT : i;
  }

  // „4 × 20–30 Sek./Seite“ → Sätze, Art, Ziel. bad = nicht sicher erkannt
  function parseAmount(raw) {
    const s = String(raw).replace(/\s+/g, ' ').trim(), o = { raw: s, sets: 1, kind: 'reps', lo: 0, hi: 0, unit: 'Wdh.', side: false };
    let m = s.match(/(\d+)\s*(?:Runden|×|x|\*)\s*\(?\s*(\d+)\s*[×x*]\s*(\d+)\s*\/\s*(\d+)/i);
    if (m) return { ...o, sets: +m[1], kind: 'int', n: +m[2], on: +m[3], off: +m[4], lo: +m[3], hi: +m[3], unit: 'Sek.' };
    m = s.match(/^\s*(\d+)\s*[×x*]\s*\(?\s*(\d+)\s*\/\s*(\d+)\s*(?:Sek|s\b)/i);
    if (m) return { ...o, sets: +m[1], kind: 'time', lo: +m[2], hi: +m[2], unit: 'Sek.', pause: +m[3] };
    let rest = s;
    m = s.match(/^\s*(\d+)\s*(?:×|x|\*|Sätze(?:\s*(?:à|zu|mit))?|Runden(?:\s*(?:à|zu|mit))?)\s*/i);
    if (m) { o.sets = +m[1]; rest = s.slice(m[0].length); }
    const v = rest.match(/(\d+(?:[.,]\d+)?)\s*(?:(?:[–—-]|bis)\s*(\d+(?:[.,]\d+)?))?\s*([A-Za-zäöüß]*)/i);
    if (!v || !+num(v[1])) return { ...o, bad: 1 };
    const u = v[3] || '';
    o.side = /(?:\/|je|pro)\s*(?:Seite|Bein|Arm)/i.test(rest) && !/\(\s*\d+\s*\/\s*(?:Seite|Bein|Arm)/i.test(rest);
    if (/^(sek|sec|s$|min|m$|h$|std|stunde)/i.test(u)) {
      o.kind = 'time'; o.lo = secs(v[1], u); o.hi = secs(v[2] || v[1], u); o.unit = 'Sek.';
    } else {
      o.lo = num(v[1]); o.hi = num(v[2] || v[1]);
      o.unit = /^bahn/i.test(u) ? 'Bahnen' : 'Wdh.';
      if (u && !/^(wdh|wiederh|bahn|rep|x|mal)/i.test(u)) o.bad = 1;
    }
    return o;
  }

  // Pause aus der Beschreibung, sonst nach Art der Übung
  function restOf(detail, fig, kind) {
    const all = [...String(detail).matchAll(/(\d+(?:[.,]\d+)?)\s*(Sek|Min)\w*\.?\s*(?:Pause|Erholung|Gehen)/gi)];
    if (all.length) { const m = all[kind === 'int' ? all.length - 1 : 0]; return { rest: secs(m[1], m[2]), fix: true }; }
    return { rest: Fig.F[fig]?.r ?? 60, fix: false };
  }

  // „ab Feb. 10,0–10,3 km/h“ → Hinweis, der erst ab diesem Monat erscheint
  function laterOf(detail, now = new Date()) {
    const m = String(detail).match(/\bab\s+(Jan|Feb|Mär|Apr|Mai|Jun|Jul|Aug|Sep|Okt|Nov|Dez)[a-zä]*\.?\s+(?:schrittweise\s+)?(?:auf\s+)?([^;)]+)/i);
    if (!m) return null;
    const mon = MONTHS.indexOf(m[1].toLowerCase()), y = now.getFullYear() + (mon < now.getMonth() ? 1 : 0);
    return { from: `${y}-${String(mon + 1).padStart(2, '0')}-01`, text: m[2].replace(/\s*steigern\.?$/, '').replace(/[.\s]+$/, '') };
  }

  let seq = 0;
  const uid = () => 'x' + Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 5);

  function makeEx(name, amount, detail, fig) {
    fig = fig || Fig.find(name);
    const a = parseAmount(amount), r = restOf(detail, fig, a.kind);
    const e = { id: uid(), name: name.trim(), detail: detail.trim(), fig, ...a, rest: r.rest, later: laterOf(detail) };
    if (a.pause) { e.rest = a.pause; delete e.pause; }
    // EMOM: „Alle 60 Sek. 2 Klimmzüge“ → die Uhr läuft je Satz durch, der Rest der Minute ist Erholung
    const em = (name + ' ' + detail).match(/\balle\s+(\d+)\s*(Sek|Min)|\bjede\s+Minute|\bEMOM\b/i);
    if (em && a.kind === 'reps') { const t = (name + ' ' + detail).match(/\balle\s+(\d+)\s*(Sek|Min)/i); e.every = t ? secs(t[1], t[2]) : 60; e.rest = 0; }
    else if (!r.fix && !a.pause && a.sets > 1) e.guess = 1;
    if (fig === 'bouldern') e.kind = 'check';
    const ab = name.match(/\(?\s*Woche\s+([AB])\b\s*\)?/i);
    if (ab) e.ab = ab[1].toUpperCase();
    return e;
  }

  // Liefert { rows:[{day, ex, warn}], notes:[…] }. only = alle Zeilen auf diesen Tag legen
  function parsePlan(text, only) {
    const rows = [], notes = [];
    let last = -1, cols = null;
    for (const line of String(text).replace(/\r/g, '').split('\n')) {
      if (!line.trim()) continue;
      const pipe = (line.match(/\|/g) || []).length >= 2, tab = line.includes('\t');
      if (!pipe && !tab) {
        const d = dayOf(line.replace(/^#+\s*/, ''));
        if (d >= 0 && line.trim().length < 40) last = d; else notes.push(line.trim());
        continue;
      }
      let c = pipe ? line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|') : line.split('\t');
      c = c.map(x => x.replace(/\*\*|__|`/g, '').replace(/<br\s*\/?>/gi, ' ').trim());
      if (c.every(x => /^:?-*:?$/.test(x))) continue;
      const low = c.map(x => x.toLowerCase());
      if (low.some(x => x === 'übung' || x === 'übungen' || x === 'exercise')) {
        const at = re => low.findIndex(x => re.test(x));
        cols = { day: at(/^(wochen)?tag|^day/), name: at(/übung|exercise/), amount: at(/s[äa]tze|wdh|dauer|umfang|sets/), detail: at(/ausführ|beschreib|hinweis|detail/) };
        continue;
      }
      let k = cols;
      if (!k) k = dayOf(c[0]) >= 0 || (c[0] === '' && c.length > 3) || c.length > 3 ? { day: 0, name: 1, amount: 2, detail: 3 } : { day: -1, name: 0, amount: 1, detail: 2 };
      const get = i => (i >= 0 && c[i]) || '';
      const name = get(k.name);
      if (!name) continue;
      let day = k.day >= 0 ? dayOf(get(k.day)) : last;
      if (k.day >= 0 && !get(k.day)) day = last;
      if (only !== undefined) day = only; else if (day >= 0) last = day;
      const ex = makeEx(name, get(k.amount), get(k.detail)), warn = [];
      if (day < 0) warn.push('Tag nicht erkannt');
      if (ex.bad) warn.push('Umfang nicht erkannt');
      if (ex.fig === 'allgemein') warn.push('keine passende Figur');
      rows.push({ day, ex, warn });
    }
    return { rows, notes };
  }

  const mmss = s => { s = Math.max(0, Math.ceil(s)); return s < 60 ? String(s) : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const span = s => s >= 60 && s % 60 === 0 ? s / 60 + ' Min.' : s > 90 ? mmss(s) + ' Min.' : s + ' Sek.';

  // Geschätzte Dauer in Sekunden, mit Erholung und Aufbau
  function estimate(e) {
    if (e.kind === 'check') return e.lo;
    if (e.every) return 20 + e.sets * e.every;
    const k = e.side ? 2 : 1;
    const one = e.kind === 'time' ? e.hi * k + (k - 1) * 5 : e.kind === 'int' ? e.n * e.on + (e.n - 1) * e.off : Math.max(10, e.hi * (e.unit === 'Bahnen' ? 8 : 4)) * k;
    return 20 + e.sets * one + (e.sets - 1) * e.rest;
  }
  function amountText(e) {
    if (e.kind === 'int') return `${e.sets} Runden, ${e.n} × ${e.on}/${e.off} Sek.`;
    const u = e.kind === 'reps' ? e.unit : '', f = e.kind === 'reps' ? String : span;
    const v = e.lo === e.hi ? f(e.lo) : e.kind !== 'reps' && e.hi % 60 === 0 && e.lo % 60 === 0 ? `${e.lo / 60}–${e.hi / 60} Min.` : e.kind === 'reps' ? `${e.lo}–${e.hi}` : `${e.lo}–${e.hi} Sek.`;
    return (e.sets > 1 ? e.sets + ' × ' : '') + v + (u ? ' ' + u : '') + (e.side ? ' je Seite' : '') + (e.every ? `, alle ${e.every} Sek.` : '');
  }

  // Ablauf einer Übung als Liste von Abschnitten
  function phases(e) {
    const out = [];
    if (e.kind === 'check') return [{ p: 'check', set: 1 }];
    const timed = e.kind !== 'reps' || e.every;
    if (timed) out.push({ p: 'ready', dur: 10, set: 1 });
    for (let s = 1; s <= e.sets; s++) {
      if (e.every) out.push({ p: 'work', dur: e.every, set: s, em: 1 });
      else if (e.kind === 'int') for (let i = 1; i <= e.n; i++) {
        out.push({ p: 'work', dur: e.on, set: s, rep: i });
        if (i < e.n) out.push({ p: 'off', dur: e.off, set: s, rep: i });
      } else if (e.kind === 'time') {
        const w = { p: 'work', dur: e.hi, set: s, ...(e.lo < e.hi ? { lo: e.lo } : {}) };
        if (e.side) out.push({ ...w, side: 1 }, { p: 'switch', dur: 5, set: s }, { ...w, side: 2 }); else out.push(w);
      } else out.push({ p: 'reps', set: s });
      if (s < e.sets && e.rest) out.push({ p: 'rest', dur: e.rest, set: s });
    }
    return out;
  }
  // „nur 3 von 10“ → { got: 3, goal: 10, unit }. e = { hi, u } nennt Ziel und Einheit des Tages. null = keine klare Zahl
  function readNote(note, e = {}) {
    const W = ['null', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'];
    const s = String(note || '').toLowerCase().replace(/(^|[^a-zäöüß])(null|eine?[rn]?s?|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf)(?=\s+(?:von|statt|wdh|wiederh|mal|sek|min|kg|kilo|sätze|runden|geschafft)|\s*(?:[,.;!)]|$))/g, (_, a, w) => a + Math.max(1, W.findIndex(x => x === w)));
    if (/schmerz|anstreng|rpe|skala|\d\s*\/\s*\d+\s*\/|\d+\.\s*\d+\./.test(s)) return null;
    const own = e.u || 'Wdh.', N = '(\\d+(?:[.,]\\d+)?)', U = '(wdh|wiederh|mal|sek|min|kg|kilo|km|%|prozent|s[äa]tze?|runden?|bahn)';
    const unit = u => !u ? own : /^(wdh|wied|mal)/.test(u) ? 'Wdh.' : /^(sek|min)/.test(u) ? 'Sek.' : /^k(g|ilo)/.test(u) ? 'kg' : u === 'km' ? 'km' : /^(%|pro)/.test(u) ? '%' : /^s/.test(u) ? 'Sätze' : /^r/.test(u) ? 'Runden' : 'Bahnen';
    const val = (n, u) => num(n) * (/^min/.test(u || '') ? 60 : 1);
    let m = s.match(new RegExp(N + '\\s*' + U + '?[a-zäöü.]*\\s*(?:von|statt|\\/)\\s*(?:den\\s+)?' + N + '\\s*' + U + '?'));
    if (m) { const u = m[4] || m[2]; return num(m[3]) ? { got: val(m[1], u), goal: val(m[3], u), unit: !u && own === 'Sek.' && num(m[3]) !== e.hi ? '' : unit(u) } : null; }
    m = s.match(new RegExp(N + '\\s*' + U)) || s.match(new RegExp('(?:nur|geschafft:?)\\s+' + N)) || s.match(new RegExp(N + '\\s+geschafft')) || s.match(new RegExp('^\\s*' + N + '\\s*$'));
    if (!m) return null;
    const u = unit(m[2]); return { got: val(m[1], m[2]), unit: u, ...(u === own && e.hi ? { goal: e.hi } : {}) };
  }
  globalThis.Plan = { readNote, DAYS, ALT, parseAmount, parsePlan, makeEx, laterOf, estimate, amountText, phases, mmss, span, uid };
})();

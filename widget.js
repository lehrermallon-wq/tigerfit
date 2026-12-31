// Tigerfit-Widget: Zahlen und Sprüche. Reine Funktionen ohne Oberfläche. Tage sind Texte wie 2027-01-31.
(() => {
  const num = k => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
  const key = n => new Date(n * 864e5).toISOString().slice(0, 10);
  const months = (k, n) => { const [y, m, d] = k.split('-').map(Number), last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate(); return key(Date.UTC(y, m - 1 + n, Math.min(d, last)) / 864e5); };

  // Kalenderquartale. Beginnt das nächste in höchstens 14 Tagen, zählt es ab dort, sonst ab heute
  const quarter = k => `${k.slice(0, 5)}${String(Math.floor((+k.slice(5, 7) - 1) / 3) * 3 + 1).padStart(2, '0')}-01`;
  function begin(today) {
    const q = quarter(today), next = q === today ? q : months(q, 3);
    return { from: num(next) - num(today) <= 14 ? next : today, goal: 90, prior: 0, since: today };
  }

  // Event: { d Beginn, len Dauer in Tagen, pre und post sportfreie Tage }. Liefert für einen Tag Phase, Abstand x und Farbstärke von a nach b (0 bis 1)
  function eventOn(events, k) {
    let best = null; const t = num(k);
    for (const e of events || []) {
      const s = num(e.d), z = s + e.len - 1; let r = null;
      if (t >= s && t <= z) r = { phase: 'event', x: 0, a: 1, b: 1 };
      else if (t < s && s - t <= e.pre) { const i = e.pre - (s - t); r = { phase: 'vor', x: s - t, a: (i + .4) / (e.pre + 1), b: (i + 1.4) / (e.pre + 1) }; }
      else if (t > z && t - z <= e.post) { const i = e.post - (t - z); r = { phase: 'nach', x: t - z, a: (i + 1.4) / (e.post + 1), b: (i + .4) / (e.post + 1) }; }
      if (r && (!best || r.a + r.b > best.a + best.b)) best = { ...r, a: Math.min(1, r.a), b: Math.min(1, r.b), e };
    }
    return best;
  }

  // days = Tage mit mindestens einer erledigten Übung, hurt = letzter Tag mit „Zug im Finger“
  function stats(days, tri, today, hurt = '', sickDays = [], events = []) {
    // Kranke Tage ohne Training zählen nirgends mit: Soll, Serie und Pause stehen still
    const set = new Set(days), ill = new Set(sickDays), off = new Set([...sickDays, ...events.flatMap(e => Array.from({ length: e.pre + e.len + e.post }, (_, i) => key(num(e.d) - e.pre + i)))].filter(k => !set.has(k))), offIn = (a, b) => [...off].filter(k => num(k) >= a && num(k) < b).length, t = num(today), mon = t - (t + 3) % 7;
    const week = Array.from({ length: 7 }, (_, i) => set.has(key(mon + i))), w = week.filter(Boolean).length, wd = t - mon;
    // Wer mitten im Quartal anfängt, bekommt für dieses eine Quartal ein anteiliges Ziel, außer Vorheriges ist mit eingetragen
    const q0 = quarter(tri.from > today ? tri.from : today), end = months(q0, 3), first = tri.from >= q0, prior = first ? tri.prior || 0 : 0;
    const from = first && !prior ? tri.from : q0, total = num(end) - num(from), goal = Math.max(1, Math.round(tri.goal * total / (num(end) - num(q0)))), passed = Math.max(0, t - num(from) - offIn(num(from), t));
    const done = [...set].filter(k => k >= from && k < end && k <= today).length + prior;
    // Heute zählt erst morgen als vergangen, sonst wäre man schon früh um sechs im Rückstand
    const due = Math.round(goal * passed / total), delta = done - due;
    let streak = 0; for (let d = set.has(today) ? t : t - 1; set.has(key(d)) || off.has(key(d)); d--) if (set.has(key(d))) streak++;
    const full = m => { let c = 0; for (let i = 0; i < 7; i++) if (set.has(key(m + i))) c++; return c >= 5 ? 1 : c + offIn(m, m + 7) >= 5 ? 0 : -1; };
    let weeks = full(mon) === 1 ? 1 : 0; for (let m = mon - 7, f; (f = full(m)) >= 0; m -= 7) weeks += f;
    const last = [...set].filter(k => k <= today).sort().at(-1), ref = last && last > tri.since ? last : last || tri.since;
    const pause = set.has(today) ? 0 : Math.max(0, t - num(ref) - (last ? 1 : 0) - offIn(num(ref) + (last ? 1 : 0), t + 1));
    let sick = 0; for (let d = t; ill.has(key(d)); d--) sick++;
    const back = !sick && [1, 2, 3].some(i => ill.has(key(t - i)));
    const lag = w < (wd - offIn(mon, t)) * goal / total - 1 && num(tri.since) <= mon;
    const ev = eventOn(events, today), o = { ev, sick, ills: week.map((x, i) => off.has(key(mon + i))), week, w, wd, from, end, goal, done, due, delta, streak, weeks, pause, today: set.has(today), soon: from > today, left: num(end) - t };
    const badge = o.today && (streak % 7 === 0 || streak === 3 || streak === 10 || streak === 100);
    o.mood = sick ? (sick < 5 ? 'krank' : 'lang') : ev ? (ev.phase === 'event' && ev.e.kind === 'mammut' ? 'mammut' : ev.phase) : back ? 'zurueck' : hurt && t - num(hurt) < 7 ? 'finger' : !last && pause < 4 ? 'start' : badge ? 'lob' : delta < -5 || pause >= 4 ? 'brutal' : delta < -1 || lag ? 'trocken' : delta > 3 || w >= 6 ? 'lob' : 'soll';
    o.fact = sick ? `Krank, Tag ${sick}. Das Soll pausiert.` : ev ? (ev.phase === 'vor' ? `${ev.e.n} in ${ev.x} ${ev.x === 1 ? 'Tag' : 'Tagen'}. Sportfrei.` : ev.phase === 'nach' ? `Erholung nach ${ev.e.n}. Sportfrei.` : `Heute: ${ev.e.n}`) : pause >= 4 ? `Seit ${pause} Tagen kein Training` : o.soon ? 'Quartal startet bald' : delta < -1 ? `${-delta} Trainings hinter dem Soll` : delta > 1 ? `${delta} Trainings vor dem Soll` : 'Genau im Soll';
    return o;
  }

  // {p} Pausentage, {d} Abstand zum Soll, {w} Trainings der Woche, {s} Serie, {r} Resttage. Ein Spruch mit Platzhalter kommt nur, wenn die Zahl ab 2 passt.
  // Zeichen davor: - nur bei Rückstand, + nur bei Vorsprung, ~ nur nach mindestens 2 Pausentagen
  const LINES = {
    brutal: ['{p} Tage Pause. Das nennt man Urlaub, nicht Training.', '~Selbst dein Ruhetag fragt, was los ist.', 'Auf dem Papier Athletin, im Kalender Deko.', 'Noch so eine Woche und wir nennen es Rückblick.', '-Quartals-Schnitt winkt von weit, weit weg.', '{d} Trainings fehlen. Die kommen nicht von allein.', 'Das Fingerboard hält dich für ein Gerücht.', '~Die Matte hat sich neu orientiert.', 'Der Tiger schläft. Tief. Seit {p} Tagen.', 'Der Plan ist gut. Er kennt dich nur nicht.', '{p} Tage nichts. Sogar der Staub ist fleißiger.', 'Theorie: eins. Praxis: ungenügend.', 'Klimmzüge macht man nicht mit Vorsätzen.', '~Das war keine Pause, das war ein Abschied.', '-Ausreden im Soll, Training nicht.', '~Die Klimmzugstange setzt schon Moos an.', '{d} im Minus. Schönreden kostet extra.', 'Morgen ist seit {p} Tagen das neue Heute.', 'Dein Avatar trainiert mehr als du.', 'Du öffnest die App. Immerhin die Finger bewegt.', 'Hier stünde Lob. Es gab nur keinen Anlass.', '-Das Quartal läuft. Du offenbar nicht.'],
    trocken: ['Knapp an der Ausrede vorbei.', 'Überlebt, nicht glänzend.', '{d} hinterher. Noch klein, schon peinlich.', 'Der Plan räuspert sich.', 'Da geht noch was. Da müsste sogar.', '-Fast im Soll ist nicht im Soll.', 'Die Woche hat mehr Tage als Trainings.', 'Halbe Kraft, ganzer Kalender.', '{p} Tage Pause. Wir zählen leise mit.', 'Das Quartal schaut auf die Uhr.', 'Noch kein Drama. Nur der Trailer.', 'Eine Einheit heute, und ich sage nichts.', 'Ambitioniert geplant, sparsam umgesetzt.', '-Rückstand klein halten ist auch Technik.', 'Der Tiger gähnt. Kein gutes Zeichen.', '-Aufholen ist heute billiger als nächste Woche.', '{w} Trainings diese Woche. Zählt, glänzt nicht.', 'Es war mal ein Plan. Es ist noch einer.', '-Bisschen Schwund ist immer. Hier etwas mehr.', '-Du bist nicht spät. Nur nicht pünktlich.'],
    soll: ['Solide. Mehr auch nicht.', 'Im Soll. Konfetti gibt es woanders.', 'Läuft wie geplant. Verdächtig.', 'Pünktlich wie ein Muskelkater.', 'Nicht spektakulär. Aber wahr.', 'Genau richtig. Bitte nicht nachdenken, weitermachen.', 'Der Plan und du, ihr redet wieder.', 'Kein Rückstand, keine Ausrede, kein Theater.', 'Ordentlich. Der Tiger nickt einmal.', 'Unauffällig stark.', 'So sieht Routine aus. Etwas langweilig, sehr wirksam.', 'Passt. Ein Tag Pause mehr, und es passt nicht.', 'Die Zahlen stimmen. Sie loben nur nicht.', 'Gut genug, um morgen keine Rede zu halten.', 'Kurs gehalten. Kapitänin wach.', 'Alles im Rahmen. Der Rahmen hängt gerade.', 'Weder Heldin noch Ausrede. Einfach Training.', '{w} Trainings diese Woche. Rechnung geht auf.'],
    lob: ['Kein Gejammer, nur Zahlen.', '+Das Quartal hat Respekt bekommen.', 'Läuft. Jetzt nicht nachlässig werden.', '{s} Tage in Folge. Der Tiger ist wach.', '+Dein Plan kommt kaum hinterher.', 'Ausreden arbeitslos gemeldet.', 'Das ist kein Lauf mehr, das ist Charakter.', 'Die Schwerkraft lässt schön grüßen. Neidisch.', '{d} vor dem Soll. Angeben erlaubt.', 'Stark. Und zwar ohne Sternchen.', 'Die Klimmzugstange kennt deinen Vornamen.', '{s} Tage am Stück. Das war kein Zufall.', 'Heute kein Spott. Kein Material gefunden.', 'Sauber. Der innere Schweinehund ist ausgezogen.', '+Vorsprung ist auch nur geliehen. Trotzdem: stark.', 'Beeindruckend. Ich sage das ungern.', '{w} Trainings diese Woche. Respekt, ganz trocken.', 'Du trainierst, als hättest du es ernst gemeint.'],
    start: ['Null Trainings, null Ausreden. Noch.', 'Der Tiger wartet. Nicht ewig.', 'Leeres Blatt. Erste Einheit schreibt die Überschrift.', 'Anfangen ist die schwerste Übung im Plan.', 'Noch gibt es nichts zu meckern. Schade.', 'Alles offen. Auch die Tür zum Training.'],
    finger: ['Finger geht vor. Der Plan wartet.', 'Sehnen verhandeln nicht. Heute auch nicht.', 'Geduld ist gerade die stärkste Übung.', 'Schonen ist kein Schwänzen.', 'Der Finger entscheidet, nicht der Kalender.', 'Kluge Pause schlägt dumme Serie.'],
    krank: ['Krank gemeldet. Der Körper hat Veto eingelegt.', 'Zwangspause. Heute gewinnt das Sofa.', 'Kein Training, dafür maximale Taschentuch-Auslastung.', 'Das Quartal wartet. Dein Kreislauf gerade nicht.', 'Heutige Übung: liegen. Sätze: einer.', 'Der Tiger rollt sich ein. Du bitte auch.', 'Heldentum im Fieber ist nur schlechte Planung.', 'Tee trinken zählt nicht. Trotzdem machen.', 'Das Soll ist eingefroren. Du bitte nicht.', 'Decke hoch, Ehrgeiz runter.'],
    lang: ['Tag {k} im Lazarett. Langsam wird es langweilig.', 'Immer noch krank? Dann halt Tee statt Eisen.', 'Fieber oder Ausrede? Die App glaubt dir. Noch.', 'Tag {k}. Das Sofa kennt jetzt deine Form.', 'Bist du noch krank oder ist die Serie so gut?', '{k} Tage. Das Fingerboard schickt Blumen.', 'Dauert. Ist blöd. Bleibt trotzdem richtig.', 'Der Plan ist geduldig. Übe das auch.'],
    vor: ['Noch {x} Tage. Heute wird Kraft gespart, nicht gezeigt.', 'Wer jetzt noch trainiert, startet müde.', 'Fit wirst du heute nicht mehr. Nur ausgeruht.', 'Die Arbeit ist getan. Oder eben nicht.', 'Beine hoch. Das ist jetzt der Plan.', 'Nervös? Gut. Trainieren hilft trotzdem nicht.', 'Noch {x} Tage. Schlaf ist ab jetzt Disziplin.', 'Der Tiger lauert. Lauern heißt: stillhalten.', 'Panik-Training zählt als Eigentor.'],
    event: ['Heute zählt es. Der Rest war Übung.', 'Ausreden waren gestern. Los.', 'Zeig, was der Plan dir eingebrockt hat.', 'Tiger, dein Auftritt.', 'Nicht zu schnell anfangen. Du weißt genau, warum.', 'Heute darf es wehtun. Morgen darfst du jammern.', 'Startnummer dran, Zweifel ab.'],
    mammut: ['Das Mammut ist ausgestorben. Du nicht.', 'Einfach gehen. Nur eben sehr lange.', 'Blasen sind auch nur Applaus von unten.', 'Ab der Hälfte läuft nur noch der Kopf.', 'Heute wird nicht gerannt. Heute wird durchgezogen.', 'Tiger jagt Mammut. Zu Fuß.', 'Hinsetzen ist eine Falle.'],
    nach: ['Geschafft. Jetzt gewinnt das Sofa.', 'Treppen sind heute ein Endgegner.', 'Muskelkater ist auch eine Medaille.', 'Erholung ist Training ohne Publikum.', 'Der Tiger leckt seine Pfoten.', 'Heldin außer Dienst. Bis auf Weiteres.', 'Heute nichts beweisen. War schon.', 'Dein Körper schickt die Rechnung. Zahl sie in Ruhe.'],
    zurueck: ['Wieder fit? {d} Trainings warten schon.', 'Ausgekuriert. Jetzt zählen wieder Zahlen.', 'Zurück im Stall. Langsam.', 'Willkommen zurück. Heute ohne Heldentaten.', 'Halbes Tempo ist heute volles Programm.', 'Der Tiger streckt sich. Mehr muss heute nicht.', 'Erst warm werden, dann wieder frech.'],
  };
  const vals = o => ({ p: o.pause, d: o.mood === 'lob' ? o.delta : -o.delta, w: o.w, s: o.streak, k: o.sick, x: o.ev?.x });
  const fits = (l, o) => { const v = vals(o); if ((l[0] === '-' && o.delta > -2) || (l[0] === '+' && o.delta < 2) || (l[0] === '~' && o.pause < 2)) return false; return [...l.matchAll(/\{(\w)\}/g)].every(m => v[m[1]] >= 2); };
  // Jeder Spruch einer Stimmung kommt einmal dran, bevor sich einer wiederholt. mem = { key, mood, i, seen }
  function pick(o, mem, today, force, rnd = Math.random) {
    const k = [today, o.mood, o.done, o.w].join('|'), L = LINES[o.mood];
    if (force || !mem || mem.key !== k || !fits(L[mem.i] || '{x}', o)) {
      const seen = { ...(mem?.seen || {}) }, ok = L.map((l, i) => i).filter(i => fits(L[i], o)); let s = (seen[o.mood] || []).filter(i => L[i]), free = ok.filter(i => !s.includes(i));
      if (!free.length) { s = s.slice(-1); free = ok.filter(i => !s.includes(i)); }
      const i = free[Math.floor(rnd() * free.length)]; seen[o.mood] = [...s, i]; mem = { key: k, i, seen };
    }
    const v = vals(o);
    return { mem, text: L[mem.i].replace(/^[-+~]/, '').replace(/\{(\w)\}/g, (_, x) => v[x]) };
  }
  globalThis.Widget = { begin, eventOn, stats, pick, LINES };
})();

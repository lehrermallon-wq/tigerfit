// Tigerfit: Figuren. Jede Übung ist eine Liste von Posen; Arme und Beine werden daraus berechnet.
// Koordinaten: x nach rechts, y nach oben, Boden = 0. Die Figur schaut nach rechts.
// h Hüfte, t Winkel Hüfte→Schulter, a/b naher/ferner Arm, l/m nahes/fernes Bein.
// Arm/Bein: Zahl = gestreckt in diesem Winkel, [x,y] = Hand/Fuß dort, {a:[oben,unten,Länge]} = zwei Winkel.
(() => {
  const T = 52, UA = 28, FA = 27, TH = 42, SH = 41, R = Math.PI / 180;
  const pol = (p, w, r) => [p[0] + r * Math.cos(w * R), p[1] + r * Math.sin(w * R)];
  const mir = w => 180 - w;

  function limb(root, s, u, f, sign) {
    if (typeof s === 'number') s = { a: [s, s] };
    if (!Array.isArray(s)) {
      const j = pol(root, s.a[0], u);
      return [root, j, pol(j, s.a[1], f * (s.a[2] ?? 1))];
    }
    const dx = s[0] - root[0], dy = s[1] - root[1], w = Math.atan2(dy, dx) / R;
    const d = Math.min(Math.max(Math.hypot(dx, dy), Math.abs(u - f) + .5), u + f - .1);
    const c = Math.acos(Math.min(1, Math.max(-1, (u * u + d * d - f * f) / (2 * u * d)))) / R;
    return [root, pol(root, w + sign * c, u), pol(root, w, d)];
  }
  const mix = (p, q, k) => {
    if (p === undefined || q === undefined) return k < .5 ? p : q;
    if (typeof p === 'number' && typeof q === 'number') return p + (q - p) * k;
    if (Array.isArray(p) && Array.isArray(q)) return p.map((v, i) => mix(v, q[i], k));
    if (p.a && q.a) return { a: [0, 1, 2].map(i => mix(p.a[i] ?? 1, q.a[i] ?? 1, k)) };
    if (typeof p === 'number' && q.a) return mix({ a: [p, p] }, q, k);
    if (p.a && typeof q === 'number') return mix(p, { a: [q, q] }, k);
    return k < .5 ? p : q;
  };
  function joints(p, front) {
    const S = pol(p.h, p.t, T), n = p.t - 90, off = p.sh || [0, 0];
    const at = (o, w) => front ? pol(o, n, w) : o;
    const rs = o => [o[0] + off[0], o[1] + off[1]];
    const eb = p.eb ?? -1, kb = p.kb ?? 1;
    const A = limb(rs(at(S, 13)), p.a, UA, FA, p.ea ?? (front ? -1 : eb));
    const B = limb(rs(at(S, -13)), p.b ?? p.a, UA, FA, p.ebb ?? (front ? 1 : eb));
    const L = limb(at(p.h, 7), p.l, TH, SH, front ? (p.kl ?? 1) : kb);
    const M = limb(at(p.h, -7), p.m ?? p.l, TH, SH, front ? (p.km ?? -1) : kb);
    return { S, H: p.h, A, B, L, M, t: p.t, hd: p.hd || 0, front, pt: p.pt };
  }

  // ---- Zeichnen ----
  const Y = 226, n1 = v => Math.round(v * 10) / 10;
  const P = p => n1(p[0]) + ' ' + n1(Y - p[1]);
  const line = (pts, c, w, x = '') => `<path d="M${pts.map(P).join('L')}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
  const box = (x, y, w, h, c, r = 3) => `<rect x="${x}" y="${Y - y - h}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
  const dot = (p, r, c, x = '') => `<circle cx="${n1(p[0])}" cy="${n1(Y - p[1])}" r="${r}" fill="${c}" ${x}/>`;
  const C = { skin: '#e9a679', skin2: '#c98558', top: '#f4660b', top2: '#c44d05', leg: '#2b2230', leg2: '#4d4154', hair: '#4a2a1a', shoe: '#ffffff', shoe2: '#d9d2cc', prop: '#8d7b6c', wood: '#c99a62', band: '#0b8f80', metal: '#5c5560' };

  // Verjüngtes Glied: zwei Kreise mit gemeinsamer Hülle
  const taper = (p, q, r1, r2, c) => {
    const w = Math.atan2(q[1] - p[1], q[0] - p[0]) / R;
    return `<path d="M${[pol(p, w + 90, r1), pol(q, w + 90, r2), pol(q, w - 90, r2), pol(p, w - 90, r1)].map(P).join('L')}Z" fill="${c}"/>` + dot(p, r1, c) + dot(q, r2, c);
  };
  const between = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  function shoe(leg, c, j) {
    const [, k, f] = leg, w = Math.atan2(f[1] - k[1], f[0] - k[0]) / R;
    if (j.front) { const e = pol(f, w, 5); return taper(f, e, 6.2, 6.6, C.leg2) + taper(f, e, 5, 5.4, c); }
    const e = pol(f, w + (j.pt ? 14 : 80), 12);
    return taper(f, e, 6.6, 5.2, C.leg2) + taper(f, e, 5.4, 4, c) + dot(between(f, e, .55), 1.8, C.top);
  }
  function body(j) {
    const arm = (q, c, slv) => {
      const w = Math.atan2(q[2][1] - q[1][1], q[2][0] - q[1][0]) / R;
      return taper(q[0], q[1], 6, 4.7, c) + taper(q[1], q[2], 4.9, 3.4, c) + taper(q[2], pol(q[2], w, 4.5), 4.2, 3.6, c) + taper(q[0], between(q[0], q[1], .42), 7.4, 6.8, slv);
    };
    const leg = (q, c, sh, st) => shoe(q, sh, j) + taper(q[0], q[1], 10.4, 6.8, c) + taper(between(q[1], q[2], .28), q[1], 7, 6.6, c) + taper(between(q[1], q[2], .28), q[2], 7, 4.4, c) + line([between(q[0], q[1], .25), q[1], between(q[1], q[2], .85)], st, 2);
    const hc = pol(j.S, j.t + j.hd, 22), rot = 90 - j.t - j.hd;
    const nk = line([j.S, pol(j.S, j.t + j.hd, 13)], C.skin2, 8.5);
    const face = j.front
      ? `<path d="M-12.5 2.5C-13.5 -8 -8 -13.5 0 -13.5S13.5 -8 12.5 2.5Q10 -4.5 3 -6.5Q-6 -5 -12.5 2.5Z" fill="${C.hair}"/><circle cy="-16" r="5.6" fill="${C.hair}"/><path d="M-3.4 -13.5H3.4" stroke="${C.top}" stroke-width="2.4" stroke-linecap="round"/><circle cx="-4.4" cy="1" r="1.45" fill="${C.leg}"/><circle cx="4.4" cy="1" r="1.45" fill="${C.leg}"/><path d="M-3.4 6Q0 8.8 3.4 6" stroke="#a4483a" stroke-width="1.7" fill="none" stroke-linecap="round"/>`
      : `<path d="M11 1.2L14 3.6L10.6 5Z" fill="${C.skin}"/><path d="M9.6 -7.4C7 -13 1 -14.6 -5 -12.8C-13 -10 -15 -1 -11.6 6C-9.6 9.6 -6.5 10.6 -4.6 10C-6.5 6 -5.6 2 -3 0C-2 -4.5 4 -4.6 9.6 -7.4Z" fill="${C.hair}"/><circle cx="-15" cy="-8" r="6" fill="${C.hair}"/><path d="M-12.4 -10.6L-10.6 -5.6" stroke="${C.top}" stroke-width="2.6" stroke-linecap="round"/><circle cx="-1.6" cy="2.4" r="2.2" fill="${C.skin2}"/><circle cx="7.2" cy="-.4" r="1.5" fill="${C.leg}"/><path d="M6 7Q8.4 7.6 10 6" stroke="#a4483a" stroke-width="1.7" fill="none" stroke-linecap="round"/>`;
    const head = `<g transform="translate(${n1(hc[0])} ${n1(Y - hc[1])}) rotate(${n1(rot)})"><ellipse rx="11.6" ry="12.6" fill="${C.skin}"/>${face}</g>`;
    const waist = pol(j.H, j.t, 20), chest = pol(j.H, j.t, 43);
    const side = (o, w) => [pol(o, j.t - 90, w), pol(o, j.t + 90, w)];
    let tor, hip;
    if (j.front) {
      const [s1, s2] = side(j.S, 11), [c1, c2] = side(pol(j.H, j.t, 36), 11), [w1, w2] = side(waist, 7), [h1, h2] = side(j.H, 8);
      tor = `<path d="M${[s1, c1, w1, h1, h2, w2, c2, s2].map(P).join('L')}Z" fill="${C.top}" stroke="${C.top}" stroke-width="9" stroke-linejoin="round"/>`;
      hip = taper(h1, h2, 9.5, 9.5, C.leg);
    } else {
      tor = taper(j.H, waist, 10.5, 9, C.top) + taper(waist, chest, 9, 12, C.top) + taper(chest, j.S, 12, 8.4, C.top);
      hip = taper(j.H, pol(j.H, j.t, 6), 11, 10, C.leg);
    }
    let str = '';
    for (const k of [.36, .55, .74]) {
      const c = pol(j.H, j.t, T * k), w = j.front ? (k < .5 ? 10 : 13.5) : 9.4;
      const mark = q => { const o = pol(c, j.t + 90 * q, w), i = pol(pol(c, j.t + 90 * q, w - 9), j.t, 4); const u = pol(o, j.t, 2.4), d = pol(o, j.t, -2.4); return `<path d="M${[u, i, d].map(P).join('L')}Z" fill="${C.leg}" stroke="${C.leg}" stroke-width="1" stroke-linejoin="round"/>`; };
      str += mark(1); if (j.front) str += mark(-1);
    }
    return j.front
      ? leg(j.M, C.leg, C.shoe, C.leg) + leg(j.L, C.leg, C.shoe, C.leg) + nk + tor + hip + str + head + arm(j.B, C.skin, C.top) + arm(j.A, C.skin, C.top)
      : arm(j.B, C.skin2, C.top2) + leg(j.M, C.leg2, C.shoe2, C.leg2) + nk + head + tor + hip + str + leg(j.L, C.leg, C.shoe, C.top) + arm(j.A, C.skin, C.top);
  }

  // ---- Geräte ----
  const wall = x => () => box(x, 0, 9, 222, C.prop, 2);
  const bar = y => () => line([[70, y], [250, y]], C.metal, 7);
  const barEnd = (x, y) => () => box(x - 3, 0, 6, y, '#b9ada3', 2) + dot([x, y], 6, C.metal);
  const board = () => box(96, 214, 128, 20, C.wood, 4) + box(104, 214, 112, 5, '#a87a45', 2);
  const stool = () => box(130, 0, 60, 27, C.wood, 4);
  const parFar = (x, y) => () => box(x - 15, y - 3, 30, 5, C.wood, 2) + box(x - 12, 0, 4, y, C.wood, 1) + box(x + 8, 0, 4, y, C.wood, 1);
  const bell = j => { const p = j.A[2]; return box(p[0] - 13, p[1] - 4, 26, 8, C.metal, 3) + box(p[0] - 17, p[1] - 9, 9, 18, C.metal, 3) + box(p[0] + 8, p[1] - 9, 9, 18, C.metal, 3); };
  const mill = s => () => line([[90, 5 - s * 30], [240, 1 + s * 80]], C.metal, 9) + line([[232, 1 + s * 72], [246, 108]], C.metal, 6) + line([[246, 108], [226, 112]], C.metal, 7);
  const grip = kind => () => `<g transform="translate(268 74)"><circle r="42" fill="#fff" stroke="${C.wood}" stroke-width="3"/><path d="M-30 -10H2V6H-30Z" fill="${C.wood}"/>${kind === 'crimp'
    ? `<path d="M-8 -14H4L16 -4L14 28" stroke="${C.skin}" stroke-width="10" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
    : `<path d="M-8 -14Q6 -15 9 -4L14 28" stroke="${C.skin}" stroke-width="10" fill="none" stroke-linecap="round"/>`}</g>`;

  // ---- Posen ----
  const std = { h: [160, 88], t: 90, l: [171, 5], m: [149, 5] };
  const f = (o) => ({ ...std, ...o });
  const plank = { h: [152, 40], t: 22, a: [200, 4], l: 202, hd: 8 };
  const quad = o => ({ h: [135, 47], t: 13, a: { a: [-90, -90] }, b: { a: [-90, -90] }, l: { a: [-90, -180] }, m: { a: [-90, -180] }, hd: 6, pt: 1, ...o });
  const hang = o => ({ h: [160, 115], t: 90, a: [192, 222], b: [128, 222], l: -88, m: -92, ...o });
  const top = hang({ h: [160, 152] });
  const fing = o => hang({ h: [160, 107], a: [182, 217], b: [138, 217], l: [170, 34], m: [150, 34], ...o });
  const sit = o => ({ h: [95, 10], t: 63, a: [140, 5], l: 0, ...o });
  const par = o => ({ h: [150, 23], t: 86, a: [156, 20], ...o });
  const v = o => ({ h: [152, 78], t: -35, a: [219, 4], l: [112, 6], ...o });
  const bent = { a: [30, -78] };
  const gait = (s, run) => {
    const y = (x, h) => [x, 9 + s * (x - 160) + h];
    const P1 = run ? [y(190, 3), y(112, 26), y(158, 0), y(146, 34)] : [y(185, 0), y(134, 5), y(160, 0), y(158, 12)];
    const up = run ? { a: [-140, -45] } : -112, fw = run ? { a: [-55, 40] } : -66, md = run ? { a: [-95, -5] } : -89;
    const c = { t: run ? 80 : 84 }, H = run ? 86 : 89;
    return [
      { ...c, h: [156, H], l: P1[0], m: P1[1], a: up, b: fw }, { ...c, h: [156, H + 2], l: P1[2], m: P1[3], a: md, b: md },
      { ...c, h: [156, H], l: P1[1], m: P1[0], a: fw, b: up }, { ...c, h: [156, H + 2], l: P1[3], m: P1[2], a: md, b: md }];
  };
  const quick = .28, slow = 1.1;
  // p Posen · d Sekunden je Übergang · w Halten je Pose · loop Kreislauf statt hin und her
  // r Erholung in Sekunden · g Gerät · back/fore Zeichnung hinter/vor der Figur
  const F = {
    armkreisen: { front: 1, loop: 1, lin: 1, r: 30, d: [2.4, 0], p: [f({ a: -75, b: 255 }), f({ a: 285, b: -105 })] },
    pullapart: { front: 1, r: 30, g: 'Widerstandsband', w: [.2, .6], p: [f({ a: [177, 122], b: [143, 122] }), f({ a: [227, 138], b: [93, 138] })], fore: j => line([j.A[2], j.B[2]], C.band, 4) },
    aussenrotation: { front: 1, r: 30, g: 'Widerstandsband', w: [.2, 1], p: [f({ a: { a: [-88, 0, -.75] }, b: { a: [-115, -50] } }), f({ a: { a: [-88, 5, 1] }, b: { a: [-115, -50] } })], back: () => box(60, 0, 7, 170, C.prop, 2), fore: j => line([[64, 112], j.A[2]], C.band, 4) },
    handgelenk: { r: 30, p: [quad({ h: [123, 46], l: { a: [-80, -180] }, m: { a: [-80, -180] }, a: [181, 4], b: [181, 4] }), quad({ h: [146, 46], l: { a: [-108, -180] }, m: { a: [-108, -180] }, a: [181, 4], b: [181, 4] })] },
    kompression: { r: 60, d: [.8, .8], w: [.2, 1.8], p: [sit({}), sit({ t: 60, l: 5 })] },
    langsitzheben: { r: 60, w: [.1, 1.4], p: [sit({}), sit({ l: 20 })] },
    einbein: { r: 60, loop: 1, w: [.1, .6, .1, .6], p: [sit({ m: 0 }), sit({ l: 22, m: 0 }), sit({ m: 0 }), sit({ m: 22 })] },
    blockkompression: { r: 60, g: 'Blöcke oder Parallettes', w: [.1, 1.4], p: [sit({ h: [105, 30], a: [148, 22], l: -10 }), sit({ h: [105, 30], a: [148, 22], l: 16 })], back: () => box(84, 0, 40, 20, C.wood) + box(136, 0, 24, 17, C.wood) },
    gehen: { r: 60, g: 'Laufband', loop: 1, lin: 1, d: [quick, quick, quick, quick], p: gait(.13), back: mill(.13) },
    laufen: { r: 60, g: 'Laufband', loop: 1, lin: 1, d: [.17, .17, .17, .17], p: gait(.02, 1), back: mill(.02) },
    scapliegestuetz: { r: 30, w: [.4, .5], p: [{ ...plank, h: [154, 35], t: 18, l: 198, sh: [0, 8] }, { ...plank, h: [150, 44], t: 25, l: 205, sh: [0, -7] }] },
    liegestuetz: { r: 90, w: [.3, .1], p: [plank, { ...plank, h: [158, 16], t: 6, l: 186 }] },
    handstand: { r: 90, g: 'Wand', d: [1.4, 1.4], p: [{ h: [118, 111], t: -84, a: [127, 4], l: 96, pt: 1 }, { h: [118, 113], t: -84, a: [127, 4], l: 96, pt: 1 }], back: wall(90) },
    abgang: { r: 60, g: 'freie Fläche', loop: 1, d: [.7, .7, .7, 1], w: [.9, 0, 0, .7], p: [{ h: [160, 111], t: -90, a: [160, 4], l: 90, m: 90 }, { h: [152, 110], t: -82, a: [160, 4], l: 190, m: 108 }, { h: [122, 90], t: -46, a: [160, 4], l: 265, m: 200 }, { h: [112, 88], t: -38, a: [160, 4], l: 265, m: 262 }] },
    elefant: { r: 30, w: [.4, .4], d: [.6, .6], p: [{ h: [125, 85], t: -35, a: [172, 5], l: [122, 5], m: [138, 14] }, { h: [125, 85], t: -35, a: [172, 5], l: [138, 14], m: [122, 5] }] },
    pikegehen: { r: 60, loop: 1, lin: 1, d: [.5, .5, .5, .5], p: [v({ a: [222, 4], b: [204, 4], l: [104, 6], m: [122, 6] }), v({ a: [213, 4], b: [213, 14], l: [113, 15], m: [113, 6] }), v({ a: [204, 4], b: [222, 4], l: [122, 6], m: [104, 6] }), v({ a: [213, 14], b: [213, 4], l: [113, 6], m: [113, 15] })] },
    schultertippen: { r: 90, g: 'Bank oder Box', loop: 1, w: [.3, .4, .3, .4], d: [.5, .5, .5, .5], p: [0, 1, 2, 3].map(i => ({ h: [158, 110], t: -77, a: i === 1 ? [158, 70] : [170, 4], b: i === 3 ? [184, 66] : [170, 4], l: [104, 49], hd: 0 })), back: () => box(66, 0, 48, 42, C.wood, 4) },
    pikeliegestuetz: { r: 90, w: [.3, .2], p: [v({}), v({ h: [160, 73], t: -52 })] },
    dips: { r: 90, g: 'Parallettes', w: [.3, .2], p: [{ h: [150, 50], t: 84, a: [158, 47], l: { a: [-12, -150] } }, { h: [146, 28], t: 72, a: [158, 47], l: { a: [-8, -155] } }], back: parFar(158, 44) },
    beinheben: { r: 60, w: [.2, .2], d: [1.3, 1.3], p: [{ h: [140, 11], t: 180, a: [142, 5], l: 84 }, { h: [140, 11], t: 180, a: [142, 5], l: 12 }] },
    superman: { r: 60, w: [.2, 2], p: [{ h: [150, 12], t: 0, a: -3, l: 183, hd: 0, pt: 1 }, { h: [150, 12], t: 13, a: 12, l: 170, hd: 0, pt: 1 }] },
    bouldern: { front: 1, r: 0, g: 'Kletterschuhe, Chalk', loop: 1, d: [.9, .9, .9, .9], w: [.5, .5, .5, .5], p: [
      { h: [160, 96], t: 90, a: [200, 178], b: [128, 160], l: [190, 40], m: [130, 34] }, { h: [156, 106], t: 95, a: [200, 178], b: [132, 206], l: [190, 40], m: [130, 34] },
      { h: [158, 112], t: 92, a: [200, 178], b: [132, 206], l: [190, 40], m: [122, 72] }, { h: [156, 106], t: 95, a: [200, 178], b: [132, 206], l: [190, 40], m: [130, 34] }],
      back: () => box(56, 0, 208, 232, '#d9cbbd', 6) + [[200, 178, '#0b8f80'], [128, 160, '#f4660b'], [132, 206, '#0b8f80'], [190, 36, '#0b8f80'], [130, 30, '#f4660b'], [122, 68, '#0b8f80'], [230, 110, '#f4660b'], [84, 120, '#0b8f80'], [226, 210, '#f4660b'], [82, 200, '#f4660b']].map(([x, y, c]) => dot([x, y], 9, c)).join('') },
    birddog: { r: 60, loop: 1, w: [.2, 1.3, .2, 1.3], p: [quad({}), quad({ a: { a: [8, 8] }, m: { a: [-186, -186] } }), quad({}), quad({ b: { a: [8, 8] }, l: { a: [-186, -186] } })] },
    goblet: { r: 60, g: 'Kurzhantel', w: [.3, .3], d: [1.3, .6], p: [{ h: [150, 88], t: 89, a: { a: [-62, 62] }, l: [150, 5] }, { h: [122, 40], t: 62, a: { a: [-75, 50] }, l: [150, 5] }], fore: j => { const p = j.A[2]; return box(p[0] - 1, p[1] - 14, 8, 28, C.metal, 3) + box(p[0] - 6, p[1] + 9, 18, 9, C.metal, 3) + box(p[0] - 6, p[1] - 18, 18, 9, C.metal, 3); } },
    rdl: { r: 60, g: 'Kurzhantel', w: [.3, .3], d: [1.4, 1], p: [{ h: [150, 86], t: 88, a: -88, l: [152, 5], m: { a: [-90, -96] } }, { h: [140, 84], t: 8, a: -90, l: [152, 5], m: { a: [-176, -178] }, hd: 8 }], fore: bell },
    bruecke: { r: 60, w: [.1, 1.4], p: [{ h: [142, 11], t: 180, a: [140, 5], l: [182, 6] }, { h: [140, 40], t: 212, a: [146, 5], l: [182, 6], hd: -28 }] },
    wandgleiten: { front: 1, r: 30, g: 'Wand', w: [.2, .4], d: [slow, slow], p: [f({ a: { a: [-28, 88] }, b: { a: [208, 92] } }), f({ a: { a: [58, 86] }, b: { a: [122, 94] } })], back: () => box(60, 0, 200, 228, '#e6dbd0', 4) },
    kraehe: { r: 60, w: [.4, 2], d: [1, 1], p: [{ h: [134, 58], t: -8, a: [176, 4], l: { a: [-33, 232] }, hd: 25 }, { h: [142, 66], t: -18, a: [176, 4], l: { a: [-37, 200] }, hd: 35 }] },
    pressexzentrik: { r: 90, g: 'Wand', loop: 1, d: [1.6, 1.8, .8], w: [.6, 0, .8], p: [{ h: [190, 111], t: -88, a: [190, 4], l: { a: [92, 92] } }, { h: [178, 108], t: -76, a: [190, 4], l: { a: [205, 110] } }, { h: [146, 80], t: -30, a: [190, 4], l: { a: [240, 262] } }], back: wall(212) },
    wallwalk: { r: 90, g: 'Wand', loop: 1, st: 5.2, d: [1, 1.1, 1.1, 1.1, 1.1, 1.1, 1.1, 1], w: [.6, 0, 0, 0, 3, 0, 0, 0], p: (() => {
      const q = (h, t, x, y, k = 0) => ({ h, t, a: [x + 7 * k, 4], b: [x - 7 * k, 4], l: [108, y + 5 * k], m: [108, y - 5 * k], pt: y > 100 ? 1 : 0, hd: y < 30 ? 8 : 0 });
      const A = q([185, 39], 22, 233, 9), B = q([188, 74], -18, 237, 54, 1), C = q([183, 104], -62, 207, 136, -1), D = q([158, 109], -79, 169, 173, 1), E = q([120, 111], -84, 127, 193);
      return [A, B, C, D, E, { ...D }, { ...C }, { ...B }]; })(), back: wall(90) },
    leiste: { front: 1, r: 120, fin: 1, g: 'Fingerboard, Stuhl oder Hocker', w: [1, 1], p: [fing({}), fing({ h: [160, 109] })], back: () => board() + stool(), fore: grip('crimp') },
    drag: { front: 1, r: 120, fin: 1, g: 'Fingerboard, Stuhl oder Hocker', w: [1, 1], p: [fing({}), fing({ h: [160, 109] })], back: () => board() + stool(), fore: grip('drag') },
    repeaters: { front: 1, r: 180, fin: 1, g: 'Fingerboard, Stuhl oder Hocker', w: [2.2, .7], d: [.4, .4], p: [fing({}), fing({ h: [160, 112], a: [196, 122], b: [124, 122] })], back: () => board() + stool(), fore: grip('drag') },
    scapklimm: { front: 1, r: 90, g: 'Klimmzugstange', w: [.4, 1], d: [.7, .7], p: [hang({ h: [160, 106], sh: [0, 9] }), hang({ h: [160, 120], sh: [0, -5] })], back: bar(222) },
    klimmzug: { front: 1, r: 90, g: 'Klimmzugstange, Band', w: [.3, 1], d: [.9, 1.3], p: [hang({}), top], back: bar(222) },
    negativ: { front: 1, r: 90, g: 'Klimmzugstange, Box', loop: 1, d: [4, .5], w: [.3, .5], p: [top, hang({})], back: bar(222) },
    iso: { front: 1, r: 90, g: 'Klimmzugstange', d: [1, 1], w: [1, 1], p: [hang({ h: [160, 141] }), hang({ h: [160, 143] })], back: bar(222) },
    aushaengen: { front: 1, r: 60, g: 'Klimmzugstange', d: [1.6, 1.6], p: [hang({ h: [160, 108], sh: [0, 7] }), hang({ h: [160, 111], sh: [0, 4] })], back: bar(222) },
    knieheben: { r: 90, g: 'Klimmzugstange', w: [.2, .5], p: [{ h: [160, 115], t: 90, a: [160, 222], l: { a: [-90, -92] } }, { h: [154, 117], t: 84, a: [160, 222], l: { a: [38, -80] } }], back: barEnd(160, 222) },
    ringrudern: { r: 90, g: 'Ringe', eb: 1, w: [.2, .6], p: [{ h: [159, 41], t: 157, a: [128, 113], l: -23, eb: 1 }, { h: [175, 67], t: 136, a: [128, 113], l: -44, eb: 1 }], back: () => line([[128, 121], [128, 226]], C.band, 4), fore: () => `<circle cx="128" cy="${Y - 115}" r="9" fill="none" stroke="${C.wood}" stroke-width="4.5"/>` },
    australisch: { r: 90, g: 'niedrige Stange oder Ringe', w: [.2, .6], p: [{ h: [159, 41], t: 157, a: [128, 113], l: -23, eb: 1 }, { h: [175, 67], t: 136, a: [128, 113], l: -44, eb: 1 }], back: barEnd(128, 113) },
    tucklsit: { r: 90, g: 'Parallettes', w: [.2, 2], p: [par({ h: [150, 17], l: { a: [42, -82] } }), par({ l: { a: [62, -62] } })], back: parFar(156, 17) },
    einbeinlsit: { r: 90, g: 'Parallettes', w: [.2, 2], p: [par({ h: [150, 19], l: { a: [22, -60] }, m: { a: [28, -76] } }), par({ h: [150, 24], l: { a: [2, 2] }, m: { a: [28, -78] } })], back: parFar(156, 17) },
    lsitdruecken: { r: 90, g: 'Parallettes', w: [.2, 1.8], p: [par({ h: [150, 10], l: [231, 7] }), par({ h: [150, 23], l: [231, 7] })], back: parFar(156, 17) },
    pallof: { r: 60, g: 'Widerstandsband', w: [.3, 1.4], p: [{ h: [140, 86], t: 90, a: [160, 124], l: [150, 5], m: [130, 5] }, { h: [140, 86], t: 90, a: [194, 130], l: [150, 5], m: [130, 5] }], back: j => box(176, 16, 5, 170, '#cbbfb4', 2) + line([[178, 152], j.A[2]], C.band, 4) },
    seitstuetz: { front: 1, r: 60, g: 'Parallettes', w: [.2, 2.2], p: [{ h: [132, 46], t: 38, a: [183, 15], b: 118, l: [62, 6], m: [59, 15], kl: 1, km: 1 }, { h: [131, 53], t: 32, a: [183, 15], b: 118, l: [62, 6], m: [59, 15], kl: 1, km: 1 }], back: parFar(183, 12) },
    hollow: { r: 60, w: [.2, 2.2], p: [{ h: [155, 11], t: 176, a: 172, l: 30, hd: 0 }, { h: [155, 11], t: 164, a: 160, l: 13, hd: -4 }] },
    handtuch: { front: 1, r: 90, g: 'Klimmzugstange, 2 Handtücher', d: [1.4, 1.4], p: [hang({ h: [160, 98], a: [184, 204], b: [136, 204] }), hang({ h: [160, 101], a: [184, 204], b: [136, 204], sh: [0, -3] })], back: j => bar(222)() + [184, 136].map(x => line([[x, 224], [x, 194]], '#7fb8b0', 10)).join('') + line([[176, 224], [192, 224]], '#5f9d95', 9) + line([[128, 224], [144, 224]], '#5f9d95', 9) },
    trizeps: { r: 60, g: 'Widerstandsband', w: [.2, .7], d: [.8, 1.2], p: [{ h: [150, 88], t: 89, a: { a: [80, 238] }, l: [160, 5], m: [140, 5] }, { h: [150, 88], t: 89, a: { a: [84, 86] }, l: [160, 5], m: [140, 5] }], back: j => line([[132, 5], [122, 90], j.A[2]], C.band, 4) },
    renegade: { r: 60, g: 'Kurzhantel', w: [.3, .3], d: [.9, .9], p: [{ ...plank, a: [214, 9], b: [198, 4] }, { ...plank, a: [166, 9], b: [198, 4] }], fore: bell },
    diamant: { r: 90, ins: 1, w: [.3, .1], p: [{ ...plank, a: [196, 4] }, { ...plank, h: [158, 16], t: 6, l: 186, a: [196, 4] }], fore: () => `<g transform="translate(268 74)"><circle r="42" fill="#fff" stroke="${C.wood}" stroke-width="3"/><path d="M-30 10L-19 0L-1 -21M-19 0L-1 17M30 10L19 0L1 -21M19 0L1 17" stroke="${C.skin}" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>` },
    allgemein: { front: 1, r: 60, d: [1.6, 1.6], p: [f({ a: -72, b: 252 }), f({ h: [160, 89.5], a: -68, b: 248 })] },
  };

  // Reihenfolge zählt: die erste passende Regel gewinnt.
  const RULES = [
    ['wallwalk', /wall.?walk|handstand.?absenk/],
    ['renegade', /renegade|plank drag/], ['handtuch', /towel|handtuch|fat.?grip/], ['trizeps', /tri[zc]eps/], ['diamant', /diamond|diamant|enge liegest/],
    ['bouldern', /boulder|klettern/], ['repeaters', /repeater|7\/3/], ['drag', /drag|offen.*griff/], ['leiste', /crimp|leiste|fingerboard|hangboard/],
    ['wandgleiten', /wall slide|wall angel/], ['armkreisen', /schultermobil|warm-?up|armkreis|aufwärm/], ['handgelenk', /handgelenk|wrist/],
    ['pullapart', /pull-?aparts?/], ['aussenrotation', /au(ß|ss)enrotation/], ['einbeinlsit', /single.?leg l-?sit|einbein.*l-?sit/],
    ['lsitdruecken', /push l-?sit/], ['tucklsit', /l-?sit/], ['blockkompression', /elevated compression/], ['kompression', /compression|kompression/],
    ['einbein', /seated single|einbeinig.*sitz/], ['langsitzheben', /pike leg lift/], ['pikegehen', /pike walk|bear walk/], ['elefant', /elephant/],
    ['gehen', /incline|walking|gehen|spazier|auslaufen|auswalken/], ['laufen', /einlaufen|tempo|intervall|laufband|joggen|lauf\b/],
    ['schultertippen', /shoulder tap/], ['pikeliegestuetz', /pike push/], ['scapliegestuetz', /scap\w* push/], ['scapklimm', /scap\w* pull/],
    ['abgang', /abgang|bail/], ['pressexzentrik', /press-?exz|press.*neg/], ['handstand', /handstand/], ['dips', /\bdips?\b/],
    ['beinheben', /lying leg|beinheben/], ['superman', /superman/], ['birddog', /bird/], ['goblet', /squat|kniebeuge/], ['rdl', /rdl|deadlift|kreuzheben/],
    ['bruecke', /bridge|brücke/], ['kraehe', /crow|krähe/], ['negativ', /negativ/], ['iso', /iso/],
    ['australisch', /austral/], ['ringrudern', /\brows?\b|rudern/], ['knieheben', /beine anziehen|knee|leg raises|knieheben/], ['aushaengen', /dead ?hang|aushängen/],
    ['klimmzug', /klimmz|pull-?up|chin-?up/], ['pallof', /pallof/], ['seitstuetz', /side plank|seitstütz/], ['hollow', /hollow/], ['liegestuetz', /liegestütz|push-?up|plank/],
  ];
  const find = name => (RULES.find(r => r[1].test(name.toLowerCase())) || ['allgemein'])[0];

  const ease = k => k * k * (3 - 2 * k);
  function poseAt(x, sec) {
    const n = x.p.length, seq = x.loop || n === 2 ? x.p.map((_, i) => i) : null, segs = seq || x.p.map((_, i) => i);
    const d = i => x.d?.[i] ?? .8, w = i => x.w?.[i] ?? .15;
    let total = 0; for (const i of segs) total += d(i) + w(i);
    let s = sec % total;
    for (const i of segs) {
      const q = (i + 1) % n;
      if (s < w(i)) return x.p[i];
      s -= w(i);
      if (s < d(i)) { const k = x.lin ? s / d(i) : ease(s / d(i)), o = {}; for (const key of new Set([...Object.keys(x.p[i]), ...Object.keys(x.p[q])])) o[key] = mix(x.p[i][key], x.p[q][key], k); if (x.p[i].sh || x.p[q].sh) o.sh = mix(x.p[i].sh || [0, 0], x.p[q].sh || [0, 0], k); return o; }
      s -= d(i);
    }
    return x.p[0];
  }
  function draw(id, sec) {
    const x = F[id] || F.allgemein, j = joints(poseAt(x, sec), x.front);
    return `<path d="M-700 ${Y + 2}H1000" stroke="#cdbfb2" stroke-width="4" stroke-linecap="round"/>` + (x.back?.(j) || '') + body(j) + (x.fore?.(j) || '');
  }
  // Bildausschnitt: so nah heran, wie es die ganze Bewegung erlaubt
  const views = {};
  function view(id) {
    if (views[id]) return views[id];
    const x = F[id] || F.allgemein, pts = [];
    for (const p of x.p) { const j = joints(p, x.front); pts.push(j.H, ...j.A, ...j.B, ...j.L, ...j.M, pol(j.S, j.t + j.hd, 40)); }
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    let x0 = Math.min(...xs) - 26, x1 = Math.max(...xs) + 26, y1 = Math.max(...ys) + 14;
    if (x.fin) { x1 = 316; y1 += 14; }
    if (x.st) y1 += 10;
    if (x.ins) { x1 = 316; y1 = Math.max(y1, 206); }
    let w = Math.max(x1 - x0, 170), h = Math.max(y1 + 10, w * .72); w = Math.max(w, h * 1.1);
    const cx = (x0 + x1) / 2;
    return views[id] = [cx - w / 2, Y + 10 - h, w, h].map(n1).join(' ');
  }
  // Standbild: die Pose, an der man die Übung erkennt
  const still = id => { const x = F[id] || F.allgemein, w = i => x.w?.[i] ?? .15, d = i => x.d?.[i] ?? .8; return `<svg viewBox="${view(id)}" aria-hidden="true">${draw(id, x.st ? x.st : x.loop && x.lin ? .01 : id === 'negativ' ? 2.5 : w(0) + d(0) + .01)}</svg>`; };
  let live = [];
  function play(svg, id) {
    svg.setAttribute('viewBox', view(id)); live = live.filter(o => o.svg.isConnected && o.svg !== svg);
    live.push({ svg, id, t0: performance.now() }); if (live.length === 1) requestAnimationFrame(tick);
    svg.innerHTML = draw(id, 0);
  }
  function tick(now) {
    live = live.filter(o => o.svg.isConnected);
    for (const o of live) if (!o.svg.dataset.stop) o.svg.innerHTML = draw(o.id, Math.max(0, now - o.t0) / 1000);
    if (live.length) requestAnimationFrame(tick);
  }
  globalThis.Fig = { F, find, draw, still, play, view, VB: '0 -26 320 262' };
})();

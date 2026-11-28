// A character's own art (its learned 8-view pictures), cut into the code body's parts and moved by pose angles.
// Data comes from tools/char_cut.js + char_cut.py. The code body (body_draw.js, with the character's fitted proportions)
// decides where every part goes; each part's piece of the picture follows the part's axis.
// A limb hidden in this view, or one that has moved far from where the picture shows it, borrows the other limb's piece.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./body_draw.js'));
  else root.NfCharPosed = factory(root.BodyDraw);
}(typeof self !== 'undefined' ? self : this, function (B) {
  const partner = (n) => (/_l$/.test(n) ? n.replace(/_l$/, '_r') : /_r$/.test(n) ? n.replace(/_r$/, '_l') : null);
  const f = (n) => Math.round(n * 1000) / 1000;
  const len = (a) => Math.hypot(a[2] - a[0], a[3] - a[1]);
  const pick = (cands) => { const L = cands.map(len), top = Math.max(...L); return L[0] >= 0.45 * top ? 0 : L.indexOf(top); };
  let uid = 0;
  // o: { data (parts.json), view, angles, href(file), unit, viewBox, background }
  function draw(o) {
    const data = o.data, view = o.view || 'front', V = data.views[view];
    if (!V) return null;
    const M = data.M, stand = {};
    for (const s of B.shapes({ view, M })) if (s.name !== 'jaw') stand[s.name] = s;
    const posed = B.groupsOf(B.shapes({ view, angles: o.angles, M })).flatMap((g) => g.items).filter((s) => s.name !== 'jaw');
    const S = 1 / V.k, id = 'c' + (uid++);
    let out = '';
    posed.forEach((s, i) => {
      let art = V.parts[s.name], from = s.name;
      const pn = partner(s.name), pa = pn && V.parts[pn];
      if (pa && pa.clip) {
        const own = art && art.clip ? stand[s.name] : null;
        let moved = !own;
        if (own) {
          const j0 = pick(own.cand), q0 = own.cand[j0], q1 = s.cand[j0];
          const d = Math.atan2(q1[3] - q1[1], q1[2] - q1[0]) - Math.atan2(q0[3] - q0[1], q0[2] - q0[0]);
          moved = Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) > 0.25 || Math.abs(len(q1) / Math.max(1, len(q0)) - 1) > 0.3 || art.area < 0.35 * pa.area;
        }
        if (moved) { art = pa; from = pn; }
      }
      if (!art || !art.clip) return;
      const st0 = stand[from], j = pick(st0.cand), a0 = st0.cand[j], a1 = s.cand[j], L0 = len(a0), L1 = len(a1);
      if (L0 < 1) return;
      const e0 = [(a0[2] - a0[0]) / L0, (a0[3] - a0[1]) / L0], n0 = [-e0[1], e0[0]];
      const e1 = L1 > 1e-6 ? [(a1[2] - a1[0]) / L1, (a1[3] - a1[1]) / L1] : e0, n1 = [-e1[1], e1[0]];
      const sc = Math.max(0.35, Math.min(1.6, L1 / L0));
      const G = [[sc * e1[0] * e0[0] + n1[0] * n0[0], sc * e1[0] * e0[1] + n1[0] * n0[1]], [sc * e1[1] * e0[0] + n1[1] * n0[0], sc * e1[1] * e0[1] + n1[1] * n0[1]]];
      // art pixel -> body units: (px - ax) / k, (py - ay) / k; then the part's axis map
      const tx = -V.ax * S - a0[0], ty = -V.ay * S - a0[1];
      const m = [G[0][0] * S, G[1][0] * S, G[0][1] * S, G[1][1] * S, a1[0] + G[0][0] * tx + G[0][1] * ty, a1[1] + G[1][0] * tx + G[1][1] * ty].map(f);
      const cid = `${id}_${i}`;
      out += `<clipPath id="${cid}"><path d="${art.clip}"/></clipPath><g transform="matrix(${m.join(' ')})">${art.patch ? `<path d="${art.patch}" fill="${art.color}"/>` : ''}<g clip-path="url(#${cid})"><image href="${o.href ? o.href(V.art) : V.art}" x="0" y="0" width="${V.w}" height="${V.h}"/></g></g>`;
    });
    const k = (o.unit || 380) / 630, vb = o.viewBox || [-260, -710, 520, 750];
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.join(' ')}" width="${f(vb[2] * k)}" height="${f(vb[3] * k)}">${o.background ? `<rect x="${vb[0]}" y="${vb[1]}" width="${vb[2]}" height="${vb[3]}" fill="${o.background}"/>` : ''}${out}</svg>`;
  }
  return { draw };
}));

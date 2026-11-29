// Pose pictures: finished full-body drawings of a character in a named pose, one per view.
// The loader checks that a picture exists before it is used and never invents one: a missing pose or view
// comes back with a reason, and the caller falls back to the poseable body (body_traced.js).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NfPosePictures = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  // views drawn in the set; the right-hand views are those mirrored
  const MIRROR = { front_right_45: 'front_left_45', right_profile: 'left_profile' };
  const f = (n) => Math.round(n * 100) / 100;

  function make(manifest) {
    const unit = manifest.unit; // picture pixels per body-box unit (a standing figure is 630 tall)
    function lookup(pose, view) {
      const p = manifest.poses[pose];
      if (!p) return { ok: false, reason: `no pose "${pose}" in set "${manifest.set}"` };
      const mirror = !!MIRROR[view], src = MIRROR[view] || view, e = p[src];
      if (!e) return { ok: false, reason: `no "${view}" picture of "${pose}" in set "${manifest.set}"` };
      return { ok: true, mirror, quality: e.quality, entry: e };
    }
    // choose a picture for a pose and view; null (with the reason) unless it is usable. A flawed picture is skipped unless allowed.
    function choose(pose, view, opts) {
      const r = lookup(pose, view);
      if (!r.ok) return { picture: null, reason: r.reason };
      if (r.quality !== 'ok' && !(opts && opts.allowFlawed)) return { picture: null, reason: `the "${view}" picture of "${pose}" is flawed` };
      return { picture: r, reason: null };
    }
    // SVG in body-box coordinates: the feet line is y = 0 and the body centre line is x = 0, like body_draw.js
    function draw(o) {
      const c = choose(o.pose, o.view, o);
      if (!c.picture) return null;
      const e = c.picture.entry, w = e.w / unit, h = e.h / unit, x = -e.ax / unit, y = -e.ay / unit;
      const img = `<image href="${o.href ? o.href(e.file) : e.file}" x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}"/>`;
      const g = c.picture.mirror ? `<g transform="scale(-1 1)">${img}</g>` : img;
      const vb = o.viewBox || [-260, -710, 520, 750], k = (o.unit || 380) / 630;
      return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${vb.join(' ')}" width="${f(vb[2] * k)}" height="${f(vb[3] * k)}">${o.background ? `<rect x="${vb[0]}" y="${vb[1]}" width="${vb[2]}" height="${vb[3]}" fill="${o.background}"/>` : ''}${g}</svg>`;
    }
    const poses = () => Object.keys(manifest.poses);
    const views = (pose) => [...Object.keys(manifest.poses[pose] || {}), ...Object.keys(MIRROR).filter((v) => (manifest.poses[pose] || {})[MIRROR[v]])];
    return { lookup, choose, draw, poses, views };
  }
  // Layers drawn one over another in the same body-box space: the body picture first, then an outfit set cut from a clothing sheet.
  // layers: [{ api (from make), pose, view, href }]. A layer that has no picture for this pose and view is reported in `missing`, not invented.
  function stack(o) {
    const vb = o.viewBox || [-260, -710, 520, 750], k = (o.unit || 380) / 630, f2 = (n) => Math.round(n * 100) / 100;
    let inner = '', missing = [];
    for (const l of o.layers) {
      const svg = l.api.draw({ pose: o.pose, view: o.view, href: l.href, viewBox: vb, unit: o.unit, allowFlawed: o.allowFlawed });
      if (!svg) { missing.push(l.api.choose(o.pose, o.view, o).reason); continue; }
      inner += svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>'));
    }
    return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.join(' ')}" width="${f2(vb[2] * k)}" height="${f2(vb[3] * k)}">${o.background ? `<rect x="${vb[0]}" y="${vb[1]}" width="${vb[2]}" height="${vb[3]}" fill="${o.background}"/>` : ''}${inner}</svg>`, missing };
  }
  return { make, stack, MIRROR };
}));

// Step 1 of posing a character from its own 8-view art: fit the code body to the character's front silhouette
// (head size, leg length, width, arm length), then for every view paint which part owns each pixel.
// usage: node tools/char_cut.js <dir with <view>.svg> <out dir>      (then: python3 tools/char_cut.py <out dir>)
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const [dir, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const VIEWS = ['front', 'front_left_45', 'left_profile', 'back_left_45', 'back', 'back_right_45', 'right_profile', 'front_right_45'].filter((v) => fs.existsSync(path.join(dir, v + '.svg')));
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  await p.setContent('<body></body>');
  await p.addScriptTag({ path: path.join(__dirname, '../src/body_draw.js') });
  const res = await p.evaluate(async ({ views, svgs }) => {
    const B = window.BodyDraw, NAMES = [...new Set(B.shapes({ view: 'front' }).map((s) => (s.name === 'jaw' ? 'head' : s.name)))];
    const idOf = (n) => NAMES.indexOf(n === 'jaw' ? 'head' : n) + 1;
    const load = (txt) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(txt))); });
    const vb = (t) => t.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/).slice(1).map(Number);
    const art = {};
    for (const v of views) {
      const [w, h] = vb(svgs[v]), im = await load(svgs[v]);
      const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, w, h);
      const d = x.getImageData(0, 0, w, h).data, m = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) m[i] = d[i * 4 + 3] > 40 ? 1 : 0;
      // keep the biggest blob (drops stray lines and floor shadows that are not connected)
      const lab = new Int32Array(w * h), sizes = [0]; let n = 0;
      for (let s = 0; s < w * h; s++) if (m[s] && !lab[s]) { n++; let cnt = 0; const st = [s]; lab[s] = n; while (st.length) { const q = st.pop(); cnt++; const qx = q % w, qy = (q / w) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = qx + dx, ny = qy + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const ni = ny * w + nx; if (m[ni] && !lab[ni]) { lab[ni] = n; st.push(ni); } } } sizes.push(cnt); }
      let big = 1; for (let i = 1; i <= n; i++) if (sizes[i] > sizes[big]) big = i;
      for (let i = 0; i < w * h; i++) m[i] = lab[i] === big ? 1 : 0;
      let x0 = w, x1 = 0, y0 = h, y1 = 0; for (let i = 0; i < w * h; i++) if (m[i]) { const X = i % w, Y = (i / w) | 0; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }
      // art picture at 1.5x
      const c2 = document.createElement('canvas'); c2.width = Math.round(w * 1.5); c2.height = Math.round(h * 1.5); c2.getContext('2d').drawImage(im, 0, 0, c2.width, c2.height);
      art[v] = { w, h, m, bbox: [x0, y0, x1, y1], png: c2.toDataURL('image/png') };
    }
    const ext = (list) => { let a = 1e9, b2 = -1e9, l = 1e9, r = -1e9; for (const s of list) { if (s.kind === 'ellipse') { const q = Math.hypot(s.rx * Math.sin(s.rot * Math.PI / 180), s.ry * Math.cos(s.rot * Math.PI / 180)), q2 = Math.hypot(s.rx * Math.cos(s.rot * Math.PI / 180), s.ry * Math.sin(s.rot * Math.PI / 180)); a = Math.min(a, s.cy - q); b2 = Math.max(b2, s.cy + q); l = Math.min(l, s.cx - q2); r = Math.max(r, s.cx + q2); } else { a = Math.min(a, s.ay - s.ra, s.by - s.rb); b2 = Math.max(b2, s.ay + s.ra, s.by + s.rb); l = Math.min(l, s.ax - s.ra, s.bx - s.rb); r = Math.max(r, s.ax + s.ra, s.bx + s.rb); } } return [l, a, r, b2]; };
    const paint = (x, list, k, ax, ay, id) => { x.setTransform(k, 0, 0, k, ax, ay); for (const s of list) { const col = id ? `rgb(${idOf(s.name)},${idOf(s.name)},${idOf(s.name)})` : '#000'; x.fillStyle = x.strokeStyle = col; x.lineWidth = 3.6; x.beginPath(); if (s.kind === 'ellipse') { x.save(); x.translate(s.cx, s.cy); x.rotate(s.rot * Math.PI / 180); x.ellipse(0, 0, s.rx, s.ry, 0, 0, 7); x.restore(); x.fill(); x.stroke(); } else { const pth = new Path2D(B.capsulePath(s)); x.fill(pth); x.stroke(pth); } } };
    const cv = document.createElement('canvas'); const cx = cv.getContext('2d', { willReadFrequently: true });
    const place = (A, list) => { const e = ext(list), k = (A.bbox[3] - A.bbox[1] + 1) / (e[3] - e[1]); const ay = A.bbox[3] + 1 - e[3] * k, ax = (A.bbox[0] + A.bbox[2]) / 2 - ((e[0] + e[2]) / 2) * k; return { k, ax, ay }; };
    const iou = (A, list, k, ax, ay) => { cv.width = A.w; cv.height = A.h; cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, A.w, A.h); paint(cx, list, k, ax, ay, false); const d = cx.getImageData(0, 0, A.w, A.h).data; let i1 = 0, u = 0; for (let i = 0; i < A.w * A.h; i++) { const a = d[i * 4 + 3] > 127, m = A.m[i] === 1; if (a && m) i1++; if (a || m) u++; } return i1 / u; };
    // fit the four proportions on the front view
    const names = ['head', 'leg', 'width', 'arm'], f = { head: 1, leg: 1, width: 1, arm: 1 };
    const score = (ff, A, view) => { const list = B.shapes({ view, M: B.scaled(ff) }); const pl = place(A, list); return iou(A, list, pl.k, pl.ax, pl.ay); };
    let best = score(f, art.front, 'front'); const start = best;
    for (const step of [0.16, 0.08, 0.04, 0.02]) for (let sweep = 0; sweep < 2; sweep++) for (const nm of names) for (const sgn of [1, -1]) { for (let t = 0; t < 4; t++) { const g = { ...f, [nm]: f[nm] + sgn * step }; const lo = nm === "arm" ? 0.9 : 0.75, hi = nm === "arm" ? 1.25 : 1.6; if (g[nm] < lo || g[nm] > hi) break; const s = score(g, art.front, 'front'); if (s > best + 1e-4) { best = s; f[nm] = g[nm]; } else break; } }
    const RA = {};
    const M = B.scaled(f), meta = { fit: f, front_iou_before: start, front_iou_after: best, names: NAMES, M, views: {} }, files = {};
    const front = place(art.front, B.shapes({ view: 'front', M, angles: RA })); meta.k = front.k;
    for (const v of views) {
      const A = art[v], list = B.shapes({ view: v, M, angles: RA }), pl = place(A, list); let bestS = { s: -1 };
      for (let dx = -26; dx <= 26; dx += 2) { const s = iou(A, list, pl.k, pl.ax + dx, pl.ay); if (s > bestS.s) bestS = { s, ax: pl.ax + dx }; }
      for (let dx = -2; dx <= 2; dx++) { const s = iou(A, list, pl.k, bestS.ax + dx, pl.ay); if (s > bestS.s) bestS = { s, ax: bestS.ax + dx }; }
      const ax = bestS.ax, ay = pl.ay, k = pl.k;
      // which part owns each pixel (painter's order, as on screen)
      const order = B.groupsOf(list).flatMap((g) => g.items);
      cv.width = A.w; cv.height = A.h; cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, A.w, A.h); cx.imageSmoothingEnabled = false;
      const lab = new Uint8Array(A.w * A.h);
      // paint with a crisp threshold
      paint(cx, order, k, ax, ay, true); const d = cx.getImageData(0, 0, A.w, A.h).data; for (let i = 0; i < A.w * A.h; i++) lab[i] = d[i * 4 + 3] > 127 ? d[i * 4] : 0;
      // bit planes of each part's own shape
      const bits = new Uint8Array(A.w * A.h * 3);
      for (let id = 1; id <= NAMES.length; id++) { cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, A.w, A.h); paint(cx, order.filter((s) => idOf(s.name) === id), k, ax, ay, false); const e = cx.getImageData(0, 0, A.w, A.h).data, ch = Math.floor((id - 1) / 8), bit = 1 << ((id - 1) % 8); for (let i = 0; i < A.w * A.h; i++) if (e[i * 4 + 3] > 127) bits[i * 3 + ch] |= bit; }
      const enc = (fn) => { const c = document.createElement('canvas'); c.width = A.w; c.height = A.h; const q = c.getContext('2d'), im = q.createImageData(A.w, A.h); fn(im.data); q.putImageData(im, 0, 0); return c.toDataURL('image/png'); };
      files[v] = {
        label: enc((o) => { for (let i = 0; i < A.w * A.h; i++) { o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = lab[i]; o[i * 4 + 3] = 255; } }),
        mask: enc((o) => { for (let i = 0; i < A.w * A.h; i++) { o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = A.m[i] * 255; o[i * 4 + 3] = 255; } }),
        shape: enc((o) => { for (let i = 0; i < A.w * A.h; i++) { o[i * 4] = bits[i * 3]; o[i * 4 + 1] = bits[i * 3 + 1]; o[i * 4 + 2] = bits[i * 3 + 2]; o[i * 4 + 3] = 255; } }),
        art: A.png,
      };
      meta.views[v] = { k: +k.toFixed(4), w: A.w, h: A.h, ax: +ax.toFixed(2), ay: +ay.toFixed(2), iou: +bestS.s.toFixed(3) };
    }
    return { meta, files };
  }, { views: VIEWS, svgs: Object.fromEntries(VIEWS.map((v) => [v, fs.readFileSync(path.join(dir, v + '.svg'), 'utf8')])) });
  for (const [v, f] of Object.entries(res.files)) for (const [k, u] of Object.entries(f)) fs.writeFileSync(path.join(out, `${k}_${v}.png`), Buffer.from(u.split(',')[1], 'base64'));
  fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify(res.meta));
  console.log('fit', JSON.stringify(res.meta.fit), 'front iou', res.meta.front_iou_before.toFixed(3), '->', res.meta.front_iou_after.toFixed(3), 'views', Object.entries(res.meta.views).map(([v, m]) => v + ':' + m.iou).join(' '));
  await b.close();
})();

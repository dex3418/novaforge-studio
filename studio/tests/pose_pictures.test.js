const assert = require('assert'), fs = require('fs'), path = require('path');
const PP = require('../src/pose_pictures.js');
const dir = path.join(__dirname, '../../library/pose_pictures/ghibli');
const man = JSON.parse(fs.readFileSync(path.join(dir, 'index.json')));
const P = PP.make(man);
let n = 0; const t = (name, fn) => { fn(); n++; };
t('every listed picture exists, has an anchor inside its frame (or just below it when the feet are off the ground)', () => {
  for (const [pose, vs] of Object.entries(man.poses)) for (const [v, e] of Object.entries(vs)) {
    assert.ok(fs.existsSync(path.join(dir, e.file)), e.file);
    assert.ok(e.ax > 0 && e.ax < e.w, pose + ' ' + v + ' ax');
    assert.ok(e.ay > e.h * 0.8 && e.ay < e.h + 40, pose + ' ' + v + ' ay');
  }
  assert.strictEqual(P.poses().length, 8);
});
t('a standing picture is as tall as the body box', () => {
  const e = man.poses.standing.front;
  assert.ok(Math.abs(e.h / man.unit - 630) < 25, String(e.h / man.unit));
});
t('right-hand views are the mirrored left ones; back views are reported missing, not invented', () => {
  assert.ok(P.lookup('waving', 'right_profile').mirror && P.lookup('waving', 'front_right_45').mirror);
  const b = P.choose('sitting', 'back');
  assert.strictEqual(b.picture, null); assert.ok(/no "back" picture/.test(b.reason));
  assert.strictEqual(P.choose('dancing', 'front').picture, null);
  assert.ok(/no pose/.test(P.choose('dancing', 'front').reason));
});
t('a flawed picture is skipped unless it is allowed', () => {
  assert.strictEqual(P.choose('worried', 'front_left_45').picture, null);
  assert.ok(P.choose('worried', 'front_left_45', { allowFlawed: true }).picture);
});
t('draw gives an image placed on the feet line, flipped for mirrored views, and null when nothing is usable', () => {
  const s = P.draw({ pose: 'standing', view: 'front' });
  assert.ok(/<image /.test(s) && !/scale\(-1 1\)/.test(s));
  assert.ok(/scale\(-1 1\)/.test(P.draw({ pose: 'standing', view: 'right_profile' })));
  assert.strictEqual(P.draw({ pose: 'standing', view: 'back' }), null);
});
t('an outfit layer sits over the body picture at the same scale, and a missing view is reported, not invented', () => {
  const O = require('../src/pose_pictures.js').make(JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '../../library/outfits/green_jacket/index.json'), 'utf8')));
  assert.strictEqual(O.poses().length, 8);
  const r = require('../src/pose_pictures.js').stack({ pose: 'waving', view: 'front_right_45', layers: [{ api: P }, { api: O }] });
  assert.strictEqual((r.svg.match(/<image /g) || []).length, 2); assert.strictEqual((r.svg.match(/scale\(-1 1\)/g) || []).length, 2); assert.strictEqual(r.missing.length, 0);
  const b = require('../src/pose_pictures.js').stack({ pose: 'waving', view: 'back', layers: [{ api: P }, { api: O }] });
  assert.strictEqual((b.svg.match(/<image /g) || []).length, 0); assert.strictEqual(b.missing.length, 2);
  const h = O.lookup('standing', 'front').entry;
  assert.ok(h.h / 0.62 > 330 && h.h / 0.62 < 450, 'outfit is a headless body: roughly 330-450 box units tall');
});
console.log('pose_pictures.test.js: ' + n + ' tests passed');

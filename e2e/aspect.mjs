// Aspect-ratio probe (F1.0-01, KI-0014). Draws a calibration circle in the
// game's own canvas coordinate system right after a real frame, takes a real
// screenshot of the composited page and measures the circle's on-screen
// bounding box. A stretched canvas (CSS box != backing store aspect) turns the
// circle into an ellipse.

/** Install the calibration overlay: a pure white disc of radius `r` CSS px at the camera centre. */
export async function installProbe(page, r = 60) {
  await page.evaluate((r) => {
    const g = window.__genesis.game;
    if (g.__probe) {
      g.__probe.r = r;
      return;
    }
    const orig = g.frame;
    g.__probe = { r };
    g.frame = function (t) {
      orig.call(this, t);
      const ctx = this.canvas.getContext('2d');
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(this.camera.width / 2, this.camera.height / 2, this.__probe.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
  }, r);
}

/**
 * Screenshot and measure the white disc. Returns the bounding box of pure
 * white pixels connected to the screen centre in CSS px, plus the
 * canvas/viewport geometry.
 */
export async function measureProbe(page) {
  await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))));
  const png = (await page.screenshot({ type: 'png' })).toString('base64');
  return page.evaluate(async (png) => {
    const img = new Image();
    img.src = `data:image/png;base64,${png}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const white = (x, y) => {
      const i = (y * c.width + x) * 4;
      return d[i] > 245 && d[i + 1] > 245 && d[i + 2] > 245;
    };
    // Screenshot pixels per CSS px.
    const s = img.width / innerWidth;
    const view = document.getElementById('view');
    const rect = view.getBoundingClientRect();
    // The calibration disc is centred in the canvas box.
    const cx = Math.round((rect.left + rect.width / 2) * s);
    const cy = Math.round((rect.top + rect.height / 2) * s);
    let x0 = cx, x1 = cx, y0 = cy, y1 = cy;
    if (!white(cx, cy)) return { found: false, cx, cy, s };
    while (x0 > 0 && white(x0 - 1, cy)) x0--;
    while (x1 < c.width - 1 && white(x1 + 1, cy)) x1++;
    while (y0 > 0 && white(cx, y0 - 1)) y0--;
    while (y1 < c.height - 1 && white(cx, y1 + 1)) y1++;
    const w = (x1 - x0 + 1) / s;
    const h = (y1 - y0 + 1) / s;
    const game = window.__genesis.game;
    return {
      found: true,
      w,
      h,
      ratio: w / h,
      css: { w: rect.width, h: rect.height },
      backing: { w: view.width, h: view.height },
      camera: { w: game.camera.width, h: game.camera.height },
      inner: { w: innerWidth, h: innerHeight },
      dpr: devicePixelRatio,
    };
  }, png);
}

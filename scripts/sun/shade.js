// Sun and shade estimate for a tree bed. Geometry in local meters (x east, y north).
(function (root) {
  const LAT0 = 40.7210, LON0 = -73.9860;
  const KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 110574;
  const rad = Math.PI / 180;
  const Z0 = 0.4;            // height of the plants we care about (m)
  const BINS = 720;          // horizon resolution: 0.5 degree
  const RMAX = 700;          // look this far for buildings (m)
  const MONTHS = [4, 5, 6, 7, 8, 9];
  const MNAMES = { 4: 'Apr', 5: 'May', 6: 'Jun', 7: 'Jul', 8: 'Aug', 9: 'Sep' };
  const STEP = 5;            // minutes

  function toXY(lon, lat) { return [(lon - LON0) * KX, (lat - LAT0) * KY]; }
  function toLL(x, y) { return [LON0 + x / KX, LAT0 + y / KY]; }

  function decodeBuildings(rows) {
    return rows.map(r => {
      const n = (r.length - 2) / 2, xs = new Float64Array(n), ys = new Float64Array(n);
      let x = 0, y = 0, minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
      for (let i = 0; i < n; i++) {
        x += r[2 + 2 * i]; y += r[3 + 2 * i];
        xs[i] = x / 10; ys[i] = y / 10;
        if (xs[i] < minx) minx = xs[i]; if (xs[i] > maxx) maxx = xs[i];
        if (ys[i] < miny) miny = ys[i]; if (ys[i] > maxy) maxy = ys[i];
      }
      return { h: r[0] / 10, est: r[1], xs, ys, minx, maxx, miny, maxy };
    });
  }
  function decodeTrees(rows) {
    return rows.map(r => ({ x: r[0] / 10, y: r[1] / 10, dbh: r[2], sp: r[3], street: r[4], id: r[5] }));
  }

  // Rough generic street tree size from trunk diameter (DBH, inches). Not species specific.
  function crownOf(dbhIn) {
    const cm = dbhIn * 2.54;
    const dia = Math.min(22, 1.5 + 0.21 * cm);
    const h = Math.min(26, 3 + 0.33 * cm);
    const base = Math.max(2.4, 0.3 * h);
    return { r: dia / 2, top: h, base };
  }

  function sunPos(ms, lat, lon) {
    const d = ms / 864e5 - 0.5 + 2440588 - 2451545;
    const M = rad * (357.5291 + 0.98560028 * d);
    const C = rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
    const L = M + C + rad * 102.9372 + Math.PI, e = rad * 23.4397;
    const dec = Math.asin(Math.sin(e) * Math.sin(L));
    const ra = Math.atan2(Math.sin(L) * Math.cos(e), Math.cos(L));
    const H = rad * (280.16 + 360.9856235 * d) - rad * -lon - ra;
    const phi = rad * lat;
    const alt = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
    let az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi)) + Math.PI;
    return { alt, az: (az + 2 * Math.PI) % (2 * Math.PI) }; // az: compass, radians from north
  }

  function inside(b, x, y) {
    if (x < b.minx || x > b.maxx || y < b.miny || y > b.maxy) return false;
    let c = false; const n = b.xs.length;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      if ((b.ys[i] > y) !== (b.ys[j] > y) && x < (b.xs[j] - b.xs[i]) * (y - b.ys[i]) / (b.ys[j] - b.ys[i]) + b.xs[i]) c = !c;
    }
    return c;
  }

  // Building horizon: for each 0.5 degree of compass direction, the highest angle of building roof edge.
  function horizon(px, py, blds) {
    const hz = new Float32Array(BINS); let skipped = 0;
    for (const b of blds) {
      const dx = Math.max(b.minx - px, 0, px - b.maxx), dy = Math.max(b.miny - py, 0, py - b.maxy);
      if (dx * dx + dy * dy > RMAX * RMAX) continue;
      if (inside(b, px, py)) { skipped++; continue; }
      const n = b.xs.length;
      const cx = (b.minx + b.maxx) / 2 - px, cy = (b.miny + b.maxy) / 2 - py;
      const a0 = Math.atan2(cx, cy);
      let lo = 0, hi = 0;
      for (let i = 0; i < n; i++) {
        let a = Math.atan2(b.xs[i] - px, b.ys[i] - py) - a0;
        a = Math.atan2(Math.sin(a), Math.cos(a));
        if (a < lo) lo = a; if (a > hi) hi = a;
      }
      // quick reject: even at nearest possible distance the roof is below what we already have
      const k0 = Math.floor((a0 + lo) / rad * 2), k1 = Math.ceil((a0 + hi) / rad * 2);
      for (let k = k0; k <= k1; k++) {
        const bin = ((k % BINS) + BINS) % BINS;
        const ang = (k + 0.5) * rad / 2, sx = Math.sin(ang), sy = Math.cos(ang);
        let tmin = Infinity;
        for (let i = 0, j = n - 1; i < n; j = i++) {
          const ax = b.xs[j] - px, ay = b.ys[j] - py, ex = b.xs[i] - b.xs[j], ey = b.ys[i] - b.ys[j];
          const den = sx * ey - sy * ex;
          if (Math.abs(den) < 1e-9) continue;
          const t = (ax * ey - ay * ex) / den, u = (ax * sy - ay * sx) / den;
          if (t > 0 && u >= 0 && u <= 1 && t < tmin) tmin = t;
        }
        if (tmin < Infinity) {
          const el = Math.atan2(b.h - Z0, Math.max(tmin, 0.3));
          if (el > hz[bin]) hz[bin] = el;
        }
      }
    }
    return { hz, skipped };
  }

  function crownsNear(px, py, trees, own) {
    const out = [];
    for (const t of trees) {
      const dbh = (own && t === own.tree && own.dbh) ? own.dbh : t.dbh;
      if (!dbh) continue;
      const c = crownOf(dbh), dx = t.x - px, dy = t.y - py;
      if (dx * dx + dy * dy > (c.r + 30) * (c.r + 30)) continue;
      out.push({ x: t.x, y: t.y, r: c.r, zc: (c.base + c.top) / 2, a: (c.top - c.base) / 2 });
    }
    return out;
  }
  function hitsCrown(px, py, ux, uy, uz, cr) {
    for (const c of cr) {
      const s = c.r / c.a;                           // squash ellipsoid to a sphere
      const ox = px - c.x, oy = py - c.y, oz = (Z0 - c.zc) * s;
      const vx = ux, vy = uy, vz = uz * s;
      const A = vx * vx + vy * vy + vz * vz, B = 2 * (ox * vx + oy * vy + oz * vz), C = ox * ox + oy * oy + oz * oz - c.r * c.r;
      const D = B * B - 4 * A * C;
      if (D < 0) continue;
      const t2 = (-B + Math.sqrt(D)) / (2 * A);
      if (t2 > 0) return true;
    }
    return false;
  }

  // Analyse one tree bed: sample four spots around the center (the trunk) and average.
  function analyze(cx, cy, blds, trees, opt) {
    opt = opt || {};
    const year = opt.year || 2027, canopy = opt.canopy !== false;
    const off = opt.trunk ? 0.9 : 0.6;
    const spots = [[0, off], [off, 0], [0, -off], [-off, 0]].map(([dx, dy]) => [cx + dx, cy + dy]);
    const ll = toLL(cx, cy);
    const H = []; let skipped = 0;
    for (const [x, y] of spots) { const r = horizon(x, y, blds); H.push(r.hz); skipped += r.skipped; }
    const CR = canopy ? spots.map(([x, y]) => crownsNear(x, y, trees, opt.own)) : spots.map(() => []);
    const months = [];
    for (const m of MONTHS) {
      const day = Date.UTC(year, m - 1, 15);
      let open = 0, filt = 0, bld = 0; const strip = [];
      for (let t = 9 * 60; t <= 25 * 60; t += STEP) {         // 5am to 9pm EDT
        const s = sunPos(day + t * 6e4, ll[1], ll[0]);
        if (s.alt <= 0) { strip.push(-1); continue; }
        const bin = Math.floor(s.az / rad * 2) % BINS;
        const ux = Math.cos(s.alt) * Math.sin(s.az), uy = Math.cos(s.alt) * Math.cos(s.az), uz = Math.sin(s.alt);
        let o = 0, f = 0, b = 0;
        for (let i = 0; i < 4; i++) {
          if (s.alt < H[i][bin]) b++;
          else if (CR[i].length && hitsCrown(spots[i][0], spots[i][1], ux, uy, uz, CR[i])) f++;
          else o++;
        }
        open += o / 4 * STEP; filt += f / 4 * STEP; bld += b / 4 * STEP;
        strip.push(o >= 2 ? 2 : (o + f >= 2 ? 1 : 0));
      }
      months.push({ m, name: MNAMES[m], open: open / 60, filt: filt / 60, bld: bld / 60, strip });
    }
    const avg = k => months.reduce((s, x) => s + x[k], 0) / months.length;
    const res = { open: avg('open'), filt: avg('filt'), bld: avg('bld'), months, skipped, hz: H[0], spots, crowns: CR[0], ll };
    res.bsun = res.open + res.filt;   // sun if there were no trees
    res.rating = rate(res);
    return res;
  }

  function rate(r) {
    if (r.bsun < 3) return { cls: 'shade', label: 'Full shade', why: 'Buildings block the sun for most of the day.' };
    if (r.open >= 6) return { cls: 'sun', label: 'Full sun', why: '6 or more hours of open sun a day.' };
    if (r.open >= 3) return { cls: 'part', label: 'Part shade', why: '3 to 6 hours of open sun a day.' };
    return { cls: 'part', label: 'Part shade', why: 'Buildings leave sun, but tree canopy filters most of it, so expect dappled light. Lean on the shade-tolerant plants in the part shade list.' };
  }

  // Sun path for a month, for the sky diagram.
  function sunPath(m, ll, year) {
    const day = Date.UTC(year || 2027, m - 1, 15), pts = [];
    for (let t = 9 * 60; t <= 25 * 60; t += 10) {
      const s = sunPos(day + t * 6e4, ll[1], ll[0]);
      if (s.alt > 0) pts.push({ alt: s.alt, az: s.az, t });
    }
    return pts;
  }

  const api = { toXY, toLL, decodeBuildings, decodeTrees, crownOf, sunPos, horizon, analyze, sunPath, rad, BINS, Z0, MONTHS };
  if (typeof module !== 'undefined') module.exports = api; else root.Shade = api;
})(this);

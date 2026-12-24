(function (root, factory) {
  'use strict';
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.GoTuckTemplate = factory();
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';

  // Independently built common tuck-carton PREVIEW, not Pacdora model 100010.
  // Nominal dimensions and these technical guards do not validate product fit,
  // board thickness, scoring, glue application or production die manufacture.
  const ID = 'go-tuck-v1';
  const VERSION = '1.0.0-proposal';
  const DEFAULTS = Object.freeze({ glueMm:15, tuckMm:15, bleedMm:3 });
  const LIMITS = Object.freeze({ dimensionMinMm:5, dimensionMaxMm:900, allowanceMinMm:1, allowanceMaxMm:60, bleedMinMm:0, bleedMaxMm:20 });
  const FIELDS = Object.freeze(['widthMm','depthMm','heightMm','glueMm','tuckMm','bleedMm']);
  const owns = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

  function numberInRange(value, key, min, max) {
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new TypeError(key + ' ต้องเป็นตัวเลขมิลลิเมตรที่ finite');
    if (value < min || value > max) throw new RangeError(key + ' อยู่นอกช่วงตัวอย่าง ' + min + '–' + max + ' มม.');
    return value;
  }

  function freezeSegments(segments) {
    return Object.freeze(segments.map((segment) => Object.freeze({ ...segment })));
  }

  // Bounds of the actual cut geometry, including quadratic extrema. Text,
  // stroke width, measurement arrows and fold paths are deliberately excluded.
  function boundsOfSegments(segments) {
    if (!Array.isArray(segments) || segments.length === 0) throw new TypeError('ต้องมีเส้นแม่แบบ');
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    let current = null, start = null;
    const include = (x, y) => {
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new TypeError('พิกัดแม่แบบต้องเป็นตัวเลข finite');
      minX = Math.min(minX, x); minY = Math.min(minY, y);
      maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
    };
    const quadratic = (a, b, c, t) => (1 - t) * (1 - t) * a + 2 * (1 - t) * t * b + t * t * c;
    for (const segment of segments) {
      if (!segment || typeof segment !== 'object') throw new TypeError('รูปแบบเส้นแม่แบบไม่ถูกต้อง');
      if (segment.type === 'M' || segment.type === 'L') {
        if (segment.type === 'L' && !current) throw new RangeError('เส้นต้องเริ่มด้วย M');
        include(segment.x, segment.y);
        current = { x:segment.x, y:segment.y };
        if (segment.type === 'M') start = { ...current };
      } else if (segment.type === 'Q') {
        if (!current) throw new RangeError('เส้นต้องเริ่มด้วย M');
        for (const key of ['cx','cy','x','y']) if (typeof segment[key] !== 'number' || !Number.isFinite(segment[key])) throw new TypeError('พิกัดโค้งต้องเป็นตัวเลข finite');
        include(segment.x, segment.y);
        for (const axis of ['x','y']) {
          const a = current[axis], b = segment[axis === 'x' ? 'cx' : 'cy'], c = segment[axis];
          const denominator = a - 2 * b + c;
          if (denominator !== 0) {
            const t = (a - b) / denominator;
            if (t > 0 && t < 1) include(quadratic(current.x, segment.cx, segment.x, t), quadratic(current.y, segment.cy, segment.y, t));
          }
        }
        current = { x:segment.x, y:segment.y };
      } else if (segment.type === 'Z') {
        if (!current || !start) throw new RangeError('ปิดเส้นที่ยังไม่เริ่มไม่ได้');
        include(start.x, start.y);
        current = { ...start };
      } else throw new RangeError('รองรับเส้น M/L/Q/Z เท่านั้น');
    }
    return Object.freeze({ minX:minX === 0 ? 0 : minX, minY:minY === 0 ? 0 : minY, maxX:maxX === 0 ? 0 : maxX, maxY:maxY === 0 ? 0 : maxY, width:maxX - minX, height:maxY - minY, widthMm:maxX - minX, heightMm:maxY - minY });
  }

  function pathData(segments) {
    return segments.map((segment) => {
      if (segment.type === 'Z') return 'Z';
      if (segment.type === 'Q') return 'Q ' + segment.cx + ' ' + segment.cy + ' ' + segment.x + ' ' + segment.y;
      return segment.type + ' ' + segment.x + ' ' + segment.y;
    }).join(' ');
  }

  function path(id, segments, extra) {
    const copy = freezeSegments(segments);
    return Object.freeze({ id, d:pathData(copy), segments:copy, bounds:boundsOfSegments(copy), ...extra });
  }

  function build(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('ต้องระบุขนาดแม่แบบเป็นข้อมูล');
    if (Object.keys(input).some((key) => !FIELDS.includes(key))) throw new RangeError('มีตัวเลือกที่ไม่อยู่ในแม่แบบนี้');
    const values = {};
    for (const key of ['widthMm','depthMm','heightMm']) {
      if (!owns(input, key)) throw new RangeError('ต้องระบุ ' + key);
      values[key] = numberInRange(input[key], key, LIMITS.dimensionMinMm, LIMITS.dimensionMaxMm);
    }
    for (const key of ['glueMm','tuckMm']) {
      values[key] = numberInRange(owns(input, key) ? input[key] : DEFAULTS[key], key, LIMITS.allowanceMinMm, LIMITS.allowanceMaxMm);
    }
    values.bleedMm = numberInRange(owns(input, 'bleedMm') ? input.bleedMm : DEFAULTS.bleedMm, 'bleedMm', LIMITS.bleedMinMm, LIMITS.bleedMaxMm);

    const w = values.widthMm, d = values.depthMm, h = values.heightMm;
    const glue = values.glueMm, tuck = values.tuckMm, bleed = values.bleedMm;
    const x1 = glue, x2 = x1 + w, x3 = x2 + d, x4 = x3 + w, x5 = x4 + d;
    const y1 = d + tuck, y2 = y1 + h, totalH = y2 + d + tuck;
    const mainRadius = Math.min(6, w / 6, tuck / 2);
    const dustDepth = Math.min(d, w / 2);
    const taper = Math.min(4, d / 6);
    const dustRadius = Math.min(5, dustDepth / 4, d / 8);
    const glueBevel = Math.min(6, h / 4);
    const segments = [];
    const move = (x, y) => segments.push({ type:'M', x, y });
    const line = (x, y) => segments.push({ type:'L', x, y });
    const curve = (cx, cy, x, y) => segments.push({ type:'Q', cx, cy, x, y });
    const dustTop = (left, right) => {
      line(left + taper, y1 - dustDepth + dustRadius);
      curve(left + taper, y1 - dustDepth, left + taper + dustRadius, y1 - dustDepth);
      line(right - taper - dustRadius, y1 - dustDepth);
      curve(right - taper, y1 - dustDepth, right - taper, y1 - dustDepth + dustRadius);
      line(right, y1);
    };
    const dustBottomReverse = (left, right) => {
      line(right - taper, y2 + dustDepth - dustRadius);
      curve(right - taper, y2 + dustDepth, right - taper - dustRadius, y2 + dustDepth);
      line(left + taper + dustRadius, y2 + dustDepth);
      curve(left + taper, y2 + dustDepth, left + taper, y2 + dustDepth - dustRadius);
      line(left, y2);
    };

    // One connected outline: glue at left; top main closure on W panel 1;
    // bottom main closure on W panel 3; tapered dust flaps on panels 2 and 4.
    move(0, y1 + glueBevel);
    line(x1, y1);
    line(x1, mainRadius);
    curve(x1, 0, x1 + mainRadius, 0);
    line(x2 - mainRadius, 0);
    curve(x2, 0, x2, mainRadius);
    line(x2, y1);
    dustTop(x2, x3);
    line(x4, y1);
    dustTop(x4, x5);
    line(x5, y2);
    dustBottomReverse(x4, x5);
    line(x4, totalH - mainRadius);
    curve(x4, totalH, x4 - mainRadius, totalH);
    line(x3 + mainRadius, totalH);
    curve(x3, totalH, x3, totalH - mainRadius);
    line(x3, y2);
    dustBottomReverse(x2, x3);
    line(x1, y2);
    line(0, y2 - glueBevel);
    segments.push({ type:'Z' });
    const outline = path('cut-outline', segments, { kind:'cut' });
    const trimBounds = outline.bounds;
    if (trimBounds.minX !== 0 || trimBounds.minY !== 0 || trimBounds.maxX !== x5 || trimBounds.maxY !== totalH) {
      throw new RangeError('ขอบเขตเส้นตัดไม่ตรงกับแม่แบบ');
    }

    const folds = [];
    const fold = (id, xa, ya, xb, yb) => folds.push(path(id, [{ type:'M', x:xa, y:ya }, { type:'L', x:xb, y:yb }], { kind:'fold' }));
    [x1, x2, x3, x4].forEach((x, index) => fold('body-fold-' + (index + 1), x, y1, x, y2));
    fold('top-main-base', x1, y1, x2, y1);
    fold('top-dust-2', x2, y1, x3, y1);
    fold('top-dust-4', x4, y1, x5, y1);
    fold('top-tuck', x1, tuck, x2, tuck);
    fold('bottom-main-base', x3, y2, x4, y2);
    fold('bottom-dust-2', x2, y2, x3, y2);
    fold('bottom-dust-4', x4, y2, x5, y2);
    fold('bottom-tuck', x3, totalH - tuck, x4, totalH - tuck);
    for (const item of folds) {
      if (item.bounds.minX < trimBounds.minX || item.bounds.maxX > trimBounds.maxX || item.bounds.minY < trimBounds.minY || item.bounds.maxY > trimBounds.maxY) {
        throw new RangeError('เส้นพับอยู่นอกขอบเขตแม่แบบ');
      }
    }

    // Conservative PRINT-BOUNDING FRAME only. This is deliberately not a true
    // offset of the cut contour and must not be exported as a production bleed.
    const frame = path('print-bounding-frame', [
      { type:'M', x:-bleed, y:-bleed }, { type:'L', x:x5 + bleed, y:-bleed },
      { type:'L', x:x5 + bleed, y:totalH + bleed }, { type:'L', x:-bleed, y:totalH + bleed }, { type:'Z' }
    ], { kind:'bounding-frame' });
    const panels = Object.freeze([
      { id:'panel-1', x:x1, y:y1, width:w, height:h, axis:'width', topMain:true, bottomMain:false },
      { id:'panel-2', x:x2, y:y1, width:d, height:h, axis:'depth', topMain:false, bottomMain:false },
      { id:'panel-3', x:x3, y:y1, width:w, height:h, axis:'width', topMain:false, bottomMain:true },
      { id:'panel-4', x:x4, y:y1, width:d, height:h, axis:'depth', topMain:false, bottomMain:false }
    ].map((panel) => Object.freeze({ ...panel, widthMm:panel.width, heightMm:panel.height, kind:'body' })));
    return Object.freeze({
      id:ID, version:VERSION,
      cuts:Object.freeze([outline]), folds:Object.freeze(folds), bleed:Object.freeze([frame]),
      trimBounds, printBounds:frame.bounds, panels,
      dimensions:Object.freeze({ ...values, bodyTopMm:y1, bodyBottomMm:y2, dustDepthMm:dustDepth }),
      panelEdgesMm:Object.freeze([x1, x2, x3, x4, x5]),
      bleedMode:'bounding-frame', measurement:'nominal',
      proposed:true, isProposal:true, productionValidated:false, canExportProduction:false,
      notice:'แม่แบบตัวอย่างฝาเสียบที่พัฒนาขึ้นเอง ต้องตรวจวัสดุ ขนาดใช้งาน และตัวอย่างประกอบก่อนผลิต กรอบเผื่อพิมพ์ไม่ใช่ bleed contour พร้อมผลิต'
    });
  }

  return Object.freeze({ ID, VERSION, DEFAULTS, LIMITS, build, boundsOfSegments });
});

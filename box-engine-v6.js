(function (root, factory) {
  'use strict';
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(require('./pricing.js'));
  else root.GoBoxEngine = factory(root.GoInboxsPricing);
})(typeof window === 'undefined' ? globalThis : window, function createEngine(pricing, template) {
  'use strict';

  if (!pricing || typeof pricing.calculateQuote !== 'function') {
    throw new Error('ต้องโหลด pricing.js ก่อน box-engine-v6.js');
  }

  // PREVIEW ONLY. Geometry follows the audited legacy tuck-end bounding formula;
  // ISO sheet bounds are provisional comparison groups, not usable press areas.
  // See planning/LEGACY_CALCULATOR_REUSE.md and STRUCTURAL_TEMPLATE_AUDIT.md.
  // No record here is a validated production SKU or an approved selling price.
  const DEFAULTS = Object.freeze({ template:'tuck', width:6.6, depth:6.2, height:4, quantity:500, finish:'gloss', artwork:'ready' });
  const FIELDS = Object.freeze(['template','width','depth','height','quantity','finish','artwork']);
  const DIMENSION_FIELDS = Object.freeze(['width','depth','height']);
  const DIMENSION_LIMITS = Object.freeze({
    minCm:0.5, maxCm:90, maxFlatMm:2000,
    kind:'legacy-preview-guard', productionValidated:false,
    notice:'ช่วงตรวจตัวเลขจากเครื่องคำนวณเดิม ไม่ใช่ช่วงขนาดที่รับรองการผลิต'
  });
  const GROUPS = Object.freeze([
    { id:'a6', name:'A6', widthMm:105, heightMm:148 },
    { id:'a5', name:'A5', widthMm:148, heightMm:210 },
    { id:'a4', name:'A4', widthMm:210, heightMm:297 },
    { id:'a3', name:'A3', widthMm:297, heightMm:420 }
  ].map((group) => Object.freeze({ ...group, proposed:true, productionValidated:false })));
  const TEMPLATE_LIST = Object.freeze([
    { id:'tuck', modelKey:'tuck-end-box', name:'ฝาเสียบ', components:1, previewSupported:true },
    { id:'lock', modelKey:'lock-box', name:'ฝาเสียบล็อก', components:1, previewSupported:false },
    { id:'top-open', modelKey:'top-open-box', name:'ฝาเปิดบน', components:1, previewSupported:false },
    { id:'book', modelKey:'book-style-box', name:'ทรงสมุด', components:1, previewSupported:false },
    { id:'hexagon', modelKey:'hexagon-box', name:'หกเหลี่ยม', components:1, previewSupported:false },
    { id:'window', modelKey:'window-box', name:'โชว์หน้าต่าง', components:1, previewSupported:false },
    { id:'sleeve', modelKey:'sleeve-box', name:'สไลด์', components:2, previewSupported:false },
    { id:'lid-base', modelKey:'lid-base-box', name:'ฝาครอบ', components:2, previewSupported:false },
    { id:'mailer', modelKey:'mailer-box', name:'หูช้าง', components:1, previewSupported:false }
  ].map((template) => Object.freeze({ ...template, proposed:true, productionValidated:false })));
  const TEMPLATES = Object.freeze(Object.fromEntries(TEMPLATE_LIST.map((template) => [template.id, template])));
  const ALIASES = Object.freeze(Object.fromEntries(TEMPLATE_LIST.map((template) => [template.modelKey, template.id])));
  const owns = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

  function positiveDecimal(value) {
    if (typeof value === 'string') {
      const text = value.trim();
      // No coercion of blanks, hex, units, commas, booleans or arrays to a size.
      if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;
      value = Number(text);
    }
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
  }

  function templateFor(id) {
    if (typeof id !== 'string') return null;
    if (owns(TEMPLATES, id)) return TEMPLATES[id];
    return owns(ALIASES, id) ? TEMPLATES[ALIASES[id]] : null;
  }

  // Checks BOTH axes, allows a right-angle turn, and chooses the smallest group.
  // Caller supplies the full bounds including bleed. No area-only/tolerance fit.
  function classifySize(widthMm, heightMm) {
    if (typeof widthMm !== 'number' || typeof heightMm !== 'number' ||
        !Number.isFinite(widthMm) || !Number.isFinite(heightMm) || widthMm <= 0 || heightMm <= 0) return null;
    for (const group of GROUPS) {
      const direct = widthMm <= group.widthMm && heightMm <= group.heightMm;
      const turned = widthMm <= group.heightMm && heightMm <= group.widthMm;
      if (direct || turned) {
        return Object.freeze({
          group:group.id, family:group.id, groupName:group.name,
          widthMm:group.widthMm, heightMm:group.heightMm, rotated:!direct,
          proposed:true, productionValidated:false
        });
      }
    }
    return null;
  }

  function evaluateGeometry(dimensions) {
    if (!isObject(dimensions) || Object.keys(dimensions).some((key) => !DIMENSION_FIELDS.includes(key))) return null;
    const values = {};
    for (const key of DIMENSION_FIELDS) {
      if (!owns(dimensions, key)) return null;
      values[key] = positiveDecimal(dimensions[key]);
      if (values[key] === null || values[key] < DIMENSION_LIMITS.minCm || values[key] > DIMENSION_LIMITS.maxCm) return null;
    }
    const widthMm = values.width * 10;
    const depthMm = values.depth * 10;
    const heightMm = values.height * 10;
    const glueFlapMm = 15;
    const flapAllowanceMm = 30;
    const bleedMm = 3;
    // A supplied template computes its bounds from the SAME cut segments used
    // by the renderer. Legacy callers without a template retain their formula.
    const model = template ? template.build({widthMm,depthMm,heightMm,glueMm:glueFlapMm,tuckMm:flapAllowanceMm/2,bleedMm}) : null;
    const trimWidthMm = model ? model.trimBounds.widthMm : glueFlapMm + 2 * widthMm + 2 * depthMm;
    const trimHeightMm = model ? model.trimBounds.heightMm : flapAllowanceMm + 2 * depthMm + heightMm;
    const printWidthMm = model ? model.printBounds.widthMm : trimWidthMm + 2 * bleedMm;
    const printHeightMm = model ? model.printBounds.heightMm : trimHeightMm + 2 * bleedMm;
    const fit = classifySize(printWidthMm, printHeightMm);
    return Object.freeze({
      widthMm, depthMm, heightMm, trimWidthMm, trimHeightMm, printWidthMm, printHeightMm,
      glueFlapMm, flapAllowanceMm, bleedMm,
      family:fit ? fit.group : null, group:fit ? fit.group : null,
      groupName:fit ? fit.groupName : null,
      groupWidthMm:fit ? fit.widthMm : null, groupHeightMm:fit ? fit.heightMm : null,
      rotated:fit ? fit.rotated : null,
      ...(model ? {model,templateId:model.id,templateVersion:model.version} : {}),
      proposed:true, productionValidated:false, requiresReview:true
    });
  }

  function result(status, reason, message, extra) {
    return Object.freeze(Object.assign({
      status, reason, message,
      template:null, templateName:'', templateInfo:null, dimensions:null,
      quantity:null, finish:null, artwork:null,
      trim:null, bleed:null, group:null, groupName:null, geometry:null, quote:null,
      errors:Object.freeze({}),
      proposed:true, isProposal:true, productionValidated:false, requiresReview:true,
      priceApproved:false, canOrder:false
    }, extra));
  }

  function calculate(input) {
    if (!isObject(input)) return result('invalid', 'invalid-input', 'กรอกทรง ขนาด และจำนวนให้ครบก่อนคำนวณ');
    if (Object.keys(input).some((key) => !FIELDS.includes(key))) {
      return result('invalid', 'unexpected-fields', 'สเปกมีข้อมูลที่ไม่อยู่ในตัวเลือกที่รองรับ');
    }

    const errors = {};
    const dimensions = {};
    for (const key of DIMENSION_FIELDS) {
      dimensions[key] = owns(input, key) ? positiveDecimal(input[key]) : null;
      if (dimensions[key] === null) errors[key] = 'กรอกตัวเลขมากกว่า 0 เป็นเซนติเมตร';
    }
    if (!owns(input, 'template') || typeof input.template !== 'string' || !input.template.trim()) errors.template = 'เลือกรูปแบบกล่อง';
    const quantity = owns(input, 'quantity') ? positiveDecimal(input.quantity) : null;
    if (quantity === null || !Number.isSafeInteger(quantity)) errors.quantity = 'กรอกจำนวนเต็มมากกว่า 0';
    for (const key of ['finish','artwork']) {
      if (!owns(input, key) || typeof input[key] !== 'string' || !input[key].trim()) errors[key] = 'เลือกตัวเลือกให้ครบ';
    }
    if (Object.keys(errors).length) {
      return result('invalid', 'invalid-fields', 'ตรวจขนาดและตัวเลือกให้ครบก่อนคำนวณ', { errors:Object.freeze(errors) });
    }

    const template = templateFor(input.template);
    const normalized = {
      template:template ? template.id : input.template,
      templateName:template ? template.name : input.template,
      templateInfo:template, dimensions:Object.freeze(dimensions), quantity,
      finish:input.finish, artwork:input.artwork
    };
    if (!template || !template.previewSupported) {
      return result('needs-quote', 'unsupported-template', 'ทรงนี้ต้องให้แอดมินตรวจแม่แบบและประเมินราคาแยก', normalized);
    }
    if (DIMENSION_FIELDS.some((key) => dimensions[key] < DIMENSION_LIMITS.minCm || dimensions[key] > DIMENSION_LIMITS.maxCm)) {
      return result('needs-quote', 'outside-preview-range', 'ขนาดนี้อยู่นอกช่วงตัวอย่าง ให้แอดมินตรวจแม่แบบก่อนประเมินราคา', normalized);
    }

    const geometry = evaluateGeometry(dimensions);
    if (!geometry) return result('invalid', 'invalid-geometry', 'ยังคำนวณขนาดกางไม่ได้ กรุณาตรวจตัวเลข', normalized);
    const details = {
      ...normalized, geometry,
      trim:Object.freeze({ widthMm:geometry.trimWidthMm, heightMm:geometry.trimHeightMm }),
      bleed:Object.freeze({ widthMm:geometry.printWidthMm, heightMm:geometry.printHeightMm, perEdgeMm:geometry.bleedMm }),
      group:geometry.family, groupName:geometry.groupName
    };
    if (Math.max(geometry.trimWidthMm, geometry.trimHeightMm) > DIMENSION_LIMITS.maxFlatMm) {
      return result('needs-quote', 'outside-preview-range', 'แบบกางอยู่นอกช่วงตัวอย่าง ต้องตรวจแม่แบบและประเมินแยก', details);
    }
    if (!geometry.family) {
      return result('needs-quote', 'oversize', 'ขนาดกางรวมเผื่อพิมพ์เกิน A3 ให้แอดมินประเมินแยก', details);
    }
    if (!pricing.QUANTITIES.includes(quantity)) {
      return result('needs-quote', 'unsupported-quantity', 'จำนวนนี้ยังไม่มีราคาเสนอ ให้แอดมินประเมินแยก', details);
    }
    if (!['gloss','matte'].includes(input.finish) || !['ready','design'].includes(input.artwork)) {
      return result('needs-quote', 'unsupported-options', 'สเปกพิเศษนี้ต้องประเมินราคาแยก', details);
    }
    if (!owns(pricing.FAMILIES, geometry.family)) {
      return result('needs-quote', 'missing-price', `ระบบจัดกลุ่มได้ ${geometry.groupName} แต่ยังไม่มีราคาเสนอสำหรับกลุ่มนี้`, details);
    }

    // The canonical price already includes proposed VAT and standard shipping.
    // Never add either again, nor substitute an A5/A4 quote for A6/A3/oversize.
    let baseQuote;
    try {
      baseQuote = pricing.calculateQuote({ family:geometry.family, quantity, finish:input.finish, artwork:input.artwork });
    } catch (error) {
      if (error.code === 'UNREVIEWED_ADDON') return result('needs-quote', 'unreviewed-addon', 'กลุ่ม ' + geometry.groupName + ' แสดงเรตเสนอได้เฉพาะเคลือบเงาและไฟล์พร้อม ค่าเพิ่มของสเปกนี้ต้องประเมินก่อนสรุปยอด', details);
      throw error;
    }
    const quote = Object.freeze({
      ...baseQuote,
      spec:Object.freeze({ ...baseQuote.spec }),
      configuration:Object.freeze({
        template:template.id, dimensions:Object.freeze({ ...dimensions }), quantity,
        finish:input.finish, artwork:input.artwork
      }),
      proposed:true, productionValidated:false, requiresReview:true, priceApproved:false
    });
    return result('proposed', 'proposal-ready', 'ราคาเสนอ · รอตรวจยืนยันขนาด แม่แบบ และราคาก่อนผลิต', { ...details, quote });
  }

  return Object.freeze({
    DEFAULTS, DIMENSION_LIMITS, GROUPS, TEMPLATES, TEMPLATE_LIST,
    QUANTITIES:pricing.QUANTITIES, classifySize, evaluateGeometry, calculate,
    create:createEngine
  });
});

(function (root, factory) {
  'use strict';
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(require('./pricing.js'));
  else root.GoInboxsPricingV7 = factory(root.GoInboxsPricing);
})(typeof window === 'undefined' ? globalThis : window, function (base) {
  'use strict';
  if (!base) throw new Error('ต้องโหลด pricing.js ก่อน pricing-proposal-v7.js');
  const VERSION = 'market-draft-2026-12-23';
  // New market-positioning PROPOSALS, not production costs or approved rates.
  // The existing A5/A4 references and all their calculations remain canonical.
  const FAMILIES = Object.freeze({
    a6:Object.freeze({ name:'กล่องจิ๋ว', area:'A6', flatSize:'10.5 × 14.8 ซม.', prices:Object.freeze({100:1290,300:2090,500:2590,1000:3490,2000:6490}), rateStatus:'new-proposal' }),
    a5:base.FAMILIES.a5,
    a4:base.FAMILIES.a4,
    a3:Object.freeze({ name:'กล่องขนาดใหญ่', area:'A3', flatSize:'29.7 × 42 ซม.', prices:Object.freeze({100:3490,300:5490,500:6490,1000:8990,2000:16990}), rateStatus:'new-proposal' })
  });
  const FIELDS = ['family','quantity','finish','artwork'];
  function calculateQuote(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('ต้องระบุสเปกแพ็กเกจ');
    if (Object.keys(input).some((key) => !FIELDS.includes(key)) || FIELDS.some((key) => !Object.hasOwn(input,key))) throw new RangeError('ระบุสเปกแพ็กเกจให้ครบตามตัวเลือก');
    if (!Object.hasOwn(FAMILIES,input.family)) throw new RangeError('กลุ่มขนาดนี้ยังไม่มีราคาเสนอ');
    if (Object.hasOwn(base.FAMILIES,input.family)) {
      return Object.freeze({ ...base.calculateQuote(input), ratesVersion:VERSION, rateStatus:'existing-proposal', priceApproved:false, productionValidated:false });
    }
    if (!Number.isInteger(input.quantity) || !base.QUANTITIES.includes(input.quantity)) throw new RangeError('จำนวนนี้ยังไม่มีราคาเสนอ');
    if (!['gloss','matte'].includes(input.finish) || !['ready','design'].includes(input.artwork)) throw new RangeError('ตัวเลือกนี้ต้องประเมินแยก');
    if (input.finish !== 'gloss' || input.artwork !== 'ready') {
      const error = new RangeError('ค่าเพิ่มของกลุ่ม A6/A3 ต้องประเมินแยก ยังไม่รวมเป็นยอดเสนอ');
      error.code = 'UNREVIEWED_ADDON';
      throw error;
    }
    const family = FAMILIES[input.family];
    const totalCents = family.prices[input.quantity] * 100;
    const subtotalNetCents = Math.round(totalCents * 100 / 107);
    return Object.freeze({
      isProposal:true, proposed:true, priceApproved:false, productionValidated:false,
      spec:Object.freeze({ ...input }), familyName:family.name, areaName:family.area,
      flatSize:family.flatSize, packGrossCents:totalCents, matteGrossCents:0, designGrossCents:0,
      // Delivery is included as a proposed service; no invented allocation/cost.
      includedShippingGrossCents:null, shippingNetCents:null, productionNetCents:null,
      subtotalNetCents, vatCents:totalCents - subtotalNetCents, totalCents,
      averageGrossCents:totalCents / input.quantity, ratesVersion:VERSION,
      rateStatus:'new-proposal', includedShipping:true, shippingStatus:'proposed-standard-one-address'
    });
  }
  return Object.freeze({ VERSION, QUANTITIES:base.QUANTITIES, FAMILIES, DEFAULTS:base.DEFAULTS, calculateQuote });
});

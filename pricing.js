(function (root) {
  'use strict';

  // Proposed Go inboxs Design prices for review, not approved selling prices
  // or manufacturing costs. Pack prices already include illustrative VAT 7%
  // and the proposed standard delivery to one address. Do not add them again.
  const QUANTITIES = Object.freeze([100, 300, 500, 1000, 2000]);
  const FAMILIES = Object.freeze({
    a5: Object.freeze({
      name: 'กล่องเล็ก',
      area: 'A5',
      flatSize: '14.8 × 21 ซม.',
      prices: Object.freeze({ 100: 1490, 300: 2390, 500: 2990, 1000: 3990, 2000: 7490 })
    }),
    a4: Object.freeze({
      name: 'กล่องมาตรฐาน',
      area: 'A4',
      flatSize: '21 × 29.7 ซม.',
      prices: Object.freeze({ 100: 1790, 300: 2890, 500: 3590, 1000: 4790, 2000: 8990 })
    })
  });
  const DEFAULTS = Object.freeze({ family: 'a5', quantity: 100, finish: 'gloss', artwork: 'ready' });
  const SHIPPING_GROSS = Object.freeze({ 100: 99, 300: 129, 500: 149, 1000: 199, 2000: 299 });
  const FIELDS = Object.freeze(['family', 'quantity', 'finish', 'artwork']);

  function calculateQuote(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new TypeError('ต้องระบุสเปกแพ็กเกจเป็นข้อมูลสินค้า');
    }
    if (Object.keys(input).some((key) => !FIELDS.includes(key))) {
      throw new RangeError('มีตัวเลือกที่ไม่อยู่ในแพ็กเกจราคา');
    }
    if (!FIELDS.every((key) => Object.hasOwn(input, key))) {
      throw new RangeError('ต้องระบุขนาด จำนวน ผิว และไฟล์งานให้ครบ');
    }
    if (typeof input.family !== 'string' || !Object.hasOwn(FAMILIES, input.family)) {
      throw new RangeError('เลือกกลุ่มขนาด A5 หรือ A4 ที่รองรับ');
    }
    if (!Number.isInteger(input.quantity) || !QUANTITIES.includes(input.quantity)) {
      throw new RangeError('จำนวนนี้ยังไม่มีแพ็กเกจราคาเสนอ');
    }
    if (!['gloss', 'matte'].includes(input.finish)) {
      throw new RangeError('เลือกเคลือบเงาหรือเคลือบด้าน');
    }
    if (!['ready', 'design'].includes(input.artwork)) {
      throw new RangeError('เลือกไฟล์พร้อมพิมพ์หรือบริการออกแบบเพิ่มเติม');
    }

    const family = FAMILIES[input.family];
    const packGrossCents = family.prices[input.quantity] * 100;
    const matteGrossCents = input.finish === 'matte' ? 30000 : 0;
    const designGrossCents = input.artwork === 'design' ? 99000 : 0;
    const includedShippingGrossCents = SHIPPING_GROSS[input.quantity] * 100;
    const totalCents = packGrossCents + matteGrossCents + designGrossCents;
    const subtotalNetCents = Math.round(totalCents * 100 / 107);
    const shippingNetCents = Math.round(includedShippingGrossCents * 100 / 107);
    const designNetCents = Math.round(designGrossCents * 100 / 107);

    return {
      isProposal: true,
      spec: { family: input.family, quantity: input.quantity, finish: input.finish, artwork: input.artwork },
      familyName: family.name,
      areaName: family.area,
      flatSize: family.flatSize,
      packGrossCents,
      matteGrossCents,
      designGrossCents,
      includedShippingGrossCents,
      shippingNetCents,
      productionNetCents: subtotalNetCents - shippingNetCents - designNetCents,
      subtotalNetCents,
      vatCents: totalCents - subtotalNetCents,
      totalCents,
      averageGrossCents: totalCents / input.quantity
    };
  }

  const api = Object.freeze({ QUANTITIES, FAMILIES, DEFAULTS, calculateQuote });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') root.GoInboxsPricing = api;
})(typeof window === 'undefined' ? globalThis : window);

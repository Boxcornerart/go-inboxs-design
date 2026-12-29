(function () {
  'use strict';
  const engine = window.GoBoxEngine;
  if (!engine) return;
  const $ = (selector, node) => (node || document).querySelector(selector);
  const $$ = (selector, node) => Array.from((node || document).querySelectorAll(selector));
  const state = Object.assign({}, engine.DEFAULTS);
  let result = engine.calculate(state);
  let currentSlide = 0;
  let activeView = 'flat';
  let toastTimer;
  let cartonViewer = null;
  let cartonViewerModule = null;
  let cartonViewerLoading = null;
  let cartonViewerFailed = false;
  const boxPreviewHome = $('#box-preview').parentElement;
  const boxPreviewNext = $('#box-preview').nextElementSibling;
  const money = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 12, useGrouping: false });
  const average = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const mmPair = (value) => decimal.format(value.widthMm) + ' × ' + decimal.format(value.heightMm) + ' mm';
  // Customer input/output is mm. Keep the audited engine's cm input contract;
  // shift the decimal as text so conversion never rounds before classification.
  function engineDimensionFromMm(value) {
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) return value;
    const [wholePart, fraction = ''] = value.split('.');
    const whole = wholePart || '0';
    return (whole.length > 1 ? whole.slice(0, -1) : '0') + '.' + whole.slice(-1) + fraction;
  }
  const finishName = () => state.finish === 'matte' ? 'เคลือบด้าน' : 'เคลือบเงา';
  const artworkName = () => state.artwork === 'design' ? 'ให้ช่วยออกแบบ' : 'ไฟล์พร้อม';
  const templateDisplayName = () => $('#box-template').selectedOptions[0]?.textContent || result.templateName || state.template;
  const templateUsage = Object.freeze({
    tuck:'นิยมใช้กับอาหารเสริม ครีม ลิปสติก และเซรั่ม',
    lock:'เหมาะกับเครื่องสำอางและสินค้าที่ต้องการฝาล็อก',
    'top-open':'เหมาะกับสบู่และชุดสินค้า ที่หยิบใช้งานจากด้านบน',
    sleeve:'ตัวอย่างสินค้า: สบู่ เครื่องประดับ และของขวัญ',
    'lid-base':'เหมาะกับของขวัญ ชุดเครื่องสำอาง และสินค้าจัดเซ็ต'
  });
  const isPriced = () => result.status === 'proposed' && !!result.quote;
  const isComplete = () => result.status !== 'invalid';
  const slides = [
    { title:'ออกแบบและผลิตกล่อง<br>ให้พอดีกับแบรนด์คุณ<span class="orange-dot">.</span>', description:'เลือกแบบ ดูขนาด และเช็กราคาได้ทันที', image:'assets/v6/hero-drawer.webp', alt:'ภาพแนวคิดกล่องลิ้นชัก ปลอกขาวและลิ้นชักสีส้ม' },
    { title:'กล่องล็อตเล็ก<br>เลือกให้พอดีกับคุณ<span class="orange-dot">.</span>', description:'ใส่ขนาด เลือกจำนวน แล้วดูยอดรวมก่อนตัดสินใจ', image:'assets/v6/soap.webp', alt:'ภาพแนวคิดกล่องสบู่ทรงเตี้ย เปิดฝาและลายพฤกษาสีส้ม' },
    { title:'เห็นแบบ เห็นราคา<br>แล้วค่อยคุยต่อ<span class="orange-dot">.</span>', description:'เก็บสเปกชุดเดียว ส่งให้แอดมินตรวจงานต่อได้', image:'assets/v6/cream.webp', alt:'ภาพแนวคิดกล่องครีมสี่เหลี่ยม ลายเรขาคณิตสีส้มและสีถ่าน' }
  ];
  const galleries = {
    soap: { title:'กล่องสบู่', description:'ตัวอย่างกล่องทรงเตี้ยแนวนอน เปิดให้เห็นฝาเสียบและรอยพับ พร้อมแนวลายพฤกษาสีส้ม', image:'assets/v6/soap.webp' },
    serum: { title:'กล่องเซรั่ม', description:'ตัวอย่างกล่องทรงสูงสำหรับสินค้าแนวตั้ง ใช้ลายพฤกษาสีเข้มบนพื้นสีอ่อน ขนาดจริงเลือกตามสินค้าของคุณ', image:'assets/v6/serum.webp' },
    cream: { title:'กล่องครีม', description:'ตัวอย่างกล่องทรงสี่เหลี่ยม ลายเรขาคณิตสีส้มและถ่าน ใช้ดูแนวงานพิมพ์และผิวกล่อง', image:'assets/v6/cream.webp' }
  };
  const infos = {
    about: { title:'Go inboxs Design', paragraphs:['โก อินบ็อกซ์ ดีไซน์ เป็นแนวทางบริการกล่องล็อตเล็ก เน้นเลือกสเปกและเห็นราคาเสนอได้ง่าย ก่อนคุยกับแอดมินเพื่อตรวจงานให้ครบ','หน้านี้เป็นเว็บไซต์ตัวอย่างสำหรับตรวจดีไซน์ ขนาด และราคาเสนอ ภาพสินค้าเป็นแนวคิด AI แม่แบบ ราคา และรายละเอียดผู้ให้บริการยังต้องตรวจยืนยันก่อนเปิดรับงาน'] },
    terms: { title:'เงื่อนไขก่อนยืนยันงาน', paragraphs:['ราคาในหน้านี้เป็นข้อเสนอสำหรับหนึ่งขนาดและหนึ่งแบบพิมพ์ ต้องตรวจแม่แบบ พื้นที่พิมพ์ ขอบเขตงาน และราคาให้ยืนยันก่อนเริ่มงาน ยังไม่ใช่ใบสั่งผลิตหรือใบกำกับภาษี','เริ่มงานที่ครอบคลุมในคำสั่งซื้อหลังตรวจชำระเต็มจำนวน ผลิตเมื่อไฟล์พร้อม อนุมัติแบบฉบับสุดท้าย และยืนยันคิวแล้ว การเปลี่ยนขนาดหรือสเปกต้องสรุปยอดและเวลาใหม่ก่อนเริ่มส่วนที่เปลี่ยน','ฝาเสียบมีเรตเสนอ A6–A3 โดย A6/A3 เป็นเรตเสนอใหม่เฉพาะเคลือบเงาและไฟล์พร้อม งานเพิ่มของสองกลุ่มนี้ ทรงอื่น และขนาดเกิน A3 ต้องประเมินแยก ไม่แทนด้วยราคาแพ็กอื่น'] },
    shipping: { title:'การจัดส่ง', paragraphs:['ราคาเสนอที่มีตัวเลขรวม VAT 7% และส่งมาตรฐานหนึ่งจุดตามข้อเสนอเดิมแล้ว ไม่ต้องบวกภาษีหรือส่งซ้ำ กล่องจัดส่งแบบราบ ยังไม่ขึ้นรูป','พื้นที่จัดส่ง วิธีขนส่ง ระยะเวลา และการดูแลหากสินค้าเสียหาย ต้องยืนยันตามงานก่อนชำระ ระยะเวลาขนส่งแยกจากเวลาผลิต'] },
    phone: { title:'ติดต่อทางโทรศัพท์', paragraphs:['เบอร์โทรของ Go inboxs Design อยู่ระหว่างเตรียมให้บริการ ขณะนี้คุณสามารถคัดลอกสเปกที่เลือกไว้ได้ โดยยังไม่มีการส่งข้อมูลออกจากหน้านี้'] }
  };

  function drawDieline(geometry, prefix) {
    return window.GoDielineView.render(geometry, prefix);
  }

  function render() {
    result = engine.calculate(state);
    const usage = templateUsage[state.template] || 'เลือกทรงกล่องให้เหมาะกับสินค้า และวัดขนาดจากสินค้าจริง';
    if ($('#template-usage-text').textContent !== usage) $('#template-usage-text').textContent = usage;
    const priced = isPriced();
    const complete = isComplete();
    const fields = ['width', 'depth', 'height'];
    fields.forEach((field) => {
      const invalid = !!(result.errors && result.errors[field]);
      $('#box-' + field).setAttribute('aria-invalid', String(invalid));
    });
    const hasDimensionError = fields.some((field) => result.errors && result.errors[field]);
    $('#dimension-error').hidden = !hasDimensionError;
    $('#dimension-error').textContent = hasDimensionError ? 'กรอกกว้าง ลึก และสูงเป็นตัวเลขมากกว่า 0' : '';
    $('#flat-dimensions').textContent = result.trim ? mmPair(result.trim) : 'รอตรวจขนาด';
    $('#quote-group').textContent = result.groupName || (result.reason === 'oversize' ? 'เกิน A3' : '—');
    $('#group-label').textContent = result.groupName ? 'คำนวณอัตโนมัติ' : 'รอประเมิน';
    $('#quote-group').setAttribute('aria-label', result.groupName ? 'กลุ่ม ' + result.groupName + ' จากกรอบเผื่อพิมพ์ ตรวจสองด้านและหมุนได้' : 'รอประเมินกลุ่มขนาด');
    $('#bleed-dimensions').textContent = result.bleed ? 'รวมเผื่อพิมพ์ ' + mmPair(result.bleed) : 'ขนาดกางต้องตรวจตามทรงที่เลือก';
    $('#spec-summary').textContent = '350 แกรม · ' + finishName() + ' · ' + artworkName();
    const fixedAddons = ['a5', 'a4'].includes(result.group);
    $('#finish-addon').textContent = fixedAddons ? '+300 บาท' : 'ขอประเมิน';
    $('#artwork-addon').textContent = fixedAddons ? '+990 บาท' : 'ขอประเมิน';
    $('#spec-rate-note').textContent = fixedAddons ? 'ราคาเพิ่มเป็นข้อเสนอ รวม VAT แล้ว ขอบเขตออกแบบต้องยืนยันตามบรีฟ' : 'ค่าเคลือบด้านและออกแบบของกลุ่มนี้ต้องประเมินแยก เมื่อเลือกจะยังไม่แสดงยอดรวม';
    $$('[data-quantity]').forEach((button) => button.setAttribute('aria-pressed', String(Number(button.dataset.quantity) === state.quantity)));
    $('#box-form').classList.toggle('is-unpriced', !priced);
    if (priced) {
      $('#quote-total').innerHTML = money.format(result.quote.totalCents / 100) + ' <span>บาท</span>';
      $('#quote-average').textContent = average.format(result.quote.totalCents / 100 / state.quantity) + ' บาท/ใบ';
      $('#quote-status').textContent = 'ราคาเสนอ · รอยืนยัน';
      $('#mobile-total').textContent = money.format(result.quote.totalCents / 100) + ' บาท';
    } else {
      const label = complete ? 'รอประเมิน' : 'กรอกขนาดให้ครบ';
      $('#quote-total').textContent = label;
      $('#mobile-total').textContent = label;
      $('#quote-average').textContent = '';
      $('#quote-status').textContent = complete ? 'ให้แอดมินตรวจสเปกก่อนเสนอราคา' : 'ยังคำนวณไม่ได้';
    }
    $('#quote-included').hidden = !priced;
    $('#rate-note').hidden = !(priced && result.quote.rateStatus === 'new-proposal');
    $('#rate-note').textContent = priced && result.quote.rateStatus === 'new-proposal' ? 'เรตเสนอใหม่ ' + result.groupName + ' · รอยืนยันก่อนผลิต' : '';
    $('#quote-message').hidden = priced;
    $('#quote-message').textContent = priced ? '' : result.message;
    $('#admin-cta').firstChild.textContent = priced ? 'ส่งสเปกให้แอดมิน ' : (complete ? 'ขอประเมินสเปกนี้ ' : 'กรอกขนาดให้ครบ ');
    $$('[data-action="handoff"]').forEach((button) => { button.disabled = !complete; });
    $('#mobile-quantity').textContent = money.format(state.quantity) + ' ใบ';
    $('#dieline-canvas').innerHTML = drawDieline(result.geometry, 'main');
    $('#drawing-empty').hidden = !!result.geometry;
    $('#drawing-empty').textContent = state.template === 'tuck' ? 'กรอกขนาดกล่องเพื่อดูภาพกาง' : 'ทรงนี้ต้องให้แอดมินตรวจแบบกาง';
    syncBox3D();
    if ($('#drawing-dialog').open) renderExpanded();
    if ($('#handoff-dialog').open) renderHandoff();
  }

  function modelFor3D() {
    return state.template === 'tuck' && result.geometry && result.geometry.model.faces ? result.geometry.model : null;
  }

  function box3DMessage(message, fallback) {
    $('#box-3d-status').textContent = message;
    $('#box-3d-message').hidden = !message;
    $('#box-3d-fallback').hidden = !fallback;
  }

  function syncBox3D() {
    const model = modelFor3D();
    $('.drawing-panel').classList.toggle('is-3d', activeView === 'box');
    $('#box-open').disabled = !model || !cartonViewer || cartonViewerFailed;
    $('#box-3d-reset').disabled = !model || !cartonViewer || cartonViewerFailed;
    $('#box-3d-hint').hidden = !model || !cartonViewer || cartonViewerFailed;
    if (!model) {
      if (cartonViewer) { cartonViewer.setModel(null); cartonViewer.setActive(false); }
      box3DMessage(state.template === 'tuck' ? 'กรอกขนาดกล่องให้ครบเพื่อดูภาพ 3D' : 'ภาพ 3D พร้อมสำหรับกล่องฝาเสียบ รูปแบบนี้ให้แอดมินตรวจต่อได้', true);
      return;
    }
    if (cartonViewerFailed) {
      box3DMessage('อุปกรณ์นี้ยังแสดงภาพ 3D ไม่ได้ คุณยังดูแบบกางและคำนวณราคาได้', true);
      return;
    }
    if (cartonViewer) {
      if (activeView === 'box') cartonViewer.setModel(model);
      cartonViewer.setActive(activeView === 'box' && !document.hidden);
      box3DMessage('', false);
      return;
    }
    if (activeView !== 'box') return;
    box3DMessage('กำลังเตรียมกล่อง 3D…', false);
    if (!cartonViewerModule) {
      if (!cartonViewerLoading) {
        cartonViewerLoading = import('./tuck-viewer-3d-v9.js').then((module) => {
          cartonViewerModule = module;
          cartonViewerLoading = null;
          syncBox3D();
        }).catch(() => { cartonViewerLoading = null; cartonViewerFailed = true; syncBox3D(); });
      }
      return;
    }
    try {
      cartonViewer = cartonViewerModule.createTuckViewer({ container:$('#box-3d-stage'), onStatus:(status) => {
        if (status === 'paused') box3DMessage('ภาพ 3D พักชั่วคราว กำลังเตรียมกลับมาแสดงผล', true);
        else syncBox3D();
      }});
      cartonViewer.setOpenness(1 - Number($('#box-open').value) / 100);
      syncBox3D();
    } catch (_) { cartonViewerFailed = true; syncBox3D(); }
  }

  function showSlide(index) {
    currentSlide = (index + slides.length) % slides.length;
    const slide = slides[currentSlide];
    $('#hero-title').innerHTML = slide.title;
    $('#hero-description').textContent = slide.description;
    $('#hero-image').src = slide.image;
    $('#hero-image').alt = slide.alt;
    $('#slide-counter').textContent = String(currentSlide + 1).padStart(2, '0') + ' / 03';
    $$('[data-slide-to]').forEach((button, i) => button.setAttribute('aria-pressed', String(i === currentSlide)));
  }

  function showDialog(id) {
    const dialog = $('#' + id);
    if (!dialog.open) dialog.showModal();
  }

  function renderExpanded() {
    $('#expanded-drawing').innerHTML = result.geometry ? drawDieline(result.geometry, 'expanded') : '<p class="drawing-empty">' + esc(result.message) + '</p>';
    const groupFit = result.groupName && result.geometry ? ' · เกณฑ์ ' + result.geometry.groupWidthMm + ' × ' + result.geometry.groupHeightMm + ' mm' + (result.geometry.rotated ? ' · หมุน 90°' : '') : '';
    $('#expanded-dimensions').innerHTML = result.trim ? '<span>ขนาดกาง ' + esc(mmPair(result.trim)) + '</span><span>รวมเผื่อพิมพ์ ' + esc(mmPair(result.bleed)) + '</span><span>กลุ่ม ' + esc((result.groupName || 'เกิน A3') + groupFit) + '</span>' : '';
    const measures = result.geometry && result.geometry.model ? result.geometry.model.dimensions : null;
    const parameters = measures ? [['ลิ้นกาว', measures.glueMm], ['ปลายฝาเสียบ', measures.tuckMm], ['ความลึกปีกข้าง', measures.dustDepthMm], ['เผื่อพิมพ์รอบงาน', measures.bleedMm]] : [];
    $('#dieline-parameters').innerHTML = parameters.map(([label, value]) => '<div><dt>' + esc(label) + '</dt><dd>' + esc(decimal.format(value)) + ' mm</dd></div>').join('');
  }

  function inputDimensionsText() {
    return ['width', 'depth', 'height'].map((field) => $('#box-' + field).value || '—').join(' × ');
  }

  function briefText() {
    const d = inputDimensionsText();
    const lines = ['สรุปสเปก Go inboxs Design', 'ราคาเสนอสำหรับตรวจงาน ไม่ใช่ใบสั่งผลิต', '', 'รูปแบบ: ' + templateDisplayName(), 'ขนาดกล่อง: ' + d + ' mm'];
    if (result.trim) lines.push('ขนาดกางประเมิน: ' + mmPair(result.trim));
    if (result.bleed) lines.push('รวมเผื่อพิมพ์: ' + mmPair(result.bleed));
    if (result.geometry && result.geometry.model) lines.push('แม่แบบตัวอย่าง: ' + result.geometry.model.id + ' / ' + result.geometry.model.version, 'มิติอ้างอิง ยังไม่ชดเชยความหนากระดาษ / กรอบเผื่อพิมพ์สำหรับจัดกลุ่ม ไม่ใช่เส้น bleed พร้อมผลิต');
    if (result.geometry && result.geometry.model) {
      const m = result.geometry.model.dimensions;
      lines.push('ระยะตัวอย่าง (mm): ลิ้นกาว ' + decimal.format(m.glueMm) + ' / ปลายฝา ' + decimal.format(m.tuckMm) + ' / ปีกข้าง ' + decimal.format(m.dustDepthMm) + ' / เผื่อพิมพ์ ' + decimal.format(m.bleedMm));
    }
    lines.push('กลุ่มขนาดอัตโนมัติ: ' + (result.groupName || 'รอประเมิน'), 'จำนวน: ' + money.format(state.quantity) + ' ใบ', 'กระดาษ: 350 แกรม', 'ผิว: ' + finishName(), 'ไฟล์งาน: ' + artworkName(), 'หนึ่งขนาด / หนึ่งแบบพิมพ์', '');
    if (isPriced()) {
      lines.push('ยอดรวมเสนอ: ' + money.format(result.quote.totalCents / 100) + ' บาท', 'เฉลี่ย: ' + average.format(result.quote.totalCents / 100 / state.quantity) + ' บาท/ใบ', 'รวม VAT 7% และส่งมาตรฐาน 1 จุดแล้ว');
      lines.push('ชุดเรตเสนอ: ' + result.quote.ratesVersion + (result.quote.rateStatus === 'new-proposal' ? ' / เรตเสนอใหม่ รอยืนยัน' : ''));
      if (state.finish === 'matte') lines.push('รวมค่าเคลือบด้านเสนอเพิ่ม 300 บาทแล้ว');
      if (state.artwork === 'design') lines.push('รวมค่าออกแบบเสนอเพิ่ม 990 บาทแล้ว');
    } else lines.push('ยอดรวม: รอประเมิน', result.message);
    lines.push('', 'สถานะ: ราคาเสนอ · รอตรวจยืนยันขนาด แม่แบบ พื้นที่พิมพ์ ราคาและการจัดส่งก่อนเปิดขายจริง', 'ชำระเต็มก่อนเริ่มงานที่ยืนยัน / ผลิตหลังไฟล์พร้อมและอนุมัติแบบฉบับสุดท้าย', 'ระยะเวลางานยืนยันตามสเปกและคิวก่อนชำระ');
    return lines.join('\n');
  }

  function summaryRow(label, value, className) {
    return '<div' + (className ? ' class="' + className + '"' : '') + '><dt>' + esc(label) + '</dt><dd>' + esc(value) + '</dd></div>';
  }

  function renderHandoff() {
    const dims = inputDimensionsText() + ' mm';
    let rows = summaryRow('รูปแบบ', templateDisplayName()) + summaryRow('ขนาดกล่อง', dims);
    if (result.trim) rows += summaryRow('ขนาดกาง', mmPair(result.trim));
    if (result.bleed) rows += summaryRow('รวมเผื่อพิมพ์', mmPair(result.bleed));
    rows += summaryRow('กลุ่มอัตโนมัติ', result.groupName || 'รอประเมิน') + summaryRow('จำนวน', money.format(state.quantity) + ' ใบ') + summaryRow('กระดาษ / ผิว', '350 แกรม / ' + finishName()) + summaryRow('ไฟล์งาน', artworkName());
    rows += summaryRow('ยอดรวมเสนอ', isPriced() ? money.format(result.quote.totalCents / 100) + ' บาท' : 'รอประเมิน', 'summary-total');
    const modelNote = result.geometry && result.geometry.model ? '<p class="summary-note">แม่แบบตัวอย่าง ' + esc(result.geometry.model.id + ' / ' + result.geometry.model.version) + '</p>' : '';
    const rateNote = isPriced() ? '<p class="summary-note">ชุดเรตเสนอ ' + esc(result.quote.ratesVersion) + (result.quote.rateStatus === 'new-proposal' ? ' · เรตเสนอใหม่ รอยืนยัน' : '') + '</p>' : '';
    $('#handoff-summary').innerHTML = '<dl>' + rows + '</dl><p class="summary-note">' + (isPriced() ? 'รวม VAT และส่งมาตรฐาน 1 จุดแล้ว · หนึ่งแบบพิมพ์' : esc(result.message)) + '</p>' + modelNote + rateNote + '<p class="summary-note">ราคาเสนอ · รอตรวจยืนยันก่อนเริ่มงาน</p>';
    const line = validLineUrl();
    $('#handoff-contact-note').textContent = line ? 'คัดลอกสเปก → เปิด LINE → วางข้อความในแชต แล้วกดส่งให้แอดมิน' : 'ช่องทาง LINE ของแบรนด์อยู่ระหว่างเตรียมให้บริการ คุณคัดลอกสเปกเก็บไว้ก่อนได้ ยังไม่มีการส่งข้อมูลจากหน้านี้';
    $('#line-link').hidden = !line;
    if (line) $('#line-link').href = line;
    $('#copy-status').textContent = '';
    $('#copy-fallback').hidden = true;
    $('#copy-fallback').value = '';
  }

  function validLineUrl() {
    try {
      const url = new URL((window.GoInboxsSite || {}).lineUrl || '');
      return url.protocol === 'https:' && ['line.me', 'lin.ee', 'page.line.me'].includes(url.hostname) ? url.href : null;
    } catch (_) { return null; }
  }

  function validPhone() {
    const value = (window.GoInboxsSite || {}).phone;
    if (typeof value !== 'string') return null;
    const normalized = value.replace(/[ -]/g, '');
    return /^\+?\d{8,15}$/.test(normalized) ? normalized : null;
  }

  function renderContacts() {
    const line = validLineUrl();
    $$('[data-line-link]').forEach((link) => {
      if (line) { link.href = line; link.removeAttribute('aria-disabled'); }
      else { link.removeAttribute('href'); link.setAttribute('aria-disabled', 'true'); }
    });
    const phone = validPhone();
    if (phone) {
      const display = /^0\d{9}$/.test(phone) ? phone.slice(0, 3) + '-' + phone.slice(3, 6) + '-' + phone.slice(6) : phone;
      $('#contact-phone').href = 'tel:' + phone;
      $('#contact-phone').setAttribute('aria-label', 'โทร ' + display);
      $('#contact-phone-number').textContent = display;
    }
    const qr = (window.GoInboxsSite || {}).lineQr;
    if (typeof qr === 'string' && qr.startsWith('assets/')) $('#line-qr-image').src = qr;
    $$('[data-action="line-qr"]').forEach((button) => { button.disabled = !line; });
  }

  async function copyBrief() {
    const text = briefText();
    const field = $('#copy-fallback');
    field.value = text;
    field.hidden = true;
    try {
      await navigator.clipboard.writeText(text);
      $('#copy-status').textContent = 'คัดลอกสเปกแล้ว เปิด LINE แล้ววางข้อความในแชตและกดส่ง';
    } catch (_) {
      field.hidden = false;
      field.focus();
      field.select();
      $('#copy-status').textContent = 'คัดลอกอัตโนมัติไม่ได้ เลือกข้อความในช่องแล้วคัดลอก (คอมใช้ Ctrl+C หรือมือถือแตะค้าง) จากนั้นเปิด LINE แล้ววางและกดส่ง';
    }
  }

  function toast(message) {
    clearTimeout(toastTimer);
    $('#toast').textContent = message;
    $('#toast').hidden = false;
    toastTimer = setTimeout(() => { $('#toast').hidden = true; }, 3000);
  }

  function showInfo(key) {
    const info = infos[key] || infos.about;
    $('#info-title').textContent = info.title;
    $('#info-content').innerHTML = info.paragraphs.map((text) => '<p>' + esc(text) + '</p>').join('');
    showDialog('info-dialog');
  }

  function switchView(view, focus) {
    activeView = view;
    if (view !== 'box' && $('#box-3d-dialog').open) $('#box-3d-dialog').close();
    ['flat', 'box'].forEach((name) => {
      const selected = name === view;
      $('#tab-' + name).setAttribute('aria-selected', String(selected));
      $('#tab-' + name).tabIndex = selected ? 0 : -1;
      $('#' + name + '-preview').hidden = !selected;
    });
    if (focus) $('#tab-' + view).focus();
    syncBox3D();
  }

  $('#box-form').addEventListener('submit', (event) => event.preventDefault());
  ['width', 'depth', 'height'].forEach((key) => {
    $('#box-' + key).addEventListener('input', (event) => { state[key] = engineDimensionFromMm(event.target.value); render(); });
  });
  $('#box-template').addEventListener('change', (event) => { state.template = event.target.value; render(); });
  $$('[data-quantity]').forEach((button) => button.addEventListener('click', () => { state.quantity = Number(button.dataset.quantity); render(); }));
  $('#hero-prev').addEventListener('click', () => showSlide(currentSlide - 1));
  $('#hero-next').addEventListener('click', () => showSlide(currentSlide + 1));
  $$('[data-slide-to]').forEach((button) => button.addEventListener('click', () => showSlide(Number(button.dataset.slideTo))));
  $('#hero-slider').addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      showSlide(currentSlide + (event.key === 'ArrowRight' ? 1 : -1));
    }
  });
  $$('[data-view]').forEach((button) => button.addEventListener('click', () => switchView(button.dataset.view)));
  $('.preview-tabs').addEventListener('keydown', (event) => {
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      switchView(event.key === 'Home' ? 'flat' : event.key === 'End' ? 'box' : activeView === 'flat' ? 'box' : 'flat', true);
    }
  });
  $$('[data-action]').forEach((button) => button.addEventListener('click', () => {
    switch (button.dataset.action) {
      case 'specs':
        $('#finish-' + state.finish).checked = true;
        $('#artwork-' + state.artwork).checked = true;
        showDialog('spec-dialog');
        break;
      case 'guide': showDialog('guide-dialog'); break;
      case 'line-qr': showDialog('line-qr-dialog'); break;
      case 'expand':
        if (activeView === 'box') {
          $('#box-3d-expanded-slot').appendChild($('#box-preview'));
          showDialog('box-3d-dialog');
          syncBox3D();
        } else { renderExpanded(); showDialog('drawing-dialog'); }
        break;
      case 'drawing-details': renderExpanded(); showDialog('drawing-dialog'); break;
      case 'handoff': if (isComplete()) { renderHandoff(); showDialog('handoff-dialog'); } break;
      case 'contact':
        if (isComplete()) { renderHandoff(); showDialog('handoff-dialog'); } else showInfo('about');
        break;
      case 'phone': {
        const phone = validPhone();
        if (phone) window.location.href = 'tel:' + phone;
        else showInfo('phone');
        break;
      }
    }
  }));
  $('#apply-spec').addEventListener('click', () => {
    state.finish = $('input[name="finish"]:checked').value;
    state.artwork = $('input[name="artwork"]:checked').value;
    render();
    $('#spec-dialog').close();
  });
  $('#copy-spec').addEventListener('click', copyBrief);
  $('#box-open').addEventListener('input', () => {
    const value = Number($('#box-open').value);
    $('#box-open').setAttribute('aria-valuetext', value === 100 ? 'ปิดฝา' : (value === 0 ? 'เปิดฝาเต็มที่' : 'เปิดฝา ' + (100 - value) + '%'));
    if (cartonViewer) cartonViewer.setOpenness(1 - value / 100);
  });
  $('#box-3d-reset').addEventListener('click', () => { if (cartonViewer) cartonViewer.reset(); });
  $('#box-3d-fallback').addEventListener('click', () => switchView('flat', true));
  $('#box-3d-dialog').addEventListener('close', () => {
    boxPreviewHome.insertBefore($('#box-preview'), boxPreviewNext);
    syncBox3D();
  });
  document.addEventListener('visibilitychange', () => { if (cartonViewer) cartonViewer.setActive(activeView === 'box' && !!modelFor3D() && !document.hidden); });
  window.addEventListener('pagehide', (event) => { if (!event.persisted && cartonViewer) cartonViewer.dispose(); });
  $$('[data-close]').forEach((button) => button.addEventListener('click', () => button.closest('dialog').close()));
  $$('dialog').forEach((dialog) => dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  }));
  $$('[data-gallery]').forEach((button) => button.addEventListener('click', () => {
    const item = galleries[button.dataset.gallery];
    $('#gallery-title').textContent = item.title;
    $('#gallery-description').textContent = item.description;
    $('#gallery-image').src = item.image;
    $('#gallery-image').alt = 'ภาพแนวคิด AI ' + item.title;
    showDialog('gallery-dialog');
  }));
  $('#gallery-configure').addEventListener('click', () => {
    $('#gallery-dialog').close();
    $('#configurator').scrollIntoView({ behavior:'smooth', block:'start' });
    $('#box-template').focus({ preventScroll:true });
  });
  $$('[data-info]').forEach((button) => button.addEventListener('click', () => showInfo(button.dataset.info)));
  $('#menu-toggle').addEventListener('click', () => {
    const isOpen = $('#menu-toggle').getAttribute('aria-expanded') === 'true';
    $('#menu-toggle').setAttribute('aria-expanded', String(!isOpen));
    $('#menu-toggle').setAttribute('aria-label', isOpen ? 'เปิดเมนู' : 'ปิดเมนู');
    $('#main-navigation').classList.toggle('is-open', !isOpen);
  });
  function closeMenu() {
    $('#main-navigation').classList.remove('is-open');
    $('#menu-toggle').setAttribute('aria-expanded', 'false');
    $('#menu-toggle').setAttribute('aria-label', 'เปิดเมนู');
  }
  $$('#main-navigation a').forEach((link) => link.addEventListener('click', closeMenu));
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeMenu(); });
  const mobileObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.target.id === 'hero') $('#mobile-quote').hidden = entry.isIntersecting;
    });
  }, { threshold:0 });
  mobileObserver.observe($('#hero'));
  renderContacts();
  render();
  window.GoInboxsApp = Object.freeze({
    getSnapshot: () => JSON.parse(JSON.stringify({ state, result, brief:briefText(), slide:currentSlide, activeView,
      input:{unit:'mm',width:$('#box-width').value,depth:$('#box-depth').value,height:$('#box-height').value}, engineInputUnit:'cm' })),
    get3DSnapshot: () => cartonViewer ? cartonViewer.getSnapshot() : {ready:false, loading:!!cartonViewerLoading, failed:cartonViewerFailed}
  });
})();

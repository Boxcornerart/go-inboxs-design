const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const engine = require('../box-engine-v8.js');

const root = path.resolve(__dirname, '..');
const fixtures = [
  { cm:[2,2,3], group:'a6', rates:[1290,2090,2590,3490,6490] },
  { cm:[3,3,10.5], group:'a5', rates:[1490,2390,2990,3990,7490] },
  { cm:[6.6,6.2,4], group:'a4', rates:[1790,2890,3590,4790,8990] },
  { cm:[8,8,8], group:'a3', rates:[3490,5490,6490,8990,16990] }
];
const quantities = [100,300,500,1000,2000];
function quote(cm, extra = {}) {
  return engine.calculate({ ...engine.DEFAULTS, width:cm[0], depth:cm[1], height:cm[2], ...extra });
}

test('all 20 proposed packages retain their gross totals and include VAT once', () => {
  for (const fixture of fixtures) quantities.forEach((quantity, i) => {
    const result = quote(fixture.cm, {quantity});
    assert.equal(result.group, fixture.group);
    assert.equal(result.quote.totalCents, fixture.rates[i] * 100);
    assert.equal(result.quote.subtotalNetCents + result.quote.vatCents, result.quote.totalCents);
    assert.equal(result.quote.productionValidated, false);
    assert.equal(result.quote.priceApproved, false);
  });
});

test('A5/A4 extras are included once; unreviewed A6/A3 extras have no total', () => {
  for (const fixture of fixtures) for (const quantity of quantities) {
    const base = quote(fixture.cm, {quantity});
    const adjusted = quote(fixture.cm, {quantity, finish:'matte', artwork:'design'});
    if (['a5','a4'].includes(fixture.group)) {
      assert.equal(adjusted.quote.totalCents, base.quote.totalCents + 129000);
    } else {
      assert.equal(adjusted.reason, 'unreviewed-addon');
      assert.equal(adjusted.quote, null);
    }
  }
});

test('sheet grouping checks both axes, rotation and an exact A4/A3 boundary', () => {
  assert.equal(engine.classifySize(297,210).group, 'a4');
  assert.equal(engine.classifySize(297,210).rotated, true);
  assert.equal(engine.classifySize(300,100).group, 'a3');
  assert.equal(quote([8.8,5,7.4]).group, 'a4');
  assert.equal(quote([8.80001,5,7.4]).group, 'a3');
  const screenshot = quote([5,6.2,4], {quantity:300});
  assert.deepEqual([screenshot.trim.widthMm, screenshot.trim.heightMm], [239,194]);
  assert.equal(screenshot.quote.totalCents, 289000);
});

test('invalid dimensions, oversize and unsupported shapes never borrow a package', () => {
  for (const width of ['',0,-1,NaN,Infinity,'1e2','66 mm']) {
    const result = quote([width,6.2,4]);
    assert.equal(result.status, 'invalid');
    assert.equal(result.quote, null);
  }
  for (const template of ['lock','top-open','sleeve','lid-base']) {
    assert.equal(quote([6.6,6.2,4], {template}).quote, null);
  }
  assert.equal(quote([50,50,50]).quote, null);
});

// Exercise the actual app event handlers with a minimal DOM adapter. Clipboard
// writes are captured locally: these checks never contact LINE or send messages.
function appHarness(writeText) {
  const nodes = new Map();
  function element(selector) {
    if (nodes.has(selector)) return nodes.get(selector);
    const listeners = new Map(), attributes = new Map();
    const node = {
      value:'', textContent:'', innerHTML:'', hidden:false, disabled:false, open:false,
      firstChild:{textContent:''},
      dataset:{}, selectedOptions:[{textContent:'ฝาเสียบ (Tuck End Box)'}],
      classList:{toggle(){},remove(){}},
      setAttribute(name,value){attributes.set(name,String(value));},
      getAttribute(name){return attributes.get(name) ?? null;},
      removeAttribute(name){attributes.delete(name);},
      addEventListener(name,callback){if(!listeners.has(name))listeners.set(name,[]);listeners.get(name).push(callback);},
      async fire(name){for(const callback of listeners.get(name)||[])await callback({target:node,preventDefault(){}});},
      focus(){node.focused=true;}, select(){node.selected=true;},
      showModal(){node.open=true;}, close(){node.open=false;},
      insertBefore(){}, appendChild(){}, scrollIntoView(){}
    };
    nodes.set(selector,node);
    return node;
  }
  for(const [key,value] of [['width','66'],['depth','62'],['height','40']]) element('#box-'+key).value=value;
  element('#box-template').value='tuck';
  element('#box-open').value='100';
  element('#box-preview').parentElement=element('.drawing-panel');
  element('#box-preview').nextElementSibling=null;
  element('#admin-cta').dataset.action='handoff';
  const quantityButtons=quantities.map(quantity=>{
    const node=element('[data-quantity="'+quantity+'"]');
    node.dataset.quantity=String(quantity);return node;
  });
  const document = {
    hidden:false,
    querySelector:element,
    querySelectorAll(selector){
      if(selector==='[data-quantity]')return quantityButtons;
      if(selector==='[data-action]')return [element('#admin-cta')];
      if(selector==='[data-action="handoff"]')return [element('#admin-cta')];
      return [];
    },
    addEventListener(){}
  };
  const window = {
    GoBoxEngine:engine, GoDielineView:{render(){return '<svg></svg>';}},
    GoInboxsSite:{lineUrl:'https://line.me/ti/p/p6E2gDx2mY',phone:'0843497453'},
    addEventListener(){}
  };
  const context = vm.createContext({window,document,navigator:{clipboard:{writeText}},URL,
    setTimeout,clearTimeout,IntersectionObserver:class {observe(){}}});
  vm.runInContext(fs.readFileSync(path.join(root,'app-v6.js'),'utf8'),context,{filename:'app-v6.js'});
  return {element,app:window.GoInboxsApp};
}

test('fractional mm inputs reach the legacy cm engine once and appear unchanged in the brief', async () => {
  const html = fs.readFileSync(path.join(root,'index.html'),'utf8');
  for (const field of ['width','depth','height']) {
    const tag = html.match(new RegExp('<input\\b[^>]*id="box-'+field+'"[^>]*>'))?.[0];
    assert.match(tag,/step="any"/);
    assert.match(tag,/inputmode="decimal"/);
  }
  const {element,app} = appHarness(async()=>{});
  for (const [field,value] of [['width','50.5'],['depth','62'],['height','40']]) {
    element('#box-'+field).value=value;
    await element('#box-'+field).fire('input');
  }
  const snapshot=app.getSnapshot();
  assert.equal(snapshot.result.geometry.widthMm,50.5);
  assert.equal(snapshot.result.trim.widthMm,240);
  assert.match(snapshot.brief,/ขนาดกล่อง: 50\.5 × 62 × 40 mm/);
});

test('copy success contains the displayed spec, gross price and owner LINE destination', async () => {
  let copied;
  const {element,app}=appHarness(async text=>{copied=text;});
  await element('#admin-cta').fire('click');
  await element('#copy-spec').fire('click');
  assert.equal(copied,app.getSnapshot().brief);
  assert.match(copied,/66 × 62 × 40 mm/);
  assert.match(copied,/ยอดรวมเสนอ: 3,590 บาท/);
  assert.match(copied,/จำนวน: 500 ใบ/);
  assert.equal(element('#line-link').href,'https://line.me/ti/p/p6E2gDx2mY');
  assert.equal(element('#copy-fallback').hidden,true);
  assert.equal(element('#copy-fallback').value,copied);
  assert.match(element('#copy-status').textContent,/วางข้อความในแชตและกดส่ง/);
});

test('blocked clipboard exposes the same spec; a successful retry clears the fallback', async () => {
  let blocked=true;
  const {element,app}=appHarness(async()=>{if(blocked)throw Error('Clipboard blocked');});
  await element('#admin-cta').fire('click');
  await element('#copy-spec').fire('click');
  const fallback=element('#copy-fallback');
  assert.equal(fallback.hidden,false);
  assert.equal(fallback.value,app.getSnapshot().brief);
  assert.equal(fallback.focused,true);
  assert.equal(fallback.selected,true);
  assert.match(element('#copy-status').textContent,/คัดลอกอัตโนมัติไม่ได้/);
  blocked=false;
  await element('#copy-spec').fire('click');
  assert.equal(fallback.hidden,true);
  element('#handoff-dialog').close();
  element('#box-width').value='50';
  await element('#box-width').fire('input');
  await element('#admin-cta').fire('click');
  assert.equal(fallback.value,'');
  await element('#copy-spec').fire('click');
  assert.match(fallback.value,/50 × 62 × 40 mm/);
  assert.doesNotMatch(fallback.value,/66 × 62 × 40 mm/);
});

test('a browser without a clipboard writer can still select the complete spec manually', async () => {
  const {element,app}=appHarness(undefined);
  await element('#admin-cta').fire('click');
  await element('#copy-spec').fire('click');
  assert.equal(element('#copy-fallback').hidden,false);
  assert.equal(element('#copy-fallback').value,app.getSnapshot().brief);
  assert.match(element('#copy-status').textContent,/Ctrl\+C.*มือถือแตะค้าง/);
});

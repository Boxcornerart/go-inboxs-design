(function(root,factory){
  'use strict';
  if(typeof module!=='undefined'&&module.exports)module.exports=factory(require('./box-engine-v6.js'),require('./pricing-proposal-v7.js'),require('./tuck-template-v8.js'));
  else root.GoBoxEngine=factory(root.GoBoxEngine,root.GoInboxsPricingV7,root.GoTuckTemplateV8);
})(typeof window==='undefined'?globalThis:window,function(base,prices,template){
  'use strict';
  if(!base||!prices||!template)throw new Error('โหลดแม่แบบและราคาฝาเสียบให้ครบ');
  return base.create(prices,template);
});

(function(root,factory){
  'use strict';
  if(typeof module!=='undefined'&&module.exports) module.exports=factory(require('./tuck-template-v7.js'));
  else root.GoTuckTemplateV8=factory(root.GoTuckTemplate);
})(typeof window==='undefined'?globalThis:window,function(base){
  'use strict';
  if(!base)throw new Error('โหลดแม่แบบฐานก่อน tuck-template-v8.js');
  const ID='go-tuck-v2', VERSION='2.1.0-proposal';
  // Own nominal preview profile. These are not Pacdora's hidden CAD equations
  // or measured manufacturing allowances for the owner's board.
  const PROFILE=Object.freeze({
    tabInsetMm:.5, tabRadiusMm:8, dustMaxMm:38, dustDepthRatio:.65,
    dustWidthRatio:.8, dustCornerMm:9, shoulderMm:3, reliefMm:5,
    taperDegrees:13, glueBevelDegrees:15
  });
  const vertex=(x,y,r=0)=>({x,y,r});
  // Tangent-continuous quadratic fillets, limited by adjacent edge lengths.
  // Bounds use the resulting actual curves, never control-point rectangles.
  function roundedPolygon(vertices){
    const corners=vertices.map((v,i)=>{
      const a=vertices[(i+vertices.length-1)%vertices.length],c=vertices[(i+1)%vertices.length];
      const before=Math.hypot(a.x-v.x,a.y-v.y),after=Math.hypot(c.x-v.x,c.y-v.y);
      if(!v.r||!before||!after)return{entry:v,exit:v,v,rounded:false};
      const u={x:(a.x-v.x)/before,y:(a.y-v.y)/before},z={x:(c.x-v.x)/after,y:(c.y-v.y)/after};
      const angle=Math.acos(Math.max(-1,Math.min(1,u.x*z.x+u.y*z.y)));
      const tangent=Math.tan(angle/2);
      if(!Number.isFinite(tangent)||tangent<1e-8)return{entry:v,exit:v,v,rounded:false};
      const distance=Math.min(v.r/tangent,before*.45,after*.45);
      return{entry:{x:v.x+u.x*distance,y:v.y+u.y*distance},exit:{x:v.x+z.x*distance,y:v.y+z.y*distance},v,rounded:true};
    });
    const segments=[{type:'M',x:corners[0].exit.x,y:corners[0].exit.y}];
    for(let i=1;i<=corners.length;i++){
      const item=corners[i%corners.length];
      segments.push({type:'L',x:item.entry.x,y:item.entry.y});
      if(item.rounded)segments.push({type:'Q',cx:item.v.x,cy:item.v.y,x:item.exit.x,y:item.exit.y});
    }
    segments.push({type:'Z'});
    return Object.freeze(segments.map(s=>Object.freeze(s)));
  }
  function pathData(segments){return segments.map(s=>s.type==='Z'?'Z':s.type==='Q'?'Q '+s.cx+' '+s.cy+' '+s.x+' '+s.y:s.type+' '+s.x+' '+s.y).join(' ');}
  // Partition the SAME cut into faces for assembly. Curves are flattened only
  // for visual triangulation; exact curve bounds still drive the price group.
  function flattenCut(segments){
    const points=[];let current=null,start=null;
    const point=(x,y)=>{const last=points.at(-1);if(!last||Math.hypot(x-last.x,y-last.y)>1e-8)points.push({x,y});};
    function quadratic(a,b,c,depth=0){
      const length=Math.hypot(c.x-a.x,c.y-a.y);
      const deviation=length?Math.abs((c.x-a.x)*(a.y-b.y)-(a.x-b.x)*(c.y-a.y))/length:Math.hypot(b.x-a.x,b.y-a.y);
      if(deviation<=.04||depth>=12){point(c.x,c.y);return;}
      const ab={x:(a.x+b.x)/2,y:(a.y+b.y)/2},bc={x:(b.x+c.x)/2,y:(b.y+c.y)/2},mid={x:(ab.x+bc.x)/2,y:(ab.y+bc.y)/2};
      quadratic(a,ab,mid,depth+1);quadratic(mid,bc,c,depth+1);
    }
    for(const s of segments){
      if(s.type==='M'){current={x:s.x,y:s.y};start=current;point(s.x,s.y);}
      else if(s.type==='L'){current={x:s.x,y:s.y};point(s.x,s.y);}
      else if(s.type==='Q'){const end={x:s.x,y:s.y};quadratic(current,{x:s.cx,y:s.cy},end);current=end;}
      else if(s.type==='Z'){current=start;}
    }
    if(points.length>1&&Math.hypot(points[0].x-points.at(-1).x,points[0].y-points.at(-1).y)<1e-8)points.pop();
    return points;
  }
  function clipRectangle(points,box){
    let result=points;
    for(const [axis,bound,greater]of [['x',box.left,true],['x',box.right,false],['y',box.top,true],['y',box.bottom,false]]){
      const output=[],inside=p=>greater?p[axis]>=bound-1e-9:p[axis]<=bound+1e-9;
      for(let i=0;i<result.length;i++){
        const a=result[(i+result.length-1)%result.length],b=result[i],ai=inside(a),bi=inside(b);
        if(ai!==bi){const t=(bound-a[axis])/(b[axis]-a[axis]);output.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});}
        if(bi)output.push(b);
      }
      result=output.filter((p,i)=>!i||Math.hypot(p.x-output[i-1].x,p.y-output[i-1].y)>1e-8);
      if(result.length>1&&Math.hypot(result[0].x-result.at(-1).x,result[0].y-result.at(-1).y)<1e-8)result.pop();
    }
    return result;
  }
  function buildFaces(segments,m,edges,totalH){
    const [x1,x2,x3,x4,x5]=edges,y1=m.bodyTopMm,y2=m.bodyBottomMm,points=flattenCut(segments);
    const specs=[
      ['panel-1','body',null,x1,x2,y1,y2,x1,y2],['panel-2','body','panel-1',x2,x3,y1,y2,x2,y2],
      ['panel-3','body','panel-2',x3,x4,y1,y2,x3,y2],['panel-4','body','panel-3',x4,x5,y1,y2,x4,y2],
      ['glue','glue','panel-1',0,x1,y1,y2,x1,y2],
      ['top-main','lid','panel-1',x1,x2,m.tuckMm,y1,x1,y1],
      ['top-tab','tab','top-main',x1,x2,0,m.tuckMm,x1,m.tuckMm],
      ['top-dust-2','dust','panel-2',x2,x3,0,y1,x2,y1],['top-dust-4','dust','panel-4',x4,x5,0,y1,x4,y1],
      ['bottom-main','lid','panel-3',x3,x4,y2,totalH-m.tuckMm,x3,y2],
      ['bottom-tab','tab','bottom-main',x3,x4,totalH-m.tuckMm,totalH,x3,totalH-m.tuckMm],
      ['bottom-dust-2','dust','panel-2',x2,x3,y2,totalH,x2,y2],['bottom-dust-4','dust','panel-4',x4,x5,y2,totalH,x4,y2]
    ];
    return Object.freeze(specs.map(([id,kind,parentId,left,right,top,bottom,originX,originY])=>{
      const outline=clipRectangle(points,{left,right,top,bottom});
      if(outline.length<3)throw new RangeError('แยกผิวแม่แบบไม่ได้: '+id);
      return Object.freeze({id,kind,parentId,origin:Object.freeze({x:originX,y:originY}),
        outline:Object.freeze(outline.map(p=>Object.freeze({...p}))),
        points:Object.freeze(outline.map(p=>Object.freeze({x:p.x-originX,y:originY-p.y}))),
        coordinateSystem:'local-xy-mm',productionValidated:false});
    }));
  }
  function build(input){
    const original=base.build(input); // Retain strict input/allowance guards.
    const m=original.dimensions,w=m.widthMm,d=m.depthMm,h=m.heightMm;
    const [x1,x2,x3,x4,x5]=original.panelEdgesMm;
    const y1=m.bodyTopMm,y2=m.bodyBottomMm,totalH=original.trimBounds.heightMm;
    const inset=Math.min(PROFILE.tabInsetMm,w/20);
    const radius=Math.min(PROFILE.tabRadiusMm,(w-2*inset)/4,m.tuckMm*.65);
    const dust=Math.min(PROFILE.dustMaxMm,d*PROFILE.dustDepthRatio,w*PROFILE.dustWidthRatio);
    const shoulder=Math.min(PROFILE.shoulderMm,d/14,dust/5);
    const relief=Math.min(PROFILE.reliefMm,dust/5);
    const step=Math.min(.5,d/40);
    const corner=Math.min(PROFILE.dustCornerMm,dust/3,d/6);
    const bevel=Math.min(m.glueMm*Math.tan(PROFILE.glueBevelDegrees*Math.PI/180),h/4);
    const taper=(dust-shoulder)*Math.tan(PROFILE.taperDegrees*Math.PI/180);
    function wing(left,top,mirror,bottom){
      let points=[vertex(0,0),vertex(shoulder,-shoulder),vertex(shoulder+Math.min(1,d/40),-dust),vertex(d-shoulder-taper,-dust,corner),vertex(d-shoulder,-shoulder-relief),vertex(d-step,-shoulder),vertex(d-step,0),vertex(d,0)];
      if(mirror)points=points.map(p=>vertex(d-p.x,p.y,p.r)).reverse();
      points=points.map(p=>vertex(left+p.x,top+(bottom?-p.y:p.y),p.r));
      return bottom?points.reverse():points;
    }
    const polygon=[
      vertex(0,y1+bevel),vertex(x1,y1),vertex(x1,m.tuckMm),
      vertex(x1+inset,m.tuckMm),vertex(x1+inset,0,radius),vertex(x2-inset,0,radius),
      vertex(x2-inset,m.tuckMm),vertex(x2,m.tuckMm),
      ...wing(x2,y1,false,false),vertex(x4,y1),...wing(x4,y1,true,false),
      ...wing(x4,y2,false,true),vertex(x4,totalH-m.tuckMm),
      vertex(x4-inset,totalH-m.tuckMm),vertex(x4-inset,totalH,radius),
      vertex(x3+inset,totalH,radius),vertex(x3+inset,totalH-m.tuckMm),vertex(x3,totalH-m.tuckMm),
      ...wing(x2,y2,true,true),vertex(x1,y2),vertex(0,y2-bevel)
    ];
    const segments=roundedPolygon(polygon),bounds=base.boundsOfSegments(segments);
    const cut=Object.freeze({id:'cut-outline',kind:'cut',segments,d:pathData(segments),bounds});
    // Keep the nominal price envelope explicit and stable; no silently added
    // thickness compensation or substituted Pacdora/press production dimensions.
    if(bounds.minX!==0||bounds.minY!==0||bounds.widthMm!==original.trimBounds.widthMm||bounds.heightMm!==original.trimBounds.heightMm)throw new RangeError('ขอบแม่แบบไม่สอดคล้องกับมิติอ้างอิง');
    const faces=buildFaces(segments,m,original.panelEdgesMm,totalH);
    return Object.freeze({...original,id:ID,version:VERSION,cuts:Object.freeze([cut]),trimBounds:bounds,faces,
      dimensions:Object.freeze({...m,dustDepthMm:dust,tabInsetMm:inset,tabRadiusMm:radius,dustCornerMm:corner,shoulderMm:shoulder,reliefMm:relief,taperDegrees:PROFILE.taperDegrees,glueBevelMm:bevel}),
      profile:PROFILE,productionValidated:false,canExportProduction:false,
      notice:'แม่แบบฝาเสียบมิติอ้างอิง พัฒนาขึ้นเองพร้อมบ่าปีกและมุมโค้ง ต้องตรวจความหนา การประกอบ และแม่แบบก่อนผลิต แนวเผื่อพิมพ์ที่แสดงเป็นตัวอย่าง ไม่ใช่ไฟล์ผลิต Pacdora'
    });
  }
  return Object.freeze({ID,VERSION,PROFILE,DEFAULTS:base.DEFAULTS,LIMITS:base.LIMITS,build,boundsOfSegments:base.boundsOfSegments});
});

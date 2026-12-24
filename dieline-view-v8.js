(function(root,factory){
  'use strict';
  if(typeof module!=='undefined'&&module.exports)module.exports=factory();
  else root.GoDielineView=factory();
})(typeof window==='undefined'?globalThis:window,function(){
  'use strict';
  const COLORS=Object.freeze({cut:'#7866b5',fold:'#d58b55',bleed:'#72aaa0',dimension:'#4c7fa2',paper:'#fff'});
  const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const number=value=>new Intl.NumberFormat('en-US',{maximumFractionDigits:6,useGrouping:false}).format(value);
  function render(geometry,prefix='main'){
    if(!geometry?.model)return '';
    const model=geometry.model,b=model.trimBounds,print=model.printBounds,m=model.dimensions;
    const longest=Math.max(b.widthMm,b.heightMm),font=Math.max(3.2,longest/35);
    const margin=font*2.2,stroke=longest/600;
    const marker='dimension-'+prefix.replace(/[^a-z0-9_-]/gi,'');
    const line=(x1,y1,x2,y2,attrs='')=>'<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" vector-effect="non-scaling-stroke" '+attrs+'/>';
    const text=(x,y,label,attrs='')=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" dominant-baseline="central" stroke="none" '+attrs+'>'+escape(label)+'</text>';
    const path=(item,kind,attrs='')=>'<path data-path-kind="'+kind+'" data-path-id="'+escape(item.id)+'" d="'+escape(item.d)+'" '+attrs+'/>';
    const arrows='marker-start="url(#'+marker+')" marker-end="url(#'+marker+')"';
    let svg='<svg class="dieline-svg dieline-cad" data-template-id="'+escape(model.id)+'" style="--dieline-font:'+font+'px" xmlns="http://www.w3.org/2000/svg" viewBox="'+(print.minX-margin)+' '+(print.minY-margin)+' '+(print.widthMm+margin*2)+' '+(print.heightMm+margin*2)+'" role="img" aria-label="แบบกางฝาเสียบ ขนาดกล่อง '+number(m.widthMm)+' × '+number(m.depthMm)+' × '+number(m.heightMm)+' มิลลิเมตร ขนาดกาง '+number(b.widthMm)+' × '+number(b.heightMm)+' มิลลิเมตร">';
    svg+='<defs><marker id="'+marker+'" viewBox="0 0 8 8" refX="8" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse" markerUnits="strokeWidth"><path d="M 0 0 L 8 4 L 0 8 Z" fill="'+COLORS.dimension+'"/></marker></defs>';
    // A uniform preview envelope is painted as two nested round stroke buffers.
    // It follows the actual cut geometry. It is NOT a vendor bleed contour or
    // a downloadable production offset. Grouping still uses printBounds.
    svg+='<g class="bleed-preview" data-bleed-preview="uniform-envelope" fill="'+COLORS.paper+'" stroke-linejoin="round" aria-hidden="true">';
    for(const cut of model.cuts){
      if(m.bleedMm>0){svg+=path(cut,'bleed-envelope','stroke="'+COLORS.bleed+'" stroke-width="'+(2*m.bleedMm+stroke)+'"');svg+=path(cut,'bleed-infill','stroke="'+COLORS.paper+'" stroke-width="'+Math.max(0,2*m.bleedMm-stroke)+'"');}
    }
    svg+='</g><g fill="'+COLORS.paper+'" stroke="'+COLORS.cut+'" stroke-width="1.05" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round">';
    for(const cut of model.cuts)svg+=path(cut,'cut','vector-effect="non-scaling-stroke"');
    svg+='</g><g fill="none" stroke="'+COLORS.fold+'" stroke-width=".8" stroke-linecap="round">';
    for(const fold of model.folds)svg+=path(fold,'fold','vector-effect="non-scaling-stroke"');
    svg+='</g>';
    const measures=[];
    function horizontal(panel,label,y,id){
      const labelWidth=font*(label.length*.48+1.4),mid=panel.x+panel.widthMm/2;
      // Unusually narrow faces move their dimension outside the body instead
      // of silently hiding a dimension or squeezing text over another face.
      const inside=panel.widthMm>labelWidth+font*1.8;
      const position=inside?y:print.minY-font*(id==='width'?1.35:.1);
      const gap=Math.min(labelWidth/2,panel.widthMm*.28);
      let content='';
      if(inside){content+=line(panel.x,position,mid-gap,position,'marker-start="url(#'+marker+')"')+line(mid+gap,position,panel.x+panel.widthMm,position,'marker-end="url(#'+marker+')"')+text(mid,position,label);}
      else{content+=line(panel.x,position,panel.x+panel.widthMm,position,arrows)+text(mid,position-font*.8,label);}
      measures.push('<g class="cad-dimension" data-dimension="'+id+'">'+content+'</g>');
    }
    const front=model.panels[0],side=model.panels[1],back=model.panels[2];
    horizontal(front,number(m.widthMm)+' mm',front.y+front.heightMm*.73,'width');
    horizontal(side,number(m.depthMm)+' mm',side.y+side.heightMm*.25,'depth');
    const heightLabel=number(m.heightMm)+' mm',labelWidth=font*(heightLabel.length*.48+1.4);
    const heightInside=back.widthMm>labelWidth+font&&back.heightMm>font*3;
    const hx=heightInside?back.x+back.widthMm*.75:print.maxX+font*.8;
    const midY=back.y+back.heightMm/2,gap=font*.85;
    let height=line(hx,back.y,hx,midY-gap,'marker-start="url(#'+marker+')"')+line(hx,midY+gap,hx,back.y+back.heightMm,'marker-end="url(#'+marker+')"');
    height+=text(hx,midY,heightLabel,heightInside?'':'transform="rotate(90 '+hx+' '+midY+')"');
    measures.push('<g class="cad-dimension" data-dimension="height">'+height+'</g>');
    svg+='<g class="cad-measurements" fill="'+COLORS.dimension+'" stroke="'+COLORS.dimension+'" stroke-width=".75" style="font-weight:300">'+measures.join('')+'</g></svg>';
    return svg;
  }
  return Object.freeze({COLORS,render});
});

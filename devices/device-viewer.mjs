import {showProductPhoto} from './product-photo-render.mjs?v=applepairs1';
const ports = {
  'Surface Laptop Go 2':'surface-laptop-go-2-side.png',
  'Surface Laptop Go 3':'surface-laptop-go-3-side.png',
  'Surface Laptop Go':'3355bc58-92b6-992e-2125-73dab966f563.png',
  'Surface Laptop 4':'surface-laptop-4-port-callout.png'
};

export function deviceViewer(product, model, documentation) {
  const viewer=document.createElement('section');
  viewer.className='device-viewer';
  const stage=document.createElement('div'), photo=document.createElement('img');
  stage.className='device-stage';
  photo.draggable=false;
  const fallback=document.createElement('span');fallback.className='device-photo-fallback';fallback.textContent='Product image unavailable';fallback.hidden=true;
  stage.append(photo,fallback);
  viewer.append(stage);
  const angles=[['Front',product.image]];
  if(ports[product.name])angles.push(['Ports','https://support.microsoft.com/en-us/surface/media/'+ports[product.name]]);
  let current=0, start;
  function show(index){
    current=(index+angles.length)%angles.length;
    const angleIndex=current,[label,url]=angles[current];
    photo.hidden=false;fallback.hidden=true;
    photo.alt=model+' · '+label;
    showProductPhoto(photo,angleIndex===0?product:{image:url},()=>{if(current===angleIndex){photo.hidden=true;fallback.hidden=false;}});
  }
  if(angles.length>1){
    stage.tabIndex=0;
    stage.classList.add('rotatable');
    stage.setAttribute('aria-label','Drag or use arrow keys to change view');
    const controls=document.createElement('div');
    controls.className='device-angles';
    angles.forEach(([name],index)=>{
      const button=document.createElement('button');
      button.type='button';
      button.textContent=name;
      button.onclick=()=>show(index);
      controls.append(button);
    });
    stage.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0)return;
      start=e.clientX;
      stage.setPointerCapture(e.pointerId);
    };
    stage.onpointerup=e=>{
      if(start!==undefined&&Math.abs(e.clientX-start)>24)show(current+1);
      start=undefined;
    };
    stage.onlostpointercapture=()=>{start=undefined};
    stage.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
      e.preventDefault();
      show(current+(e.key==='ArrowRight'?1:-1));
    };
    viewer.append(controls);
    const hint=document.createElement('p');
    hint.textContent='Drag to change view';
    viewer.append(hint);
  }
  if(documentation?.url){
    const specs=document.createElement('a');
    specs.href=documentation.url;
    specs.target='_blank';
    specs.rel='noopener noreferrer';
    specs.textContent='Manufacturer documentation · '+documentation.name;
    viewer.append(specs);
  }
  if(product.reference||/colors\./i.test(product.image)){const note=document.createElement('small');note.textContent=product.identifierReference?'Photo follows recorded model number; entered name differs':product.chassis?'Chassis example · exact form factor not recorded':product.family?'Family example · exact model not recorded':'Model reference photo · actual unit may vary';viewer.append(note);}
  show(0);
  return viewer;
}

export const deviceViewerStyles=`
 .device-viewer{padding:6px 0;margin-bottom:12px;display:grid;gap:6px}
.device-stage{max-width:540px;height:clamp(180px,38vw,310px);background:#315b83;border-radius:10px;overflow:hidden;isolation:isolate;display:grid;place-items:center;padding:4px;box-sizing:border-box}
.device-photo-fallback{color:#d6e8f9;font-size:13px;text-align:center}
.device-stage [hidden]{display:none!important}
.device-stage img{display:block;width:100%;height:100%;min-width:0;min-height:0;object-fit:contain;object-position:center;mix-blend-mode:multiply;filter:brightness(1.28);user-select:none;pointer-events:none}
.device-stage img.photo-cutout{mix-blend-mode:normal;filter:none}
.device-stage.rotatable{cursor:grab;touch-action:pan-y}
.device-stage.rotatable:active{cursor:grabbing}
.device-angles{display:flex;gap:8px;margin:8px 0}
`;

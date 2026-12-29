// Branch map coordinates: directory GPS takes precedence; otherwise city-center only.
// No inventory, branch names, addresses or employee details are sent to the tile service.
const cities={
 'atlanta ga':[33.749,-84.388],'austell ga':[33.812,-84.634],'norcross ga':[33.941,-84.214],
 'austin tx':[30.267,-97.743],'baton rouge la':[30.451,-91.187],'birmingham al':[33.519,-86.81],
 'charlotte nc':[35.227,-80.843],'charleston sc':[32.777,-79.931],'north charleston sc':[32.854,-79.974],
 'chesapeake va':[36.768,-76.287],'newport news va':[37.087,-76.473],'norfolk va':[36.851,-76.286],
 'cincinnati oh':[39.103,-84.512],'columbus oh':[39.9612,-82.9988],'dallas tx':[32.777,-96.797],'fort worth tx':[32.755,-97.33],
 'irving tx':[32.814,-96.95],'houston tx':[29.76,-95.37],'indianapolis in':[39.768,-86.158],
 'little rock ar':[34.746,-92.29],'north little rock ar':[34.77,-92.267],
 'memphis tn':[35.149,-90.049],'mobile al':[30.695,-88.04],'omaha ne':[41.257,-95.995],
 'raleigh nc':[35.78,-78.639],'san antonio tx':[29.425,-98.494],'springfield mo':[37.209,-93.292],
 'st louis mo':[38.627,-90.199],'saint louis mo':[38.627,-90.199],'fairview heights il':[38.588,-89.99],
 'new orleans la':[29.951,-90.071],'harahan la':[29.94,-90.203],'metairie la':[29.984,-90.153],
 'kenner la':[29.994,-90.241],'jefferson la':[29.967,-90.155],
 'huntsville al':[34.73,-86.586],'kansas city mo':[39.1,-94.58],'kansas city ks':[39.115,-94.626],
 'knoxville tn':[35.96,-83.92],'lansdale pa':[40.241,-75.284],'philadelphia pa':[39.952,-75.165],
 'pensacola fl':[30.421,-87.217],'richmond va':[37.541,-77.436],'rocky mount nc':[35.939,-77.795],
 'jackson ms':[32.299,-90.184],'flowood ms':[32.309,-90.138],'nashville tn':[36.163,-86.782],
 'tulsa ok':[36.154,-95.993],'oklahoma city ok':[35.468,-97.516],'denver co':[39.739,-104.99],
 'greenville sc':[34.852,-82.394],'columbia sc':[34.001,-81.035],'chattanooga tn':[35.045,-85.31],
 'baltimore md':[39.29,-76.612],'jacksonville fl':[30.332,-81.656],'tampa fl':[27.951,-82.457],
 'doraville ga':[33.9053,-84.2739],'west chester oh':[39.3529,-84.3647],'lenexa ks':[38.9661,-94.7339],
 'loxley al':[30.61825,-87.75305],'portsmouth va':[36.83543,-76.29827],'glen allen va':[37.66598,-77.50637],
 'shreveport la':[32.46389,-93.79444],
 'portland me':[43.659,-70.256],'portland or':[45.515,-122.678],'springdale ar':[36.186,-94.129]
};
const states={'alabama':'al','arkansas':'ar','colorado':'co','florida':'fl','georgia':'ga','illinois':'il','indiana':'in','kansas':'ks','louisiana':'la','maryland':'md','maine':'me','mississippi':'ms','missouri':'mo','nebraska':'ne','north carolina':'nc','ohio':'oh','oklahoma':'ok','oregon':'or','pennsylvania':'pa','south carolina':'sc','tennessee':'tn','texas':'tx','virginia':'va'};
const norm=s=>String(s||'').toLowerCase().replace(/[.]/g,'').trim().replace(/\s+/g,' ');
export function branchPosition(values){
  const rawLat=String(values.Latitude??'').trim(),rawLon=String(values.Longitude??'').trim(),lat=Number(rawLat),lon=Number(rawLon);
  if(rawLat&&rawLon&&Number.isFinite(lat)&&Number.isFinite(lon)&&lat>=18&&lat<=72&&lon>=-180&&lon<=-60)return {lat,lon,approx:false};
  const state=norm(values.State),city=norm(values.City),point=cities[city+' '+(states[state]||state)];
  return point?{lat:point[0],lon:point[1],approx:true}:null;
}
export function project(lat,lon,z){
  const size=256*2**z,r=Math.max(-85,Math.min(85,lat))*Math.PI/180;
  return [(lon+180)/360*size,(1-Math.asinh(Math.tan(r))/Math.PI)/2*size];
}
// Fit the complete active network at the closest usable integer tile zoom.
export function fitBranchView(points,width,height,maxZoom=5){
  if(!points.length)return {z:3,center:project(39.5,-98.35,3)};
  const padX=Math.min(86,Math.max(42,width*.11)),padY=Math.min(74,Math.max(42,height*.13));
  for(let z=maxZoom;z>=2;z--){
    const xy=points.map(p=>project(p.lat,p.lon,z));
    const xs=xy.map(p=>p[0]),ys=xy.map(p=>p[1]);
    const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
    if(z===2||(maxX-minX+2*padX<=width&&maxY-minY+2*padY<=height))
      return {z,center:[(minX+maxX)/2,(minY+maxY)/2]};
  }
}
// Keep each branch separately clickable. Offset labels only when their visual
// boxes collide, and connect the displaced label to the original map point.
export function spreadBranchPins(points,width,height){
  const placed=[],gap=5,halfH=16;
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
  for(const p of points){
    const halfW=Math.max(16,Math.ceil((String(p.label).length*8+22)/2));
    const minX=halfW+3,maxX=Math.max(minX,width-halfW-3);
    const minY=halfH+3,maxY=Math.max(minY,height-halfH-22);
    const candidates=[],seen=new Set();
    const add=(x,y)=>{x=clamp(x,minX,maxX);y=clamp(y,minY,maxY);const k=Math.round(x)+','+Math.round(y);if(!seen.has(k)){seen.add(k);candidates.push({x,y,cost:(x-p.px)**2+(y-p.py)**2})}};
    add(p.px,p.py);
    const limit=Math.hypot(width,height);
    for(let radius=20;radius<=limit;radius+=18){
      const count=Math.max(8,Math.ceil(2*Math.PI*radius/22));
      for(let i=0;i<count;i++){const a=i*2*Math.PI/count;add(p.px+Math.cos(a)*radius,p.py+Math.sin(a)*radius);}
      if(candidates.some(c=>!placed.some(q=>Math.abs(c.x-q.x)<halfW+q.halfW+gap&&Math.abs(c.y-q.y)<halfH+q.halfH+gap)))break;
    }
    candidates.sort((a,b)=>a.cost-b.cost);
    const valid=candidates.find(c=>!placed.some(q=>Math.abs(c.x-q.x)<halfW+q.halfW+gap&&Math.abs(c.y-q.y)<halfH+q.halfH+gap));
    const best=valid||candidates[0]||{x:p.px,y:p.py};
    placed.push({...p,x:best.x,y:best.y,halfW,halfH});
  }
  return placed;
}
export function mountBranchMap(host,entries,{node,onSelect,tileUrl='https://tile.openstreetmap.org/{z}/{x}/{y}.png'}){
  const section=node('section','','branch-map-panel'),header=node('div','','branch-map-tools'),viewport=node('div','','branch-map-viewport');
  const status=node('p'),info=node('div','','branch-map-info'),chooser=node('select');
  const plus=node('button','+'),minus=node('button','−'),reset=node('button','United States');
  for(const b of [plus,minus,reset])b.type='button';
  plus.setAttribute('aria-label','Zoom in');minus.setAttribute('aria-label','Zoom out');chooser.setAttribute('aria-label','Choose a mapped location');
  const mapped=entries.map(e=>({...e,point:branchPosition(e.branch.values)})).filter(e=>e.point);
  chooser.append(new Option('Select a location',''),...mapped.map((e,i)=>new Option(e.branch.branchName+' ('+(e.branch.code||'location')+') · '+e.count+' assets',String(i))));
  header.append(node('h3','United States locations'),chooser,minus,plus,reset);
  viewport.tabIndex=0;viewport.setAttribute('aria-label','Interactive location map. Arrow keys pan; plus and minus zoom.');
  const layer=node('div','','branch-map-layer'),pins=node('div','','branch-map-pins'),tip=node('div','','branch-map-tooltip');
  tip.hidden=true;tip.setAttribute('role','tooltip');viewport.append(layer,pins,tip);
  const credit=node('a','© OpenStreetMap contributors','branch-map-credit');credit.href='https://www.openstreetmap.org/copyright';credit.target='_blank';credit.rel='noopener';viewport.append(credit);
  const report=node('a','Report map issue');report.href='https://www.openstreetmap.org/fixthemap';report.target='_blank';report.rel='noopener';status.append(node('span',mapped.length+' mapped · '+(entries.length-mapped.length)+' without coordinates · Nearby labels may be offset for readability; lines show their map position. City-center pins are approximate. '),report);
  section.append(header,viewport,info,status);host.append(section);
  let z=3,center=project(39.5,-98.35,z),selected=null,drag=null,first=true,overview=true;
  function fit(){const view=fitBranchView(mapped.map(e=>e.point),viewport.clientWidth,viewport.clientHeight);z=view.z;center=view.center;overview=true;}
  function draw(){
    const w=viewport.clientWidth,h=viewport.clientHeight;if(!w||!h)return;
    const n=2**z,size=n*256;center[0]=Math.max(0,Math.min(size,center[0]));center[1]=Math.max(0,Math.min(size,center[1]));
    const left=center[0]-w/2,top=center[1]-h/2;
    tip.hidden=true;layer.replaceChildren();pins.replaceChildren();
    for(let ix=Math.floor(left/256);ix<=Math.floor((left+w)/256);ix++)for(let iy=Math.floor(top/256);iy<=Math.floor((top+h)/256);iy++){
      if(ix<0||ix>=n||iy<0||iy>=n)continue;
      const img=node('img');img.alt='';img.draggable=false;img.referrerPolicy='origin';img.src=tileUrl.replace('{z}',z).replace('{x}',ix).replace('{y}',iy);
      img.style.left=(ix*256-left)+'px';img.style.top=(iy*256-top)+'px';layer.append(img);
    }
    const visible=mapped.flatMap((e,i)=>{const [x,y]=project(e.point.lat,e.point.lon,z),px=x-left,py=y-top;return (px<0||py<0||px>w||py>h)?[]:[{e,i,px,py,label:e.branch.code||e.branch.branchName}]});
    const arranged=spreadBranchPins(visible,w,h);
    for(const p of arranged){
      const dx=p.x-p.px,dy=p.y-p.py,dist=Math.hypot(dx,dy);
      if(dist>4){
        const line=node('span');line.setAttribute('aria-hidden','true');
        line.style.cssText='position:absolute;pointer-events:none;left:'+p.px+'px;top:'+p.py+'px;width:'+dist+'px;height:2px;background:#174370;box-shadow:0 0 1px white;transform-origin:0 50%;transform:rotate('+Math.atan2(dy,dx)+'rad)';
        const dot=node('span');dot.setAttribute('aria-hidden','true');dot.style.cssText='position:absolute;left:'+p.px+'px;top:'+p.py+'px;width:7px;height:7px;border:1px solid white;border-radius:50%;background:#174370;transform:translate(-50%,-50%)';
        pins.append(line,dot);
      }
    }
    for(const {x,y,i,e,label} of arranged){
      const b=node('button',label,'branch-map-pin');b.type='button';
      b.style.left=x+'px';b.style.top=y+'px';
      const description=e.branch.branchName+' · '+e.count+' '+(e.count===1?'asset':'assets');
      b.title=description;b.setAttribute('aria-label',description+(e.branch.branchName===label?'':' · '+label));b.setAttribute('aria-pressed',String(selected===i));
      const show=()=>{tip.textContent=description;tip.hidden=false;const half=tip.offsetWidth/2+6;tip.style.left=Math.max(half,Math.min(w-half,x))+'px';tip.style.top=(y<60?y+21:y-21)+'px';tip.classList.toggle('below',y<60);};
      const hide=()=>{tip.hidden=true;};b.addEventListener('pointerenter',show);b.addEventListener('pointerleave',hide);b.addEventListener('focus',show);b.addEventListener('blur',hide);
      b.onclick=()=>select(i);pins.append(b);
    }
    plus.disabled=z>=15;minus.disabled=z<=2;
  }
  function zoom(next){overview=false;const value=Math.max(2,Math.min(15,next)),scale=2**(value-z);center=center.map(v=>v*scale);z=value;draw();}
  function select(i){
    const e=mapped[i];if(!e)return;selected=i;chooser.value=String(i);
    tip.hidden=true;draw();
    const b=node('button','Go to location card');b.type='button';b.onclick=()=>onSelect(e);
    info.replaceChildren(node('strong',e.branch.branchName+' · '+e.count+' '+(e.count===1?'asset':'assets')),node('span','Choose View equipment or Details on the highlighted card.'),b);
    onSelect(e);
  }
  plus.onclick=()=>zoom(z+1);minus.onclick=()=>zoom(z-1);
  reset.onclick=()=>{fit();chooser.value='';selected=null;info.replaceChildren();draw()};
  chooser.onchange=()=>{if(chooser.value!=='')select(Number(chooser.value));else reset.onclick()};
  viewport.onkeydown=e=>{if(e.target!==viewport)return;const offset={ArrowLeft:[-100,0],ArrowRight:[100,0],ArrowUp:[0,-100],ArrowDown:[0,100]}[e.key];if(offset){e.preventDefault();overview=false;center=center.map((v,i)=>v+offset[i]);draw()}else if(['+','=','-'].includes(e.key)){e.preventDefault();zoom(z+(e.key==='-'?-1:1))}};
  viewport.onpointerdown=e=>{if(e.target.closest('button,a'))return;drag={x:e.clientX,y:e.clientY,id:e.pointerId};viewport.setPointerCapture(e.pointerId)};
  viewport.onpointerup=e=>{if(!drag||e.pointerId!==drag.id)return;overview=false;center=[center[0]+drag.x-e.clientX,center[1]+drag.y-e.clientY];drag=null;draw()};
  viewport.onpointercancel=()=>{drag=null};
  const resize=new ResizeObserver(()=>{if(!section.isConnected){resize.disconnect();return}if(first&&viewport.clientWidth){first=false;reset.onclick()}else {if(overview)fit();draw()}});resize.observe(viewport);
  requestAnimationFrame(()=>{if(first&&viewport.clientWidth){first=false;reset.onclick()}});
}

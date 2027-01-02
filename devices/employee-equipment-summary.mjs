// Private, on-demand employee summary. No asset writes or mail-send operations.
const clean=v=>String(v??'').trim();
const phone=v=>clean(v).replace(/\D/g,'').replace(/^1(?=\d{10}$)/,'');
const serial=v=>clean(v).toUpperCase();
const imei=v=>/^\d{15}$/.test(clean(v))?clean(v):'';
export const safeRecipient=v=>/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@tritonstone\.com$/i.test(clean(v))?clean(v):'';
const unavailable=reason=>({label:'Usage unverified',tone:'unknown',detail:reason,low:false});
export function usageFor(record,billing,all,now=Date.now()){
  const p=phone(record.phone),i=imei(record.imei),s=serial(record.serial);
  if(!p&&!i)return {label:'No cellular line recorded',tone:'neutral',detail:'Wi-Fi and device activity are not measured by carrier reports.',low:false};
  if(!billing||billing.shifted)return unavailable(billing?.shifted?'Carrier three-month column labels need confirmation.':'Three-month carrier report unavailable.');
  if(!/^\d{10}$/.test(p)||!i)return unavailable('Exact phone and IMEI are required.');
  if(all.filter(r=>phone(r.phone)===p).length!==1||all.filter(r=>imei(r.imei)===i).length!==1)return unavailable('Duplicate inventory identifier.');
  const pm=billing.lines.filter(l=>phone(l.number)===p),im=billing.lines.filter(l=>l.imeis.includes(i));
  if(pm.length!==1||im.length!==1||pm[0]!==im[0]||(s&&pm[0].serial&&serial(pm[0].serial)!==s))return unavailable('Carrier line or device match needs confirmation.');
  const l=pm[0],t=Date.parse(l.cycle);
  if(!Number.isFinite(t)||t>now+86400000||now-t>45*86400000)return unavailable('Three-month report is out of date.');
  const [d,v,m]=l.usage;
  if(![d,v,m].every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0))return unavailable('One or more usage metrics are missing.');
  const zero=d===0&&v===0&&m===0,low=d<0.5&&v<=1&&m<=1;
  return {label:zero?'No reported cellular use':low?'Low cellular utilization':'Cellular activity reported',tone:low?'low':'good',low,detail:d.toFixed(2)+' GB · '+v+' voice min · '+m+' texts / month',cycle:l.cycle};
}
export function emailText(name,items){
  const first=clean(name).split(/\s+/)[0]||'there';
  const lines=items.map(x=>'• '+x.name+(x.tag?' (asset '+x.tag+')':'')+' — '+x.management+(x.carrier?'; '+x.carrier:'')+'; '+x.usage.label+(x.usage.cycle?' ('+x.usage.detail+')':'')+'.'+(x.last?' Last device check-in: '+x.last+'.':''));
  const low=items.filter(x=>x.usage.low).map(x=>x.name);
  return ['Hi '+first+',','','My name is Todd Humphrey, and I work with Melissa in the IT department. We are reviewing our equipment inventory to ensure each assigned device is still needed for day-to-day operations.','','Our records currently show '+items.length+' assigned device'+(items.length===1?'':'s')+':','',...lines,'',low.length?'The carrier report indicates limited or no cellular activity for '+low.join(', ')+'. If you no longer need '+(low.length===1?'this device':'these devices')+' for your work, please let me know so we can coordinate a return to IT. If you use Wi-Fi or have another business need, please let us know.':'Please let us know whether you still need each device for your work and whether any may be returned to IT.','', 'The attached summary reflects our available records. Cellular usage is a three-month monthly average, not total device use; check-ins do not measure time spent using a device.','', 'Thank you for your help,','Todd Humphrey','IT Department | Triton Stone Group'].join('\r\n');
}
const base64=value=>{const bytes=new TextEncoder().encode(value);let s='';for(const b of bytes)s+=String.fromCharCode(b);return btoa(s);};
const fold64=s=>s.match(/.{1,76}/g)?.join('\r\n')||'';
export function draftEml(to,subject,body,png){
  const boundary='triton_equipment_'+Math.random().toString(36).slice(2);
  return ['X-Unsent: 1','MIME-Version: 1.0',...(safeRecipient(to)?['To: '+safeRecipient(to)]:[]),'Subject: =?UTF-8?B?'+base64(subject.replace(/[\r\n]/g,' '))+'?=','Content-Type: multipart/mixed; boundary="'+boundary+'"','','--'+boundary,'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',fold64(base64(body)),'--'+boundary,'Content-Type: image/png; name="equipment-summary.png"','Content-Disposition: attachment; filename="equipment-summary.png"','Content-Transfer-Encoding: base64','',fold64(png.split(',')[1]||''),'--'+boundary+'--',''].join('\r\n');
}
function download(content,name,type){
  const u=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),30000);
}
const loadImage=src=>new Promise(resolve=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>resolve(null);img.src=src;setTimeout(()=>resolve(null),4000);});
function lines(ctx,str,width){
  const out=[];let line='';for(const word of clean(str).split(/\s+/)){if(line&&ctx.measureText(line+' '+word).width>width){out.push(line);line=word;}else line+=(line?' ':'')+word;}if(line)out.push(line);return out;
}
function contain(ctx,img,x,y,w,h){
  if(!img?.naturalWidth)return false;
  const scale=Math.min(w/img.naturalWidth,h/img.naturalHeight);
  ctx.drawImage(img,x+(w-img.naturalWidth*scale)/2,y+(h-img.naturalHeight*scale)/2,img.naturalWidth*scale,img.naturalHeight*scale);return true;
}
async function makeGraphic(name,items){
  const logo=await loadImage(new URL('../assets/triton-wordmark.png',import.meta.url).href);
  const cvs=document.createElement('canvas');cvs.width=1200;
  const c=cvs.getContext('2d');c.font='600 30px Arial';
  const heights=items.map(a=>Math.max(270,220+lines(c,a.name,820).length*40+lines(c,a.usage.detail,820).length*32+lines(c,a.management+(a.last?' · Last check-in '+a.last:'')+(a.carrier?' · '+a.carrier:''),820).length*30));
  cvs.height=280+heights.reduce((a,b)=>a+b+16,0)+110;
  const draw=(s,x,y,size=26,color='#d1deed',weight=400)=>{c.font=weight+' '+size+'px Arial';c.fillStyle=color;c.fillText(s,x,y);};
  const wrap=(s,x,y,width,size,color,weight=400)=>{c.font=weight+' '+size+'px Arial';for(const line of lines(c,s,width)){draw(line,x,y,size,color,weight);y+=size+8;}return y;};
  const rect=(x,y,w,h,fill,r=20)=>{c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();};
  c.fillStyle='#071523';c.fillRect(0,0,cvs.width,cvs.height);
  rect(34,30,310,88,'#ffffff',14);
  if(!contain(c,logo,48,41,282,65))draw('TRITON STONE',50,83,30,'#163c58',700);
  draw('IT ASSET RECONCILIATION',378,79,25,'#5fb9e8',700);
  wrap(name,40,173,1110,46,'#ffffff',700);
  draw(items.length+' assigned devices  •  '+new Date().toLocaleDateString('en-US'),40,223,25,'#b5c7d7');
  draw('THREE-MONTH CELLULAR USAGE  |  DEVICE MANAGEMENT',40,260,20,'#77ccef',700);
  let y=280;
  for(let k=0;k<items.length;k++){
    const a=items[k],h=heights[k],accent=a.usage.tone==='low'?'#f6b85b':a.usage.tone==='good'?'#52d4a0':'#9aacc0';
    rect(34,y,1132,h,'#112b40');rect(34,y,7,h,accent,3);
    rect(54,y+20,208,h-40,'#0b2031',14);
    let pictured=false;
    if(a.photo){try{const test=document.createElement('canvas');test.width=test.height=1;const t=test.getContext('2d');t.drawImage(a.photo,0,0,1,1);t.getImageData(0,0,1,1);pictured=contain(c,a.photo,65,y+26,186,h-52);}catch{}}
    if(!pictured){draw(a.type||'Equipment',70,y+h/2,20,'#a1b8cc',600);}
    let top=wrap(a.name,286,y+40,850,31,'#ffffff',700);
    top=wrap('Asset '+(a.tag||'not recorded')+(a.line?' · Line ending '+a.line:''),286,top+4,846,22,'#a3b9cb');
    top=wrap(a.usage.label,286,top+8,846,27,accent,700);
    top=wrap(a.usage.detail,286,top+2,846,23,'#d7e3ee');
    top=wrap((a.usage.cycle?'Bill cycle '+a.usage.cycle+' · ':'')+a.management+(a.last?' · Last check-in '+a.last:'')+(a.carrier?' · '+a.carrier:''),286,top+2,846,21,'#b5c7d7');
    y+=h+16;
  }
  wrap('Carrier figures are three-month monthly averages, not screen time or Wi-Fi activity. Model photos are references. Missing or stale records are not evidence of non-use.',40,y+24,1110,21,'#a4b8ca');
  return cvs.toDataURL('image/png');
}
export async function renderEmployeeSummary(root,{name,email,items}){
  const el=(tag,txt='')=>{const e=document.createElement(tag);e.textContent=txt;return e;};
  const subject='IT equipment reconciliation — '+name;
  const draft=emailText(name,items),png=await makeGraphic(name,items);
  if(!root.isConnected)return;
  root.replaceChildren();root.style.cssText='padding:16px;border:1px solid #416581;border-radius:12px;margin:12px 0;background:#102438;color:#e4eef7';
  const h=el('h3','Employee equipment summary');root.append(h);
  const image=el('img');image.src=png;image.alt='Equipment summary for '+name;image.style.cssText='display:block;width:100%;max-width:850px;height:auto;margin:12px auto;border-radius:8px';root.append(image);
  const lbl=el('label','To (verify before opening Outlook)');const address=el('input');address.type='email';address.value=safeRecipient(email);address.placeholder='Enter verified Triton employee email';address.style.cssText='width:100%;box-sizing:border-box;margin:6px 0';lbl.append(address);root.append(lbl);
  const bodyLabel=el('label','Email draft (editable)');const body=el('textarea');body.value=draft;body.rows=10;body.style.cssText='width:100%;box-sizing:border-box;resize:vertical;margin:6px 0';bodyLabel.append(body);root.append(bodyLabel);
  const actions=el('div');actions.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin-top:8px';
  const button=(label,fn)=>{const b=el('button',label);b.type='button';b.onclick=fn;actions.append(b);return b;};
  button('Download summary PNG',()=>{const a=el('a');a.href=png;a.download='equipment-summary.png';a.click();});
  button('Open Outlook draft (.eml)',()=>{if(!safeRecipient(address.value)){address.setCustomValidity('Enter a verified @tritonstone.com recipient.');address.reportValidity();address.focus();return;}download(draftEml(address.value,subject,body.value,png),'equipment-summary.eml','message/rfc822');});
  button('Open Outlook web composer',()=>{if(!safeRecipient(address.value)){address.setCustomValidity('Enter a verified @tritonstone.com recipient.');address.reportValidity();address.focus();return;}const url=new URL('https://outlook.office.com/mail/deeplink/compose');url.search=new URLSearchParams({to:address.value,subject,body:body.value});window.open(url.href,'_blank','noopener,noreferrer');});
  root.append(actions,el('p','Nothing is sent. Open the downloaded .eml in Outlook to review the draft with its image attached. For Outlook on the web, download the PNG and attach it to the opened composer yourself.'));
  address.oninput=()=>address.setCustomValidity('');address.required=true;address.pattern='[^\\s@]+@tritonstone\\.com';
}

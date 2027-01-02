// Private, on-demand employee summary. No asset writes or mail-send operations.
const clean=v=>String(v??'').trim();
const phone=v=>clean(v).replace(/\D/g,'').replace(/^1(?=\d{10}$)/,'');
const serial=v=>clean(v).toUpperCase();
const imei=v=>/^\d{15}$/.test(clean(v))?clean(v):'';
export const safeRecipient=v=>/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@tritonstone\.com$/i.test(clean(v))?clean(v):'';
export const EQUIPMENT_REVIEW_CC='mthomas@tritonstone.com';
// Utilization review calendar: stores confirmed completed reviews only, never sends email.
const DAY=86400000;
const eastern=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
export const reviewDay=(now=Date.now())=>eastern.format(new Date(now));
const dayNumber=s=>/^\d{4}-\d{2}-\d{2}$/.test(String(s))&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(Date.parse(s+'T00:00:00Z')).toISOString().slice(0,10)===s?Date.parse(s+'T00:00:00Z')/DAY:null;
const dayString=n=>new Date(n*DAY).toISOString().slice(0,10);
export function reviewState(raw){
  if(raw==null)return {schema:'triton-utilization-review-v1',entries:{}};
  if(raw.schema!=='triton-utilization-review-v1'||!raw.entries||typeof raw.entries!=='object'||Array.isArray(raw.entries))throw Error('Invalid utilization review checkpoint.');
  return raw;
}
export function reviewSchedule({completed,assignment,now=Date.now()}={}){
  const today=reviewDay(now),n=dayNumber(today),c=dayNumber(completed),a=dayNumber(assignment);
  const base=c!==null&&c<=n?c:a!==null&&a<=n?a:null;
  if(base===null)return {state:'initial',label:'Initial review due',due:null,days:null,remaining:0};
  const days=n-base,remaining=90-days;
  return {state:remaining<0?'overdue':remaining===0?'due':remaining<=7?'upcoming':'current',label:remaining<0?'Overdue':remaining===0?'Due today':remaining<=7?'Upcoming':'Current',due:dayString(base+90),days,remaining};
}
export function assignmentBaseline(assets,events,nameKey){
  if(!assets.length)return null;
  const dates=assets.map(asset=>{
    if(!asset.key)return null;
    const changes=events.filter(e=>e.key===asset.key&&e.fields?.person&&Number.isFinite(Date.parse(e.at))).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
    const latest=changes[0];if(!latest||latest.fields.person.before==null||nameKey(latest.fields.person.after)!==nameKey(asset.person)||nameKey(latest.fields.person.before)===nameKey(asset.person))return null;
    return reviewDay(Date.parse(latest.at));
  });
  return dates.every(Boolean)?dates.sort()[0]:null;
}
export function completeReview(raw,key,today,actor){
  if(!key||!actor||dayNumber(today)===null)throw Error('A review date, employee and actor are required.');
  const state=reviewState(raw);return {...state,entries:{...state.entries,[key]:{completed:today,actor}}};
}

const formatData=d=>d===0?'0 GB':d<0.001?(d*1024*1024).toFixed(0)+' KB':d<1?(d*1024).toFixed(1)+' MB':d.toFixed(2)+' GB';
const unavailable=reason=>({label:'Usage unverified',tone:'unknown',detail:reason,low:false});
export function validate90DayReport(report,now=Date.now()){
  if(!report||report.schema!=='triton-att-90-day-v1'||!Array.isArray(report.lines)||!report.lines.length||report.lines.length>10000||!clean(report.source))throw Error('A valid AT&T historical report with source and line totals is required.');
  const start=Date.parse(report.start+'T00:00:00Z'),end=Date.parse(report.end+'T00:00:00Z'),days=(end-start)/86400000+1;
  if(!Number.isFinite(start)||!Number.isFinite(end)||new Date(start).toISOString().slice(0,10)!==report.start||new Date(end).toISOString().slice(0,10)!==report.end||!/^\d{4}-\d{2}-\d{2}$/.test(report.start)||!/^\d{4}-\d{2}-\d{2}$/.test(report.end)||days!==90||end>now+86400000||now-end>7*86400000)throw Error('Select a recent complete 90-day period (inclusive).');
  const seen=new Set();
  const lines=report.lines.map(l=>{
    const number=phone(l.number),hardware=imei(l.imei),usage=[l.dataGB,l.voiceMinutes,l.smsCount];
    if(!/^\d{10}$/.test(number)||!hardware||seen.has(number)||!(typeof usage[0]==='number'&&Number.isFinite(usage[0])&&usage[0]>=0))throw Error('Every report line needs a unique phone number, exact IMEI, and a verified data total.');
    seen.add(number);return {number,imei:hardware,serial:serial(l.serial),usage,voiceAndMessagingNote:clean(l.voiceAndMessagingNote)};
  });
  return {...report,lines};
}
export function usageFor(record,billing,all,now=Date.now(),report90=null){
  const p=phone(record.phone),i=imei(record.imei),s=serial(record.serial);
  if(p&&i&&report90){
    try{
      const report=validate90DayReport(report90,now),matches=report.lines.filter(l=>l.number===p&&l.imei===i&&(!s||!l.serial||s===l.serial));
      const distinct=all.filter(x=>phone(x.phone)===p).every(x=>imei(x.imei)===i)&&all.filter(x=>imei(x.imei)===i).every(x=>phone(x.phone)===p);
      if(matches.length===1&&distinct){
        const [d]=matches[0].usage,zero=d===0,low=d<1.5;
        return {label:zero?'No reported cellular use':low?'Low cellular utilization':'Cellular activity reported',tone:zero?'zero':low?'low':'good',low,dataGB:d,detail:formatData(d)+' / 90 days',cycle:report.start+' to '+report.end,exact90:true};
      }
    }catch{}
  }
  return threeMonthUsage(record,billing,all,now);
}
function threeMonthUsage(record,billing,all,now=Date.now()){
  const p=phone(record.phone),i=imei(record.imei),s=serial(record.serial);
  if(!p&&!i)return {label:'No cellular line recorded',tone:'neutral',detail:'Wi-Fi and device activity are not measured by carrier reports.',low:false};
  if(!billing||billing.shifted)return unavailable(billing?.shifted?'Carrier three-month column labels need confirmation.':'Three-month carrier report unavailable.');
  if(!/^\d{10}$/.test(p)||!i)return unavailable('Exact phone and IMEI are required.');
  if(all.filter(r=>phone(r.phone)===p).length!==1||all.filter(r=>imei(r.imei)===i).length!==1)return unavailable('Duplicate inventory identifier.');
  const pm=billing.lines.filter(l=>phone(l.number)===p),im=billing.lines.filter(l=>l.imeis.includes(i));
  if(pm.length!==1||im.length!==1||pm[0]!==im[0]||(s&&pm[0].serial&&serial(pm[0].serial)!==s))return unavailable('Carrier line or device match needs confirmation.');
  const l=pm[0],t=Date.parse(l.cycle);
  if(!Number.isFinite(t)||t>now+86400000||now-t>45*86400000)return unavailable('Three-month report is out of date.');
  const [d]=l.usage;
  if(!(typeof d==='number'&&Number.isFinite(d)&&d>=0))return unavailable('Cellular data total is missing.');
  const zero=d===0,low=d<0.5;
  return {label:zero?'No reported cellular use (3-month average)':low?'Low cellular utilization (3-month average)':'Cellular activity reported (3-month average)',tone:zero?'zero':low?'low':'good',low,dataGB:d,detail:formatData(d)+' / month',cycle:l.cycle,exact90:false};
}
export function emailText(name,items){
  const first=clean(name).split(/\s+/)[0]||'there';
  return ['Hi '+first+',','','IT is conducting a company-wide equipment review to ensure our assets are being utilized effectively.','','Please review your assigned equipment shown above and confirm which devices you still need for your day-to-day responsibilities.','','Any equipment no longer needed should be returned to IT so it can be reassigned where it will provide value to the company. If shipping is needed, I will be happy to provide a return shipping label and coordinate the return.','','Thank you for your cooperation.','','Todd Humphrey','IT Department'].join('\r\n');
}
export function employeeActivity(usage){
  const u=usage||{};
  const period=u.exact90?'90-day total':u.cycle?'3-month average':'';
  const label=u.tone==='zero'?'No data usage':u.tone==='low'?'Low data usage':u.tone==='good'?'Cellular data usage':u.tone==='neutral'?'No cellular line recorded':'Data usage unavailable';
  const tone=['zero','low','good'].includes(u.tone)?u.tone:'neutral';
  const detail=period&&typeof u.dataGB==='number'&&Number.isFinite(u.dataGB)?formatData(u.dataGB):'';
  return {label,tone,detail,period,cycle:period?u.cycle:''};
}
const base64=value=>{const bytes=new TextEncoder().encode(value);let s='';for(const b of bytes)s+=String.fromCharCode(b);return btoa(s);};
const fold64=s=>s.match(/.{1,76}/g)?.join('\r\n')||'';
export function draftEml(to,subject,body,png){
  const boundary='triton_equipment_'+Math.random().toString(36).slice(2);
  return ['X-Unsent: 1','MIME-Version: 1.0',...(safeRecipient(to)?['To: '+safeRecipient(to)]:[]),'Cc: '+EQUIPMENT_REVIEW_CC,'Subject: =?UTF-8?B?'+base64(subject.replace(/[\r\n]/g,' '))+'?=','Content-Type: multipart/mixed; boundary="'+boundary+'"','','--'+boundary,'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',fold64(base64(body)),'--'+boundary,'Content-Type: image/png; name="equipment-summary.png"','Content-Disposition: attachment; filename="equipment-summary.png"','Content-Transfer-Encoding: base64','',fold64(png.split(',')[1]||''),'--'+boundary+'--',''].join('\r\n');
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
export async function makeGraphic(name,items){
  const logo=await loadImage(new URL('../assets/triton-wordmark.png',import.meta.url).href);
  const cvs=document.createElement('canvas');cvs.width=1200;
  const c=cvs.getContext('2d');
  const draw=(s,x,y,size=24,color='#d1deed',weight=400)=>{c.font=weight+' '+size+'px Arial';c.textBaseline='alphabetic';c.fillStyle=color;c.fillText(s,x,y);};
  const measure=(s,size,weight=400,width=500)=>{c.font=weight+' '+size+'px Arial';return lines(c,s,width);};
  const wrap=(s,x,y,width,size,color,weight=400)=>{for(const line of measure(s,size,weight,width)){draw(line,x,y,size,color,weight);y+=size+5;}return y;};
  const rect=(x,y,w,h,fill,r=12)=>{c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();};
  const activity=items.map(a=>employeeActivity(a.usage));
  const exactPeriods=[...new Set(activity.filter(a=>a.period==='90-day total').map(a=>a.cycle))];
  const shared=exactPeriods.length===1?exactPeriods[0]:'';
  const color={zero:'#ff8589',low:'#f6c56e',good:'#52d4a0',neutral:'#a9bbcd'};
  const caption=u=>u.period&&!(u.period==='90-day total'&&u.cycle===shared)?(u.period==='90-day total'?u.period+' · '+u.cycle:u.period+' · cycle '+u.cycle):'';
  const rowHeight=(a,i)=>Math.max(94,measure(a.name,25,700,560).length*30+24,measure(String(a.tag||''),25,700,130).length*30+24,measure(activity[i].label,23,700,280).length*28+measure(activity[i].detail,23,400,280).length*28+measure(caption(activity[i]),17,400,280).length*22+23);
  const heights=items.map(rowHeight);
  const header=shared?140:122,gap=10;
  cvs.height=header+heights.reduce((n,h)=>n+h+gap,0)+15;
  c.fillStyle='#071523';c.fillRect(0,0,cvs.width,cvs.height);
  rect(24,17,212,66,'#ffffff',10);
  if(!contain(c,logo,36,25,188,50))draw('TRITON STONE',35,58,21,'#163c58',700);
  draw('IT ASSET UTILIZATION REVIEW',252,41,24,'#77ccef',700);
  let nameSize=29;while(nameSize>20&&measure(name+' · '+items.length+' assigned device'+(items.length===1?'':'s'),nameSize,700,920).length>1)nameSize--;
  draw(name+' · '+items.length+' assigned device'+(items.length===1?'':'s'),252,76,nameSize,'#ffffff',700);
  if(shared)draw('90-day cellular reporting period: '+shared,252,101,19,'#a9bbcd');
  draw('DEVICE',132,header-12,18,'#a9bbcd',700);draw('ASSET',718,header-12,18,'#a9bbcd',700);draw('DATA USAGE',870,header-12,18,'#a9bbcd',700);
  let y=header;
  for(let i=0;i<items.length;i++){
    const a=items[i],u=activity[i],h=heights[i],accent=color[u.tone];
    rect(24,y,1152,h,'#112b40');rect(24,y,5,h,accent,3);rect(40,y+12,76,h-24,'#0b2031',8);
    let pictured=false;
    if(a.photo){try{const test=document.createElement('canvas');test.width=test.height=1;const t=test.getContext('2d');t.drawImage(a.photo,0,0,1,1);t.getImageData(0,0,1,1);pictured=contain(c,a.photo,44,y+16,68,h-32);}catch{}}
    if(!pictured)wrap(a.type||'Device',45,y+43,64,14,'#a1b8cc',600);
    wrap(a.name,132,y+33,560,25,'#ffffff',700);
    if(a.tag)wrap(String(a.tag),718,y+33,130,25,'#d1deed',700);
    let t=wrap(u.label,870,y+30,280,23,accent,700);
    if(u.detail)t=wrap(u.detail,870,t+1,280,23,'#d7e3ee',700);
    if(caption(u))wrap(caption(u),870,t+1,280,17,'#a9bbcd');
    y+=h+gap;
  }
  return cvs.toDataURL('image/png');
}
export async function renderEmployeeSummary(root,{name,email,items,createOutlookDraft}){
  const el=(tag,txt='')=>{const e=document.createElement(tag);e.textContent=txt;return e;};
  const subject='IT equipment review — '+name;
  const draft=emailText(name,items),png=await makeGraphic(name,items);
  if(!root.isConnected)return;
  root.replaceChildren();root.style.cssText='padding:16px;border:1px solid #416581;border-radius:12px;margin:12px 0;background:#102438;color:#e4eef7';
  const h=el('h3','Employee equipment summary');root.append(h);
  const image=el('img');image.src=png;image.alt='Equipment summary for '+name;image.style.cssText='display:block;width:100%;max-width:680px;height:auto;margin:8px auto;border-radius:8px';root.append(image);
  const lbl=el('label','To (verify before opening Outlook)');const address=el('input');address.type='email';address.value=safeRecipient(email);address.placeholder='Enter verified Triton employee email';address.style.cssText='width:100%;box-sizing:border-box;margin:6px 0';lbl.append(address);root.append(lbl);
  const cc=el('p','Cc: Melissa Thomas ('+EQUIPMENT_REVIEW_CC+')');root.append(cc);
  const bodyLabel=el('label','Email draft (editable)');const body=el('textarea');body.value=draft;body.rows=8;body.style.cssText='width:100%;box-sizing:border-box;resize:vertical;margin:6px 0';bodyLabel.append(body);root.append(bodyLabel);
  const actions=el('div');actions.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin-top:8px';
  const button=(label,fn)=>{const b=el('button',label);b.type='button';b.onclick=fn;actions.append(b);return b;};
  button('Download summary PNG',()=>{const a=el('a');a.href=png;a.download='equipment-summary.png';a.click();});
  const status=el('p');status.setAttribute('role','status');
  const openDraft=button('Create and open Outlook draft',async()=>{
    if(!safeRecipient(address.value)){address.setCustomValidity('Enter a verified @tritonstone.com recipient.');address.reportValidity();address.focus();return;}
    if(!createOutlookDraft){status.textContent='Outlook draft connection is not available in this session.';return;}
    openDraft.disabled=true;status.textContent='Creating an unsent draft in your Outlook mailbox…';
    // Reserve the tab on the click itself, then navigate only to the verified Outlook draft.
    const popup=window.open('about:blank','_blank');
    try{
      const result=await createOutlookDraft({to:address.value,subject,body:body.value,png});
      status.textContent=result.attachmentVerified?'Draft created in Outlook with the equipment image verified. Nothing was sent.':'Draft saved in Outlook. The image was included in the draft request; Outlook has not confirmed it yet. Review the image before sending. Nothing was sent.';
      const a=el('a','Open saved Outlook draft');a.href=result.url;a.target='_blank';a.rel='noopener noreferrer';status.append(document.createTextNode('  '),a);
      if(result.webLink&&result.webLink!==result.url){const alternate=el('a','Open in Outlook Web');alternate.href=result.webLink;alternate.target='_blank';alternate.rel='noopener noreferrer';status.append(document.createTextNode('  '),alternate);}
      if(popup&&!popup.closed){popup.opener=null;popup.location.replace(result.url);}
      // Prevent duplicate drafts from repeat clicks.
    }catch(error){if(popup&&!popup.closed)popup.close();status.textContent=error.message||'Outlook draft could not be confirmed; check Drafts before trying again.';openDraft.disabled=!error.safeToRetry;}
  });
  root.append(actions,status,el('p','Outlook receives the draft and image together. Review the verified recipient and click Send yourself. No message is sent by the portal.'));
    address.oninput=()=>address.setCustomValidity('');address.required=true;address.pattern='[^\\s@]+@tritonstone\\.com';
}

export function outlookDraftPayload({to,subject,body,png}){
  if(!safeRecipient(to)||!clean(subject)||!clean(body)||!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(png))throw Error('Valid recipient, message and PNG are required.');
  const encoded=png.split(',')[1];if(encoded.length>3500000)throw Error('Summary image is too large for a single Outlook draft.');
  const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  return {subject:clean(subject).replace(/[\r\n]/g,' '),body:{contentType:'HTML',content:'<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5;"><img src="cid:triton-equipment-summary" alt="Equipment summary" width="680" style="display:block;width:100%;max-width:680px;height:auto;margin:0 0 16px 0;"><div>'+esc(body).replace(/\r?\n/g,'<br>')+'</div></div>'},toRecipients:[{emailAddress:{address:safeRecipient(to)}}],ccRecipients:[{emailAddress:{address:EQUIPMENT_REVIEW_CC}}],attachments:[{'@odata.type':'#microsoft.graph.fileAttachment',name:'equipment-summary.png',contentType:'image/png',contentId:'triton-equipment-summary',isInline:true,contentBytes:encoded}]};
}
export async function saveOutlookDraft({input,token,fetcher=fetch,signal}){
  const payload=outlookDraftPayload(input),headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
  const response=await fetcher('https://graph.microsoft.com/v1.0/me/messages',{method:'POST',headers,body:JSON.stringify(payload),signal});
  if(!response.ok){const e=Error('Outlook draft creation failed ('+response.status+'). No send was requested.');e.safeToRetry=response.status>=400&&response.status<500;throw e;}
  const result=await response.json();
  if(!result.id||result.isDraft!==true)throw Error('Draft creation could not be verified. Check Outlook Drafts before retrying.');
  const url=new URL('https://outlook.office.com/mail/deeplink/compose/'+encodeURIComponent(result.id));
  let webLink=null;
  try{const link=new URL(result.webLink);if(link.protocol==='https:'&&['outlook.office.com','outlook.office365.com','outlook.cloud.microsoft'].includes(link.hostname)&&!link.username&&!link.password)webLink=link.href;}catch{}
  // contentId is specific to fileAttachment, not the base attachment type.
  // Enumerate only this newly created draft's attachment collection, without
  // a type-incompatible $select. Never retry the POST once a draft exists.
  let attachmentVerified=false;
  for(let attempt=0;attempt<3&&!attachmentVerified;attempt++){
    if(signal?.aborted)break;
    try{
      const verify=await fetcher('https://graph.microsoft.com/v1.0/me/messages/'+encodeURIComponent(result.id)+'/attachments',{headers:{Authorization:'Bearer '+token},signal});
      if(verify.ok){
        const list=await verify.json();
        attachmentVerified=!!list.value?.some(a=>a.name==='equipment-summary.png'&&a.contentType==='image/png'&&a.contentId==='triton-equipment-summary'&&a.isInline===true&&a.size>0);
      }else if(![404,429,500,502,503,504].includes(verify.status))break;
    }catch{if(signal?.aborted)break;}
    if(!attachmentVerified&&attempt<2)await new Promise(resolve=>setTimeout(resolve,350*(attempt+1)));
  }
  // An acknowledged unsent draft is still accessible if a read fails.
  // Report the independent attachment verification truthfully; no duplicate POST.
  return {id:result.id,url:url.href,webLink,attachmentVerified};
}

export function parse90DaySheets(sheets,source,now=Date.now()){
 const norm=v=>clean(v).toLowerCase().replace(/[^a-z0-9]/g,'');
 const aliases={number:['wirelessnumber','cellnumber','phonenumber'],imei:['imei','deviceinuseimei1','deviceimei'],serial:['serial','serialnumber','deviceinusesn'],data:['datagb','datausagegb','totaldatagb','totaldatausagegb'],voice:['voiceminutes','voicemins','totalvoiceminutes','totalvoicemins'],sms:['smscount','sms','totalsms','totalsmscount'],start:['startdate','periodstart','usagestartdate'],end:['enddate','periodend','usageenddate']};
 const required=['number','imei','data','start','end'];
 const candidates=[];
 for(const [name,rows] of sheets)for(let i=0;i<Math.min(rows.length,15);i++){
  const h=rows[i].map(norm);const indexes=Object.fromEntries(Object.entries(aliases).map(([k,v])=>[k,h.findIndex(x=>v.includes(x))]));
  if(required.every(k=>indexes[k]>=0))candidates.push({name,rows:rows.slice(i+1),indexes});
 }
 if(candidates.length!==1)throw Error('Choose one line-total report with explicit start/end dates, phone, IMEI, data GB totals. Three-month averages are not exact 90-day totals.');
 const {rows,indexes:i}=candidates[0];
 const date=v=>{if(typeof v==='number'){const d=new Date(Math.round((v-25569)*86400000));return d.toISOString().slice(0,10);}const d=new Date(clean(v));return Number.isFinite(d.getTime())?d.toISOString().slice(0,10):'';};
 const num=v=>{if(v===null||v===undefined||clean(v)==='')return NaN;return Number(clean(v).replace(/,/g,''));};
 const data=rows.filter(r=>r.some(v=>clean(v))).map(r=>({start:date(r[i.start]),end:date(r[i.end]),number:clean(r[i.number]),imei:clean(r[i.imei]),serial:i.serial<0?'':clean(r[i.serial]),dataGB:num(r[i.data]),voiceMinutes:i.voice<0?null:num(r[i.voice]),smsCount:i.sms<0?null:num(r[i.sms])}));
 const start=data[0]?.start,end=data[0]?.end;
 if(!data.length||!data.every(l=>l.start===start&&l.end===end))throw Error('Every line must have the same 90-day period.');
 const report={schema:'triton-att-90-day-v1',source:clean(source),start,end,lines:data.map(({start,end,...l})=>l)};
 validate90DayReport(report,now);return report;
}
export function findVerifiedRecipient(name,items,evidence,now=Date.now()){
 if(evidence?.schema!=='triton-employee-recipient-v1'||!Array.isArray(evidence.entries))return null;
 const normalize=v=>clean(v).toLowerCase().replace(/[^a-z0-9]/g,'');
 const ids=items.map(x=>serial(x.serial)).filter(Boolean).sort();
 if(!ids.length||ids.length!==items.length)return null;
 const matches=evidence.entries.filter(e=>normalize(e.name)===normalize(name)&&safeRecipient(e.email)&&Array.isArray(e.serials)&&JSON.stringify(e.serials.map(serial).sort())===JSON.stringify(ids)&&e.accountEnabled===true&&Number.isFinite(Date.parse(e.verifiedAt))&&now-Date.parse(e.verifiedAt)<30*86400000&&Date.parse(e.verifiedAt)<=now+300000);
 return matches.length===1?matches[0]:null;
}

/* Asset-specific inactivity policy. Dates in Eastern; missing data fails closed. */
export function assetReviewState(raw){
  if(raw==null)return {schema:'triton-asset-inactivity-v2',entries:{}};
  if(raw.schema!=='triton-asset-inactivity-v2'||!raw.entries||typeof raw.entries!=='object'||Array.isArray(raw.entries))throw Error('Invalid asset review checkpoint.');
  return raw;
}
export function assetAssignmentKey(a,all){
  const s=serial(a.serial),i=imei(a.imei),owner=clean(a.employeeKey);
  if(!owner||a.employeeReview||(!s&&!i))return '';
  if(s&&all.filter(x=>serial(x.serial)===s).length!==1||i&&all.filter(x=>imei(x.imei)===i).length!==1)return '';
  return JSON.stringify([s?'serial:'+s:'imei:'+i,owner]);
}
export function recordAssetReview(raw,key,day,actor,kind,now=Date.now()){
  const state=assetReviewState(raw),n=dayNumber(day);
  if(!key||!actor||n===null||n>dayNumber(reviewDay(now)))throw Error('Verified asset, actor and nonfuture date required.');
  const old=state.entries[key]||{};
  if(kind==='received')return {...state,entries:{...state.entries,[key]:{received:day,actor}}};
  if(kind!=='completed'||!old.received||n<dayNumber(old.received))throw Error('Confirm placement before completing the review.');
  return {...state,entries:{...state.entries,[key]:{...old,completed:day,actor}}};
}
function validActivityTime(value,now){
  if(typeof value!=='string'||!/(Z|[+-]\d{2}:\d{2})$/i.test(value))return null;
  const t=Date.parse(value);return Number.isFinite(t)&&t<=now? t:null;
}
export function matchedActivity(a,raw,now=Date.now()){
  const s=serial(a.serial),i=imei(a.imei);
  if(!raw||raw.stale||raw.errorCode||raw.complete===false)return null;
  const d=raw.data||raw, stamp=raw.time??Date.parse(d.refreshedUtc);
  if(!Number.isFinite(stamp)||stamp>now||now-stamp>2*DAY)return null;
  const rows=raw.serials instanceof Map?(s?(raw.serials.get(s)||[]):[]):Array.isArray(d.devices)?d.devices:Object.values(d.devices||{});
  const hits=rows.filter(x=>s?serial(x.serialNumber)===s:i&&imei(x.imei)===i);
  if(hits.length!==1)return null;
  const x=hits[0];if(i&&imei(x.imei)&&imei(x.imei)!==i)return null;
  return validActivityTime(x.lastSyncDateTime||x.lastSeen,now);
}
export function assetInactivity({asset,all,checkpoint,assignment,report,intune,workspace,now=Date.now()}){
  const key=assetAssignmentKey(asset,all),today=reviewDay(now),gap=(reason)=>({key,state:'evidence',label:'Evidence needed',reason,days:null});
  if(!key)return gap('Unique asset and verified assignee required.');
  const rec=assetReviewState(checkpoint).entries[key]||{};
  const a=dayNumber(assignment),r=dayNumber(rec.received),n=dayNumber(today);
  const receiptVerified=r!==null&&r<=n&&(a===null||r>=a);
  const knownAssignment=a!==null&&a<=n?a:null;
  const checks=[matchedActivity(asset,intune,now),matchedActivity(asset,workspace,now)].filter(x=>x!==null);
  const last=checks.length?Math.max(...checks):null,lastDay=last===null?null:reviewDay(last);
  const activityDay=dayNumber(lastDay),use=usageFor(asset,null,all,now,report);
  const cellular=!!(phone(asset.phone)||imei(asset.imei));
  // Positive exact device usage always suppresses an inactivity draft. It does not prove a particular employee used it.
  if(use.exact90&&use.dataGB>0)return {key,state:'active',label:'Cellular activity reported',days:null,lastDay,usage:use};
  // A documented assignment or fresh recent device check-in can exclude an early review,
  // even before receipt is confirmed. Neither is silently recorded as a receipt date.
  const c=dayNumber(rec.completed),base=receiptVerified?Math.max(r,c!==null&&c>=r&&c<=n?c:r):knownAssignment;
  const observed=[base,activityDay].filter(v=>v!==null&&v<=n);
  if(observed.length){
    const schedule=reviewSchedule({assignment:dayString(Math.max(...observed)),now});
    if(schedule.state==='current')return {...schedule,key,lastDay,usage:use};
  }
  if(!receiptVerified)return gap('Confirm receipt or placement in service for this assignment.');
  const schedule=reviewSchedule({assignment:dayString(Math.max(base,activityDay??base)),now});
  if(last===null)return gap('Fresh matched device check-in evidence is unavailable.');
  if(cellular&&(!use.exact90||use.dataGB!==0))return gap('Exact current 90-day cellular usage is unavailable.');
  // A recent report ending before today cannot prove inactivity through today;
  // also require a complete window within this assignment for cellular devices.
  if(cellular){const [from,to]=use.cycle.split(' to ').map(dayNumber);
    if(from===null||to===null||from<r||to<n-1)return gap('Current-assignment cellular coverage is incomplete.');
  }
  return {...schedule,key,lastDay,usage:use,cycle:JSON.stringify([key,rec.received,dayString(base),schedule.due])};
}

// Private, on-demand employee summary. No asset writes or mail-send operations.
const clean=v=>String(v??'').trim();
const phone=v=>clean(v).replace(/\D/g,'').replace(/^1(?=\d{10}$)/,'');
const serial=v=>clean(v).toUpperCase();
const imei=v=>/^\d{15}$/.test(clean(v))?clean(v):'';
export const safeRecipient=v=>/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@tritonstone\.com$/i.test(clean(v))?clean(v):'';
const unavailable=reason=>({label:'Usage unverified',tone:'unknown',detail:reason,low:false});
export function validate90DayReport(report,now=Date.now()){
  if(!report||report.schema!=='triton-att-90-day-v1'||!Array.isArray(report.lines)||!report.lines.length||report.lines.length>10000||!clean(report.source))throw Error('A valid AT&T historical report with source and line totals is required.');
  const start=Date.parse(report.start+'T00:00:00Z'),end=Date.parse(report.end+'T00:00:00Z'),days=(end-start)/86400000+1;
  if(!Number.isFinite(start)||!Number.isFinite(end)||new Date(start).toISOString().slice(0,10)!==report.start||new Date(end).toISOString().slice(0,10)!==report.end||!/^\d{4}-\d{2}-\d{2}$/.test(report.start)||!/^\d{4}-\d{2}-\d{2}$/.test(report.end)||days!==90||end>now+86400000||now-end>7*86400000)throw Error('Select a recent complete 90-day period (inclusive).');
  const seen=new Set();
  const lines=report.lines.map(l=>{
    const number=phone(l.number),hardware=imei(l.imei),usage=[l.dataGB,l.voiceMinutes,l.smsCount];
    if(!/^\d{10}$/.test(number)||!hardware||seen.has(number)||!usage.every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0))throw Error('Every report line needs a unique phone number, exact IMEI, and all three verified totals.');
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
        const [d,v,m]=matches[0].usage,zero=d===0&&v===0&&m===0,low=d<1.5&&v<=3&&m<=3;
        return {label:zero?'No reported cellular use':low?'Low cellular utilization':'Cellular activity reported',tone:low?'low':'good',low,detail:(d<0.001?(d*1024*1024).toFixed(0)+' KB':d.toFixed(2)+' GB')+' · '+v+' reported voice min · '+m+' reported messages / 90 days',cycle:report.start+' to '+report.end,exact90:true};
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
  const [d,v,m]=l.usage;
  if(![d,v,m].every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0))return unavailable('One or more usage metrics are missing.');
  const zero=d===0&&v===0&&m===0,low=d<0.5&&v<=1&&m<=1;
  return {label:zero?'No reported cellular use (3-month average)':low?'Low cellular utilization (3-month average)':'Cellular activity reported (3-month average)',tone:low?'low':'good',low,detail:d.toFixed(2)+' GB · '+v+' voice min · '+m+' texts / month',cycle:l.cycle,exact90:false};
}
export function emailText(name,items){
  const first=clean(name).split(/\s+/)[0]||'there';
  const low=items.filter(x=>x.usage.low).map(x=>x.name);
  const request=low.length?'The '+low.join(', ')+' '+(low.length===1?'shows':'show')+' limited cellular use. If '+(low.length===1?'it is':'they are')+' no longer needed, please let me know so we can coordinate a return to IT. If '+(low.length===1?'it is':'they are')+' still needed or primarily used on Wi-Fi, please let me know.':'Please identify any equipment no longer needed so we can coordinate a return to IT.';
  return ['Hi '+first+',','','Please confirm whether you still need the '+items.length+' assigned device'+(items.length===1?'':'s')+' shown above.','',request,'','Thank you,','Todd Humphrey | IT'].join('\r\n');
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
export async function makeGraphic(name,items){
  const logo=await loadImage(new URL('../assets/triton-wordmark.png',import.meta.url).href);
  const cvs=document.createElement('canvas');cvs.width=1200;
  const c=cvs.getContext('2d');
  const cols=Math.min(3,Math.max(1,items.length)),margin=24,gap=16,w=(1200-margin*2-gap*(cols-1))/cols,content=w-32;
  const draw=(s,x,y,size=24,color='#d1deed',weight=400)=>{c.font=weight+' '+size+'px Arial';c.textBaseline='alphabetic';c.fillStyle=color;c.fillText(s,x,y);};
  const measure=(s,size,weight=400,width=content)=>{c.font=weight+' '+size+'px Arial';return lines(c,s,width);};
  const wrap=(s,x,y,width,size,color,weight=400)=>{for(const line of measure(s,size,weight,width)){draw(line,x,y,size,color,weight);y+=size+5;}return y;};
  const rect=(x,y,w,h,fill,r=14)=>{c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();};
  const compactUsage=a=>clean(a.usage.detail).replace(' reported voice min',' voice min').replace(' reported messages',' messages');
  const period=a=>a.usage.cycle?(a.usage.exact90?'90-day period: ':'Report period: ')+a.usage.cycle:'';
  const detailRows=a=>[a.management,a.last?'Check-in: '+a.last:'',period(a)].filter(Boolean);
  const titleWidth=w-32-92;
  const cardHeight=a=>Math.max(260,Math.max(78,measure(a.name,26,700,titleWidth).length*31+measure('Asset '+(a.tag||'not recorded')+(a.line?' · Line '+a.line:''),19,400,titleWidth).length*24)+32+measure(a.usage.label,23,700).length*28+measure(compactUsage(a),21).length*26+8+detailRows(a).reduce((n,t)=>n+measure(t,19).length*24,0)+20);
  const rows=[];for(let i=0;i<items.length;i+=cols)rows.push(items.slice(i,i+cols));
  const heights=rows.map(row=>Math.max(...row.map(cardHeight)));
  const header=120,footer=74;
  cvs.height=header+heights.reduce((n,h)=>n+h+gap,0)+footer;
  c.fillStyle='#071523';c.fillRect(0,0,cvs.width,cvs.height);
  rect(24,18,212,66,'#ffffff',10);
  if(!contain(c,logo,36,26,188,50))draw('TRITON STONE',35,59,21,'#163c58',700);
  draw('IT EQUIPMENT REVIEW',252,44,24,'#77ccef',700);
  wrap(name+'  ·  '+items.length+' assigned device'+(items.length===1?'':'s'),252,78,920,29,'#ffffff',700);
  draw('Please confirm which devices you still need.',24,107,21,'#b5c7d7',400);
  let y=header;
  for(let r=0;r<rows.length;r++){
    const h=heights[r];
    for(let j=0;j<rows[r].length;j++){
      const a=rows[r][j],x=margin+j*(w+gap),accent=a.usage.tone==='low'?'#f6b85b':a.usage.tone==='good'?'#52d4a0':'#a9bbcd';
      rect(x,y,w,h,'#112b40');rect(x,y,w,5,accent,3);rect(x+12,y+16,78,74,'#0b2031',9);
      let pictured=false;
      if(a.photo){try{const test=document.createElement('canvas');test.width=test.height=1;const t=test.getContext('2d');t.drawImage(a.photo,0,0,1,1);t.getImageData(0,0,1,1);pictured=contain(c,a.photo,x+17,y+20,68,66);}catch{}}
      if(!pictured)wrap(a.type||'Device',x+15,y+44,72,15,'#a1b8cc',600);
      let top=wrap(a.name,x+102,y+40,titleWidth,26,'#ffffff',700);
      top=wrap('Asset '+(a.tag||'not recorded')+(a.line?' · Line '+a.line:''),x+102,top+2,titleWidth,19,'#a3b9cb');
      top=Math.max(y+116,top+10);
      top=wrap(a.usage.label,x+16,top,content,23,accent,700);
      top=wrap(compactUsage(a),x+16,top+3,content,21,'#d7e3ee');
      top+=6;
      for(const t of detailRows(a))top=wrap(t,x+16,top,content,19,'#b5c7d7');
    }
    y+=h+gap;
  }
  wrap('Reported carrier usage excludes Wi-Fi and screen time. Device check-in is not active use. Photos are references. Missing data does not prove non-use.',24,y+24,1152,19,'#a4b8ca');
  return cvs.toDataURL('image/png');
}
export async function renderEmployeeSummary(root,{name,email,items,createOutlookDraft}){
  const el=(tag,txt='')=>{const e=document.createElement(tag);e.textContent=txt;return e;};
  const subject='Action requested: IT equipment review — '+name;
  const draft=emailText(name,items),png=await makeGraphic(name,items);
  if(!root.isConnected)return;
  root.replaceChildren();root.style.cssText='padding:16px;border:1px solid #416581;border-radius:12px;margin:12px 0;background:#102438;color:#e4eef7';
  const h=el('h3','Employee equipment summary');root.append(h);
  const image=el('img');image.src=png;image.alt='Equipment summary for '+name;image.style.cssText='display:block;width:100%;max-width:680px;height:auto;margin:8px auto;border-radius:8px';root.append(image);
  const lbl=el('label','To (verify before opening Outlook)');const address=el('input');address.type='email';address.value=safeRecipient(email);address.placeholder='Enter verified Triton employee email';address.style.cssText='width:100%;box-sizing:border-box;margin:6px 0';lbl.append(address);root.append(lbl);
  const bodyLabel=el('label','Email draft (editable)');const body=el('textarea');body.value=draft;body.rows=5;body.style.cssText='width:100%;box-sizing:border-box;resize:vertical;margin:6px 0';bodyLabel.append(body);root.append(bodyLabel);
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
  return {subject:clean(subject).replace(/[\r\n]/g,' '),body:{contentType:'HTML',content:'<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5;"><img src="cid:triton-equipment-summary" alt="Equipment summary" width="680" style="display:block;width:100%;max-width:680px;height:auto;margin:0 0 16px 0;"><div>'+esc(body).replace(/\r?\n/g,'<br>')+'</div></div>'},toRecipients:[{emailAddress:{address:safeRecipient(to)}}],attachments:[{'@odata.type':'#microsoft.graph.fileAttachment',name:'equipment-summary.png',contentType:'image/png',contentId:'triton-equipment-summary',isInline:true,contentBytes:encoded}]};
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
 const required=['number','imei','data','voice','sms','start','end'];
 const candidates=[];
 for(const [name,rows] of sheets)for(let i=0;i<Math.min(rows.length,15);i++){
  const h=rows[i].map(norm);const indexes=Object.fromEntries(Object.entries(aliases).map(([k,v])=>[k,h.findIndex(x=>v.includes(x))]));
  if(required.every(k=>indexes[k]>=0))candidates.push({name,rows:rows.slice(i+1),indexes});
 }
 if(candidates.length!==1)throw Error('Choose one line-total report with explicit start/end dates, phone, IMEI, data GB, voice minutes and SMS totals. Three-month averages are not exact 90-day totals.');
 const {rows,indexes:i}=candidates[0];
 const date=v=>{if(typeof v==='number'){const d=new Date(Math.round((v-25569)*86400000));return d.toISOString().slice(0,10);}const d=new Date(clean(v));return Number.isFinite(d.getTime())?d.toISOString().slice(0,10):'';};
 const num=v=>{if(v===null||v===undefined||clean(v)==='')return NaN;return Number(clean(v).replace(/,/g,''));};
 const data=rows.filter(r=>r.some(v=>clean(v))).map(r=>({start:date(r[i.start]),end:date(r[i.end]),number:clean(r[i.number]),imei:clean(r[i.imei]),serial:i.serial<0?'':clean(r[i.serial]),dataGB:num(r[i.data]),voiceMinutes:num(r[i.voice]),smsCount:num(r[i.sms])}));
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

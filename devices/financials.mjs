const norm=v=>String(v??'').trim().toUpperCase();
const count=(list,key)=>{const map=new Map();for(const item of list){const k=norm(key(item));if(k)map.set(k,(map.get(k)||0)+1)}return map};
export function reconcile(records,rows){
  const serials=count(records,r=>r.serial),ids=count(records,r=>r.tag),seen=count(rows,r=>r[1]),tags=count(rows,r=>r[0]);
  const prices=new Map();
  for(const [id,s,cost,invoice,date,vendor,model] of rows){
    const key=norm(s),asset=norm(id),cents=Math.round(Number(cost)*100);
    if(!/^[A-Z0-9-]+$/.test(key)||!asset||seen.get(key)!==1||tags.get(asset)!==1||
      serials.get(key)!==1||ids.get(asset)!==1||!Number.isSafeInteger(cents)||cents<=0||!invoice)continue;
    const record=records.find(r=>norm(r.serial)===key&&norm(r.tag)===asset);
    if(record)prices.set(record,{cents,invoice:String(invoice),date:String(date||''),vendor:String(vendor||''),model});
  }
  return prices;
}
// Portfolio metrics use the same invoice reconciliation as Financials.
export function portfolioMetrics(records,rows,estimate,asOf=new Date()){
  const total=records.length,prices=reconcile(records,rows||[]);
  const now=Date.UTC(asOf.getFullYear(),asOf.getMonth(),asOf.getDate());
  const year=asOf.getFullYear()+1;
  const dateValue=value=>{
    const raw=String(value??'').trim();let y,m,d;
    const iso=raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/),us=raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if(iso)[y,m,d]=iso.slice(1).map(Number);
    else if(us)[y,m,d]=[us[3],us[1],us[2]].map(Number);
    else if(/^\d{5}$/.test(raw)){
      const date=new Date(Date.UTC(1899,11,30)+Number(raw)*86400000);
      [y,m,d]=[date.getUTCFullYear(),date.getUTCMonth()+1,date.getUTCDate()];
    }else return null;
    const t=Date.UTC(y,m-1,d),date=new Date(t);
    return y>=1990&&t<=now&&date.getUTCFullYear()===y&&date.getUTCMonth()===m-1&&date.getUTCDate()===d?t:null;
  };
  const paid=records.filter(r=>prices.has(r)),dated=paid.map(r=>({r,date:dateValue(prices.get(r).date)})).filter(x=>x.date!==null);
  const plans=records.map(r=>({r,...estimate(r)}));
  const scheduled=plans.filter(x=>Number.isInteger(x.due)&&x.due>=1990&&x.due<=2200);
  const target=scheduled.filter(x=>x.due===year);
  const priced=target.filter(x=>Number.isFinite(x.cost)&&x.cost>0&&Number.isSafeInteger(Math.round(x.cost*100)));
  const cents=paid.reduce((a,r)=>a+prices.get(r).cents,0);
  const budgetCents=priced.reduce((a,x)=>a+Math.round(x.cost*100),0);
  return {total,year,paid,dated:dated.map(x=>x.r),scheduled:scheduled.length,planned:target.map(x=>x.r),priced:priced.length,
    investment:paid.length&&Number.isSafeInteger(cents)?cents/100:null,
    age:dated.length?dated.reduce((sum,x)=>sum+(now-x.date)/86400000,0)/dated.length/365.2425:null,
    budget:target.length&&priced.length===target.length&&Number.isSafeInteger(budgetCents)?budgetCents/100:null};
}
export function parseInvoice(text){
  const flat=text.replace(/\s+/g,' '),header=flat.match(/(\d{2})\/(\d{2})\/(20\d{2})\s+(\d{5,10})\b/);
  if(!header||!/NexusTek/i.test(text))throw Error('Expected a text-based NexusTek invoice with date and number.');
  const [,mm,dd,yyyy,id]=header,items=[];
  const cents=s=>Math.round(Number(s.replaceAll(',',''))*100);
  for(const [,model,qty,price,total,list] of flat.matchAll(/(Dell [^$]{1,100}?)\s+(\d+)\.00\s*\$([\d,]+\.\d\d)\s*\$([\d,]+\.\d\d)\s*Serial Number\(s\):\s*([A-Z0-9]{7}(?:\s*,\s*[A-Z0-9]{7})*)/g)){
    const serials=list.split(/\s*,\s*/);
    if(serials.length!==Number(qty)||serials.length*cents(price)!==cents(total))throw Error('Quantity or price mismatch.');
    for(const serial of serials)items.push(['',serial,cents(price)/100,id,yyyy+'-'+mm+'-'+dd,'NexusTek',model]);
  }
  const total=flat.match(/Invoice Total:\s*\$([\d,]+\.\d\d)/i);
  if(!items.length||!total||items.reduce((a,x)=>a+Math.round(x[2]*100),0)!==cents(total[1]))throw Error('The serial-numbered lines do not reconcile to the invoice total. Review the PDF.');
  return items;
}
export function financials({node,records,rows,estimate,money,drill,unassigned,host,detail,group,openPDF,upload,ready}){
  const add=(p,t,v='',cls='')=>{const e=node(t,String(v),cls);p.append(e);return e};
  const button=(p,label,fn)=>{const b=add(p,'button',label);b.type='button';b.onclick=fn;return b};
  const box=add(host,'section','','purchase-panel');
  if(!ready){add(box,'p','Purchase costs require a current shared workbook. Refresh inventory.');return}
  const prices=reconcile(records,rows),paid=records.filter(r=>prices.has(r)),missing=records.filter(r=>!prices.has(r));
  const sum=list=>list.reduce((a,r)=>a+(prices.get(r)?.cents||0),0);
  const dollars=list=>list.some(r=>prices.has(r))?money(sum(list)/100):'Unpriced';
  const pdfLink=(parent,id)=>{
    const msg=add(parent,'span','Checking SharePoint…');
    msg.setAttribute('role','status');
    openPDF(id).then(link=>{
      msg.replaceChildren();
      const a=add(msg,'a','View invoice PDF ↗');
      a.href=link;a.target='_blank';a.rel='noopener noreferrer';
      a.setAttribute('aria-label','View invoice '+id+' PDF in SharePoint');
    }).catch(()=>{msg.textContent='PDF unavailable. Check SharePoint access or archive the original.'});
  };
  if(detail){
    const p=prices.get(detail),plan=estimate(detail);
    group(box,'Purchase record',[['Original cost',p?money(p.cents/100):'No verified cost'],['Invoice date',p?.date],['Vendor',p?.vendor],['Invoice',p?.invoice],['Invoice description',p?.model],['Replacement estimate',plan.cost?money(plan.cost):'Unpriced'],['Replacement year',plan.due||'Unscheduled'],['Remaining value','Awaiting Finance policy']]);
    if(p&&/^\d+$/.test(p.invoice)&&norm(p.vendor)==='NEXUSTEK'){
      pdfLink(box,p.invoice);
    }
    return;
  }
  const full=true;
  const start=new Date().getFullYear()+1;
  const planned=records.filter(r=>estimate(r).due>=start&&estimate(r).due<start+5);
  const forecast=list=>{const priced=list.filter(r=>estimate(r).cost);return priced.length?money(priced.reduce((a,r)=>a+Math.round(estimate(r).cost*100),0)/100):'Unpriced'};
  add(box,'h2','Financials');
  const cards=add(box,'div','','purchase-cards');
  function card(title,value,list,caption){
    const b=button(cards,'',()=>drill(title,list));add(b,'span',title);add(b,'strong',value);add(b,'small',caption);
  }
  card('Acquisition cost',dollars(paid),paid,paid.length+' verified devices');
  card('Average cost',paid.length?money(sum(paid)/100/paid.length):'—',paid,'Priced devices only');
  card('Missing prices',missing.length,missing,paid.length+' of '+records.length+' priced');
  card(start+'–'+(start+4)+' replacements',forecast(planned),planned,planned.filter(r=>estimate(r).cost).length+' of '+planned.length+' planned devices priced');
  if(rows.length!==prices.size)add(box,'p',(rows.length-prices.size)+' purchase rows excluded. Check duplicate tags, mismatched IDs and invalid costs.');
  if(!full)return;
  const free=records.filter(unassigned);
  button(box,'Unassigned · '+dollars(free)+' · '+free.filter(r=>prices.has(r)).length+' of '+free.length+' priced',()=>drill('Unassigned inventory',free));
  button(box,'Unscheduled · '+records.filter(r=>!estimate(r).due).length,()=>drill('Unscheduled',records.filter(r=>!estimate(r).due)));
  add(box,'h3','Acquisition spending');
  const select=add(box,'select');select.setAttribute('aria-label','Group purchases by');
  const by={'Location':r=>r.location,'Employee':r=>unassigned(r)?'Unassigned':r.person,'Device type':r=>r.type,'Vendor':r=>prices.get(r).vendor,'Invoice year':r=>prices.get(r).date.match(/\b20\d{2}\b/)?.[0],'Invoice':r=>prices.get(r).invoice};
  for(const key in by)add(select,'option',key);
  const bars=add(box,'div','','purchase-bars');
  select.onchange=()=>{
    bars.replaceChildren();const groups=new Map();
    for(const r of paid){const k=by[select.value](r)||'Unknown';if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r)}
    for(const [name,list] of [...groups].sort((a,b)=>sum(b[1])-sum(a[1]))){
      const b=button(bars,name+' · '+list.length+' · '+dollars(list),()=>drill(name,list));
      const meter=add(b,'progress');meter.max=sum(paid);meter.value=sum(list);
    }
    if(!paid.length)add(bars,'p','No verified purchases available.');
  };select.onchange();
  add(box,'h3','Five-year replacement forecast');
  add(box,'p','Uses planned years and replacement estimates. Unpriced devices are excluded from dollar totals.');
  for(let y=start;y<start+5;y++){
    const list=planned.filter(r=>estimate(r).due===y);
    button(box,y+' · '+list.filter(r=>estimate(r).cost).length+'/'+list.length+' priced · '+(list.length?forecast(list):'No plans'),()=>drill('Replacement year '+y,list));
  }
  const scenario=add(box,'details');
  add(scenario,'summary','Model replacement timing from invoice dates');
  add(scenario,'p','Planning scenario only. Uses original prices for unscheduled devices with a verified invoice year. No changes are saved.');
  const label=add(scenario,'label','Years in service ');
  const age=add(label,'select');add(age,'option','Choose a lifespan').value='';
  for(let n=1;n<=10;n++)add(age,'option',n+' years').value=String(n);
  const output=add(scenario,'div');output.setAttribute('aria-live','polite');
  age.onchange=()=>{
    output.replaceChildren();if(!age.value)return;
    const years=new Map();
    for(const r of paid){
      const year=prices.get(r).date.match(/\b20\d{2}\b/)?.[0];
      if(!year||estimate(r).due)continue;
      const due=Number(year)+Number(age.value);
      if(!years.has(due))years.set(due,[]);
      years.get(due).push(r);
    }
    if(!years.size)add(output,'p','No eligible unscheduled purchases.');
    for(const [year,list] of [...years].sort((a,b)=>a[0]-b[0])){
      button(output,year+' · '+list.length+' devices · '+dollars(list)+' at original cost',()=>drill('Scenario · '+year,list));
    }
  };
  add(box,'h3','Invoice archive');
  const invoices=new Map();
  for(const r of paid){
    const p=prices.get(r);
    if(norm(p.vendor)!=='NEXUSTEK'||!/^\d+$/.test(p.invoice))continue;
    if(!invoices.has(p.invoice))invoices.set(p.invoice,[]);
    invoices.get(p.invoice).push(r);
  }
  for(const [id,list] of invoices){
    const item=add(box,'details');
    add(item,'summary','NexusTek #'+id+' · '+prices.get(list[0]).date+' · '+list.length+' devices · '+dollars(list));
    item.ontoggle=()=>{
      if(!item.open||item.childElementCount>1)return;
      button(item,'View devices',()=>drill('Invoice '+id,list));
      pdfLink(item,id);
    };
  }
  if(!upload){add(box,'p','Read-only financial view · invoice imports are restricted to the portal owner.');return;}
  add(box,'h3','Import NexusTek invoice');
  add(box,'p','Select a text-based Dell invoice. Review each service tag before saving to SharePoint.');
  const file=add(box,'input');file.type='file';file.accept='application/pdf';file.setAttribute('aria-label','NexusTek invoice PDF');
  const preview=add(box,'div');preview.setAttribute('aria-live','polite');
  file.onchange=async()=>{
    const pdf=file.files[0];preview.replaceChildren();if(!pdf)return;
    file.disabled=true;
    try{
      if(pdf.size>15000000)throw Error('Select a PDF under 15 MB.');
      const lib=await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.mjs');
      lib.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.mjs';
      const doc=await lib.getDocument({data:await pdf.arrayBuffer(),isEvalSupported:false}).promise;
      let text='';
      try{for(let i=1;i<=doc.numPages;i++)text+=' '+(await(await doc.getPage(i)).getTextContent()).items.map(x=>x.str).join(' ')}finally{await doc.destroy()}
      const items=parseInvoice(text),id=items[0][3],existing=rows.filter(x=>String(x[3])===id);
      let bad=false;
      add(preview,'h4','Invoice '+id+' · '+items[0][4]+' · '+money(items.reduce((s,x)=>s+x[2],0)));
      for(const x of items){
        const matches=records.filter(r=>norm(r.serial)===x[1]&&norm(r.manufacturer)==='DELL');
        x[0]=matches.length===1?norm(matches[0].tag):'';
        const old=rows.filter(r=>norm(r[1])===x[1]||norm(r[0])===x[0]);
        const same=old.length===1&&norm(old[0][0])===x[0]&&norm(old[0][1])===x[1]&&Number(old[0][2])===x[2]&&String(old[0][3])===id&&String(old[0][4])===x[4]&&norm(old[0][5])==='NEXUSTEK';
        const ok=/^[A-Z0-9-]+$/.test(x[0])&&reconcile(records,[x]).size===1&&(existing.length?same:!old.length);
        if(!ok)bad=true;
        add(preview,'p',x[1]+' · '+x[6]+' · '+money(x[2])+' · '+(ok?'Asset '+x[0]+(same?' · already priced':''):'Conflict or unmatched'));
      }
      if(bad||reconcile(records,items).size!==items.length||existing.length&&existing.length!==items.length)throw Error('Import blocked. Check mismatches and duplicate records.');
      const approve=button(preview,existing.length?'Archive PDF only':'Approve & import',async()=>{
        approve.disabled=file.disabled=true;
        try{await upload(pdf,id,existing.length?[]:items);add(preview,'p','Saved to SharePoint. Refresh inventory to see changes.')}
        catch(e){add(preview,'p',e.message+' Refresh and check the archive before retrying.')}
        finally{file.disabled=false}
      });
    }catch(e){add(preview,'p',e.message)}finally{file.disabled=false}
  };
}

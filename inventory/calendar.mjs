import {makeAuditedFetch} from '../portal-audit.mjs?v=entra-history261231h';
const fetch=makeAuditedFetch("Inventory calendar");
const base='https://graph.microsoft.com/v1.0';
const sourcePath=year=>'Triton Management Portal/Inventory Calendar '+year+'.json';
const phases=['Scheduled','Preparing','Counting','Reconciling','Review pending','Completed'];
const E=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const add=(n,...children)=>{n.append(...children);return n};
function button(label,fn,cls='inv-branch'){const b=E('button',label,cls);b.type='button';b.onclick=fn;return b}
function select(label,options,value){const n=E('select');n.setAttribute('aria-label',label);for(const v of options){const o=E('option',v);o.value=v;n.append(o)}n.value=value;return n}
const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const dt=s=>new Date(s+'T12:00:00');
const fdate=s=>dt(s).toLocaleDateString('en-US',{month:'short',day:'numeric'});
const range=e=>fdate(e.start)+(e.start===e.end?'':' – '+fdate(e.end));
export function validateCalendar(data,year=data?.year){
 if(data?.version!==1||!Number.isInteger(year)||year<2000||year>2100||data.year!==year||!Array.isArray(data.events)||!data.events.length||data.events.length>500||!data.tracking||typeof data.tracking!=='object'||Array.isArray(data.tracking))throw Error('Invalid calendar import or selected year.');
 const source=data.source;
 const pdf=typeof source?.name==='string'&&source.name.toLowerCase().endsWith('.pdf')&&typeof source.pdfBase64==='string'&&source.pdfBase64.length<=4e6&&source.pdfBase64.startsWith('JVBERi0');
 const xlsx=typeof source?.name==='string'&&source.name.toLowerCase().endsWith('.xlsx')&&typeof source.xlsxBase64==='string'&&source.xlsxBase64.length<=4e6&&source.xlsxBase64.startsWith('UEsDB');
 if(!pdf&&!xlsx)throw Error('The original PDF or Excel workbook is missing or invalid.');
 if(source.warnings!==undefined&&(!Array.isArray(source.warnings)||source.warnings.length>100||source.warnings.some(w=>typeof w!=='string'||w.length>2000)))throw Error('Invalid source review notes.');
 const ids=new Set();
 for(const e of data.events){if(typeof e.id!=='string'||ids.has(e.id)||typeof e.name!=='string'||!e.name.trim()||typeof e.region!=='string'||!['Inventory','Holiday','Company event'].includes(e.kind)||![e.start,e.end].every(x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&x.slice(0,4)===String(year)&&!isNaN(dt(x))&&iso(dt(x))===x)||e.end<e.start)throw Error('Invalid or duplicate calendar event.');ids.add(e.id)}
 for(const [id,t] of Object.entries(data.tracking)){if(!data.events.some(e=>e.id===id&&e.kind==='Inventory')||!phases.includes(t?.phase)||typeof t.lead!=='string'||typeof t.notes!=='string')throw Error('Invalid count tracking record.')}
 return data;
}
export async function mountCalendar(target,{signal,getReadToken,getWriteToken,year=2027,yearPicker=null,adminMode=false,onViewChange=null}){
 const params=new URLSearchParams(location.search),savedMonth=Number(params.get('invMonth')),savedMode=params.get('invMode');
 let data=null,etag=null,endpoint=null,loaded=false,busy=false,month=Number.isInteger(savedMonth)&&savedMonth>=0&&savedMonth<=11?savedMonth:0,mode=['Month','Year','List'].includes(savedMode)?savedMode:'Month',type='All types',region='All regions',query='',selected=null;
 const time=iso(new Date());
 const root=E('section',undefined,'inventory-report inv-flow inv-cal');
 const css=E('style');css.textContent=`
 .inv-cal .ic-header{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
 .inv-cal .ic-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
 .inv-cal .ic-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px}
 .inv-cal .ic-day{min-height:90px;padding:6px;border:1px solid #466589;border-radius:7px;overflow:hidden;background:#1a3355}
 .inv-cal .ic-day-empty{opacity:.35}.inv-cal .ic-day strong{font-size:.85rem}
 .inv-cal .ic-weekday{text-align:center;color:#d3e3ff;font-size:.8rem}
 .inv-cal .ic-event{display:block;text-align:left;width:100%;min-height:27px;margin-top:5px;white-space:normal;overflow-wrap:anywhere;font-size:.76rem;line-height:1.2;padding:5px!important;border:1px solid #6287bd;background:#27549c;color:#fff;border-radius:5px;cursor:pointer}
 .inv-cal .ic-event.holiday{background:#765318;border-color:#d8ad52}.inv-cal .ic-event.company-event{background:#624085;border-color:#bca0dc}.inv-cal .ic-event.completed{background:#116958;border-color:#62e2bc}
 .inv-cal .ic-event.review{background:#724251;border-color:#ff9baa}
 .inv-cal .ic-year{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
 .inv-cal .ic-year-card{border:1px solid #466589;border-radius:8px;padding:12px;min-width:0}.inv-cal .ic-year-card h3{margin:0 0 8px}
 .inv-cal .ic-detail{border-top:4px solid #438bff}.inv-cal .ic-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:12px}
 .inv-cal .ic-form label{display:grid;gap:4px}.inv-cal input,.inv-cal select,.inv-cal textarea{max-width:100%;min-width:0;background:#162e4c;color:#f4f8ff;border:1px solid #466589;border-radius:7px;padding:9px;font:inherit}
 .inv-cal .ic-notes{grid-column:1/-1}.inv-cal .ic-status{margin:4px 0;color:#d3e3ff}
 .inv-cal .ic-legend{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:12px;color:#d3e3ff}.inv-cal .ic-legend span{display:inline-flex;align-items:center;gap:6px;font-size:.82rem}.inv-cal .ic-legend span::before{content:'';width:14px;height:14px;border-radius:3px;background:var(--legend-bg);border:1px solid var(--legend-border)}
 .inv-cal .ic-legend .inventory{--legend-bg:#27549c;--legend-border:#6287bd}.inv-cal .ic-legend .holiday{--legend-bg:#765318;--legend-border:#d8ad52}.inv-cal .ic-legend .company-event{--legend-bg:#624085;--legend-border:#bca0dc}.inv-cal .ic-legend .completed{--legend-bg:#116958;--legend-border:#62e2bc}.inv-cal .ic-legend .review{--legend-bg:#724251;--legend-border:#ff9baa}
 .inv-cal .ic-title{margin:0;font-size:1.6rem}.inv-cal .ic-heading{background:#1c375c;border:1px solid #466589;border-radius:12px;padding:12px 18px}.inv-cal .ic-admin{padding:12px 16px}.inv-cal .ic-admin .ic-actions{margin-top:12px}.inv-cal .ic-admin .ic-status{margin-top:10px}.inv-cal .ic-admin .ic-actions input[hidden]{display:none}.inv-cal .ic-more-filters{align-self:center}.inv-cal .ic-more-filters[open]{flex-basis:100%}.inv-cal .ic-more-filters .ic-actions{margin-top:8px}.inv-cal .ic-live-message:empty{display:none}
 .inv-cal .ic-kpis .ic-kpi{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:6px;min-height:104px;color:#f4f8ff;cursor:pointer;width:100%;font-family:inherit;transition:background .15s,border-color .15s;line-height:1.2}
 .inv-cal .ic-kpis .ic-kpi:hover,.inv-cal .ic-kpis .ic-kpi:focus-visible{background:#284b7b;border-color:#69b5ff;outline:2px solid #69b5ff;outline-offset:2px}
 .inv-cal .ic-kpi small{text-transform:none;color:#d3e3ff;letter-spacing:0}.inv-module-shell .inv-cal .ic-kpis .ic-kpi strong{font-size:clamp(1.65rem,3vw,2.35rem);letter-spacing:-.025em;overflow-wrap:anywhere}.inv-module-shell .inv-cal .ic-kpis .ic-kpi-next strong{font-size:clamp(1.05rem,2vw,1.5rem);letter-spacing:0}.inv-cal .ic-kpi-next span{font-size:.86rem}.inv-cal .ic-kpi-complete{border-top-color:#62e2bc}.inv-cal .ic-kpi-review{border-top-color:#ff9baa}
 .inv-cal .ic-summary-dialog{color:#f4f8ff;background:#1c375c;border:1px solid #6287bd;border-radius:14px;padding:clamp(14px,3vw,24px);width:min(92vw,640px);max-width:640px;max-height:85dvh;box-shadow:0 14px 65px #081527b0;overflow:auto}.inv-cal .ic-summary-dialog::backdrop{background:#091526b0;backdrop-filter:blur(2px)}.inv-cal .ic-summary-dialog h2{font-size:1.3rem;margin:0}.inv-cal .ic-summary-dialog>input{width:100%;margin:16px 0 8px}.inv-cal .ic-summary-results{display:grid;gap:0}.inv-cal .ic-summary-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 0;border-bottom:1px solid #466589}.inv-cal .ic-summary-row:last-child{border-bottom:0}.inv-cal .ic-summary-location{font:inherit;color:#f4f8ff;background:transparent;border:0;text-align:left;cursor:pointer;padding:4px;min-width:0;overflow-wrap:anywhere;font-weight:700}.inv-cal .ic-summary-location:hover,.inv-cal .ic-summary-location:focus-visible{color:#9dd8ff;text-decoration:underline}.inv-cal .ic-summary-row small{display:block;color:#d3e3ff;font-size:.78rem;font-weight:400;margin-top:4px}.inv-cal .ic-summary-date{text-align:right;flex-shrink:0}.inv-cal .ic-summary-date strong{font-size:.93rem}@media(max-width:480px){.inv-cal .ic-kpis .ic-kpi{min-height:100px;padding:8px}.inv-cal .ic-kpi small{font-size:.78rem}.inv-cal .ic-summary-row{gap:8px}}
 .inv-cal .ic-row{display:flex;align-items:center;gap:10px;justify-content:space-between;border-bottom:1px solid #466589;padding:10px 0}.inv-cal .ic-row:last-child{border:0}.inv-cal .ic-row small{display:block;color:#d3e3ff}
 .inv-cal .ic-row button{text-align:left;white-space:normal}.inv-cal .ic-row>span{font-size:.8rem;text-align:right}
 @media(max-width:760px){.inv-cal .ic-year{grid-template-columns:repeat(2,minmax(0,1fr))}.inv-cal .ic-day{min-height:55px;padding:3px}.inv-cal .ic-event{font-size:.66rem;padding:2px!important}}
 @media(max-width:470px){.inv-cal .ic-year,.inv-cal .ic-form{grid-template-columns:1fr}.inv-cal .ic-grid{gap:2px}.inv-cal .ic-weekday{font-size:.65rem}.inv-cal .ic-event{font-size:.62rem}}
 `;
 const header=E('div',undefined,'ic-heading ic-header');
 const actions=E('div',undefined,'ic-actions');
 const notice=E('p','Connecting to shared SharePoint…','ic-status');notice.setAttribute('role','status');
 const file=E('input');file.type='file';file.accept='.json,application/json';file.hidden=true;
 const importBtn=button('Import calendar + original source',()=>file.click());
 const refresh=button('Refresh shared calendar',()=>load(true));
 const pdf=button('Open original source',()=>{
   if(!data)return;
   const isPdf=!!data.source.pdfBase64;const raw=atob(data.source.pdfBase64||data.source.xlsxBase64),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
   const url=URL.createObjectURL(new Blob([bytes],{type:isPdf?'application/pdf':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
   const a=E('a');a.href=url;if(isPdf){a.target='_blank';a.rel='noopener';}else a.download=data.source.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
 });
 pdf.disabled=true;importBtn.disabled=true;
 actions.append(pdf,refresh,importBtn,file);
 header.append(E('h2',adminMode?'Inventory calendar administration':'Inventory schedule','ic-title'));if(yearPicker)header.append(yearPicker);
 const admin=E('details',undefined,'inv-panel ic-admin');admin.append(E('summary','Calendar administration & original files'),actions,notice);admin.open=adminMode;
 const live=E('p',undefined,'ic-live-message inv-panel');live.setAttribute('role','status');
 const body=E('div',undefined,'inv-flow-body');root.append(css,header,live,body);if(adminMode)root.append(admin);target.append(root);
 const request=(url,token,options={})=>fetch(url,{cache:'no-store',signal,referrerPolicy:'no-referrer',...options,headers:{Authorization:'Bearer '+token,...options.headers}});
 async function locate(token){if(endpoint)return endpoint;
   const a=await request(base+'/sites/tritonstonela.sharepoint.com:/sites/IT',token);
   if(!a.ok)throw Error('Cannot locate the shared IT SharePoint site ('+a.status+').');
   const {id}=await a.json();const b=await request(base+'/sites/'+encodeURIComponent(id)+'/drive',token);
   if(!b.ok)throw Error('Cannot locate the shared document library ('+b.status+').');
   const drive=await b.json();return endpoint=base+'/drives/'+encodeURIComponent(drive.id)+'/root:/'+sourcePath(year).split('/').map(encodeURIComponent).join('/');
 }
 function setNotice(text){if(!signal.aborted){notice.textContent=text;live.textContent=adminMode||/^Shared SharePoint calendar|^Saved in shared SharePoint/.test(text)?'':text;}}
 function sync(){pdf.disabled=!data;pdf.textContent=data?.source.xlsxBase64?'Download original Excel':'Open original PDF';importBtn.disabled=!loaded||!!data||busy;refresh.disabled=busy}
 async function load(interactive=false){
   if(busy)return;busy=true;sync();setNotice(adminMode?'Loading shared calendar…':'Loading inventory schedule…');
   try{
     const token=await getReadToken(interactive);const url=await locate(token);const r=await request(url,token);
     if(r.status===404){data=null;etag=null;loaded=true;setNotice(adminMode?'No shared calendar for this year. Import a validated calendar and original source package.':'No schedule is available for this year.');}
     else {if(!r.ok)throw Error('Cannot open shared calendar ('+r.status+').');const meta=await r.json();
       const download=new URL(meta['@microsoft.graph.downloadUrl']);if(download.protocol!=='https:')throw Error('Invalid SharePoint download address.');
       const response=await fetch(download,{signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});if(!response.ok)throw Error('Cannot download the shared calendar.');
       data=validateCalendar(await response.json(),year);etag=meta.eTag;if(!etag)throw Error('SharePoint did not supply a version.');loaded=true;setNotice('Shared SharePoint calendar · original '+(data.source.xlsxBase64?'Excel workbook':'PDF')+' included.');}
     draw();
   }catch(e){loaded=false;setNotice(adminMode?'Calendar unavailable: '+e.message:'Calendar is temporarily unavailable. Please try again.');draw();}
   finally{busy=false;sync();}
 }
 async function save(next){
   if(busy||!loaded)return;busy=true;sync();setNotice(adminMode?'Saving shared calendar…':'Saving changes…');
   try{validateCalendar(next,year);const token=await getWriteToken();const url=await locate(token);
     const r=await request(url+':/content'+(!etag?'?@microsoft.graph.conflictBehavior=fail':''),token,{method:'PUT',headers:{'Content-Type':'application/json',...(etag?{'If-Match':etag}:{'If-None-Match':'*'})},body:JSON.stringify(next)});
     if(!r.ok)throw Error(r.status===412||r.status===409?'A colleague has changed the shared calendar. Refresh before trying again.':'Shared SharePoint save failed ('+r.status+').');
     const saved=await r.json();etag=saved.eTag;if(!etag){loaded=false;throw Error('Saved, but the version was not returned. Refresh before making further edits.');}
     data=next;setNotice(adminMode?'Saved in shared calendar.':'Changes saved.');draw();
   }catch(e){setNotice(adminMode?e.message:'Unable to save changes. Please try again.');}
   finally{busy=false;sync();}
 }
 file.onchange=async()=>{try{const f=file.files[0];if(!f)return;if(f.size>5e6)throw Error('Import exceeds the supported file size.');
   const next=validateCalendar(JSON.parse(await f.text()),year);if(!adminMode)throw Error('Calendar imports are available in Admin Center only.');if(data)throw Error('An existing calendar cannot be overwritten by import.');if(!confirm('Publish this calendar and its original source to the shared Triton SharePoint document library?'))return;await save(next);
 }catch(e){setNotice(e.message)}finally{file.value=''}};
 const phase=e=>data.tracking[e.id]?.phase||'Scheduled';
 const status=e=>e.kind!=='Inventory'?e.kind:phase(e)==='Completed'?'Completed':e.end<time?(year<Number(time.slice(0,4))?'Historical plan / verify':'Past due / verify'):phase(e);
 function draw(){
   body.replaceChildren();admin.querySelector('.ic-source-notes')?.remove();if(!data)return;if(data.source.warnings?.length||data.source.note){const details=E('details',undefined,'ic-source-notes');details.append(E('summary','Source notes and date discrepancies'));if(data.source.note)details.append(E('p',data.source.note));for(const w of data.source.warnings||[])details.append(E('p',w));admin.append(details);if(data.source.warnings?.length&&!adminMode){const warning=E('p',data.source.warnings.length+' source notes or date discrepancies. Contact the portal administrator.','inv-muted');body.append(warning);}}
    if(adminMode)return;
   const events=[...data.events].sort((a,b)=>a.start.localeCompare(b.start)||a.name.localeCompare(b.name)),counts=events.filter(e=>e.kind==='Inventory'),done=counts.filter(e=>phase(e)==='Completed'),upcoming=counts.filter(e=>e.end>=time&&phase(e)!=='Completed'),pending=counts.filter(e=>e.end<time&&phase(e)!=='Completed'),next=upcoming[0];
   const dialog=E('dialog',undefined,'ic-summary-dialog');dialog.setAttribute('aria-labelledby','ic-summary-title');
   const title=E('h2');title.id='ic-summary-title';
   const lookup=E('input');lookup.type='search';lookup.placeholder='Search location or region';lookup.setAttribute('aria-label','Search inventory locations');
   const results=E('div',undefined,'ic-summary-results');results.setAttribute('aria-live','polite');
   const closeDialog=()=>dialog.close();
   const close=button('Close',closeDialog);
   dialog.append(add(E('div',undefined,'ic-header'),title,close),lookup,results);
   dialog.addEventListener('click',event=>{if(event.target!==dialog)return;const rect=dialog.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)closeDialog();});
   const canonical=s=>String(s).toLowerCase().replace(/[^a-z0-9]/g,'');
   function showSummary(label,rows){
     title.textContent=label+' · '+year;lookup.value='';
     function drawResults(){
       const term=canonical(lookup.value);
       const filtered=rows.filter(e=>{const location=canonical(e.name+' '+e.region);return !term||location.includes(term)||(term==='vardc'&&(/virginiardc|virginiaregionaldistributioncent(er|re)/.test(location)));});
       results.replaceChildren();
       for(const e of filtered){
         const item=button(e.name,()=>{closeDialog();open(e);detail.scrollIntoView({block:'nearest'});},'ic-summary-location');
         item.append(E('small',e.region));results.append(add(E('div',undefined,'ic-summary-row'),item,add(E('div',undefined,'ic-summary-date'),E('strong',range(e)),E('small',status(e)))));
       }
       if(!filtered.length)results.append(E('p',term?'No matching inventory locations.':'No inventories in this category.','inv-muted'));
     }
     lookup.oninput=drawResults;drawResults();dialog.showModal();lookup.focus();
   }
   const stat=(label,value,rows,sub='',kind='')=>{
     const tile=button('',()=>showSummary(label==='Next Inventory'?'Upcoming inventories':label,rows),'inv-stat ic-kpi '+kind);
     tile.setAttribute('aria-haspopup','dialog');tile.setAttribute('aria-label',label+': '+value+(sub?', '+sub:'')+'. View inventory details.');
     tile.append(E('small',label),E('strong',value));if(sub)tile.append(E('span',sub,'inv-muted'));return tile;
   };
   body.append(add(E('div',undefined,'inv-kpis ic-kpis'),stat('Scheduled',String(counts.length),counts),stat('Completed',String(done.length),done,'','ic-kpi-complete'),stat('Next Inventory',next?next.name:'—',upcoming,next?range(next):'None upcoming','ic-kpi-next'),stat('Awaiting Confirmation',String(pending.length),pending,'','ic-kpi-review')),dialog);
   const p=E('article',undefined,'inv-panel');const filter=E('div',undefined,'inv-controls');
   const modes=select('Calendar view',['Month','Year','List'],mode),types=select('Event type',['All types','Inventory','Holiday','Company event'],type),regions=select('Region',['All regions',...new Set(counts.map(e=>e.region))],region);
   const search=E('input');search.type='search';search.placeholder='Find a location or event';search.setAttribute('aria-label','Find a location or event');search.value=query;
   const prev=button('Previous month',()=>{month=Math.max(0,month-1);onViewChange?.({invMonth:month});draw()});const nextMonth=button('Next month',()=>{month=Math.min(11,month+1);onViewChange?.({invMonth:month});draw()});prev.disabled=month===0;nextMonth.disabled=month===11;
   const monthLabel=E('strong',new Date(year,month,1).toLocaleDateString('en-US',{month:'long',year:'numeric'}));
   const monthSwitch=add(E('div',undefined,'ic-actions'),prev,monthLabel,nextMonth);
   const more=E('details',undefined,'ic-more-filters');more.append(E('summary','More filters'),add(E('div',undefined,'ic-actions'),types,regions));more.open=type!=='All types'||region!=='All regions';
   filter.append(modes,search,more);p.append(add(E('div',undefined,'ic-header'),mode==='Month'?monthSwitch:E('h2',mode==='Year'?'Year at a glance':'Inventory event list')),filter);
   const listing=E('div');p.append(listing,add(E('div',undefined,'ic-legend'),E('strong','Legend'),E('span','Inventory','inventory'),E('span','Holiday','holiday'),E('span','Company event','company-event'),E('span','Marked complete','completed'),E('span','Awaiting confirmation','review')));body.append(p);
   function filtered(){return events.filter(e=>(type==='All types'||e.kind===type)&&(region==='All regions'||e.region===region)&&(e.name+' '+e.region).toLowerCase().includes(query.toLowerCase()));}
   const detail=E('article',undefined,'inv-panel ic-detail');detail.hidden=true;body.append(detail);
   function open(e){selected=e.id;detail.hidden=false;detail.replaceChildren(add(E('div',undefined,'ic-header'),E('h2',e.name),button('Close',()=>{selected=null;detail.hidden=true})),E('p',range(e)+' · '+e.region+' · '+status(e),'inv-muted'));
     if(e.kind!=='Inventory')return;
     const tracker=data.tracking[e.id]||{phase:'Scheduled',lead:'',notes:''};
     const form=E('div',undefined,'ic-form');const state=select('Workflow status',phases,tracker.phase),lead=E('input');lead.value=tracker.lead;lead.maxLength=160;const notes=E('textarea');notes.rows=4;notes.value=tracker.notes;notes.maxLength=4000;
     const label=(name,node,cls)=>add(E('label',name,cls),node);
     form.append(label('Count workflow status',state),label('Count lead / coordinator',lead),label('Preparation, count and reconciliation notes',notes,'ic-notes'));
     const saveBtn=button('Save shared tracking',async()=>{if(busy||!loaded)return;saveBtn.disabled=true;try{if(state.value==='Completed'&&tracker.phase!=='Completed'&&!confirm('Record this inventory as complete? This records tracking status only, not a financial approval or ERP adjustment.'))return;const next=structuredClone(data);next.tracking[e.id]={phase:state.value,lead:lead.value.trim(),notes:notes.value.trim(),updatedAt:new Date().toISOString()};await save(next);}finally{saveBtn.disabled=!loaded;}});
     saveBtn.disabled=!loaded;
     detail.append(E('p','Recorded status only. Physical SKU quantities and approved adjustments remain in the authorized inventory system until integrated.','inv-muted'),form,saveBtn);
   }
   function eventButton(e){const b=button(e.name,()=>{open(e);detail.scrollIntoView({block:'nearest'})},'ic-event '+(e.kind==='Holiday'?'holiday':e.kind==='Company event'?'company-event':phase(e)==='Completed'?'completed':e.end<time?'review':''));b.title=range(e)+' · '+status(e);b.setAttribute('aria-label',e.name+', '+range(e)+', '+status(e));return b}
   function renderListing(){listing.replaceChildren();const matches=filtered();
    if(mode==='Month'){
      const grid=E('div',undefined,'ic-grid');for(const day of ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'])grid.append(E('div',day,'ic-weekday'));
      const first=new Date(year,month,1),last=new Date(year,month+1,0).getDate(),offset=first.getDay(),cells=Math.ceil((offset+last)/7)*7;
      for(let i=0;i<cells;i++){const day=i-offset+1,valid=day>=1&&day<=last,cell=E('div',undefined,'ic-day'+(valid?'':' ic-day-empty'));if(valid){const date=iso(new Date(year,month,day));cell.append(E('strong',String(day)));for(const e of matches.filter(x=>x.start<=date&&x.end>=date))cell.append(eventButton(e));}grid.append(cell)}listing.append(grid);
    }else if(mode==='Year'){
      const grid=E('div',undefined,'ic-year');for(let m=0;m<12;m++){const card=E('section',undefined,'ic-year-card'),monthName=new Date(year,m).toLocaleDateString('en-US',{month:'long'});card.append(E('h3',monthName));const rows=matches.filter(e=>Number(e.start.slice(5,7))===m+1);for(const e of rows){const b=eventButton(e);b.textContent=range(e)+' · '+e.name;card.append(b)}if(!rows.length)card.append(E('small','No matching events','inv-muted'));grid.append(card)}listing.append(grid);
    }else{for(const e of matches){const b=button(e.name,()=>{open(e);detail.scrollIntoView({block:'nearest'})});listing.append(add(E('div',undefined,'ic-row'),add(E('div'),b,E('small',range(e)+' · '+e.region)),E('span',status(e))))}if(!matches.length)listing.append(E('p','No matching events.'))}
   }
   modes.onchange=()=>{mode=modes.value;onViewChange?.({invMode:mode});draw()};types.onchange=()=>{type=types.value;renderListing()};regions.onchange=()=>{region=regions.value;renderListing()};search.oninput=()=>{query=search.value;renderListing()};renderListing();
   if(selected){const chosen=events.find(e=>e.id===selected);if(chosen)open(chosen)}
 }
 draw();await load();
}

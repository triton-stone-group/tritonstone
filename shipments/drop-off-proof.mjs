/* Owner-only SpeedShip receipt attachments. Files live in private OneDrive,
   not the public site or the WWEX-synchronized shipment JSON. */
const PREFIX='speedship-proof--';
const TRACKING=/^1Z[A-Z0-9]{16}$/;
const EXTENSIONS={jpeg:'image/jpeg',png:'image/png',webp:'image/webp',pdf:'application/pdf'};
const MAX_TRACKINGS=8, MAX_BYTES=12*1024*1024;
const trackingOf=r=>String(r?.values?.['Tracking / PRO']||'').trim().toUpperCase();
export function parseTrackingText(value){
  return [...new Set(String(value||'').toUpperCase().match(/\b1Z[A-Z0-9]{16}\b/g)||[])].sort();
}
export function receiptName(ids,digest,ext){
  const unique=[...new Set(ids)].sort();
  if(!unique.length||unique.length>MAX_TRACKINGS||unique.some(id=>!TRACKING.test(id))||
    !/^[a-f0-9]{64}$/.test(digest)||!Object.hasOwn(EXTENSIONS,ext))throw Error('Invalid receipt identity.');
  return PREFIX+unique.join('--')+'--'+digest+'.'+ext;
}
export function parseReceiptName(name){
  if(typeof name!=='string'||!name.startsWith(PREFIX))return null;
  const parts=name.slice(PREFIX.length).split('--'), tail=parts.pop();
  const match=/^([a-f0-9]{64})\.(jpeg|png|webp|pdf)$/.exec(tail);
  if(!match)return null;
  try{if(receiptName(parts,match[1],match[2])!==name)return null;}catch{return null;}
  return {tracking:parts,digest:match[1],ext:match[2]};
}
export function matchShipments(ids,records){
  return ids.map(id=>{
    const found=records.filter(r=>trackingOf(r)===id);
    return {id,count:found.length,reference:found.length===1?String(found[0].values.Reference||''):''};
  });
}
function el(tag,text='',cls=''){
  const item=document.createElement(tag);if(text)item.textContent=text;if(cls)item.className=cls;return item;
}
function button(text,primary=false){
  const b=el('button',text,primary?'primary':'');b.type='button';return b;
}
function ownerUrl(value){
  try{const url=new URL(value);return url.protocol==='https:'&&url.hostname.endsWith('-my.sharepoint.com')&&url.pathname.toLowerCase().startsWith('/personal/')?url.href:null;}catch{return null;}
}
async function extension(file){
  if(!file.size||file.size>MAX_BYTES)throw Error('Select a non-empty receipt no larger than 12 MB.');
  const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer()),str=String.fromCharCode(...bytes);
  const ext=bytes[0]===255&&bytes[1]===216&&bytes[2]===255?'jpeg':
    bytes[0]===137&&str.slice(1,4)==='PNG'?'png':
    str.slice(0,4)==='RIFF'&&str.slice(8,12)==='WEBP'?'webp':
    str.startsWith('%PDF-')?'pdf':'';
  if(!ext)throw Error('Select a JPEG, PNG, WebP or PDF receipt.');
  return ext;
}
export function mountDropOffProofs({panel,controls,signal,isOwner,getToken,getLatest,getRecords,write,onChange,graphFolder}){
  const folder=new URL(graphFolder);
  if(folder.origin!=='https://graph.microsoft.com'||!folder.pathname.startsWith('/v1.0/me/drive/root:/')||folder.search||folder.hash)throw Error('Invalid private receipt folder.');
  const add=button('Add proof of drop-off',true);
  add.disabled=true;controls.append(add);
  const note=el('p','','operations-status');note.setAttribute('role','status');note.hidden=true;controls.after(note);
  let receipts=[],loaded=false,generation=0;
  const guard=()=>{signal.throwIfAborted();if(!isOwner())throw Error('Owner session changed.');};
  async function readFiles(token){
    const found=[];let url=folder.href+':/children?$select=id,name,file,size,webUrl,createdDateTime&$top=200';
    for(let i=0;url&&i<30;i++){
      guard();const parsed=new URL(url);
      if(parsed.origin!=='https://graph.microsoft.com'||!parsed.pathname.startsWith('/v1.0/'))throw Error('Unexpected OneDrive paging URL.');
      const response=await fetch(url,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal});
      guard();if(!response.ok)throw Error('Could not read private receipt files.');
      const data=await response.json();if(!Array.isArray(data.value))throw Error('Invalid receipt list.');
      for(const item of data.value){
        const identity=parseReceiptName(item.name),url=ownerUrl(item.webUrl);
        if(identity&&item.file&&item.size>0&&url)found.push({...identity,id:item.id,name:item.name,size:item.size,url,created:item.createdDateTime});
      }
      url=data['@odata.nextLink'];
    }
    if(url)throw Error('Receipt list exceeded the safe paging limit.');
    return found;
  }
  function notify(text){note.textContent=text;note.hidden=!text;}
  async function refresh(){
    if(!isOwner()||signal.aborted)return;
    const request=++generation;
    try{
      const found=await readFiles(await getToken(false));if(request!==generation||signal.aborted)return;
      receipts=found;loaded=true;notify('');
    }catch{if(request!==generation||signal.aborted)return;loaded=false;receipts=[];notify('Proof of drop-off could not be checked. Refresh to retry.');}
    if(request===generation&&!signal.aborted){add.disabled=!loaded||!getRecords().length;onChange();}
  }
  function render(card,tracking){
    if(!isOwner()||!TRACKING.test(tracking))return;
    const found=receipts.filter(r=>r.tracking.includes(tracking));
    const section=el('div','','doc-row');
    section.append(el('strong','Proof of drop-off'));
    if(!loaded)section.append(el('small','Not checked'));
    else if(!found.length)section.append(el('small','Not attached'));
    else for(const receipt of found){
      const link=el('a','View receipt'+(receipt.ext==='pdf'?' (PDF)':''));
      link.href=receipt.url;link.target='_blank';link.rel='noopener noreferrer';
      if(receipt.created){const d=new Date(receipt.created);if(!Number.isNaN(+d))link.title='Receipt uploaded '+d.toLocaleString();}
      section.append(link);
    }
    card.append(section);
  }
  add.onclick=()=>{
    if(!loaded||!isOwner())return;
    const dialog=el('dialog','','branch-dialog'),form=el('form');
    const title=el('h2','Add proof of drop-off');
    const help=el('p','Choose one receipt, then confirm every tracking number printed on it. One file is linked to all matching shipments.');
    const file=el('input');file.type='file';file.accept='image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf';file.required=true;
    const label=el('label','Receipt file');label.append(file);
    const input=el('textarea');input.rows=3;input.placeholder='Paste tracking numbers, one per line';input.required=true;
    const numbers=el('label','Tracking numbers on receipt');numbers.append(input);
    const preview=el('p');preview.setAttribute('role','status');const status=el('p');status.setAttribute('role','status');
    const save=button('Attach receipt',true),cancel=button('Cancel');save.type='submit';save.disabled=true;
    let busy=false,scan=0;
    function matches(){
      const ids=parseTrackingText(input.value),tokens=input.value.toUpperCase().trim().split(/[\s,;]+/).filter(Boolean);
      const invalid=tokens.some(t=>!TRACKING.test(t));
      const results=matchShipments(ids,getRecords()),bad=results.filter(r=>r.count!==1);
      preview.replaceChildren();
      if(!ids.length)preview.textContent='Enter every UPS tracking number from the receipt.';
      else if(invalid||ids.length>MAX_TRACKINGS)preview.textContent='Enter 1–8 complete UPS tracking numbers, separated by lines.';
      else for(const item of results)preview.append(el('div',item.id+' · '+(item.count===1?item.reference||'Matched':item.count===0?'Missing from feed':'Duplicate shipment — review needed')));
      save.disabled=busy||!file.files?.length||!ids.length||invalid||ids.length>MAX_TRACKINGS||!!bad.length;
      return save.disabled?null:ids;
    }
    input.oninput=matches;
    file.onchange=async()=>{
      const selected=file.files?.[0];const request=++scan;status.textContent='';
      if(!selected){matches();return;}
      const fromName=parseTrackingText(selected.name);input.value=fromName.join('\n');matches();
      if(fromName.length)return;
      // Where supported, the browser's native OCR runs locally. No photo is
      // sent to a third-party OCR service; manual entry is always available.
      if(typeof globalThis.TextDetector==='function'&&selected.type.startsWith('image/')){
        status.textContent='Reading tracking numbers on this device…';
        let bitmap;
        try{
          bitmap=await createImageBitmap(selected);
          const result=await new globalThis.TextDetector().detect(bitmap);
          if(request!==scan||signal.aborted||!dialog.open)return;
          const ids=parseTrackingText(result.map(r=>r.rawValue).join(' '));
          if(ids.length&&!input.value)input.value=ids.join('\n');
          status.textContent=ids.length?'Review the detected numbers and add any missing numbers.':'No complete tracking numbers detected. Enter them manually.';
        }catch{if(request===scan)status.textContent='Automatic reading unavailable; enter the tracking numbers.';}
        finally{bitmap?.close();if(request===scan)matches();}
      }else status.textContent='Enter every tracking number printed on the receipt.';
    };
    cancel.onclick=()=>dialog.close();dialog.oncancel=e=>{if(busy)e.preventDefault();};
    const close=()=>{signal.removeEventListener('abort',close);if(dialog.open)dialog.close();dialog.remove();};signal.addEventListener('abort',close,{once:true});dialog.onclose=()=>{signal.removeEventListener('abort',close);dialog.remove();};
    form.onsubmit=async e=>{
      e.preventDefault();const ids=matches(),selected=file.files?.[0];if(!ids||!selected)return;
      busy=true;save.disabled=cancel.disabled=file.disabled=input.disabled=true;status.textContent='Verifying shipments and receipt…';
      try{
        guard();const ext=await extension(selected);
        const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await selected.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
        const name=receiptName(ids,hash,ext),token=await getToken(true);
        guard();const latest=await getLatest(token);
        if(matchShipments(ids,latest).some(r=>r.count!==1))throw Error('A shipment is missing or duplicated in the latest feed. No receipt was saved.');
        const existing=await readFiles(token),same=existing.filter(r=>r.digest===hash);
        if(same.some(r=>r.name!==name))throw Error('This exact file is already filed with different tracking numbers. Review the existing receipt before changing its associations.');
        if(!same.some(r=>r.name===name)){
          guard();const response=await write(folder.href+'/'+encodeURIComponent(name)+':/content?@microsoft.graph.conflictBehavior=fail',{
            method:'PUT',signal,headers:{Authorization:'Bearer '+token,'Content-Type':EXTENSIONS[ext],'If-None-Match':'*'},body:selected
          });
          guard();if(!response.ok&&response.status!==409&&response.status!==412)throw Error('OneDrive could not save the receipt ('+response.status+').');
        }
        const verified=await readFiles(token);
        if(!verified.some(r=>r.name===name&&r.size===selected.size))throw Error('Receipt save could not be verified. Refresh before retrying.');
        ++generation;receipts=verified;loaded=true;dialog.close();onChange();
        notify('Proof of drop-off attached and verified for '+ids.length+' shipment'+(ids.length===1?'':'s')+'.');
      }catch(error){if(!signal.aborted)status.textContent=error.message||'Could not attach receipt.';}
      finally{busy=false;cancel.disabled=file.disabled=input.disabled=false;matches();}
    };
    form.append(label,numbers,preview,status,save,cancel);dialog.append(title,help,form);panel.append(dialog);dialog.showModal();matches();
  };
  return {refresh,render};
}

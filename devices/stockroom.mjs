// Stockroom is an explicit custody designation in the shared asset overlay, not a separate database.
export const STOCKROOM='IT Stockroom';
export const READY='Ready for Redeployment';
export const AWAITING='Awaiting reset';
export const STOCKROOM_FIELDS=['storageShelf','storageBin','cellularStatus'];
export const CELLULAR_STATUSES=['Pending verification','Active / verified','Inactive / suspended','No cellular capability'];
export const inStockroom=r=>String(r?.person??'').trim().toLowerCase()===STOCKROOM.toLowerCase();
export const isStockroomReady=r=>inStockroom(r)&&r.status===READY&&!!String(r.location||'').trim();
export function stockroomChanges(record,changes,{admin=false}={}){
  const next={...record,...changes},was=inStockroom(record),is=inStockroom(next),result={...changes};
  if(!admin&&(was!==is||STOCKROOM_FIELDS.some(k=>Object.hasOwn(changes,k))))throw Error('An IT administrator must complete stockroom transfers and readiness verification.');
  if(is){
    if(!String(next.location||'').trim())throw Error('Select the branch where the stockroom is located.');
    if(!was&&!Object.hasOwn(changes,'status'))result.status=AWAITING;
    if(!was&&!Object.hasOwn(changes,'cellularStatus'))result.cellularStatus=CELLULAR_STATUSES[0];
    if((result.status??next.status)==='In service')throw Error('A stockroom asset cannot be In service. Choose its current inventory status.');
  }else{
    if(Object.hasOwn(changes,'status')&&changes.status===READY)throw Error('Assign the device to IT Stockroom before marking it Ready for Redeployment.');
    if(was){
      if(!Object.hasOwn(changes,'status')||changes.status===READY||changes.status===AWAITING)
        result.status=String(next.person||'').trim()?'Reserved':'In inventory';
      for(const key of ['storageShelf','storageBin'])if(record[key]||changes[key])result[key]='';
    }else if(['storageShelf','storageBin'].some(k=>changes[k]))throw Error('Shelf and bin are used only for IT Stockroom assets.');
  }
  for(const key of ['storageShelf','storageBin'])if(Object.hasOwn(result,key)&&String(result[key]).length>80)throw Error('Shelf and bin must be 80 characters or fewer.');
  if(Object.hasOwn(result,'cellularStatus')&&result.cellularStatus&&!CELLULAR_STATUSES.includes(result.cellularStatus))throw Error('Choose a valid cellular status.');
  return result;
}
export function stockroomSummary(records){
  const items=records.filter(inStockroom);
  return {items,ready:items.filter(isStockroomReady),pending:items.filter(r=>r.status===AWAITING),repair:items.filter(r=>r.status==='Under repair'),other:items.filter(r=>!isStockroomReady(r)&&![AWAITING,'Under repair'].includes(r.status))};
}

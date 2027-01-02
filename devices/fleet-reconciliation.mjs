// Read-only, mutually exclusive active-inventory reconciliation.
export function reconcileFleet(records,{isActive,lookups}){
  const groups={matched:[],review:[],unmatched:[]};
  const sourceReview=[];
  let retired=0;
  for(const record of records){
    if(!isActive(record)){retired++;continue;}
    const evidence=lookups(record);
    const confirmed=evidence.some(e=>e.filter==='positive'||e.filter==='negative'||e.filter==='other'||e.match!=null);
    const review=evidence.some(e=>e.filter==='review');
    if(confirmed)groups.matched.push(record);
    else if(review)groups.review.push(record);
    else groups.unmatched.push(record);
    if(review)sourceReview.push(record);
  }
  return {groups,retired,active:groups.matched.length+groups.review.length+groups.unmatched.length,sourceReview};
}

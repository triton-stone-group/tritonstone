// Reconcile only evidence from manufacturer identifiers and an authenticated,
 // service-tag-matched Dell TechDirect record. Never guess an exact model.
const trim=v=>String(v??'').trim().replace(/\s+/g,' ');
const phones=new Map([['A3084','iPhone 16 Pro Max'],['A3083','iPhone 16 Pro'],['A2848','iPhone 15 Pro'],['A2483','iPhone 13 Pro']]);
const codeIn=value=>[...String(value??'').matchAll(/\bA\d{4}\b/gi)].map(m=>m[0].toUpperCase());
const sourceValues=(r,keys)=> (r.sources||[]).flatMap(s=>keys.map(k=>s.values?.get?.(k))).filter(Boolean);
export function identifyModel(r,dell){
  const input=trim(r.rawInventoryModel??r.model),maker=trim(r.manufacturer).toLowerCase();
  if(maker==='apple'){
    const numbers=new Set([...codeIn(input),...sourceValues(r,['model','device model','model number']).flatMap(codeIn)]);
    if(numbers.size!==1)return null;
    const number=[...numbers][0],name=phones.get(number);
    if(!name||!(/^iphone\b/i.test(input)||!input||/^a\d{4}$/i.test(input)))return null;
    const model=name+' ('+number+')';
    if(input.toLowerCase()===model.toLowerCase())return null;
    return {model,original:input,source:'Apple published model number '+number};
  }
  if(maker!=='dell'||!dell||!/^[a-z0-9]{7}$/i.test(trim(r.serial))||trim(dell.serviceTag).toUpperCase()!==trim(r.serial).toUpperCase())return null;
  const factory=trim(dell.productLineDescription).replace(/^Dell\s+/i,'');
  if(!/^(?:Latitude|Precision|OptiPlex|Vostro|Inspiron|XPS)\b.*\d{3,4}\b|^Pro\s+(?:Plus\s+|Max\s+)?(?:14|16|24)\b/i.test(factory))return null;
  const oldMissing=!input||/^(?:n\/?a|none|null|unknown|not available|not recorded|don.t contact|-)$/i.test(input);
  const generic=/^(?:Dell\s+)?(?:OptiPlex(?:\s+(?:Micro|AIO\s*\+?|All[- ]in[- ]One|Desktop|Tower))?|Latitude|Precision|Vostro|Inspiron|XPS)$/i.test(input);
  const comparable=s=>trim(s).replace(/^Dell\s+/i,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  if(!oldMissing&&!generic)return null;
  if(generic&&!comparable(factory).includes(comparable(input).replace(/(?:micro|aio|allinone|desktop|tower)$/,'')))return null;
  // A generic product line cannot contradict a specifically recorded chassis.
  const knownChassis=/\b(micro|aio\s*\+?|all[- ]in[- ]one)\b/i.exec(input)?.[1];
  const factoryChassis=/\b(micro|mff|aio|all[- ]in[- ]one|tower|sff)\b/i.exec(factory)?.[1];
  if(knownChassis&&(!factoryChassis||(/micro/i.test(knownChassis)!==/micro|mff/i.test(factoryChassis))))return null;
  return {model:factory,original:input,source:'Dell TechDirect matching service tag'};
}
export function applyIdentifiedModel(r,dell){
  const result=identifyModel(r,dell);
  if(!result)return false;
  if(r.model===result.model&&r.modelResolution===result.source)return false;
  r.rawInventoryModel=result.original;
  r.model=result.model;r.modelResolution=result.source;
  if(r.search!==undefined)r.search+=' '+result.model.toLowerCase();
  return true;
}

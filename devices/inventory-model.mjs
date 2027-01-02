export const clean = value => String(value ?? '').trim();
export const fold = value => clean(value).toLowerCase();
export const compact = value => fold(value).replace(/[^a-z0-9]/g, '');
export const valid = value => !/^(?:|n\/?a|none|null|unknown|not available|not enrolled on vmw|-)$/i.test(clean(value));
export const pick = (record, ...keys) => keys.map(key => record.values.get(key)).find(value => valid(value)) || '';

export function deviceType(value, model = '') {
  const type = fold(value),
    modelName = fold(model),
    text = type + ' ' + modelName;
  // Model family outranks a contradictory spreadsheet form factor.
  if (/\boptiplex\b/.test(modelName)) return /\b(?:aio|all[- ]in[- ]one)\b/.test(modelName)?'All-in-one':/\b(?:micro|mff)\b/.test(modelName)?'Micro desktop':'Desktop / tower';
  if (/\bsurface\s+laptop\b/.test(modelName)) return 'Laptop';
  if (/\bsurface\s+book\b/.test(modelName)) return 'Laptop / 2-in-1';
  if (/\bsurface\s+(pro|go)\b/.test(modelName)) return 'Tablet';
  if (/mifi|aircard|cradlepoint|hotspot|mobile router/.test(text)) return 'MiFi';
  if (/smartphone|iphone|\bphone\b/.test(text)) return 'Smartphone';
  if (/ipad|tablet/.test(text)) return 'Tablet';
  if (/2n1|2in1|2.in.1|convertible/.test(text)) return 'Laptop / 2-in-1';
  if (/laptop|notebook|latitude|macbook/.test(text)) return 'Laptop';
  if (/aio|all.in.one/.test(text)) return 'All-in-one';
  if (/micro|mini.*(?:pc|tower)/.test(text)) return 'Micro desktop';
  if (/tower|desktop|optiplex/.test(text)) return 'Desktop / tower';
  if (/monitor|display/.test(text)) return 'Monitor';
  return valid(value) && !/^\d+$/.test(clean(value)) ? clean(value) : 'Unclassified';
}

export function manufacturer(value, model = '') {
  const text = fold(value);
  if (/dell/.test(text)) return 'Dell';
  if (/hewlett|^hp(?:\b|$)/.test(text)) return 'HP';
  for (const name of ['Apple', 'Samsung', 'Lenovo', 'ASUS', 'Acer', 'Microsoft', 'Netgear', 'Cradlepoint', 'Cisco']) {
    if (text.includes(fold(name))) return name;
  }
  if (valid(value) && !/contact|do not|don't/i.test(value)) return clean(value);
  if (/^(iphone|ipad|macbook|imac)/i.test(model)) return 'Apple';
  if (/^(galaxy|sm-[a-z0-9])/i.test(model)) return 'Samsung';
  return 'Unclassified';
}

// EIDs are 32-digit text identifiers. Never round numeric spreadsheet cells or
// infer them from an unlabeled number in a note. Explicit columns take precedence.
export const validEid = value => /^\d{32}$/.test(clean(value));
export function readEid(record) {
  const explicit = ['eid', 'eid number', 'esim eid', 'e-sim eid', 'embedded identity document']
    .map(key => record.values.get(key)).find(validEid);
  if (explicit) return clean(explicit);
  const candidates = new Set();
  for (const [key, value] of record.values) {
    if (!/^(?:(?:inventory |asset |equipment |device )?(?:notes?|comments?|remarks?))(?:\s*\d+)?$/i.test(key)) continue;
    for (const match of clean(value).matchAll(/\bEID\s*(?:number\s*)?[:#=–—-]?\s*(\d{32})(?!\d)/gi)) candidates.add(match[1]);
  }
  return candidates.size === 1 ? [...candidates][0] : '';
}

export function normalize(record) {
  const model = pick(record, 'model', 'device model');
  const rawType = pick(record, 'device type', 'type');
  const serial = pick(record, 'serial/ service tag', 'serial #', 'serial number', 'service tag', 'serial');
  const tag = pick(record, 'tag #', 'asset tag #', 'asset tag', 'asset id');
  const device = pick(record, 'device name');
  const explicitImei = pick(record, 'imei', 'imei number');
  const imei = explicitImei || (/^\d{15}(?:\s*\(imei\))?$/i.test(device) ? device.replace(/\D/g, '') : '');
  return {
    ...record,
    tag,
    serial,
    imei,
    eid: readEid(record),
    device,
    model,
    person: pick(record, 'name', 'employee name', 'assigned to'),
    location: clean(pick(record, 'location', 'inv. location', 'branch')).toUpperCase(),
    type: deviceType(rawType, model),
    manufacturer: manufacturer(pick(record, 'manufacturer', 'device make', 'make'), model),
    touch: /not touch|non.touch|without touch/.test(fold(rawType)) ? 'No' : /touch/.test(fold(rawType)) ? 'Yes' : 'Unspecified',
    phone: pick(record, 'cell number', 'phone number'),
    os: pick(record, 'os', 'operating system'),
    title: valid(device) ? device : model || (valid(rawType) ? rawType : '') || tag || serial || 'Unidentified asset',
    asset: Boolean(tag || serial || imei || (valid(device) && !/^(open|guest|warehouse|reception)/i.test(device)) || valid(rawType) || model),
    sources: [record],
    conflicts: []
  };
}

// 2026-12-31: approved MDL/AT&T name-format exceptions. Keep the MDL
// assignment, not the shortened carrier label. Scope to these reviewed assets
// and require matching hardware identity and no other source conflicts.
// Do not use names as join keys, or auto-clear unrelated/new discrepancies.
const approvedNameFormats = new Map([
  ['1355', 'middle'], ['1320', 'middle'], ['1354', 'short-first'],
  ['1358', 'middle'], ['1353', 'middle-first'], ['1321', 'middle'],
  ['1328', 'middle'], ['1332', 'middle'], ['1359', 'middle'], ['1349', 'middle']
]);
const assignmentWords = value => fold(value).match(/[a-z]+/g) || [];
function approvedAssignmentFormat(row) {
  const mode = approvedNameFormats.get(clean(row.tag));
  if (!mode || row.conflicts.length !== 1 || row.conflicts[0] !== 'person differs between sources.' ||
      row.sources.length !== 2) return false;
  const mdl = row.sources.find(source => fold(source.sheet) === 'mdl');
  const carrier = row.sources.find(source => fold(source.sheet) === 'at&t list');
  if (!mdl || !carrier) return false;
  const primary = normalize(mdl), other = normalize(carrier);
  if (clean(primary.tag) !== clean(row.tag) || clean(other.tag) !== clean(row.tag) ||
      !['serial','imei'].some(key => valid(primary[key]) && valid(other[key]) &&
          compact(primary[key]) === compact(other[key])) ||
      ['serial','imei'].some(key => valid(primary[key]) && valid(other[key]) &&
          compact(primary[key]) !== compact(other[key]))) return false;
  const a = assignmentWords(primary.person), b = assignmentWords(other.person);
  if (a.length < 3 || b.length !== 2 || a.at(-1) !== b[1] ||
      /^(jr|sr|ii|iii|iv)$/.test(a.at(-1))) return false;
  const same = mode === 'middle' ? a[0] === b[0] :
    mode === 'short-first' ? a[0] === 'alexander' && b[0] === 'alex' :
    mode === 'middle-first' && a.slice(1,-1).includes(b[0]);
  if (!same) return false;
  row.person = primary.person;
  return true;
}

// Names and phone numbers describe assignments, and are never device join keys.
export function mergeAssets(input) {
  const rows = input.map(normalize).filter(row => row.asset);
  const output = [],
    index = new Map();
  const keys = row => ['serial', 'imei', 'tag'].filter(key => valid(row[key])).map(key => key + ':' + compact(row[key]));
  for (const row of rows) {
    const matches = new Set(keys(row).flatMap(key => [...(index.get(key) || [])]));
    let target = matches.size === 1 ? [...matches][0] : null;
    if (target && ['serial', 'imei'].some(key => valid(target[key]) && valid(row[key]) && compact(target[key]) !== compact(row[key]))) {
      target.conflicts.push('Shared identifier has conflicting serial or IMEI. Records kept separate.');
      row.conflicts.push('Shared identifier has conflicting serial or IMEI. Records kept separate.');
      target = null;
    }
    if (matches.size > 1) {
      row.conflicts.push('Identifiers point to multiple records. Review required.');
      for (const match of matches) match.conflicts.push('Ambiguous identifier match. Review required.');
    }
    if (target) {
      target.sources.push(...row.sources);
      for (const key of ['tag', 'serial', 'imei', 'eid', 'device', 'model', 'person', 'location', 'phone', 'os', 'manufacturer', 'type', 'touch']) {
        if ((!valid(target[key]) || ['Unclassified', 'Unspecified'].includes(target[key])) && valid(row[key])) target[key] = row[key];
        else if (['tag', 'person', 'location', 'model', 'eid'].includes(key) && valid(row[key]) && valid(target[key]) && compact(row[key]) !== compact(target[key])) target.conflicts.push(key + ' differs between sources.');
      }
    } else {
      target = row;
      output.push(target);
    }
    for (const key of keys(row)) {
      if (!index.has(key)) index.set(key, new Set());
      index.get(key).add(target);
    }
  }
  for (const row of output) {
    row.conflicts = [...new Set(row.conflicts)];
    if (approvedAssignmentFormat(row)) row.conflicts = [];
    row.search = fold([row.title, row.type, row.manufacturer, row.person, row.location, row.tag, row.serial, row.imei, row.eid, row.device, row.model, row.phone, row.os].join(' '));
    row.identifiers = [row.tag, row.serial, row.imei, row.eid, row.device].filter(valid).map(compact);
  }
  return output;
}

// Read current assignments after edits. Never search hidden workbook cells.
const nameParts = value => fold(value).normalize('NFKD').replace(/\p{M}/gu,'')
  .replace(/['’]/g,'').match(/[\p{L}\p{N}]+/gu) || [];

// Search aliases are read-only: account names are never asset join keys or assignments.
// Only explicit current username fields from the already-authorized inventory sources
// are indexed; historical users, free-text notes, and credentials are not consulted.
const accountColumns=['vmw username','vmware username','workspace one username','workspace one user name','mdm username','device username','device user name','username','user name','user principal name','upn','login name'];
const searchCompact=value=>nameParts(value).join('');
// These are naming conventions, not device IDs. Match only an observed current
// account/assignment label; no hard-coded serials or changes to source records.
const accountFamilies=[
  ['indriver1','Indy Driver','IN Driver','Indianapolis Driver'],
  ['vardcdriver','VA Driver','VARDC Driver','Virginia Driver'],
  ['osrtestunit','OSR Tester','OSR Test Unit','OSR Test','OSR Test - Activation Pending']
].map(forms=>({forms,keys:new Set(forms.map(searchCompact))}));
export function assetAccountAliases(row){
  const aliases=new Set();
  const add=value=>{
    if(typeof value!=='string'||!valid(value)||value.length>150)return;
    const label=value.trim();aliases.add(label);
    if(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(label))aliases.add(label.split('@')[0]);
  };
  for(const source of row.sources||[]){
    for(const key of accountColumns)add(source.values?.get(key));
    // The OSR pilot's two devices are explicitly labeled in the current Device
    // Inventory Status column (not as an assigned employee or a username).
    // Accept only that controlled label, never arbitrary notes or old users.
    if(fold(source.sheet)==='device inventory' &&
       searchCompact(source.values?.get('status'))==='osrtestactivationpending')
      add('OSR Test - Activation Pending');
    const sourceName=pick(source,'name','employee name','assigned to');
    if(sourceName&&searchCompact(sourceName)===searchCompact(row.person))add(pick(source,'work email','work contact: work email','email'));
  }
  add(row.employeeDirectoryEmail);
  const labels=[row.person,row.employeeName,row.device,...aliases].map(searchCompact).filter(Boolean);
  for(const family of accountFamilies)if(labels.some(label=>family.keys.has(label)))for(const form of family.forms)add(form);
  return [...aliases];
}
export function accountSearchMatcher(records,query){
  const words=nameParts(query),id=words.join('');
  if(id.length<2||!/[\p{L}]/u.test(id))return null;
  const matches=new Set(records.filter(row=>assetAccountAliases(row).some(alias=>{
    const parts=nameParts(alias),key=parts.join('');
    // Compact prefixes support typed account names with or without punctuation.
    return key.startsWith(id)||words.every(word=>parts.some(part=>part.startsWith(word)));
  })));
  return matches.size?row=>matches.has(row):null;
}

export function assetMatcher(records, query) {
  const term=fold(query);
  if(!term)return ()=>true;
  const names=nameParts(term);
  const accounts=accountSearchMatcher(records,term);
  if(names.length && /^[\p{L}\p{M}\s.,’'-]+$/u.test(term)){
    const assigned=row=>{
      const parts=nameParts(row.person);
      return names.every(word=>parts.includes(word));
    };
    if(records.some(assigned))return row=>assigned(row)||!!accounts?.(row);
    // Match the start of a name word while it is still being typed.
    const partial=row=>{const parts=nameParts(row.person);return names.every(word=>parts.some(part=>part.startsWith(word)));};
    if(records.some(partial))return row=>partial(row)||!!accounts?.(row);
  }
  if(accounts)return accounts;
  const words=term.split(/\s+/),id=compact(term);
  const required=words.filter(word=>/^[a-z]+$/.test(word)&&records.some(r=>nameParts(r.person).includes(word)));
  return row=>{
    const parts=nameParts(row.person);
    if(!required.every(word=>parts.includes(word)))return false;
    const phone=String(row.phone||'').replace(/\D/g,'');
    if(id && (/^\d+$/.test(id)&&phone.includes(id) ||
      [row.tag,row.serial,row.imei,row.eid,row.device].some(v=>valid(v)&&compact(v).includes(id))))return true;
    const details=fold([row.model,row.modelGroup,row.manufacturer,row.category,row.type,row.location,
      row.tag,row.serial,row.imei,row.eid,row.device,row.phone,row.os,row.touch,
      /2-in-1/.test(row.type)?'convertible 2in1 2n1':''].join(' '));
    return words.every(word=>details.includes(word) || (nameParts(word).length===1 && parts.includes(nameParts(word)[0])));
  };
}

export function filterAssets(records, filters) {
  const matches=assetMatcher(records,filters.query),id=compact(filters.query);
  return records.filter(row => (!filters.location || row.location === filters.location) &&
      (!filters.type || row.type === filters.type) && (!filters.manufacturer || row.manufacturer === filters.manufacturer) &&
      (!filters.touch || row.touch === filters.touch) && (!filters.source || row.sources.some(source => source.sheet === filters.source)) &&
      (!filters.quality || (filters.quality === 'conflicts' ? row.conflicts.length : !row.serial && !row.imei)) &&
      matches(row))
    .sort((a, b) => {
      if (id) {
        const exact = Number(b.identifiers.includes(id)) - Number(a.identifiers.includes(id));
        if (exact) return exact;
      }
      const key = filters.sort || 'title';
      return clean(a[key]).localeCompare(clean(b[key]), undefined, {
        numeric: true,
        sensitivity: 'base'
      });
    });
}

// Search and person drill-down must not silently paginate or truncate matching devices.
export function assetResultWindow(records, limit, showAll=false){
  if(showAll)return {rows:records,previous:false,next:false,page:1,pages:1};
  const page=Math.max(1,Math.min(Math.ceil(records.length/8)||1,Math.ceil(limit/8)||1));
  return {rows:records.slice((page-1)*8,page*8),previous:page>1,next:page*8<records.length,page,pages:Math.ceil(records.length/8)||1};
}
export function fleetSearchResults(matches,source,query){
  return {total:matches.length,source,matches:matches.map(r=>({
    title:r.model||r.device||r.type||'IT asset',person:valid(r.person)?r.person:'',location:valid(r.location)?r.location:'',
    category:r.category||r.type||'',tag:valid(r.tag)?r.tag:'',serial:valid(r.serial)?r.serial:'',
    lookup:[r.tag,r.serial,r.imei,r.device].find(v=>valid(v)&&!/contact|guest|warehouse|reception/i.test(v))||query
  }))};
}

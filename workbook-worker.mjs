const portalSheet = 'Portal Asset Changes';
const parserUrl = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs';
const knownHeader = /^(location|inv\. location|name|work email|remote|tag\s*#|serial\s*#|device name|device type|type|manufacturer|model|status|notes|old user|os|service tag|ram|memory|processor|storage|screen|touchscreen|warranty)$/i;
const fold = value => String(value ?? '').trim().toLowerCase();
const compact = value => fold(value).replace(/[^\p{L}\p{N}]/gu, '');
const get = (record, ...keys) => keys.map(key => record.values.get(key)).find(Boolean) || '';
const columnLabel = index => {
  let name = '';
  for (let n = index + 1; n; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + (n - 1) % 26) + name;
  return 'Column ' + name;
};

export function readRoster(workbook, utils) {
  return workbook.SheetNames.map(name => {
    const sheet = workbook.Sheets[name];
    if(['Purchase Costs','Purchase Imports'].includes(name))return {name,records:[],purchases:utils.sheet_to_json(sheet,{header:1,blankrows:false,raw:true})};
    if (name === portalSheet) return {name,records:[],changes:utils.sheet_to_json(sheet,{header:1,blankrows:false})};
    const range = utils.decode_range(sheet['!ref'] || 'A1');
    const readRow = row => Array.from({
      length: range.e.c + 1
    }, (_, col) => {
      const cell = sheet[utils.encode_cell({
        r: row,
        c: col
      })];
      return cell ? String(cell.w ?? utils.format_cell(cell)).trim() : '';
    });
    let headerRow = range.s.r;
    for (let row = range.s.r; row <= Math.min(range.e.r, range.s.r + 30); row++) {
      if (readRow(row).filter(value => knownHeader.test(value) || /^(employee name|asset tag #|serial number|device make|imei|cell number|service tag)$/i.test(value)).length >= 2) {
        headerRow = row;
        break;
      }
    }
    const first = readRow(headerRow);
    const hasHeader = first.filter(value => knownHeader.test(value) || /^(employee name|asset tag #|serial number|device make|imei|cell number|service tag)$/i.test(value)).length >= 2;
    const columns = first.map((value, i) => hasHeader && value ? value : columnLabel(i));
    const records = [];
    for (let row = headerRow + Number(hasHeader); row <= range.e.r; row++) {
      const cells = readRow(row);
      const fields = columns.map((label, i) => ({
        label,
        value: cells[i],
        key: fold(label)
      }));
      if (!fields.some(field => field.value !== '')) continue;
      const record = {
        sheet: name,
        row: row + 1,
        fields,
        values: new Map()
      };
      for (const {
          key,
          value
        }
        of fields)
        if (value || !record.values.has(key)) record.values.set(key, value);
      record.tag = get(record, 'tag #');
      record.serial = get(record, 'serial/ service tag', 'serial #');
      record.device = get(record, 'device name');
      record.person = get(record, 'name');
      record.location = get(record, 'location', 'inv. location') || (name.startsWith('Houston') ? 'Houston' : '');
      record.type = get(record, 'device type', 'type');
      record.title = record.device || get(record, 'model') || record.type || record.tag || record.serial || cells.find(Boolean);
      record.search = fold(cells.join(' '));
      record.identifiers = [record.tag, record.device, record.serial].map(compact).filter(Boolean);
      // A lone counter in the Device Type column is not equipment.
      if (fold(name) === 'device inventory' && String(record.type).trim() === '1' &&
          fields.filter(field => String(field.value ?? '').trim()).length === 1) continue;
      records.push(record);
    }
    return {
      name,
      records
    };
  });
}

async function readWorkbook(file, library) {
  if (!/\.(xlsx|csv)$/i.test(file.name)) throw Error('Choose an .xlsx or .csv export.');
  if (file.size > 25 * 1024 * 1024) throw Error('Choose a file no larger than 25 MB.');
  const csv = /\.csv$/i.test(file.name);
  const workbook = library.read(csv ? await file.text() : await file.arrayBuffer(), {type: csv ? 'string' : 'array', raw: true});
  const sheets = workbook.SheetNames.map(name => [name, library.utils.sheet_to_json(workbook.Sheets[name], {header: 1, raw: true, blankrows: true})]);
  return sheets;
}


if(typeof DedicatedWorkerGlobalScope!=='undefined' && self instanceof DedicatedWorkerGlobalScope){
 self.onmessage=async({data:{kind,input}})=>{
  try{
   const library=await import(parserUrl);
   let value;
   if(kind==='employee-directory'){
     const {extractRows}=await import('./knowbe4/report.mjs?v=4');
     const book=library.read(input,{type:'array',raw:true,cellHTML:false});
     const sheets=book.SheetNames.filter(name=>/^active[ _-]+list/i.test(name)).map(name=>[name,library.utils.sheet_to_json(book.Sheets[name],{header:1,raw:true,blankrows:true})]);
     value=extractRows(sheets,'active').filter(row=>row.name&&String(row.status||'').toLowerCase()!=='terminated').map(({name,email,location})=>({name,email,location}));
   }else value=kind==='training'?await readWorkbook(input,library):readRoster(library.read(input,{type:'array',cellHTML:false}),library.utils);
   self.postMessage({value});
  }catch(e){self.postMessage({error:true})}
 }
}
export function parseOffThread(kind,input,signal){
 return new Promise((resolve,reject)=>{
  signal.throwIfAborted();
  const worker=new Worker(import.meta.url,{type:'module',name:'Triton '+kind});
  const stop=()=>{clearTimeout(timer);signal.removeEventListener('abort',abort);worker.terminate()};
  const fail=()=>{stop();reject(Error('Workbook worker unavailable'))};
  const abort=()=>{stop();reject(signal.reason)};
  const timer=setTimeout(fail,60000);
  signal.addEventListener('abort',abort,{once:true});
  worker.onerror=worker.onmessageerror=fail;
  worker.onmessage=({data})=>{if(data.error)return fail();stop();resolve(data.value)};
  try{worker.postMessage({kind,input},kind==='employee-directory'&&input instanceof ArrayBuffer?[input]:[])}catch{fail()}
 })
}

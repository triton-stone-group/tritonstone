import test from 'node:test';
import assert from 'node:assert/strict';
import {workbookHistory,workbookNoteSegments,historyBreakdown,historySort,readableWorkbookDate,workbookPassageText,buildAssetHistory,filterHistory,makeAssetEvent,readAssetEvents} from '../devices/asset-audit.mjs';
const source=(row,fields)=>({sourceName:'Example.xlsx',sheet:'MDL',row,fields:Object.entries(fields).map(([label,value])=>({label,value}))});
const source1=source(12,{'Notes':'2023 — issued to Person A\n2024 — returned from Person A\nReassigned to Person B','Old User':'Person A','Unrelated':'Ignore this'});
const record={key:'serial=abc',tag:'100',serial:'ABC',model:'Laptop model',person:'Person B',location:'B',sources:[source1,source(18,{'Notes':source1.fields[0].value,'Old User':'Person C','Remarks':'Repaired'})]};
test('preserve original multiline note and source row references, prior-user values, and deduplicate identical copied notes',()=>{
 const notes=workbookHistory(record);
 assert.equal(notes.length,4);assert.equal(notes[0].note,source1.fields[0].value);assert.equal(notes[0].sources.length,2);
 assert.ok(notes.some(e=>e.note==='Person A'));assert.ok(notes.some(e=>e.note==='Person C'));assert.ok(notes.every(e=>e.at===undefined));
});
test('group original notes, prior workbook edits, and actual portal changes with separate source categories',()=>{
 const event={...makeAssetEvent(record,{person:'Person D'},'Transferred per request','admin@example.invalid','2026-12-22T20:00:00Z','a'),key:record.key};
 const legacy=readAssetEvents([[],[record.key,'{"location":"B"}','2025-12-09T12:00:00Z']]);
 const groups=buildAssetHistory([record],[...legacy,event]);
 assert.equal(groups.length,1);assert.equal(groups[0].entries.length,6);assert.equal(groups[0].entries[0].kind,'portal');
 assert.equal(groups[0].entries.at(-1).kind,'legacy');assert.equal(groups[0].entries.at(-1).fields.location.before,null);
 assert.deepEqual(groups[0].entries[0].fields.person,{before:'Person B',after:'Person D'});
 for(const query of ['Person A','Person B','Person C','ABC','100','Transferred per request','admin@example.invalid'])assert.equal(filterHistory(groups,query).length,1,query);
 assert.equal(filterHistory(groups,'','workbook')[0].entries.length,4);assert.equal(filterHistory(groups,'','portal')[0].entries.length,1);
 assert.equal(filterHistory(groups,'nonexistent').length,0);
});
test('does not combine two assets for the same user or infer ambiguous keys; includes unmatched event as separate group',()=>{
 const other={...record,key:'serial=xyz',tag:'200',serial:'XYZ'};
 const groups=buildAssetHistory([record,other],[{key:'serial=orphan',asset:'Old identifier',action:'Historical edit',fields:{},note:'Reason not recorded'}]);
 assert.equal(groups.length,3);assert.equal(filterHistory(groups,'Person B').length,2);assert.equal(groups.filter(g=>!g.record).length,1);
});
test('blank workbook notes do not create history',()=>assert.equal(workbookHistory({sources:[source(2,{'Notes':'N/A','Old User':' - ','Comments':''})]}).length,0));

test('explicit workbook date-parts are presented in original order, without guessed years or splitting prose dates',()=>{
 const note='Original text 12/05/25--Prior user retired on 12/02/25. 12/14--Returned. 1/3/26–No marker. 1/8/26-New owner.';
 const parts=workbookNoteSegments(note);
 assert.deepEqual(parts.map(p=>p.date),[null,'12/05/25','12/14','1/8/26']);
 assert.match(parts[1].text,/retired on 12\/02\/25/);
 assert.match(parts[2].text,/1\/3\/26–No marker/);
 assert.equal(workbookNoteSegments('Prior user retired on 12/02/25.').length,1);
});

test('separate historical previous-user cells from activity without inventing transfers',()=>{
 const groups=buildAssetHistory([record],[]);
 const stats=historyBreakdown(groups[0].entries);
 assert.equal(stats.previous.length,2);assert.equal(stats.notes.length,2);
 assert.equal(stats.portal.length,0);assert.equal(stats.passages,2);
});
test('format dates for readability without assuming two-digit year or adding an absent year',()=>{
 assert.equal(readableWorkbookDate('12/05/25'),"Dec 5, '25");
 assert.equal(readableWorkbookDate('12/5/2025'),'Dec 5, 2025');
 assert.equal(readableWorkbookDate('4/2'),'Apr 2 · year unknown');
 assert.equal(readableWorkbookDate(null),'Date not recorded');
 assert.equal(workbookPassageText({date:'12/05/25',text:'12/05/25--Transferred'}),'Transferred');
 assert.equal(workbookPassageText({date:null,text:'Unstructured note'}),'Unstructured note');
});
test('most-history sort prioritizes an actual logged change, then documented records, without inferring a transfer date',()=>{
 const other={...record,key:'serial=xyz',tag:'200',serial:'XYZ',model:'Alpha',sources:[source(30,{Notes:'A single note'})]};
 const event={...makeAssetEvent(other,{person:'Person D'},'Changed per request','admin@example.invalid','2026-12-22T20:00:00Z','b'),key:other.key};
 const groups=buildAssetHistory([record,other],[event]);
 assert.equal(historySort(groups)[0].group.record.key,other.key);
 assert.equal(historySort(buildAssetHistory([record,other],[]))[0].group.record.key,record.key);
 assert.equal(historySort(groups,'name')[0].group.record.key,other.key);
});

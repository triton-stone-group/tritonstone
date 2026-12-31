import {test} from 'node:test';
import assert from 'node:assert/strict';
import {equipmentReadiness,requirementsFor} from '../employee-lifecycle/equipment-readiness.mjs';
const role={equipment:[{name:'Computer',value:'Required'},{name:'Desk phone',value:'Yes'},{name:'Mobile phone',value:'No'},{name:'Tablet',value:'No'}]};
const base={employee:'Sample Hire',branch:{name:'Example',code:'HV'},role};
const laptop=(fields={})=>({type:'Laptop',category:'Laptops',model:'Standard Laptop',tag:'TEST',location:'HV',...fields});
test('assigned hardware is not automatically ready; desk phone never mistaken for mobile',()=>{
 const rows=equipmentReadiness({...base,fleet:{items:[laptop({person:'Sample Hire',status:''}),{type:'Smartphone',model:'iPhone',person:'Sample Hire',location:'HV'}]}});
 assert.equal(rows[0].state,'Assigned · verify readiness');assert.equal(rows[1].state,'Manual verification');assert.equal(rows[2].state,'Not required');
});
test('available stock uses approved classifier and excludes retired, assigned and conflicted devices',()=>{
 const rows=equipmentReadiness({...base,fleet:{items:[laptop({person:'Open',status:'In inventory'}),laptop({person:'Spare',location:'KN'}),laptop({person:'Other Person'}),laptop({person:'Open',status:'Retired'}),laptop({person:'Open',conflicts:['disagreement']})]}});
 assert.equal(rows[0].state,'Available locally');assert.equal(rows[0].local.length,1);assert.equal(rows[0].elsewhere.length,1);
});
test('requirements override role; missing is review; manual readiness is explicit',()=>{
 assert.equal(requirementsFor(role,{'Computer':'Not required'})[0].required,'Not required');
 assert.equal(requirementsFor(null)[0].required,'Review');
 assert.equal(equipmentReadiness({...base,confirmed:{'Desk phone':true}})[1].state,'Confirmed ready');
});
test('missing cellular source never represented as zero stock',()=>{
 const r=equipmentReadiness({...base,overrides:{'Mobile phone':'Required'},fleet:{items:[],carrier:{status:'Unavailable'}}});
 assert.equal(r[2].state,'Inventory incomplete');
});

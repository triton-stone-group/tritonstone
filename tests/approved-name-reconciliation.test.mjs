import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeAssets} from '../devices/inventory-model.mjs';

const record = (sheet, tag, person, extra={}) => ({
  sheet, row: 1, values: new Map(Object.entries({
    'tag #': tag, 'serial #': 'DEMO-'+tag, 'imei': '123456789012345',
    'name': person, 'model': 'Example tablet', 'location': 'TEST', ...extra
  }))
});
const pair = (tag, primary, carrier, extra={}) => [
  record('MDL',tag,primary), record('AT&T List',tag,carrier,extra)
];

test('ten approved name-format-only assets preserve the full MDL name', () => {
  const samples = [
    ['1355','Casey J Example','CASEY EXAMPLE'],
    ['1320','Riley M Example','RILEY EXAMPLE'],
    ['1354','Alexander James Example','ALEX EXAMPLE'],
    ['1358','Taylor Morgan Example','TAYLOR EXAMPLE'],
    ['1353','Joseph Aaron Example','AARON EXAMPLE'],
    ['1321','Angel Murillo Example','ANGEL EXAMPLE'],
    ['1328','Matthew Steven Example','MATTHEW EXAMPLE'],
    ['1332','Steven L Example','STEVEN EXAMPLE'],
    ['1359','Wilton Jose Example','WILTON EXAMPLE'],
    ['1349','Matthew Bradley Example','MATTHEW EXAMPLE']
  ];
  for (const [tag,full,short] of samples) {
    for (const input of [pair(tag,full,short),pair(tag,full,short).reverse()]) {
      const [result] = mergeAssets(input);
      assert.equal(result.person,full);
      assert.deepEqual(result.conflicts,[]);
      assert.equal(result.sources.length,2);
    }
  }
});

test('non-approved assets, different assignments and other conflicts remain flagged', () => {
  for (const rows of [
    pair('1340','James A Example','BO EXAMPLE'),
    pair('1322','Austin P Example','BRIAN SAMPLE'),
    pair('9999','Casey J Example','CASEY EXAMPLE'),
    pair('1355','Casey J Example','CASEY SAMPLE'),
    pair('1355','Casey J Example','CASEY EXAMPLE',{'model':'Other model'}),
    pair('1355','Casey J Example','CASEY EXAMPLE',{'location':'OTHER'}),
    pair('1355','Casey J Example','CASEY EXAMPLE',{'serial #':'DIFFERENT'}),
    pair('1355','Casey J Example','CASEY EXAMPLE',{'serial #':'','imei':''})
  ]) assert.ok(mergeAssets(rows).some(result=>result.conflicts.length));
});

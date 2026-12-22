import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('all production audit importers use one versioned module URL',()=>{
 const paths=['index.html','contracts/milestones.mjs','devices/roster.mjs','hr/vision.mjs','inventory/calendar.mjs','inventory/historical-audit.mjs','outbound-mail/mail.js'];
 const versions=paths.map(p=>{const source=readFileSync(new URL('../'+p,import.meta.url),'utf8');const match=source.match(/portal-audit\.mjs\?v=([a-z0-9-]+)/i);assert.ok(match,p);return match[1];});
 assert.equal(new Set(versions).size,1);
});

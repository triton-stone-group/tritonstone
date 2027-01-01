import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import jsQR from 'jsqr';
import {qrMatrix,labelLink} from '../operations/qr.mjs';
const url=labelLink('https://example.invalid/tritonstone/','FAKE-123');
const grid=qrMatrix(url),scale=8,width=(grid.length+8)*scale,pixels=new Uint8ClampedArray(width*width*4).fill(255);
for(let y=0;y<grid.length;y++)for(let x=0;x<grid.length;x++)if(grid[y][x])for(let j=0;j<scale;j++)for(let i=0;i<scale;i++){const k=(((y+4)*scale+j)*width+(x+4)*scale+i)*4;pixels[k]=pixels[k+1]=pixels[k+2]=0;}
assert.equal(jsQR(pixels,width,width)?.data,url,'QR must decode to the exact authenticated device locator');
const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
try{
for(const size of [{width:1440,height:900},{width:390,height:844}]){
 const page=await browser.newPage({viewport:size,isMobile:size.width<500,hasTouch:size.width<500});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/tests/operations-fixture.html');
 await page.getByRole('heading',{name:'Employee 360',exact:true}).waitFor();
 await page.getByRole('searchbox',{name:'Search employees'}).fill('Fictional Person');
 await page.getByRole('button',{name:'View',exact:true}).first().click();
 await page.getByRole('heading',{name:'Fictional Person',exact:true}).waitFor();assert.ok(await page.getByText('Fictional Laptop',{exact:true}).isVisible());assert.ok(await page.getByRole('heading',{name:'Equipment recovery checklist'}).isVisible());assert.ok(await page.locator('.o360-detail').getByText('Verified account match',{exact:true}).isVisible());
 await page.getByRole('button',{name:'Audit history',exact:true}).click();assert.equal(await page.locator('#destination').textContent(),'Device Inventory|FAKE-1|Audit history');
 await page.getByRole('button',{name:'Transfer / update',exact:true}).click();assert.equal(await page.locator('#destination').textContent(),'Device Inventory|FAKE-1|Assignment');
 assert.ok(await page.locator('.ops360').evaluate(e=>e.scrollWidth<=e.clientWidth+2));
 await page.getByRole('button',{name:'Fixture Branch'}).click();await page.getByRole('searchbox',{name:'Search branches'}).fill('Fictional North');await page.getByRole('button',{name:'View',exact:true}).click();
 await page.getByRole('heading',{name:'Fictional North',exact:true}).waitFor();assert.ok(await page.getByRole('heading',{name:'Branch shipments'}).isVisible());assert.ok(await page.getByText('TEST-PRO',{exact:true}).isVisible());
 assert.ok(await page.locator('.ops360').evaluate(e=>e.scrollWidth<=e.clientWidth+2));
 await page.getByRole('button',{name:'Fixture Operations'}).click();await page.getByRole('heading',{name:'IT Operations Center',exact:true}).waitFor();await page.getByRole('heading',{name:'Data quality center'}).waitFor();assert.ok(await page.getByRole('heading',{name:'Five-year equipment forecast'}).isVisible());assert.ok(await page.getByText('Task tracker · No saved records',{exact:true}).isVisible());await page.getByRole('heading',{name:'Weekday email digest'}).waitFor();assert.ok(await page.getByText(/Microsoft 365 workflow reads the current saved/).isVisible());assert.ok(await page.getByText(/Failed reads are flagged rather than silently sending an older portal snapshot/).isVisible());assert.equal(await page.getByRole('button',{name:'Save digest snapshot now'}).count(),0);assert.equal(await page.locator('#destination').getAttribute('data-digest'),null,'opening Operations must not write a digest snapshot');assert.ok(await page.locator('.ops360').evaluate(e=>e.scrollWidth<=e.clientWidth+2));
 await page.getByRole('button',{name:'Fixture Denied'}).click();assert.equal(await page.getByRole('heading',{name:'Employee 360',exact:true}).count(),0);
 await page.getByRole('button',{name:'Fixture Offline'}).click();await page.getByText('Primary asset workbook · Unavailable').waitFor();assert.ok(await page.getByText('Inventory unavailable. Forecast cannot be calculated.').isVisible());assert.equal(await page.locator('#destination').getAttribute('data-digest'),null,'offline view must not write a digest snapshot');
 assert.deepEqual(errors,[]);console.log('PASS',size,'Employee and Branch 360, deep links, role denial, source failures, reporting and overflow');await page.close();
}
}finally{await browser.close();}

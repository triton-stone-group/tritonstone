// Fixed QR Code Model 2, version 5-L, byte mode, mask 0. All processing local.
// 108 data + 26 Reed-Solomon parity codewords in one block.
const SIZE=37,DATA=108,ECC=26;
const bit=(x,i)=>(x>>>i)&1;
function mul(a,b){let x=0;while(b){if(b&1)x^=a;b>>>=1;a<<=1;if(a&256)a^=0x11d;}return x;}
function parity(data){let generator=[1],root=1;for(let i=0;i<ECC;i++){const next=Array(generator.length+1).fill(0);for(let j=0;j<generator.length;j++){next[j]^=generator[j];next[j+1]^=mul(generator[j],root);}generator=next;root=mul(root,2);}const res=[...data,...Array(ECC).fill(0)];for(let i=0;i<data.length;i++){const factor=res[i];for(let j=0;j<generator.length;j++)res[i+j]^=mul(generator[j],factor);}return res.slice(-ECC);}
export function qrMatrix(text){
 const bytes=new TextEncoder().encode(text);if(bytes.length>106)throw Error('Asset link is too long for this label.');const bits=[];
 const push=(v,n)=>{for(let i=n-1;i>=0;i--)bits.push(bit(v,i));};
 push(4,4);push(bytes.length,8);for(const b of bytes)push(b,8);push(0,Math.min(4,DATA*8-bits.length));while(bits.length%8)bits.push(0);
 const data=[];for(let i=0;i<bits.length;i+=8)data.push(bits.slice(i,i+8).reduce((a,b)=>a*2+b,0));for(let i=0;data.length<DATA;i++)data.push(i%2?0x11:0xec);
 const stream=[...data,...parity(data)];const grid=Array.from({length:SIZE},()=>Array(SIZE).fill(false)),reserved=Array.from({length:SIZE},()=>Array(SIZE).fill(false));
 const fn=(x,y,d)=>{if(x>=0&&y>=0&&x<SIZE&&y<SIZE){grid[y][x]=!!d;reserved[y][x]=true;}};
 for(let i=0;i<SIZE;i++){fn(6,i,i%2===0);fn(i,6,i%2===0);}
 for(const [cx,cy] of [[3,3],[SIZE-4,3],[3,SIZE-4]])for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){const d=Math.max(Math.abs(dx),Math.abs(dy));fn(cx+dx,cy+dy,d!==2&&d!==4);}
 for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)fn(30+dx,30+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1);
 // L/mask-0 encoded format bits, BCH with standard XOR mask.
 const format=0x77c4;for(let i=0;i<=5;i++)fn(8,i,bit(format,i));fn(8,7,bit(format,6));fn(8,8,bit(format,7));fn(7,8,bit(format,8));for(let i=9;i<15;i++)fn(14-i,8,bit(format,i));for(let i=0;i<8;i++)fn(SIZE-1-i,8,bit(format,i));for(let i=8;i<15;i++)fn(8,SIZE-15+i,bit(format,i));fn(8,SIZE-8,1);
 let cursor=0;for(let right=SIZE-1;right>=1;right-=2){if(right===6)right=5;for(let vert=0;vert<SIZE;vert++){const y=((right+1)&2)===0?SIZE-1-vert:vert;for(let j=0;j<2;j++){const x=right-j;if(reserved[y][x])continue;const value=cursor<stream.length*8?bit(stream[cursor>>>3],7-(cursor&7)):0;grid[y][x]=!!(value^((x+y)%2===0));cursor++;}}}
 if(cursor!==stream.length*8+7)throw Error('QR placement invalid.');return grid;
}
export function labelLink(portal,tag){
 const value=String(tag||'').trim();if(!value||value.length>60||/[\u0000-\u001f]/.test(value))throw Error('A valid unique asset tag is required.');
 const url=new URL(portal);url.search='';url.hash='';url.searchParams.set('portal-section','Device Inventory');url.searchParams.set('inventory','assets');
 // Fragment remains in the browser and is not sent as part of an HTTP request.
 // A compact canonical locator is used for the printed QR.
 url.search='';url.hash='asset='+encodeURIComponent(value);const str=url.href;qrMatrix(str);return str;
}
export function makeQrCanvas(text,scale=6){
 const matrix=qrMatrix(text),canvas=document.createElement('canvas');canvas.width=canvas.height=(SIZE+8)*scale;
 const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#000';
 for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++)if(matrix[y][x])ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale);
 canvas.style.cssText='display:block;max-width:100%;height:auto;margin:auto';canvas.setAttribute('aria-label','QR code for authenticated device record');return canvas;
}

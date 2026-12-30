// Use model-specific, local, tightly cropped cutouts first; preserve original screen colors.
// Remote source fallback remains available for new/unmapped catalog entries.
const tokens=new WeakMap();
let reviewedCache, fallbackCache, reconciledCache, normalizedIndex;
const normalizedShards=new Map();
let phonePairs,tabletPairs;
async function normalizedPhoto(product){
  try{
    const name=product.name||'';
    if(/^iphone\b/i.test(name)){phonePairs ||= import('./apple-phones-front-back.mjs?v=1').then(m=>m.photos);const image=(await phonePairs).get(product.image);if(image)return image;}
    if(/^ipad\b/i.test(name)){tabletPairs ||= import('./apple-tablets-front-back.mjs?v=1').then(m=>m.photos);const image=(await tabletPairs).get(product.image);if(image)return image;}
  }catch{/* Original model reference remains available. */}
  try{
    normalizedIndex ||= import('./normalized-product-photo-index.mjs?v=1').then(m=>m.photoShards);
    const shard=(await normalizedIndex).get(product.image);
    if(!shard)return '';
    if(!normalizedShards.has(shard))normalizedShards.set(shard,import('./normalized-product-photos-'+shard+'.mjs?v=1').then(m=>m.photos));
    return (await normalizedShards.get(shard)).get(product.image)||'';
  }catch{return '';}
}
function cached(product,reviewed){
  if(reviewed){
    if(!product.auditKey)return Promise.resolve('');
    if(product.reconciled){reconciledCache ||= import('./reconciled-product-photo-cache.mjs?v=1').then(m=>m.reconciledProductPhotos).catch(()=>new Map());return reconciledCache.then(m=>m.get(product.auditKey)||'');}
    reviewedCache ||= import('./verified-product-photo-cache.mjs?v=1').then(m=>m.verifiedProductPhotos).catch(()=>new Map());
    return reviewedCache.then(m=>m.get(product.auditKey)||'');
  }
  if(!product.cacheKey)return Promise.resolve('');
  fallbackCache ||= import('./product-photo-cache.mjs?v=photos261229').then(m=>m.cachedProductPhotos).catch(()=>new Map());
  return fallbackCache.then(m=>m.get(product.cacheKey)||'');
}
function cutout(img){
  const scale=Math.min(1,640/Math.max(img.naturalWidth,img.naturalHeight));
  const w=Math.max(1,Math.round(img.naturalWidth*scale)),h=Math.max(1,Math.round(img.naturalHeight*scale));
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(img,0,0,w,h);
  const pixels=ctx.getImageData(0,0,w,h),p=pixels.data,seen=new Uint8Array(w*h),queue=new Int32Array(w*h);
  let start=0,end=0;
  let nativeAlpha=0;for(let i=3;i<p.length;i+=4)if(p[i]<245)nativeAlpha++;
  const hasNativeAlpha=nativeAlpha> w*h*.0002;
  function visit(i){
    if(seen[i])return;seen[i]=1;
    const x=i*4,a=p[x+3],lo=Math.min(p[x],p[x+1],p[x+2]),hi=Math.max(p[x],p[x+1],p[x+2]);
    if(a<20||(!hasNativeAlpha&&lo>=236&&hi-lo<=18)){p[x+3]=0;queue[end++]=i;}
  }
  for(let x=0;x<w;x++){visit(x);visit((h-1)*w+x);}
  for(let y=0;y<h;y++){visit(y*w);visit(y*w+w-1);}
  while(start<end){const i=queue[start++],x=i%w,y=(i/w)|0;if(x>0)visit(i-1);if(x<w-1)visit(i+1);if(y>0)visit(i-w);if(y<h-1)visit(i+w);}
  let x0=w,y0=h,x1=-1,y1=-1,opaque=0;
  for(let i=0;i<w*h;i++)if(p[i*4+3]>30){const x=i%w,y=(i/w)|0;x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1);opaque++;}
  if(opaque<w*h*.02||(!hasNativeAlpha&&opaque===w*h))return '';
  ctx.putImageData(pixels,0,0);
  const pad=5;x0=Math.max(0,x0-pad);y0=Math.max(0,y0-pad);x1=Math.min(w-1,x1+pad);y1=Math.min(h-1,y1+pad);
  const cropped=document.createElement('canvas');cropped.width=x1-x0+1;cropped.height=y1-y0+1;
  cropped.getContext('2d').drawImage(canvas,x0,y0,cropped.width,cropped.height,0,0,cropped.width,cropped.height);
  return cropped.toDataURL('image/png');
}
export function showProductPhoto(img,product,onFailure=()=>{}){
  const token={};tokens.set(img,token);
  img.onload=null;img.onerror=null;img.classList.remove('photo-cutout');img.hidden=false;
  const active=()=>tokens.get(img)===token&&img.isConnected;
  let queue=[product.image,...(product.alternates||[])].filter(Boolean),tried=false;
  async function next(){
    if(!active())return;
    if(queue.length){img.src=queue.shift();return;}
    if(!tried){tried=true;const data=await cached(product,false);if(!active())return;if(data){img.src=data;return;}}
    if(active())onFailure();
  }
  img.onerror=next;
  img.onload=()=>{if(!active())return;try{const data=cutout(img);if(data){img.onload=null;img.classList.add('photo-cutout');img.src=data;}}catch{/* Cross-origin images use blue-background blending. */}};
  const remoteLoad=()=>{if(product.auditKey){cached(product,true).then(data=>{if(!active())return;if(data)img.src=data;else next();});}else next();};
  const originalOnload=img.onload;
  normalizedPhoto(product).then(data=>{
    if(!active())return;
    if(!data){remoteLoad();return;}
    // Local cutouts are already cropped and transparent: never multiply or re-key them.
    img.classList.add('photo-cutout');
    img.onload=null;
    img.onerror=()=>{if(!active())return;img.classList.remove('photo-cutout');img.onload=originalOnload;img.onerror=next;remoteLoad();};
    img.src=data;
  });
}

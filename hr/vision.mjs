import {makeAuditedFetch} from '../portal-audit.mjs?v=entra-history261231h';
const fetch=makeAuditedFetch("HR video");
const movie = new URL('./vision.mp4?v=andrew261222', import.meta.url).href;
// The real-data review is stored only in the signed-in user's work OneDrive.
const privateReviewName = 'Triton-HR-Possibilities-Internal-Review.mp4';
const privateReviewEndpoint = 'https://graph.microsoft.com/v1.0/me/drive/root:/' +
  ['Triton Management Portal',privateReviewName].map(encodeURIComponent).join('/');
const poster = new URL('./vision-cover.jpg', import.meta.url).href;
const styles = `
.hr-vision{position:relative;color:#f4f8ff;max-width:1220px;margin:18px auto 24px;min-width:0;border:1px solid #466589;border-radius:16px;background:linear-gradient(130deg,#132947,#1c365c);overflow:hidden;box-shadow:0 12px 30px #09192b30}
.hr-insights .ix-hero.ix-hero--vision{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(250px,1fr);align-items:center;gap:clamp(18px,3vw,50px);padding-block:18px!important}
.hr-vision-hero-copy{min-width:0;position:relative;z-index:1}
.hr-insights .ix-hero .hr-vision--overview{width:100%;margin:0;max-width:380px;justify-self:center;padding:0!important;border:0;border-radius:0;background:transparent;box-shadow:none;overflow:visible;z-index:1}
.hr-vision--overview .hr-vision-layout{display:block;padding:0}
.hr-vision--overview .hr-vision-media{box-shadow:0 9px 20px #07162c66;border-color:#76b5de}
.hr-vision--overview .hr-vision-copy{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:0!important;overflow:hidden!important;clip-path:inset(50%);white-space:nowrap}
.hr-vision--overview .hr-vision-meta{margin:0;font-size:.74rem;gap:4px 9px;justify-content:space-between}
.hr-vision--overview .hr-vision-status{margin:0!important;line-height:1.35!important;font-size:.73rem!important}
.hr-vision--overview .hr-vision-action{min-height:36px;padding:7px 11px;font-size:.76rem}
.hr-vision--overview.hr-vision--ready:not(.hr-vision--playing) .hr-vision-actions{display:none}
.hr-vision--overview.hr-vision--playing .hr-vision-layout{display:block}
.hr-vision--overview.hr-vision--ready:not(.hr-vision--playing) .hr-vision-status[data-quiet=true]{display:none}

.hr-vision--full{max-width:1080px;margin:18px auto 28px}
.hr-vision--full .hr-vision-layout{display:flex;flex-direction:column-reverse;padding:24px;gap:18px}
.hr-vision-media{width:100%;min-width:0;overflow:hidden;border-radius:11px;border:1px solid #466589;background:#08172a;position:relative;aspect-ratio:16/9}
.hr-vision-poster{display:block!important;position:relative;width:100%;height:100%;border:0!important;background:transparent!important;padding:0!important;cursor:pointer;overflow:hidden}
.hr-vision-poster img{display:block;width:100%;height:100%;object-fit:contain}
 .hr-vision-poster:not(:disabled):hover img{filter:brightness(1.1)}
.hr-vision-poster{isolation:isolate;background:radial-gradient(ellipse at 96% 10%,#237cbb45 0%,transparent 45%),linear-gradient(135deg,#102642,#0b203a 60%,#183c6b)!important}
.hr-vision-cover-art{position:absolute;inset:0;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:clamp(16px,5%,28px);text-align:left;overflow:hidden;color:#fff}
.hr-vision-cover-art::before{content:"";position:absolute;inset:0;background:repeating-linear-gradient(130deg,transparent 0 34px,#65d9ff12 35px,transparent 36px 58px);mask-image:linear-gradient(90deg,transparent 0%,#000 50%);z-index:-1}
.hr-vision-cover-art::after{content:"";position:absolute;width:84%;aspect-ratio:1;right:-37%;top:-40%;border:1px solid #8ee1ff55;border-radius:50%;box-shadow:0 0 0 17px #5abfff16,0 0 0 43px #6acfff0c,0 0 70px #4d98d83d;z-index:-1}
.hr-vision-cover-text{position:relative;display:flex;flex-direction:column;align-items:flex-start;line-height:1.03;font-family:system-ui,sans-serif;font-weight:800;letter-spacing:-.045em;font-size:clamp(1.5rem,2.3vw,2.12rem);text-shadow:0 2px 12px #03132360}
.hr-vision-cover-text span:first-child{font-size:.86em;letter-spacing:.06em;font-weight:700;color:#f4f8ff}
.hr-vision-cover-text span:last-child{color:#80e3ff}
.hr-vision-cover-play{flex:none;display:grid;place-items:center;position:relative;width:clamp(46px,5vw,66px);aspect-ratio:1;background:linear-gradient(135deg,#81ddff,#439cdf);border-radius:50%;border:1px solid #b6eeff;color:#0a2947;box-shadow:0 0 0 6px #62d2ff27,0 8px 22px #05183180;transition:transform .18s ease,box-shadow .18s ease}
.hr-vision-cover-play::after{content:"";display:block;width:0;height:0;border-top:11px solid transparent;border-bottom:11px solid transparent;border-left:17px solid #103352;margin-left:4px}
.hr-vision-poster:not(:disabled):hover .hr-vision-cover-play,.hr-vision-poster:focus-visible .hr-vision-cover-play{transform:scale(1.08);box-shadow:0 0 0 8px #62d2ff35,0 8px 22px #05183180}
.hr-vision--overview .hr-vision-media{border:1px solid #80bdda;border-radius:14px}
.hr-vision--full .hr-vision-cover-text{font-size:clamp(2.2rem,6vw,5.25rem)}
.hr-vision--full .hr-vision-cover-art{padding:8%}
.hr-vision--full .hr-vision-cover-play{width:clamp(64px,10vw,112px)}
.hr-vision--full .hr-vision-cover-play::after{border-top-width:17px;border-bottom-width:17px;border-left-width:27px}
@media(prefers-reduced-motion:reduce){.hr-vision-cover-play{transition:none}}
.hr-vision-poster:focus-visible,.hr-vision-action:focus-visible{outline:3px solid #7edaff;outline-offset:3px}
.hr-vision video{display:block;width:100%;height:100%;aspect-ratio:16/9;object-fit:contain;background:#000}
.hr-vision [hidden]{display:none!important}
.hr-vision-copy{min-width:0}
.hr-vision-copy .hr-vision-kicker{margin:0 0 8px;color:#83d6ff;font-size:.75rem;font-weight:750;letter-spacing:.075em;text-transform:uppercase}
.hr-vision .hr-vision-heading{font-family:system-ui,sans-serif;font-size:clamp(1.25rem,2.2vw,1.9rem);line-height:1.22;margin:0 0 9px;color:#f4f8ff;letter-spacing:-.025em}
.hr-vision .hr-vision-copy p{color:#cae0f7;line-height:1.5;font-size:.91rem;margin:0 0 10px}
.hr-vision-meta{font-size:.78rem;color:#b8d4ed;display:flex;flex-wrap:wrap;gap:5px 13px;margin:10px 0 14px}
.hr-vision-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.hr-vision .hr-vision-action{font:inherit;font-weight:700;font-size:.86rem;min-height:44px;color:#fff;background:#2b5e9d;border:1px solid #77b9e8;border-radius:9px;padding:10px 15px;cursor:pointer}
.hr-vision .hr-vision-action:not(:disabled):hover{background:#3576bd}
.hr-vision .hr-vision-action:disabled{opacity:.65;cursor:wait}
.hr-vision .hr-vision-status{font-size:.78rem!important;color:#c4dcf1;margin-top:11px!important;overflow-wrap:anywhere}
.hr-vision--playing .hr-vision-layout{display:flex;flex-direction:column-reverse;align-items:stretch}
.hr-vision--full .hr-vision-copy{width:100%}
.hr-vision dialog.hr-vision-cinema{position:fixed!important;inset:0!important;margin:0!important;padding:0!important;border:0!important;border-radius:0!important;max-width:none!important;max-height:none!important;width:100vw!important;height:100dvh!important;background:#000!important;overflow:hidden!important;color:#fff!important}
.hr-vision dialog.hr-vision-cinema:not([open]){display:none!important}
.hr-vision dialog.hr-vision-cinema[open]{display:grid!important;place-items:center}
.hr-vision-cinema::backdrop{background:#000}
.hr-vision .hr-vision-cinema video{position:absolute!important;inset:0!important;width:100vw!important;height:100dvh!important;max-width:100vw!important;max-height:100dvh!important;min-width:0!important;min-height:0!important;object-fit:contain!important;aspect-ratio:auto}
.hr-vision .hr-vision-cinema-close{position:absolute!important;z-index:3;top:18px;right:18px;width:46px;height:46px;padding:0!important;display:grid;place-items:center;font:400 28px/1 system-ui,sans-serif;color:white;background:#142e48d9;border:1px solid #9bc4ec99;border-radius:50%;cursor:pointer}
.hr-vision .hr-vision-cinema-close:hover,.hr-vision .hr-vision-cinema-close:focus-visible{background:#2468a9;outline:2px solid #80d9ff}
@media(max-width:1050px){.hr-insights .ix-hero.ix-hero--vision{grid-template-columns:minmax(0,1fr) minmax(230px,290px);gap:18px}}
@media(max-width:820px){.hr-insights .ix-hero.ix-hero--vision{grid-template-columns:minmax(0,1fr);gap:15px;padding:22px}.hr-vision--overview{max-width:500px;margin:0 auto}.hr-vision--full .hr-vision-layout{padding:14px}.hr-vision .hr-vision-heading{font-size:1.25rem}}
`;
const make = (tag, name='', text='') => {
  const element = document.createElement(tag);
  element.className = name;
  if(text) element.textContent = text;
  return element;
};
export function mountHRVision(view, {signal, overview = false, getToken}) {
  if(signal.aborted) return;
  const panel=make('section','hr-vision '+(overview?'hr-vision--overview':'hr-vision--full'));
  panel.setAttribute('aria-label','Triton HR executive vision demonstration');
  const style=make('style'); style.textContent=styles; panel.append(style);
  const layout=make('div','hr-vision-layout');
  const media=make('div','hr-vision-media');
  const cover=make('button','hr-vision-poster'); cover.type='button';
  cover.title='Play HR Possibilities';
  cover.setAttribute('aria-label','Play HR Possibilities — executive vision demonstration');
  const artwork=make('span','hr-vision-cover-art'); artwork.setAttribute('aria-hidden','true');
  const title=make('span','hr-vision-cover-text');
  title.append(make('span','','HR'),make('span','','Possibilities'));
  artwork.append(title,make('span','hr-vision-cover-play')); cover.append(artwork);
  const video=make('video'); video.controls=true; video.playsInline=true;
  video.preload='metadata'; video.poster=poster; video.src=movie; video.hidden=true;
  video.setAttribute('aria-label','Triton HR executive vision demonstration narrated by Andrew');
  media.append(cover,video); layout.append(media);
  const cinema=make('dialog','hr-vision-cinema');
  cinema.setAttribute('aria-label','HR Possibilities video');
  const close=make('button','hr-vision-cinema-close','×');close.type='button';close.setAttribute('aria-label','Close video');close.title='Close video (Esc)';
  close.onclick=showPoster;cinema.append(close);panel.append(cinema);
  cinema.addEventListener('close',()=>{if(video.parentNode===cinema)showPoster();});
  let primary,secondary,status,meta,privateUpload;
  let isPrivate = false, checking = false, playbackRequested = false;
  if(!overview){
    const copy=make('div','hr-vision-copy');
    copy.append(make('h1','hr-vision-heading','HR Possibilities'),make('p','','Explore the HR portal, follow the simulated ADP Active Roster transfer, and see how equipment and employee transitions could work together.'));
    meta=make('div','hr-vision-meta'); meta.append(make('span','','9:29'),make('span','','1080p HD'),make('span','','Proposed integration · Fictional data'));
    primary=make('button','hr-vision-action','Watch demonstration');primary.type='button';primary.onclick=play;
    secondary=make('button','hr-vision-action','Full screen');secondary.type='button';secondary.hidden=true;secondary.onclick=fullscreen;
    const actions=make('div','hr-vision-actions'); actions.append(primary,secondary);
    status=make('p','hr-vision-status');status.setAttribute('role','status');status.hidden=true;
    if(typeof getToken==='function'){
      const picker=make('input');picker.type='file';picker.accept='video/mp4,.mp4';picker.hidden=true;
      privateUpload=make('button','hr-vision-action','Set private review video');privateUpload.type='button';privateUpload.onclick=()=>picker.click();
      picker.addEventListener('change',async()=>{
        const file=picker.files?.[0];picker.value='';if(!file||signal.aborted)return;
        if(!/\.mp4$/i.test(file.name)||file.size===0||file.size>250*1024*1024){
          status.hidden=false;status.textContent='Choose an MP4 video smaller than 250 MB.';return;
        }
        showPoster();privateUpload.disabled=true;cover.disabled=true;primary.disabled=true;
        status.hidden=false;status.textContent='Saving to your private work OneDrive…';
        try{
          const token=await getToken(true);
          const response=await fetch(privateReviewEndpoint+':/content',{method:'PUT',headers:{Authorization:'Bearer '+token,'Content-Type':'video/mp4'},body:file,signal});
          if(!response.ok)throw Error('Upload failed ('+response.status+').');
          const ok=await loadPrivateReview();
          if(!ok)throw Error('The upload completed but the private playback link could not be retrieved.');
          status.hidden=false;status.textContent='Private review saved. Click play on HR Overview or here.';
        }catch(error){
          if(!signal.aborted){status.hidden=false;status.textContent='Could not set the private review video. '+String(error.message||error);}
        }finally{if(!signal.aborted){privateUpload.disabled=false;cover.disabled=false;primary.disabled=false;}}
      });
      actions.append(privateUpload,picker);
    }
    copy.append(meta,actions,status);layout.append(copy);
  }
  panel.append(layout);
  const hero=overview?view.querySelector('.ix-hero'):null;
  if(hero){const intro=make('div','hr-vision-hero-copy');intro.append(...hero.childNodes);hero.classList.add('ix-hero--vision');hero.append(intro,panel);}else view.append(panel);
  async function loadPrivateReview(){
    if(typeof getToken!=='function'||signal.aborted)return false;
    try{
      const token=await getToken(false,false);
      const response=await fetch(privateReviewEndpoint,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal});
      if(!response.ok)return false;
      const metadata=await response.json();
      const url=metadata['@microsoft.graph.downloadUrl'];
      if(signal.aborted||!metadata.file||metadata.name!==privateReviewName||!metadata.size||typeof url!=='string'||new URL(url).protocol!=='https:')return false;
      // Signed URL remains in this authenticated session; never persist it.
      if(playbackRequested&&panel.classList.contains('hr-vision--playing'))return false;
      video.src=url;video.load();isPrivate=true;
      panel.dataset.reviewSource='private-onedrive';
      video.setAttribute('aria-label','Private HR Possibilities internal review narrated by Andrew');
      cover.title='Play private HR Possibilities review';cover.setAttribute('aria-label','Play HR Possibilities — private internal review');
      if(meta)meta.replaceChildren(make('span','','1080p HD'),make('span','','Internal review · Private work OneDrive'));
      return true;
    }catch(error){return false;}
  }
  // Resolve the private version before enabling the cover. On a missing file or
  // unavailable OneDrive session, continue offering only the existing fictional demo.
  if(typeof getToken==='function'){
    checking=true;cover.disabled=true;if(primary)primary.disabled=true;
    panel.setAttribute('aria-busy','true');
    const timeout=setTimeout(()=>{if(!signal.aborted){checking=false;cover.disabled=false;if(primary)primary.disabled=false;panel.removeAttribute('aria-busy');}},7000);
    loadPrivateReview().finally(()=>{
      clearTimeout(timeout);checking=false;
      if(!signal.aborted){cover.disabled=false;if(primary)primary.disabled=false;panel.removeAttribute('aria-busy');}
    });
    signal.addEventListener('abort',()=>clearTimeout(timeout),{once:true});
  }
  function fullscreen(){
    if(video.requestFullscreen)video.requestFullscreen().catch(()=>{});
    else if(video.webkitEnterFullscreen)try{video.webkitEnterFullscreen()}catch{}
  }
  function showPoster(){
    playbackRequested=false;video.pause();
    if(document.fullscreenElement===video)document.exitFullscreen().catch(()=>{});
    if(cinema.open)cinema.close();
    if(video.parentNode!==media)media.append(video);
    video.hidden=true;cover.hidden=false;panel.classList.remove('hr-vision--playing');
    if(!signal.aborted)cover.focus({preventScroll:true});
    if(primary){primary.textContent='Watch demonstration';primary.onclick=play;secondary.hidden=true;}
  }
  function play(){
    if(signal.aborted||checking)return;
    playbackRequested=true;
    cover.hidden=true;video.hidden=false;panel.classList.add('hr-vision--playing');
    if(primary){primary.textContent='Back to cover';primary.onclick=showPoster;secondary.hidden=false;}
    if(status)status.hidden=true;
    if(video.error){video.load();}
    if(overview&&typeof cinema.showModal==='function'&&!cinema.open){
      try{cinema.append(video);cinema.showModal();}catch{media.append(video);}
    }
    const playback=video.play();
    if(overview)fullscreen();
    playback.catch(()=>{
      if(status){status.hidden=false;status.textContent='Press Play in the video controls to begin.';}
      if(video.error){if(document.fullscreenElement===video)document.exitFullscreen().catch(()=>{});showPoster();window.alert(isPrivate?'The private review could not load. Please refresh the portal and retry.':'The video could not load. Please refresh the portal and try again.');}
    });
  }
  cover.onclick=play;
  video.addEventListener('ended',()=>{if(document.fullscreenElement===video)document.exitFullscreen().catch(()=>{});video.currentTime=0;showPoster();cover.focus({preventScroll:true});});
  signal.addEventListener('abort',()=>{showPoster();video.removeAttribute('src');video.load();},{once:true});
  return panel;
}

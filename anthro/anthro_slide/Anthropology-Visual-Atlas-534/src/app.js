
'use strict';
// A sheet owns independently addressable sections. Placement is kept apart from
// section content. Line positions, image crops and annotations are section-local.
// IDs such as 105-necklace are permanent keys for future artwork and study notes.
const $=s=>document.getElementById(s), All=(s,r=document)=>[...r.querySelectorAll(s)],pad=n=>String(n).padStart(3,'0');
const glyphs={list:'M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1',search:'M20 20l-5-5M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0',screen:'M3 4h18v14H3zM8 21h8',stack:'M4 3h16v7H4zM4 14h16v7H4z',eye:'M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',full:'M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5',exit:'M3 8h5V3m8 0v5h5M3 16h5v5m8 0v-5h5',more:'M5 11v2h1v-2zM11.5 11v2h1v-2zM18 11v2h1v-2z',left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',book:'M5 3h14v18l-7-5-7 5z',pen:'M4 15L16 3l5 5L9 20l-6 1zM14 5l5 5',again:'M3 11a9 9 0 1 1 2 7M3 4v7h7M12 7v5l3 2',check:'M3 12l6 6L21 6',x:'M5 5l14 14M19 5L5 19',pin:'M14 3l7 7-4 1-4 5-1 4-8-8 4-1 5-5zM9 16l-6 6',copy:'M8 8h12v13H8zM15 5V3H4v13h1',shuffle:'M3 5h2c7 0 6 14 14 14h2l-3-3m3 3-3 3M3 19h2c2 0 4-2 5-4m4-8c2-2 3-2 7-2l-3-3m3 3-3 3',up:'M12 16V3L7 8m5-5 5 5M3 15v6h18v-6',down:'M12 3v13l-5-5m5 5 5-5M3 16v5h18v-5'};
const icon=k=>'<svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><path d="'+glyphs[k]+'"/></svg>';
All('[data-icon]').forEach(x=>{x.insertAdjacentHTML('afterbegin',icon(x.dataset.icon));if(x.title)x.setAttribute('aria-label',x.title)});
const data=JSON.parse($('data').textContent), bank=JSON.parse($('assets').textContent);$('assets').remove();$('data').remove();
const ids=data.map(d=>d.n), sheet=n=>data[n-1],getPart=(n,id)=>sheet(n).parts.find(p=>p.id===id);
const urls={};
function src(id){
 if(!urls[id]){const raw=bank[id];urls[id]=raw.startsWith('data:')?(()=>{const b=atob(raw.slice(raw.indexOf(',')+1)),arr=new Uint8Array(b.length);for(let i=0;i<b.length;i++)arr[i]=b.charCodeAt(i);return URL.createObjectURL(new Blob([arr],{type:raw.slice(5,raw.indexOf(';'))}))})():raw;delete bank[id]}
 return urls[id]
}
const view=$('view'),key='anthropology.study.v1',defaults=()=>({version:1,saved:{},state:{},pins:{},notes:{},last:1,mode:'slide'});
let mem=defaults(),persistent=true,hasHistory=false;
try{hasHistory=!!localStorage.getItem(key);Object.assign(mem,JSON.parse(localStorage.getItem(key)||'{}'));localStorage.setItem(key,JSON.stringify(mem))}catch(e){persistent=false}
const hashN=()=>Number(location.hash.replace(/^#(?:sheet-)?/,'')),valid=n=>Number.isInteger(n)&&n>=1&&n<=data.length;
let current=valid(hashN())?hashN():valid(mem.last)&&hasHistory?mem.last:335,run=ids,mode=mem.mode==='scroll'?'scroll':'slide',recall=false,scope='All sheets',openAnswers=new Set(),lastPlaces=[],activeFilter='All',matches=[],findTerm='',focusMode=false,slot=null;
let toastTimer;
function notify(text){const t=$('toast');t.textContent=text;t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,2300)}
function store(){mem.picks=[...picks];mem.display=display;mem.last=current;mem.mode=mode;try{localStorage.setItem(key,JSON.stringify(mem))}catch{persistent=false}}
function route(){try{history.replaceState(null,'','#sheet-'+pad(current))}catch{}}
function buttonState(id,yes){$(id).setAttribute('aria-pressed',String(!!yes))}
const norm=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[-–—·]+/g,' ').replace(/\s+/g,' ').trim();
const textOf=p=>p.lines.map(l=>l[5]).join(' ').replace(/\s+/g,' ').trim();
const interactive=p=>!['header','label','footer'].includes(p.type);
const answerable=p=>interactive(p)&&!['figure','map','source'].includes(p.type)&&p.lines.some(l=>l[6]!=='heading');
const gallery=JSON.parse($('galleryData').textContent);$('galleryData').remove();
const imageIds=new Set(gallery.flatMap(d=>d.images.map(x=>x.image_id)));
const bySheet=n=>gallery[n-1];
const pickKey='atlas-image-shortlist-1';
let picks=new Set((Array.isArray(mem.picks)?mem.picks:[]).filter(x=>imageIds.has(x)));
try{for(const t of JSON.parse(localStorage.getItem(pickKey)||'[]'))if(imageIds.has(t))picks.add(t)}catch{}
const hasPick=n=>bySheet(n).images.some(x=>picks.has(x.image_id));
const views=['sheet','both','images'];
let display=views.includes(mem.display)?mem.display:'both',priorMode='both',geom,openImages=new Set(),shown=null,zoomLevel=1;
function imgUri(x){return x.file}
function chooseView(v){
 if(v!=='images')priorMode=v;
 display=v;redraw()
}
function cycleGallery(){chooseView(display==='images'?priorMode:'images')}
for(const t of views)$('layout-'+t).onclick=()=>chooseView(t);
$('smallLayout').onchange=e=>chooseView(e.target.value);
function dimensions(){
 const w=view.clientWidth,h=view.clientHeight,slide=mode==='slide',mw=Math.max(260,w-(w>700?24:12)),mh=Math.max(196,h-(h>500?18:8)),gap=w>710?10:6;
 let W,H,sw=0,sh=0,style='row',iw=0,ih=0;
 if(display==='sheet'){
  sw=slide?Math.min(mw,mh*1.6):Math.min(2208,mw);sh=sw/1.6;W=sw;H=sh
 }else if(display==='images'){
  W=Math.min(mw,1690);H=slide?Math.max(mh,w<650?490:390):Math.max(520,Math.min(1030,W*.68));style='only';iw=W;ih=H
 }else if((mw/mh>1.61&&mw>705)||(!slide&&mw>980)){
  style='side';let sidebar=Math.min(mw*.213,Math.max(174,mw*.18));
  sw=slide?Math.min(mw-sidebar-gap,mh*1.6):Math.min(1856,mw-sidebar-gap);
  sh=sw/1.6;iw=Math.min(Math.max(198,sh*.46),mw-sw-gap);ih=sh;
  W=sw+iw+gap;H=sh
 }else{
  let tall=mw/mh<1.17||mw<720;style=tall?'tiles':'row';
  let fraction=tall?.65:.215;
  sw=slide?Math.min(mw,(mh-gap)/(.625+fraction)):Math.min(mw,1800);
  if(mw<650)sw=mw;
  sh=sw/1.6;iw=sw;
  ih=slide?Math.max((tall?Math.min(340,mw*.7):118),Math.min(mh-sh-gap,sw*(tall?1.12:.32))):Math.max(220,sw*fraction);
  W=sw;H=sh+gap+ih
 }
 scale=sw/1600;geom={W,H,sw,sh,iw,ih,style,gap}
}
function setCaption(b,x){
 const masked=recall&&!openImages.has(x.image_id);
 b.querySelector('.visLabel').textContent=masked?'Reveal caption':x.visual_label;
 b.classList.toggle('covered',masked);
 const name=masked?'Reveal caption':x.visual_label;
 b.querySelector('img').alt=masked?'Study image':name;
 let tap=b.querySelector('.visTap');tap.title=masked?name:name+' • Enlarge';tap.setAttribute('aria-label',tap.title)
}
function pickStyle(button,x){
 const on=picks.has(x.image_id);
 button.setAttribute('aria-pressed',String(on));button.title=on?'Remove from shortlist':'Shortlist this image';button.setAttribute('aria-label',button.title);
 button.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8 15 9l6.9.9-5 4.9 1.2 6.7L12 18.3l-6.1 3.2 1.2-6.7-5-4.9L9 9Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" fill="'+(on?'currentColor':'none')+'"/></svg>';
}
function flipPick(x){
 if(picks.has(x.image_id))picks.delete(x.image_id);else picks.add(x.image_id);
 try{localStorage.setItem(pickKey,JSON.stringify([...picks]))}catch{}
 store();All('[data-image="'+x.image_id+'"] .visStar').forEach(b=>pickStyle(b,x));
 if($('light').open)lightPick();
 syncPicks()
}
function syncPicks(){
 $('pickCount').textContent=picks.size+' shortlisted';
 $('pickExport').disabled=!picks.size;$('showPicked').disabled=!picks.size;
}
function visualNode(n){
 const d=bySheet(n),wrap=el('section','visuals '+geom.style);
 wrap.setAttribute('aria-label','Image references for '+d.title);
 wrap.style.width=geom.iw+'px';wrap.style.height=geom.ih+'px';
 if(display==='images'){
  const top=el('div','visHead');top.append(el('div','visMeta','PAPER '+('I'.repeat(d.paper))+'    /    '+d.unit+'    ·    '+pad(n)+'    /    '+d.topic),el('h2','',d.title),el('div','visCue',d.recap));wrap.append(top)
 }
 const grid=el('div','visGrid');
 if(display==='images'&&d.images.length>4){grid.classList.add('chMany');grid.style.setProperty('--rows',Math.ceil(d.images.length/3));grid.style.setProperty('--mobileRows',Math.ceil(d.images.length/2))}
 d.images.forEach((x,i)=>{if(display!=="images"&&i<d.images.length-4)return;
  const card=el('div','visCard'),tap=el('button','visTap'),star=el('button','visStar'),cap=el('span','visCaption'),img=el('img');
  card.dataset.image=x.image_id;
  cap.append(el('span','visIdx',String(i+1).padStart(2,'0')),el('span','visLabel'));
  img.src=imgUri(x);img.draggable=false;
  tap.append(img,cap);pickStyle(star,x);card.append(tap,star);setCaption(card,x);
  star.onclick=()=>{if(swiped)return;adopt(n);flipPick(x)};
  tap.onclick=()=>{if(swiped)return;adopt(n);
    if(recall&&!openImages.has(x.image_id)){openImages.add(x.image_id);setCaption(card,x);updateBar()}
    else openLight(n,i)
  };
  if(findTerm&&norm(x.visual_label).includes(norm(findTerm)))card.classList.add('hit');
  grid.append(card)
 });
 wrap.append(grid);return wrap
}
function fill(v){
 if(!v||v.childElementCount)return;
 const n=+v.dataset.n;
 if(display!=='images'){
  const frame=el('div','sheetFrame');frame.style.width=geom.sw+'px';frame.style.height=geom.sh+'px';
  const article=pageNode(n);article.style.transform='scale('+scale+')';frame.append(article);v.append(frame)
 }
 if(display!=='sheet')v.append(visualNode(n));
}
function leaf(n){
 const l=el('div','leaf '+geom.style);l.dataset.n=n;
 l.style.width=geom.W+'px';l.style.height=geom.H+'px';l.style.gap=geom.gap+'px';leaves.set(n,l);return l
}
function lightPick(){
 let yes=picks.has(shown.image_id);
 $('pickImage').textContent=yes?'★ Shortlisted':'☆ Shortlist';buttonState('pickImage',yes)
}
function openLight(n,j){
 const d=bySheet(n);shown=d.images[(j+d.images.length)%d.images.length];
 $('lightMeta').textContent=pad(n)+'    /    '+d.title+'    ·    '+(d.images.indexOf(shown)+1)+' of '+d.images.length;
 $('lightTitle').textContent=shown.visual_label;
 $('bigPhoto').src=imgUri(shown);$('bigPhoto').alt=shown.visual_label;
 $('lightSource').hidden=$('lightFull').hidden=$('copyImg').hidden=!!shown.chapter;
 if(!shown.chapter){$('lightSource').href=shown.source_page;$('lightSource').title=shown.source_title;
 $('lightSource').textContent=new URL(shown.source_page).hostname.replace(/^www\./,'')+' ↗';
 $('lightFull').href=shown.image_url;$('copyImg').textContent='Copy URL';
 }else{$('lightSource').removeAttribute('href');$('lightFull').removeAttribute('href')}
 $('imgInfo').textContent=(shown.chapter?'Chapter figure • ':'')+shown.width+' × '+shown.height;
 lightPick();if(!$('light').open)$('light').showModal();setZoom(1)
}
function setZoom(next){
 zoomLevel=Math.min(4,Math.max(1,next));const frame=$('lightBody');
 const image=$('bigPhoto'),w=Math.min(frame.clientWidth,frame.clientHeight*shown.width/shown.height);
 image.style.width=w*zoomLevel+'px';image.style.height=w*zoomLevel*shown.height/shown.width+'px';
 $('zoomLevel').textContent=Math.round(zoomLevel*100)+'%';
 $('plus').disabled=zoomLevel>=4;$('minus').disabled=zoomLevel<=1;
 frame.scrollLeft=(frame.scrollWidth-frame.clientWidth)/2;frame.scrollTop=(frame.scrollHeight-frame.clientHeight)/2
}
function lightStep(delta){openLight(shown.slide,bySheet(shown.slide).images.indexOf(shown)+delta)}
$('prevImage').onclick=()=>lightStep(-1);$('nextImage').onclick=()=>lightStep(1);
$('plus').onclick=()=>setZoom(zoomLevel+.5);$('minus').onclick=()=>setZoom(zoomLevel-.5);$('zoomLevel').onclick=()=>setZoom(1);
$('bigPhoto').onclick=()=>setZoom(zoomLevel===1?2:1);
$('pickImage').onclick=()=>flipPick(shown);
$('copyImg').onclick=async()=>{try{await navigator.clipboard.writeText(shown.image_url);$('copyImg').textContent='Copied'}catch{prompt('Copy image URL',shown.image_url)}};
$('light').onclose=()=>{$('bigPhoto').removeAttribute('src')};
$('pickExport').onclick=()=>{
 const a=el('a'),out=gallery.flatMap(d=>d.images.filter(x=>picks.has(x.image_id)));
 a.href=URL.createObjectURL(new Blob([JSON.stringify(out,null,2)],{type:'application/json'}));a.download='Atlas-image-picks.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2500)
};
$('showPicked').onclick=()=>{$('help').close();resumeFilter='Shortlisted';resumeUnit='';resumeQuery='';catalog(false)};
function mergePicks(list){
 for(const x of list){let id=typeof x==='string'?x:x?.image_id;if(imageIds.has(id))picks.add(id)}
 try{localStorage.setItem(pickKey,JSON.stringify([...picks]))}catch{}
 syncPicks();store()
}
function allOpen(){
 return (display==='images'||sheet(current).parts.filter(answerable).every(p=>openAnswers.has(p.id)))&&(display==='sheet'||bySheet(current).images.slice(display==='images'?0:-4).every(x=>openImages.has(x.image_id)))
}
function refreshPictures(){
 for(let card of All('#view .visCard')){
   let [n,i]=card.dataset.image.split('-');setCaption(card,bySheet(+n).images[+i-1])
 }
}

const entryText=data.map(d=>norm([d.title,d.topic,d.unit,...bySheet(d.n).images.map(x=>x.visual_label),...d.parts.filter(p=>p.type!=='footer').map(textOf)].join(' ')));
const noted=n=>Object.keys(mem.notes).some(k=>k===String(n)||k.startsWith(pad(n)+'-')),pinned=n=>Object.keys(mem.pins).some(k=>k.startsWith(pad(n)+'-'));
const el=(tag,cls='',txt)=>{const v=document.createElement(tag);v.className=cls;if(txt!=null)v.textContent=txt;return v};
function positioned(node,x,y,w,h){node.style.left=x+'px';node.style.top=y+'px';if(w!=null)node.style.width=w+'px';if(h!=null)node.style.height=h+'px';return node}
function vectors(str,box){
 const v=document.createElementNS('http://www.w3.org/2000/svg','svg');
 v.setAttribute('class','vector');v.setAttribute('width',box[2]);v.setAttribute('height',box[3]);v.setAttribute('viewBox',box.join(' '));v.setAttribute('aria-hidden','true');v.innerHTML=str;return v
}
let baseOffsets=[];
function baseline(){
 const s=el('span');s.style.cssText='position:fixed;left:0;top:50px;visibility:hidden;line-height:1;font-size:200px';s.append('ÁÉgj');const dot=el('i');dot.style.cssText='display:inline-block;width:0;height:0;vertical-align:baseline';s.append(dot);document.body.append(s);
 for(let i=0;i<7;i++){s.style.fontFamily='a'+i;baseOffsets.push((dot.getBoundingClientRect().top-50)/200)}s.remove()
}
function answerState(node,p){
 let on=recall&&answerable(p)&&!openAnswers.has(p.id);
 node.classList.toggle('hiddenAnswer',on);
 if(interactive(p)){node.setAttribute('aria-label',(on?'Reveal ':recall&&answerable(p)?'Cover ':'Inspect ')+p.name);node.title=on?'Reveal answer':recall&&answerable(p)?'Hide answer':'Enlarge • Pin • Add note'}
}
function partNode(p,n,detail=false){
 const box=p.box,[x,y,w,h]=box;
 const a=positioned(el(p.type==='header'?'header':p.type==='footer'?'footer':p.type==='figure'?'figure':'section','piece'),detail?0:x,detail?0:y,w,h);
 a.dataset.part=p.id;a.dataset.type=p.type;
 if(p.vectors)a.append(vectors(p.vectors,box));
 for(const item of p.images){const [l,t,cw,ch]=item.crop,[x0,y0,x1,y1]=item.bounds;
 const crop=positioned(el('div','crop'),l,t,cw,ch),img=positioned(el('img'),x0-l,y0-t,x1-x0,y1-y0);img.src=src(item.asset);img.alt=p.name;img.draggable=false;crop.append(img);a.append(crop)}
 let lower=0;
 for(const [lx,ly,fs,f,col,text,role] of p.lines){
 const ln=el(role==='title'?'h1':role==='heading'?'h3':role==='body'?'p':'span','line');
 ln.dataset.field=role;
 ln.style.cssText='left:'+lx+'px;top:'+(ly-baseOffsets[f]*fs)+'px;font-size:'+fs+'px;font-family:a'+f+';color:'+col;
 if(role!=='heading'&&answerable(p))ln.dataset.answer='true';else if(role==='heading')lower=Math.max(lower,ly+4);
 const matchAt=!detail&&findTerm?text.toLowerCase().indexOf(findTerm.toLowerCase()):-1;
 if(matchAt>=0)ln.append(text.slice(0,matchAt),el('mark','',text.slice(matchAt,matchAt+findTerm.length)),text.slice(matchAt+findTerm.length));else ln.textContent=text;
 a.append(ln)
 }
 if(!detail&&interactive(p)){
  a.classList.add('interactive');a.tabIndex=0;a.setAttribute('role','button');
  a.classList.toggle('noted',!!mem.notes[p.id]);a.classList.toggle('marked',!!mem.pins[p.id]);
  if(answerable(p)){const mask=el('span','mask',p.type==='recap'?'Reveal takeaway':'Reveal');if(p.images.length)lower=Math.max(lower,...p.images.map(i=>i.crop[1]+i.crop[3]));
  mask.style.inset=Math.min(lower,h-29)+'px 0 0';a.append(mask)}
  answerState(a,p);
  a.onclick=ev=>{if(window.getSelection()?.toString().trim()||swiped)return;adopt(n);
    if(recall&&answerable(p)){if(openAnswers.has(p.id))openAnswers.delete(p.id);else openAnswers.add(p.id);answerState(a,p);updateBar()}
    else inspect(n,p.id)};
  a.onkeydown=e=>{if(e.key==='Enter'||(e.key===' '&&!recall)){e.preventDefault();e.stopPropagation();a.click()}};
 }
 return a
}
function cleanText(s){
 return s.replace(/\[([^\]]+)\]\(https?:\/\/[^\s]*\)/g,'$1').replace(/\{#h\..*?\}|\*+|\u200b|\xad/g,'').replace(/^[\s|#-]+/,'').replace(/\s+([.,:?!])/g,'$1').replace(/([a-z])([,:])(?=[a-zA-Z])/g,'$1$2 ').trim()
}
const accents=['jade','blue','plum','lightBlue','lightGreen','lightGold'];
function highlight(target,text){
 const hit=findTerm?.trim();let s=text.toLowerCase(),k=hit?s.indexOf(hit.toLowerCase()):-1;
 if(k>=0){target.append(text.slice(0,k),el('mark','',text.slice(k,k+hit.length)),text.slice(k+hit.length));return}
 for(let word of text.split(/(\b\d[\d,]*(?:\.\d+)?(?:[–-]\d+)?(?: BCE| CE| Ma| ka| cm³| cm|%)?\b)/g))target.append(/^\d/.test(word)?el('b','',word):word)
}
function notePanel(p,n,i){
 let box=el('section','piece interactive compact '+(i<3?'factRow':i<6?'quizBox':'conclusion')+' '+(accents[i]||''));box.dataset.part=p.id;box.dataset.type=p.type;box.setAttribute('role','button');box.tabIndex=0;
 let head=el('h3','');highlight(head,p.name);
 let text=el('p','');highlight(text,p.lines[1][5]);text.dataset.answer='true';
 let label=el('div','prompt');if(i<3)label.append(el('span','stepN',pad(i+1).slice(-2)));
 label.append(head);if(i===6)label.hidden=true;
 let mask=el('span','mask','Reveal');
 box.append(label,text,mask);answerState(box,p);
 box.classList.toggle('noted',!!mem.notes[p.id]);box.classList.toggle('marked',!!mem.pins[p.id]);
 box.onclick=()=>{if(swiped||window.getSelection()?.toString().trim())return;adopt(n);
 if(recall){if(openAnswers.has(p.id))openAnswers.delete(p.id);else openAnswers.add(p.id);answerState(box,p);updateBar()}else inspect(n,p.id)};
 box.onkeydown=e=>{if(e.key==='Enter'||(e.key===' '&&!recall)){e.preventDefault();e.stopPropagation();box.click()}};return box
}
function pageChapter(n){
 const d=sheet(n),article=el('article','paper chapter'),pics=bySheet(n).images;
 article.setAttribute('aria-label',n+' '+d.title);
 const head=el('div','chapterHead'),meta=el('div','chMeta','ANTHROPOLOGY     /     PAPER '+('I'.repeat(d.paper))+'     /     '+d.unit+'     /     '+d.topic.toUpperCase());
 meta.append(el('span','chNum',n+'    /    '+data.length));let h=el('h1','',d.title);
 h.style.fontSize=(d.title.length>47?42:d.title.length>38?46:51)+'px';
 head.append(meta,h);
 const mid=el('div','chMain'),fig=el('div','chHero'),stack=el('div','chStack'),ribbon=el('div','chReview');
 fig.style.setProperty('--cols',pics.length>6?'2':'1');
 let heroCount=pics.length-4;fig.classList.toggle('multi',heroCount>1);
 for(let i=0;i<heroCount;i++){
   let x=pics[i],b=el('button','chPic'),im=el('img');im.src=imgUri(x);im.alt=x.visual_label;b.title=x.visual_label+' • Enlarge';im.draggable=false;
   b.append(im,el('span','figN',(i+1)+'  ↗'));b.onclick=()=>{if(!swiped){adopt(n);openLight(n,i)}};fig.append(b)
 }
 fig.style.gridTemplateRows='repeat('+Math.ceil(heroCount/(heroCount>2?2:1))+', minmax(0,1fr))';
 const showText=()=>{if(!swiped){adopt(n);inspect(n,d.parts[7].id)}};
 const left=el('div','chColumn');left.append(fig);const legend=el('div','figNote',heroCount===1?(pics[0].chapter?'Chapter figure  ·  Paper '+('I'.repeat(d.paper))+'   /   '+d.unit:pics[0].visual_label):heroCount+' chapter figures   ·   Click to enlarge');legend.title=legend.textContent;
 left.append(legend);
 for(let i=0;i<6;i++)(i<3?stack:ribbon).append(notePanel(d.parts[i],n,i));
 mid.append(left,stack);
 let foot=el('div','chFoot'),open=el('button','chapterRead','Chapter text  ↗'),about=el('span','',pics.filter(p=>!p.chapter).length+' web references    ·    '+pics.length+' images');
 open.title='Read the complete source passage (O)';open.onclick=showText;
 const toc=el('button','chapterTOC','Paper '+('I'.repeat(d.paper))+'   /   '+d.unit+'   ·   '+d.topic+'   ›');
 toc.onclick=()=>{adopt(n);resumeFilter='New chapters';resumeUnit=unitKey(d);resumeQuery='';catalog(false)};
 foot.append(toc,el('div','gap'),about,open);
 article.append(head,mid,ribbon,notePanel(d.parts[6],n,6),foot);return article
}
function readChapter(d,body){
 const box=el('div','passage');box.append(el('h3','',d.title),el('div','sourceTag','PAPER '+('I'.repeat(d.paper))+'   /   '+d.unit+'     •     ORIGINAL CHAPTER NOTES'));
 box.append(el('div','fromNotes','Original wording and estimates are preserved here. Some historical claims and classifications have since changed.'));
 const records=d.original;
 const tables=new Set();
 for(let [tag,s,j,tab] of records){
  if(tab){
   if(tables.has(tab))continue;
   tables.add(tab);
   const rows=d.tables[tab];
   if(rows[0].length>3){
    for(let row of rows.slice(1)){
     const section=el('section','record');section.append(el('h4','',row[0]));
     row.slice(1).forEach((value,i)=>{if(!value)return;section.append(el('strong','field',rows[0][i+1]));let cell=el('div','tableTxt');highlight(cell,value);section.append(cell)});box.append(section)
    }
   }else{
    let tbl=el('table','origTable');
    rows.forEach((row,i)=>{let tr=el('tr');for(let value of row){let cell=el(i?'td':'th','tableTxt');highlight(cell,value);tr.append(cell)}tbl.append(tr)});box.append(tbl)
   }
   continue
  }
  if(j!==null){
   const b=el('button','srcPhoto'),im=el('img'),x=bySheet(d.n).images[j];im.src=imgUri(x);im.alt=x.visual_label;b.append(im,el('span','',x.visual_label+'  ↗'));b.onclick=()=>openLight(d.n,j);box.append(b);continue
  }
  let t=cleanText(s);if(!t)continue;
  let isa=/^h/.test(tag)||t.endsWith(':')&&t.length<78,level=/^li/.test(tag)?Math.min(3,Number(tag.slice(2))):0;
  let z=el(isa?'h4':'div',isa?'':/^li/.test(tag)?'srcBullet':'srcPara');
  z.style.setProperty('--level',level||0);
  highlight(z,t);box.append(z)
 }
 if(d.external.length){
  box.append(el('h4','','Links in the chapter'));let ok=new Set();
  for(let [name,url] of d.external)if(/^https?:\/\//i.test(url)&&!ok.has(url)){ok.add(url);let a=el('a','chLink',name+' ↗');a.href=url;a.target='_blank';a.rel='noreferrer noopener';box.append(a)}
 }
 body.append(box);
 if(findTerm&&box.querySelector('mark'))requestAnimationFrame(()=>box.querySelector('mark')?.scrollIntoView({block:'center'}))
}

function pageNode(n){if(sheet(n).extension)return pageChapter(n);
 const d=sheet(n),article=el('article','paper');article.setAttribute('aria-label',pad(n)+' '+d.title);
 if(d.decor)article.append(vectors(d.decor,[0,0,1600,1000]));
 d.parts.forEach(p=>article.append(partNode(p,n)));
 for(const [[a,b,c,e],to] of d.links){
 const l=positioned(el('a','hotlink'),a,b,c-a,e-b);
 if(typeof to==='number'){
  // Keep the comparison text accessible as its own panel.
  if(a<1000&&b>500)positioned(l,1440,614,125,44);
  l.href='#sheet-'+pad(to);l.title='Compare with '+sheet(to).title;l.onclick=event=>{event.preventDefault();adopt(n);jump(to,true)}
 }else{l.href=to;l.target='_blank';l.rel='noreferrer noopener';l.title='Open cited source'}
 l.setAttribute('aria-label',l.title);article.append(l)}
 return article
}
let scale=1,leaves=new Map(),observer,ignoreScroll=false,rf=0;
function redraw(){
 observer?.disconnect();leaves.clear();view.replaceChildren();view.className=mode==='slide'?'single':'stream';dimensions();ignoreScroll=true;
 if(mode==='slide'){view.style.paddingBottom='';view.append(leaf(current));fill(leaves.get(current));view.scrollTop=0}
 else{
  const fr=document.createDocumentFragment();run.forEach(n=>fr.append(leaf(n)));view.append(fr);view.style.paddingBottom=Math.max(14,view.clientHeight-geom.H-34)+'px';
  const target=leaves.get(current);fill(target);view.scrollTop=target.offsetTop-14;
  observer=new IntersectionObserver(entries=>{for(const t of entries){if(t.isIntersecting&&t.target.isConnected)fill(t.target);else t.target.replaceChildren()}},{root:view,rootMargin:'140% 0px'});
  leaves.forEach(v=>observer.observe(v));
 }
 requestAnimationFrame(()=>ignoreScroll=false);updateBar();route();store()
}
function adopt(n){if(n===current)return;current=n;route();store();updateBar()}
function go(n){
 if(!valid(n)||!run.includes(n))return;
 current=n;
 if(mode==='slide')redraw();else{let t=leaves.get(n);ignoreScroll=true;fill(t);view.scrollTop=t.offsetTop-14;requestAnimationFrame(()=>ignoreScroll=false);updateBar();store();route()}
}
function jump(n,remember=false){
 if(!valid(n))return;
 if(remember&&current!==n)lastPlaces.push({current,run,scope,findTerm});
 if(run.includes(n))go(n);else{run=ids;scope='All sheets';findTerm='';current=n;redraw()}
}
function step(by){let k=run.indexOf(current)+by;if(k>=0&&k<run.length)go(run[k])}
view.addEventListener('scroll',()=>{if(mode!=='scroll'||ignoreScroll)return;cancelAnimationFrame(rf);rf=requestAnimationFrame(()=>{if(ignoreScroll||mode!=='scroll')return;let y=view.scrollTop+Math.min(view.clientHeight*.42,geom.H*.55);let j=Math.max(0,Math.min(run.length-1,Math.floor((y-5)/(Math.round(geom.H*64)/64+20))));if(view.scrollTop>1&&view.scrollTop+view.clientHeight>=view.scrollHeight-2)j=run.length-1;adopt(run[j])})},{passive:true});
function updateBar(){
 for(const v of views){buttonState('layout-'+v,display===v);$('layout-'+v).classList.toggle('chosen',display===v)}
 $('smallLayout').value=display;document.body.classList.toggle('recalling',recall);syncPicks();
 const k=run.indexOf(current),d=sheet(current);
 $('number').value=pad(current);$('prev').disabled=k<=0;$('next').disabled=k===run.length-1;
 $('slider').max=run.length;$('slider').value=k+1;$('pos').textContent=(k+1)+' / '+run.length;
 $('runLabel').textContent=scope;$('runLabel').title=scope;
 $('scopeTitle').textContent=scope==='All sheets'?'Syllabus':scope;
 $('reveal').hidden=!recall;$('reveal').textContent=allOpen()?'Hide all':'Reveal all';
 buttonState('save',mem.saved[current]);buttonState('again',mem.state[current]==='again');buttonState('known',mem.state[current]==='known');buttonState('recall',recall);buttonState('notes',noted(current)||pinned(current));
 for(let id of ['slide','scroll']){$(id).classList.toggle('chosen',mode===id);buttonState(id,mode===id)}
 document.title=pad(current)+' • '+d.title+' | Anthropology'
}
function refreshAnswers(){refreshPictures();All('#view .leaf .interactive').forEach(x=>{let p=getPart(+x.closest('.leaf').dataset.n,x.dataset.part);answerState(x,p)});updateBar()}
function toggleRecall(){recall=!recall;openAnswers.clear();openImages.clear();refreshAnswers();notify(recall?'Predict each answer, then tap to reveal. Space reveals the sheet.':'Study mode • Click any part to inspect it.')}
function reveal(){let ps=sheet(current).parts.filter(answerable),show=!allOpen();bySheet(current).images.forEach(x=>show?openImages.add(x.image_id):openImages.delete(x.image_id));ps.forEach(p=>show?openAnswers.add(p.id):openAnswers.delete(p.id));refreshAnswers()}
function grade(s){if(mem.state[current]===s)delete mem.state[current];else mem.state[current]=s;store();updateBar();notify(!mem.state[current]?'Review status cleared':s==='known'?'Marked as learned':'Added to Revisit')}
function changeMode(m){mode=m;redraw()}
function toggleFocus(){focusMode=!focusMode;document.body.classList.toggle('focus',focusMode);$('exitFocus').hidden=!focusMode;redraw();if(focusMode)notify('Use arrow keys or swipe. Esc returns to the controls.')}
let swiped=false,touch;
view.addEventListener('touchstart',e=>{swiped=false;touch=e.touches.length===1?[e.touches[0].clientX,e.touches[0].clientY]:null},{passive:true});
view.addEventListener('touchend',e=>{if(!touch||e.touches.length||window.visualViewport?.scale>1.1)return;let dx=e.changedTouches[0].clientX-touch[0],dy=e.changedTouches[0].clientY-touch[1];if(Math.abs(dx)>58&&Math.abs(dx)>1.65*Math.abs(dy)){swiped=true;step(dx>0?-1:1);setTimeout(()=>swiped=false,320)}touch=null},{passive:true});
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);$('slider').oninput=e=>go(run[+e.target.value-1]);
$('slide').onclick=()=>changeMode('slide');$('scroll').onclick=()=>changeMode('scroll');
$('number').onfocus=e=>e.target.select();$('number').onkeydown=e=>{if(e.key==='Enter'){let n=+$('number').value;if(!valid(n)){notify('Choose a sheet from 1 to 534');return}jump(n,true);$('number').blur()}if(e.key==='Escape')$('number').blur()};$('number').onblur=()=>{$('number').value=pad(current)};
$('save').onclick=()=>{if(mem.saved[current])delete mem.saved[current];else mem.saved[current]=true;store();updateBar();notify(mem.saved[current]?'Saved to your syllabus':'Bookmark removed')};
$('again').onclick=()=>grade('again');$('known').onclick=()=>grade('known');$('recall').onclick=toggleRecall;$('reveal').onclick=reveal;$('screen').onclick=toggleFocus;$('exitFocus').onclick=toggleFocus;
const options=['All','New chapters','Original 334','Paper I','Paper II','Fossils','Saved','Pinned','Shortlisted','Notes','Revisit','Got it','Unmarked'];
function match(d,filter){
 let n=d.n;
 switch(filter){case 'New chapters':return !!d.extension;case 'Original 334':return !d.extension;case 'Paper I':return d.paper===1;case 'Paper II':return d.paper===2;case 'Fossils':return d.fossil;case 'Saved':return !!mem.saved[n];case 'Pinned':return pinned(n);case 'Shortlisted':return hasPick(n);case 'Notes':return noted(n);case 'Revisit':return mem.state[n]==='again';case 'Got it':return mem.state[n]==='known';case 'Unmarked':return !mem.state[n];default:return true}
}
const unitKey=d=>d.paper+'-'+d.unit+(d.extension?' • '+d.topic:'');
function choices(){
 $('filters').replaceChildren();for(const k of options){let b=el('button',activeFilter===k?'chosen':'',k+(k==='Fossils'?' · '+data.filter(d=>d.fossil).length:k==='New chapters'?' · 200':''));b.onclick=()=>{activeFilter=k;$('unit').value='';choices();find()};$('filters').append(b)}
 const value=$('unit').value;$('unit').replaceChildren(new Option('All syllabus units',''));
 const units=new Set();
 for(const d of data){if(!match(d,activeFilter)||units.has(unitKey(d)))continue;units.add(unitKey(d));$('unit').add(new Option('Paper '+('I'.repeat(d.paper))+' · '+d.unit+'  '+(d.extension?'New · ':'')+d.topic,unitKey(d)))}
 if(units.has(value))$('unit').value=value
}
function find(scrollCurrent=false){
 const query=norm($('query').value),tokens=query.split(' ').filter(Boolean),unit=$('unit').value;
 const number=/^(?:#|sheet )?0*\d{1,3}$/.test(query)?Number(query.replace(/\D/g,'')):0,notesCache={};
 for(let [k,v] of Object.entries(mem.notes)){let m=+k.split('-')[0];notesCache[m]=(notesCache[m]||'')+' '+norm(v)}
 matches=ids.filter(n=>{const d=sheet(n);return (!unit||unitKey(d)===unit)&&match(d,activeFilter)&&(n===number||tokens.every(t=>(entryText[n-1]+' '+(notesCache[n]||'')).includes(t)))});
 if(matches.includes(number)){matches=matches.filter(n=>n!==number);matches.unshift(number)}
 const frag=document.createDocumentFragment();let key='';
 for(const n of matches){
  const d=sheet(n);
  if(unitKey(d)!==key){key=unitKey(d);frag.append(el('div','group','Paper '+('I'.repeat(d.paper))+' · '+d.unit+'   '+d.topic))}
  const b=el('button','result'+(current===n?' chosen':''));b.dataset.n=n;
  const title=el('span','',d.title);b.append(el('span','num',pad(n)),title);
  let flags=[mem.saved[n]?'✓ saved':'',hasPick(n)?'★':'',pinned(n)?'PIN':'',noted(n)?'✎':'',mem.state[n]==='known'?'✓':mem.state[n]==='again'?'↻':''].filter(Boolean).join(' ');
  if(flags)b.append(el('small','',flags));
  if(query&&!norm(d.title).includes(query)){
   const txt=[...d.parts.filter(interactive).map(textOf),...bySheet(n).images.map(x=>x.visual_label)].find(t=>norm(t).includes(query))||Object.entries(mem.notes).find(([k,v])=>+k.split('-')[0]===n&&norm(v).includes(query))?.[1];
   if(txt){let index=norm(txt).indexOf(query),l=Math.max(0,index-33);title.append(el('span','desc',(l?'…':'')+txt.slice(l,l+99)+(l+99<txt.length?'…':'')))}
  }
  b.onclick=()=>begin(n,false,true);
  frag.append(b)
 }
 if(!matches.length)frag.append(el('div','empty','No sheets in this set. Try a different filter or reset the search.'));
 $('results').replaceChildren(frag);$('results').scrollTop=0;$('count').textContent=matches.length+' sheet'+(matches.length===1?'':'s');$('start').disabled=!matches.length;$('shuffle').disabled=matches.length<2;
 if(scrollCurrent)$('results').querySelector('.chosen')?.scrollIntoView({block:'center'})
}
let resumeFilter='All',resumeUnit='',resumeQuery='';
function catalog(search){
 activeFilter=search?'All':resumeFilter;choices();$('unit').value=search?'':resumeUnit;$('query').value=search?'':resumeQuery;
 $('catalog').showModal();find(!search);
 if(search)$('query').focus();else $('index').blur()
}
function begin(n,mix,direct=false){
 const q=$('query').value.trim(),u=$('unit').value;
 resumeFilter=activeFilter;resumeUnit=u;resumeQuery=q;
 lastPlaces.push({current,run,scope,findTerm});run=matches.slice();findTerm=q;
 if(mix){for(let j=run.length-1;j>0;j--){let b=Math.floor(Math.random()*(j+1));[run[j],run[b]]=[run[b],run[j]]}n=run[0]}
 scope=(mix?'Shuffle · ':'')+(q?'“'+q+'”':u?sheet(n).topic:activeFilter==='All'?'All sheets':activeFilter);
 if(direct&&q){run=ids;scope='All sheets'}
 current=n;openAnswers.clear();openImages.clear();$('catalog').close();redraw()
}
$('index').onclick=()=>catalog(false);$('search').onclick=()=>catalog(true);$('query').oninput=()=>find();$('query').onkeydown=e=>{if(e.key==='Enter'&&matches.length)begin(matches[0],false,true)};
$('unit').onchange=()=>find();$('clear').onclick=()=>{$('query').value='';find();$('query').focus()};
$('reset').onclick=()=>{activeFilter='All';$('unit').value='';$('query').value='';choices();find(true)};
$('start').onclick=()=>begin(matches[0],false);$('shuffle').onclick=()=>begin(matches[0],true);
function flagUpdate(n){
 All('.leaf[data-n="'+n+'"] .piece.interactive').forEach(node=>{node.classList.toggle('noted',!!mem.notes[node.dataset.part]);node.classList.toggle('marked',!!mem.pins[node.dataset.part])});updateBar()
}
function updatePin(){
 $('pin').innerHTML=icon('pin')+(mem.pins[slot.id]?'Pinned':'Pin fact');buttonState('pin',!!mem.pins[slot.id])
}
function toggleNote(on){$('noteSection').hidden=!on;buttonState('annotate',on);$('noteText').value=mem.notes[slot.id]||'';$('autosave').textContent=persistent?'Auto-saved locally':'This session only';$('noteLabel').textContent=slot.part?'Note on this detail':'Sheet note';requestAnimationFrame(()=>resizeDetail())}
function resizeDetail(){
 let z=$('detail').querySelector('.zoom');if(!z)return;
 const [x,y,w,h]=slot.part.box,r=Math.min(($('detail').clientWidth-(innerWidth<=600?28:54))/w,(innerHeight*($('noteSection').hidden?.69:.52))/h,2.4);
 z.style.width=w*r+'px';z.style.height=h*r+'px';z.firstChild.style.transform='scale('+r+')'
}
function inspect(n,id){
 const d=sheet(n),p=getPart(n,id),body=$('detail'),parts=d.parts.filter(interactive);
 slot={n,id:p?id:String(n),part:p};
 if(!$('reader').open)$('reader').showModal();
 $('where').textContent='Sheet '+pad(n)+'    /    Paper '+('I'.repeat(d.paper))+'    /    '+d.unit;
 $('itemTitle').textContent=d.title;body.replaceChildren();body.scrollTop=0;
 for(let h of ['pin','dp','dn','copy','annotate'])$(h).hidden=!p;
 if(p){
  let j=parts.indexOf(p);$('dp').disabled=!j;$('dn').disabled=j===parts.length-1;
  if(p.type==='source'){readChapter(d,body)}else if(['figure','object','map','branch'].includes(p.type)||p.images.length||p.id==='207-odds'){
   let z=el('div','zoom'),box=el('div','blow');box.append(partNode(p,n,true));z.append(box);body.append(z);resizeDetail()
  }else{
   const read=el('div','written'),fields={};
   p.lines.forEach(l=>(fields[l[6]]??=[]).push(l[5]));
   const head=fields.heading?.filter(t=>!/^\d+$/.test(t)).join(' ')||p.name;
   read.append(el('h3','',head));
   for(let field of ['body','answer','anchor','summary'])if(fields[field])read.append(el('p',field==='anchor'?'tag':'',fields[field].join(' ')));
   if(p.type!=='recap')read.append(el('div','cue',textOf(d.parts.find(x=>x.type==='recap'))));
   if(d.extension){let more=el('button','showChap','Read chapter text  ↗');more.onclick=()=>inspect(n,d.parts[7].id);read.append(more)}body.append(read)
  }
  updatePin();toggleNote(!!mem.notes[id])
 }else{
  const items=parts.filter(t=>mem.notes[t.id]||mem.pins[t.id]);body.append(el('strong','',items.length?'Pinned facts and notes':'Notes for this sheet'));
  if(!items.length)body.append(el('p','quiet','Open an illustration or fact to pin it or leave a note on that specific detail.'));
  for(let t of items){let b=el('button','noteLink',(mem.pins[t.id]?'•  ':'')+t.name);if(mem.notes[t.id])b.append(el('div','quiet',mem.notes[t.id]));b.onclick=()=>inspect(n,t.id);body.append(b)}
  toggleNote(true);$('noteText').focus()
 }
}
function nextDetail(k){if(!slot?.part)return;let parts=sheet(slot.n).parts.filter(interactive),pos=parts.indexOf(slot.part)+k;if(parts[pos])inspect(slot.n,parts[pos].id)}
$('dp').onclick=()=>nextDetail(-1);$('dn').onclick=()=>nextDetail(1);$('notes').onclick=()=>inspect(current,null);
$('pin').onclick=()=>{const {n,id}=slot;if(mem.pins[id])delete mem.pins[id];else mem.pins[id]=1;store();updatePin();flagUpdate(n)};
$('annotate').onclick=()=>{toggleNote($('noteSection').hidden);if(!$('noteSection').hidden)$('noteText').focus()};
$('noteText').oninput=e=>{const t=e.target.value;if(t.trim())mem.notes[slot.id]=t;else delete mem.notes[slot.id];store();flagUpdate(slot.n);$('autosave').textContent=persistent?'Saved':'Session only'};
$('copy').onclick=async()=>{const msg=sheet(slot.n).title+'\n'+(textOf(slot.part)||slot.part.name)+(mem.notes[slot.id]?'\n'+mem.notes[slot.id]:'');try{await navigator.clipboard.writeText(msg)}catch{let t=el('textarea','',msg);$('reader').append(t);t.select();document.execCommand('copy');t.remove()}$('copy').textContent='Copied';setTimeout(()=>$('copy').innerHTML=icon('copy')+'Copy',1100)};
function statistics(){
 $('stats').replaceChildren();
 for(const [text,n] of [['Saved',Object.keys(mem.saved).length],['Pinned',Object.keys(mem.pins).length],['Revisit',ids.filter(n=>mem.state[n]==='again').length],['Got it',ids.filter(n=>mem.state[n]==='known').length]]){const f=el('div');f.append(el('b','',n),el('span','',text));$('stats').append(f)}
 $('storageInfo').textContent=(persistent?'Notes, pins and review status are stored in this browser. ':'Local saving is unavailable in this viewer. ' )+'Progress backups include image picks. Import your previous progress file or Atlas-image-picks.json to merge saved work.';
 $('back').disabled=!lastPlaces.length
}
$('more').onclick=()=>{statistics();$('help').showModal()};
$('fullButton').onclick=()=>{$('help').close();toggleFocus()};
$('back').onclick=()=>{let b=lastPlaces.pop();if(!b)return;({current,run,scope,findTerm}=b);$('help').close();redraw()};
$('all').onclick=()=>{run=ids;scope='All sheets';resumeFilter='All';resumeUnit='';findTerm=resumeQuery='';$('help').close();redraw()};
$('export').onclick=()=>{let a=el('a');store();a.href=URL.createObjectURL(new Blob([JSON.stringify(mem,null,2)],{type:'application/json'}));a.download='Anthropology-Progress.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2500)};
$('import').onclick=()=>$('localFile').click();
$('localFile').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;
 try{
  let a=JSON.parse(await f.text());
  if(Array.isArray(a)){if(!a.every(t=>imageIds.has(t?.image_id)))throw Error();mergePicks(a);$('help').close();redraw();notify('Image picks imported');return}
  if(a.version!==1||!a.notes||!a.pins||!a.saved||!a.state)throw Error();
  for(let topic of ['notes','saved','pins','state']){
   for(let [name,v] of Object.entries(a[topic])){
    const n=Number(name.split('-')[0]);if(!valid(n)||name!==String(n)&&!getPart(n,name))continue;
    if(topic==='notes'){if(typeof v!='string')continue;let old=mem.notes[name];mem.notes[name]=old&&!old.includes(v)?old+'\n'+v:old||v}
    else if(topic==='state'){if(['known','again'].includes(v))mem.state[name]=v}
    else if(v)mem[topic][name]=1
   }
  }
  if(Array.isArray(a.picks))mergePicks(a.picks);
  if(valid(a.last)&&run.includes(a.last))current=a.last;store();$('help').close();redraw();notify('Progress merged')
 }catch{$('storageInfo').textContent='This file could not be read. Choose an exported Anthropology progress JSON file.'}e.target.value=''
};
All('[data-close]').forEach(x=>x.onclick=()=>x.closest('dialog').close());All('dialog').forEach(mod=>mod.addEventListener('click',e=>{if(e.target!==mod)return;let b=mod.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)mod.close()}));
window.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.altKey||e.metaKey||e.target.matches('input:not([type=range]),textarea,select'))return;
 const k=e.key.toLowerCase();if(document.querySelector('dialog[open]')){
  if($('light').open){if(['arrowleft','arrowright','+','=','-','0','s'].includes(k)){e.preventDefault();if(k==='s')flipPick(shown);else if(k==='arrowleft'||k==='arrowright')lightStep(k==='arrowleft'?-1:1);else setZoom(k==='0'?1:zoomLevel+(k==='-'?-.5:.5))}return}if($('reader').open&&['arrowleft','arrowright'].includes(k)){e.preventDefault();nextDetail(k==='arrowleft'?-1:1)}return}
 if(k===' '&&!recall&&e.target.closest('button'))return;
 const commands={o:()=>{if(sheet(current).extension)inspect(current,sheet(current).parts[7].id);else notify('Chapter text is available on sheets 335–534')},g:cycleGallery,arrowleft:()=>step(-1),arrowright:()=>step(1),pageup:()=>step(-1),pagedown:()=>step(1),home:()=>go(run[0]),end:()=>go(run[run.length-1]),' ':()=>recall?reveal():step(1),'/':()=>catalog(true),i:()=>catalog(false),b:()=>$('save').click(),n:()=>$('notes').click(),r:toggleRecall,'1':()=>grade('again'),'2':()=>grade('known'),v:()=>changeMode(mode==='slide'?'scroll':'slide'),f:toggleFocus,escape:()=>{if(focusMode)toggleFocus();else if(recall)toggleRecall();else if(run!==ids)$('all').click()},'?':()=>$('more').click()};
 if(Object.hasOwn(commands,k)){e.preventDefault();commands[k]()}
});
window.addEventListener('hashchange',()=>{if(valid(hashN())&&hashN()!==current)jump(hashN(),true)});
let resizeTimeout;window.addEventListener('resize',()=>{clearTimeout(resizeTimeout);resizeTimeout=setTimeout(()=>{redraw();if($('reader').open)resizeDetail();if($('light').open)setZoom(zoomLevel)},95)});
Promise.all(Array.from({length:7},(_,i)=>document.fonts.load('20px a'+i))).catch(()=>{}).then(()=>{baseline();redraw();document.documentElement.dataset.ready='true'});



// app.js — Diario della cefalea: interfaccia, archivio cifrato e resoconto PDF.
import { Store } from './store.js';
import { Sync } from './sync.js';


const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const dkey=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const today=()=>dkey(new Date());
const nowT=()=>{const d=new Date();return pad(d.getHours())+':'+pad(d.getMinutes())};
const pDate=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const addDays=(s,n)=>{const d=pDate(s);d.setDate(d.getDate()+n);return dkey(d)};
const fD=s=>s?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4):'';
const MESI=['gennaio','febbraio','marzo','aprile','maggio','giugno','luglio','agosto','settembre','ottobre','novembre','dicembre'];
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);

const OPT={
 sede:['Ad anello (a cerchio)','Fronte','Tempia destra','Tempia sinistra','Entrambe le tempie','Intorno agli occhi','Sommità del capo','Nuca','Tutta la testa'],
 tipo:['Gravativo (peso, oppressione)','Pulsante (batte)'],
 prodromi:['Nessuno','Disturbi visivi','Stanchezza','Pallore','Irritabilità','Nausea','Sbadigli','Formicolii'],
 associati:['Nausea','Vomito','Vertigine','Fonofobia (fastidio ai rumori)','Fotofobia (fastidio alla luce)','Mal di pancia','Mal di collo','Febbre'],
 interferenza:['Nessuna','Lieve – continua le attività','Moderata – deve fermarsi','Grave – a letto / torna a casa']
};
const WB={0:'Nessun male',2:"Un po' di male",4:"Un po' più di male",6:'Ancora più male',8:'Molto più male',10:'Il peggior male'};
// Sei fasce, una per faccina della scala (0, 1–2, 3–4, 5–6, 7–8, 9–10), con le diciture del foglio della clinica.
const BANDS=[{c:[255,255,255],t:'Nessun male',l:'0'},{c:[255,236,153],t:'Un po’ di male',l:'1–2'},{c:[255,206,84],t:'Un po’ più di male',l:'3–4'},{c:[250,160,60],t:'Ancora più male',l:'5–6'},{c:[236,104,40],t:'Molto più male',l:'7–8'},{c:[207,51,40],t:'Il peggior male',l:'9–10'}];
const ND=[217,219,227]; // intensità non indicata
const bandOf=i=>Math.min(5,Math.ceil(i/2));
const rgbOf=i=>i==null?ND:BANDS[bandOf(i)].c;
const PILL='<svg viewBox="0 0 24 24" aria-hidden="true"><g transform="rotate(-45 12 12)" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="2" y="7" width="20" height="10" rx="5"/><path d="M12 7v10"/></g></svg>';
const icol=i=>'rgb('+rgbOf(i).join(',')+')';
const iink=i=>i!=null&&i>=7?'#fff':'#1b1f33';
const ZB=';box-shadow:inset 0 0 0 1.5px #c9ccd8';const zb=i=>i===0?ZB:'';

const APP_VERSION='1.9.0';
let TER=[], editTid=null, EPS=[], PER=[], DAYS=new Map(), MIGR=false, editPid=null, SET={nome:'',dest:''}, editId=null, calM=null, selDay=null;
const app={store:null,sync:new Sync(),status:{state:'off',msg:''}};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const validEp=e=>e&&typeof e.start==='string'&&e.start.length>=10;
const validPer=p=>p&&typeof p.from==='string'&&typeof p.to==='string';
/* ---------- archivio ---------- */
async function putEp(d){const {id,...x}=d;await app.store.put('ep:'+id,x);EPS=EPS.filter(e=>e.id!==id).concat([d]);changed()}
async function rmEp(id){await app.store.remove('ep:'+id);EPS=EPS.filter(e=>e.id!==id);changed()}
async function putPer(d){const {id,...x}=d;await app.store.put('per:'+id,x);PER=PER.filter(e=>e.id!==id).concat([d]);changed()}
async function putTer(d){const {id,...x}=d;await app.store.put('ter:'+id,x);TER=TER.filter(e=>e.id!==id).concat([d]);changed()}
async function rmTer(id){await app.store.remove('ter:'+id);TER=TER.filter(e=>e.id!==id);changed()}
async function rmPer(id){await app.store.remove('per:'+id);PER=PER.filter(e=>e.id!==id);changed()}
async function putDay(date,testo){const o={testo,updated:new Date().toISOString()};await app.store.put('day:'+date,o);DAYS.set(date,{...o,data:date});changed()}
async function rmDay(date){await app.store.remove('day:'+date);DAYS.delete(date);changed()}
function changed(){renderAll();scheduleSync(1500)}
let SCALE=null; // immagine della scala del dolore caricata dall'utente (data URL), mai modificata
$('#scaleImg').addEventListener('click',()=>{const z=document.createElement('div');z.className='zoomv';z.setAttribute('role','dialog');z.setAttribute('aria-label','Scala del dolore ingrandita');z.innerHTML='<img alt="Scala del dolore">';z.firstChild.src=$('#scaleImg').src;z.onclick=()=>z.remove();document.body.append(z)});
let WBF=null,WBsrc=null; // facce ufficiali ritagliate al volo dall'immagine caricata (mai salvate né pubblicate)
async function cropFaces(src){const img=new Image();img.src=src;await img.decode();const W=img.naturalWidth,H=img.naturalHeight,sc=Math.min(1,1400/W),w=Math.round(W*sc),h=Math.round(H*sc);
 const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='#fff';x.fillRect(0,0,w,h);x.drawImage(img,0,0,w,h);const d=x.getImageData(0,0,w,h).data;
 const dark=(i,j)=>{const p=(j*w+i)*4;return d[p]+d[p+1]+d[p+2]<384};const y0=Math.round(h*.13),y1=Math.round(h*.49),mid=Math.round((y0+y1)/2);
 const col=new Uint8Array(w);for(let i=0;i<w;i++)for(let j=y0;j<y1;j++)if(dark(i,j)){col[i]=1;break}
 const segs=[];let s0=-1;for(let i=0;i<=w;i++){const v=i<w&&col[i];if(v&&s0<0)s0=i;if(!v&&s0>=0){if(i-s0>w*.06)segs.push([s0,i]);s0=-1}}
 if(segs.length!==6)return null;
 const rowDark=(j,a,b)=>{for(let i=a;i<b;i++)if(dark(i,j))return true;return false};
 const out=[];for(const [a,b] of segs){let ya=mid,yb=mid;if(!rowDark(mid,a,b))return null;while(ya>0&&rowDark(ya-1,a,b))ya--;while(yb<h-1&&rowDark(yb+1,a,b))yb++;
  const bw=b-a,bh=yb-ya+1;if(Math.abs(bw-bh)>bw*.15)return null;const pad=Math.round(bw*.02),S=320,k=c2=>c2/sc;
  const o=document.createElement('canvas');o.width=o.height=S;const g=o.getContext('2d');g.beginPath();g.arc(S/2,S/2,S/2,0,Math.PI*2);g.closePath();g.fillStyle='#fff';g.fill();g.clip();
  g.drawImage(img,k(a-pad),k(ya-pad),k(bw+2*pad),k(bh+2*pad),0,0,S,S);out.push(o.toDataURL('image/png'))}
 return out}
async function prepWBF(){const src=SCALE&&SCALE.src||null;if(src===WBsrc)return;WBsrc=src;let r=null;if(src){try{r=await cropFaces(src)}catch(e){r=null}}if(WBsrc!==src)return;WBF=r;try{legend();renderCal()}catch(e){}}
function showScale(){prepWBF();const f=$('#scaleFig'),on=!!(SCALE&&SCALE.src);if(on){$('#scaleImg').src=SCALE.src;f.hidden=false}else{f.hidden=true;$('#scaleImg').removeAttribute('src')}$('#scaleHint').hidden=on}
$('#fScale2').addEventListener('change',async e=>{const f=e.target.files&&e.target.files[0];if(f){try{await loadScale(f)}catch(ex){toast(ex.message)}}e.target.value=''});
async function loadAll(){const st=await app.store.loadState();SCALE=(st.img&&st.img.scale)||null;showScale();EPS=[...st.eps.values()].filter(validEp);PER=[...st.pers.values()].filter(validPer);TER=[...(st.ters||new Map()).values()].filter(t=>t&&t.nome&&t.dal);DAYS=new Map([...st.days].filter(([k,v])=>/^\d{4}-\d\d-\d\d$/.test(k)&&v&&typeof v.testo==='string'));MIGR=!!st.cfg.diario;BK.freq=st.cfg.bkFreq||'week';BK.last=+st.cfg.bkLast||0;
 SET.nome=st.cfg.nome??SET.nome;SET.dest=st.cfg.dest??SET.dest;if(document.activeElement!==$('#sName'))$('#sName').value=SET.nome;if(document.activeElement!==$('#sDest'))$('#sDest').value=SET.dest;renderAll()}
const short=s=>s.replace(/ \(.*\)$/,'').replace(/ –.*$/,'');

/* ---------- dati ---------- */
const medsOf=e=>(e.farmaci||[]).filter(m=>m&&m.nome&&m.nome.trim());
const medDay=(e,m)=>{const ds=daysOf(e);return m.data&&ds.includes(m.data)?m.data:ds[0]};
const durMin=e=>{if(!e.end||!e.start||e.start.length<16||e.end.length<16)return null;const a=new Date(e.start),b=new Date(e.end);const m=(b-a)/6e4;return m>=0?m:null};
const fDur=m=>m==null?'':m<60?Math.round(m)+' min':Math.floor(m/60)+' h'+(Math.round(m%60)?' '+Math.round(m%60)+' min':'');
const daysOf=e=>{const s=e.start.slice(0,10);let en=(e.end||e.start).slice(0,10);if(en<s)en=s;const out=[s];let d=s;for(let k=0;k<6&&d<en;k++){d=addDays(d,1);out.push(d)}return out};
const FH={notte:'03:00','tutto il giorno':'06:00',mattina:'09:00',pomeriggio:'15:00',sera:'20:00'};
// Chiave d'ordine: ora esatta se c'è, altrimenti il momento della giornata.
const epKey=e=>e.start.length>10?e.start:e.start.slice(0,10)+'T'+(FH[e.fasciaInizio]||'00:00')+':';
const byKey=(a,b)=>epKey(a).localeCompare(epKey(b));
const startLbl=e=>e.start.length>10?'ore '+e.start.slice(11,16):(e.fasciaInizio||'');
const endLbl=e=>e.end&&e.end.length>10?'ore '+e.end.slice(11,16):(e.fasciaFine||'');
const sorted=()=>EPS.slice().sort((a,b)=>byKey(b,a));
function period(){const p=$('#preset').value,t=today();
 if(p==='all'){const f=EPS.length?EPS.reduce((m,e)=>e.start<m?e.start:m,EPS[0].start).slice(0,10):t;return{from:f,to:t,label:'Tutto il diario'}}
 if(p==='custom'){const f=$('#pFrom').value||addDays(t,-89),to=$('#pTo').value||t;return{from:f<=to?f:to,to:f<=to?to:f,label:''}}
 return{from:addDays(t,-(+p)+1),to:t,label:$('#preset').selectedOptions[0].textContent}}
const inP=(e,p)=>{const s=e.start.slice(0,10);return s>=p.from&&s<=p.to};
function dayMap(eps){const m={};for(const e of eps)for(const d of daysOf(e)){const o=m[d]||(m[d]={max:null,med:false,eps:[]});if(e.intensita!=null&&(o.max==null||e.intensita>o.max))o.max=e.intensita;if(medsOf(e).some(x=>medDay(e,x)===d))o.med=true;o.eps.push(e)}return m}
function stats(p){const eps=EPS.filter(e=>inP(e,p));const dm=dayMap(eps);const nd=Math.round((pDate(p.to)-pDate(p.from))/864e5)+1;
 const hd=Object.keys(dm).filter(d=>d>=p.from&&d<=p.to).length;const iv=eps.map(e=>e.intensita).filter(v=>v!=null);
 const du=eps.map(durMin).filter(v=>v!=null);const withMed=eps.filter(e=>medsOf(e).length).length;
 return{eps,n:eps.length,nd,hd,avg:iv.length?iv.reduce((a,b)=>a+b,0)/iv.length:null,max:iv.length?Math.max(...iv):null,dur:du.length?du.reduce((a,b)=>a+b,0)/du.length:null,withMed,medDays:Object.entries(dm).filter(([d,o])=>d>=p.from&&d<=p.to&&o.med).length}}
const fmt1=v=>v==null?'–':v.toFixed(1).replace('.',',');
const of10=v=>v==null||v==='–'?'–':v+'/10';

/* ---------- testo per resoconto ---------- */
const join=(arr,altro)=>[...(arr||[]).map(short),altro].filter(Boolean).join(', ');
function rowText(e){
 const meds=medsOf(e).map(m=>[m.nome.trim(),m.dose,m.data&&m.data!==e.start.slice(0,10)?m.data.slice(8,10)+'/'+m.data.slice(5,7):'',m.ora?'ore '+m.ora:'',m.effetto?'(effetto: '+m.effetto.toLowerCase()+')':''].filter(Boolean).join(' '));
 return{inizio:fD(e.start.slice(0,10))+(startLbl(e)?'\n'+startLbl(e):''),
  prodromi:join(e.prodromi,e.prodromiAltro),intensita:e.intensita,sede:join(e.sede,e.sedeAltro),
  tipo:join(e.tipo,e.tipoAltro),associati:join(e.associati,e.associatiAltro),
  interferenza:[e.interferenza?short(e.interferenza):'',e.interfNote].filter(Boolean).join(': '),
  farmaci:meds.length?meds.join('; '):(e.noMed?'Nessuno':''),
  fine:e.end?fD(e.end.slice(0,10))+(endLbl(e)?'\n'+endLbl(e):'')+(durMin(e)!=null?'\n('+fDur(durMin(e))+')':''):(e.ongoing?'in corso':(e.fasciaFine?fD(e.start.slice(0,10))+'\n'+e.fasciaFine:'')),
  note:e.note||''}}

/* ---------- render ---------- */
function toast(m){const t=$('#toast');t.textContent=m;t.style.display='block';clearTimeout(toast.h);toast.h=setTimeout(()=>t.style.display='none',2800)}
function kpis(el,items){el.innerHTML=items.map(([v,l])=>'<div class="kpi"><b>'+esc(v)+'</b><span>'+esc(l)+'</span></div>').join('')}
function epCard(e){const r=rowText(e),i=e.intensita,d=pDate(e.start.slice(0,10));
 const when=cap(d.toLocaleDateString('it-IT',{weekday:'short',day:'numeric',month:'short'}))+(startLbl(e)?' · '+startLbl(e).replace('ore ',''):'');
 const dur=durMin(e);
 return '<div class="ep"><button class="eph" type="button" data-id="'+esc(e.id)+'" aria-label="Apri episodio del '+esc(when)+'"><span class="badge" style="background:'+icol(i)+';color:'+iink(i)+zb(i)+'">'+(i==null?'–':'<span class="bn">'+i+'</span><span class="bd">/10</span>')+'</span><span><span class="t">'+esc(when)+(dur!=null?' <span class="muted">· '+esc(fDur(dur))+'</span>':e.ongoing?' <span class="muted">· in corso</span>':'')+'</span><span class="d" style="display:block">'+esc([r.sede,r.tipo].filter(Boolean).join(' · ')||'Sede e tipo non indicati')+'</span>'+
 (medsOf(e).length?'<span class="tag med">'+esc(medsOf(e).map(m=>m.nome.trim()).join(', '))+'</span>':e.noMed?'<span class="tag">Nessun farmaco</span>':'')+
 (e.associati||[]).map(a=>'<span class="tag">'+esc(short(a))+'</span>').join('')+'</span></button>'+noteBox(e.note)+'</div>'}
// Faccine del calendario: disegno nostro (non Wong-Baker), una ogni due livelli; 0 ride a bocca aperta.
function calFace(i){if(WBF)return '<img class="wbf" src="'+WBF[bandOf(i)]+'" alt="">';const m=Math.round(i/2),C='currentColor',S=(d,w)=>'<path d="'+d+'" fill="none" stroke="'+C+'" stroke-width="'+(w||3)+'" stroke-linecap="round" stroke-linejoin="round"/>',F=d=>'<path d="'+d+'" fill="'+C+'"/>';
 let x='';
 if(m===0)x='<circle cx="19" cy="20" r="3.2" fill="'+C+'"/><circle cx="35" cy="20" r="3.2" fill="'+C+'"/>'+F('M15 30 H39 Q37 44 27 44 Q17 44 15 30 Z');
 if(m===1)x='<circle cx="19" cy="20" r="3.2" fill="'+C+'"/><circle cx="35" cy="20" r="3.2" fill="'+C+'"/>'+S('M18 33 Q27 40 36 33',3.2);
 if(m===2)x='<circle cx="19" cy="20" r="3.2" fill="'+C+'"/><circle cx="35" cy="20" r="3.2" fill="'+C+'"/>'+S('M18 35 L36 35',3.2);
 if(m===3)x=S('M13 15 L21 13 M41 15 L33 13')+'<circle cx="19" cy="21" r="3.2" fill="'+C+'"/><circle cx="35" cy="21" r="3.2" fill="'+C+'"/>'+S('M18 38 Q27 31 36 38',3.2);
 if(m===4)x=S('M14 16 L22 20.5 L14 25 M40 16 L32 20.5 L40 25',3)+F('M16 41 Q27 28 38 41 Z');
 if(m===5)x=S('M12 15 L21 11 M42 15 L33 11')+S('M14 22 Q18.5 18 23 22 M31 22 Q35.5 18 40 22')+F('M16 27 q-3.5 6 0 8.5 q3.5 -2.5 0 -8.5z')+F('M38 27 q-3.5 6 0 8.5 q3.5 -2.5 0 -8.5z')+F('M18 43 Q27 28 36 43 Q27 39 18 43 Z');
 return '<svg viewBox="0 0 54 54" aria-hidden="true"><circle cx="27" cy="27" r="23.5" fill="none" stroke="'+C+'" stroke-width="2.8"/>'+x+'</svg>'}
const NOTE_SVG='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 1.5h7l3 3v10H3z" fill="currentColor" opacity=".18"/><path d="M3 1.5h7l3 3v10H3zM10 1.5v3h3M5.5 8h5M5.5 10.5h5M5.5 13h3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"/></svg>';
// Nota con «Leggi di più»: si espande qui, senza aprire la scheda.
function noteBox(t){t=(t||'').trim();if(!t)return '';const long=t.length>110||t.split('\n').length>2;
 return '<div class="ntw"><div class="nt">'+esc(t)+'</div>'+(long?'<button class="more" type="button" aria-expanded="false">Leggi di più</button>':'')+'</div>'}
function renderList(){const L=sorted();
 const t=today(),p={from:addDays(t,-29),to:t},s=stats(p);
 const last=L[0]?Math.round((pDate(t)-pDate(L[0].start.slice(0,10)))/864e5):null;
 kpis($('#kpiQuick'),[[s.n,'episodi negli ultimi 30 giorni'],[s.withMed,'con farmaco'],[last==null?'–':last===0?'oggi':last===1?'ieri':last+' gg fa','ultimo episodio']]);
 if(!L.length&&!PER.length&&!DAYS.size){$('#list').innerHTML='<div class="card"><h3>Il diario è vuoto</h3><p class="muted" style="margin:6px 0 0">Registra il primo episodio con il pulsante qui sopra. Se hai già un diario in PDF, caricalo nella chat con Claude: gli episodi verranno importati qui.</p></div>';return}
 const items=L.map(e=>({k:epKey(e),e})).concat(PER.map(p=>({k:p.to+'T99',p}))).concat([...DAYS.keys()].map(d=>({k:d+'T98',dd:d}))).sort((a,b)=>b.k.localeCompare(a.k));
 let h='',cur='';for(const it of items){const m=it.k.slice(0,7);if(m!==cur){cur=m;h+='<div class="month">'+cap(MESI[+m.slice(5)-1])+' '+m.slice(0,4)+'</div>'}h+=it.e?epCard(it.e):it.dd?dayCard(it.dd,true):perCard(it.p)}
 $('#list').innerHTML=h}
const perLabel=p=>p.from===p.to?'Note del '+fD(p.from):'Note del periodo '+fD(p.from)+' – '+fD(p.to);
function perCard(p){return '<div class="per"><button class="perh" type="button" data-pid="'+esc(p.id)+'"><span class="ni">'+NOTE_SVG+'</span><b>'+esc(perLabel(p))+'</b><span class="ed">Modifica</span></button>'+noteBox(p.testo)+'</div>'}
const perOn=d=>PER.filter(p=>d>=p.from&&d<=p.to);
const dayLbl=d=>cap(pDate(d).toLocaleDateString('it-IT',{weekday:'short',day:'numeric',month:'short'}));
function dayCard(d,withDate){const o=DAYS.get(d);if(!o)return '';return '<div class="dd"><button class="ddh" type="button" data-day="'+d+'">'+(withDate?'Diario di '+esc(dayLbl(d)):'Diario del giorno')+'<span class="ed">Modifica</span></button>'+noteBox(o.testo)+'</div>'}
function renderCal(){if(!calM){const d=new Date();calM=new Date(d.getFullYear(),d.getMonth(),1)}
 const y=calM.getFullYear(),mo=calM.getMonth();$('#calTitle').textContent=cap(MESI[mo])+' '+y;
 const dm=dayMap(EPS),first=(new Date(y,mo,1).getDay()+6)%7,nd=new Date(y,mo+1,0).getDate(),t=today();
 let h=['Lu','Ma','Me','Gi','Ve','Sa','Do'].map(w=>'<div class="wd">'+w+'</div>').join('');
 for(let k=0;k<first;k++)h+='<div class="day out"></div>';
 let hd=0,md=0;
 for(let d=1;d<=nd;d++){const k=y+'-'+pad(mo+1)+'-'+pad(d),o=dm[k];if(o){hd++;if(o.med)md++}
  const bg=o?icol(o.max):'var(--empty)',ink=o?iink(o.max):'var(--mut)';
  const hasNote=(o&&o.eps.some(e=>e.note&&e.note.trim()))||perOn(k).some(p=>p.testo&&p.testo.trim());
  h+='<button class="day'+(o?' ep':'')+(k===t?' today':'')+(k===selDay?' sel':'')+'" data-d="'+k+'" style="background:'+bg+';color:'+ink+(o?zb(o.max):'')+'" aria-label="'+d+' '+MESI[mo]+(o?', intensità '+(o.max==null?'non indicata':o.max+' su 10')+(o.eps.length>1?', '+o.eps.length+' episodi':'')+(o.med?', farmaco':''):', nessun mal di testa')+(hasNote?', con note':'')+'">'+(o?'<span class="hd"><span class="dn">'+d+'</span><span class="xn"></span><span class="pill">'+(o.med?PILL:'')+'</span></span><span class="bd">'+(o.max==null?'<span class="q" aria-hidden="true">?</span><span class="nd">n.d.</span>':'<span class="fc">'+calFace(o.max)+'</span><span class="iv">'+o.max+'<small>/10</small></span>')+'</span>':'<span class="dn">'+d+'</span>')+(terOn(k).length?'<span class="tbar"></span>':'')+'</button>'}
 $('#cal').innerHTML=h;
 const past=k=>k<=t;const daysPassed=[...Array(nd)].map((_,i)=>y+'-'+pad(mo+1)+'-'+pad(i+1)).filter(past).length;
 kpis($('#calKpi'),[[hd,'giorni con mal di testa'],[Math.max(0,daysPassed-hd),'giorni senza'],[md,'giorni con farmaco']]);
 const L=selDay&&dm[selDay]?dm[selDay].eps:[];
 $('#dayList').innerHTML=selDay?'<div class="month">'+esc(cap(pDate(selDay).toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long'})))+'</div>'+(terOn(selDay).length?'<p class="tday"><span class="tbl"></span>In terapia: '+terOn(selDay).map(t=>esc(t.nome+(t.dose?' ('+t.dose+')':''))).join(', ')+'</p>':'')+(DAYS.has(selDay)?dayCard(selDay,false):'<button class="btn ddnew" type="button" data-newdiary="'+selDay+'">+ Scrivi il diario di questo giorno</button>')+perOn(selDay).filter(p=>p.from!==p.to||!DAYS.has(selDay)).map(perCard).join('')+(L.length?L.slice().sort(byKey).map(epCard).join(''):'<p class="muted">Nessun mal di testa registrato. <button class="btn" data-newday="'+selDay+'">Registra in questo giorno</button></p>'):''}
const LEG2=[['Nessun','male'],['Un po’','di male'],['Un po’ più','di male'],['Ancora','più male'],['Molto','più male'],['Il peggior','male']];
function legend(){$('#legend').innerHTML='<div class="bkey">'+BANDS.map((b,k)=>'<div style="background:rgb('+b.c.join(',')+');color:'+iink(k*2)+zb(k*2)+'"><span class="bf">'+calFace(k*2)+'</span><b>'+b.l+'</b><small>'+LEG2[k].map(esc).join('<br>')+'</small></div>').join('')+'</div>'+
 '<div class="lx"><span><i style="background:var(--empty)"></i>nessun mal di testa</span><span><span class="lq">?</span>intensità non indicata (n.d.)</span><span><span class="ldot">'+PILL+'</span>farmaco assunto</span><span>più episodi nello stesso giorno: vale l’intensità più alta</span>'+(TER.length?'<span><span class="tbl"></span>in terapia (vedi Terapie)</span>':'')+'</div>'+(WBF?'<p class="wbcr">Facce: Wong-Baker FACES® Pain Rating Scale · ©1983 Wong-Baker FACES Foundation · Used with permission.</p>':'')}
function bars(title,rows,total){const mx=Math.max(1,...rows.map(r=>r[1]));return '<div class="card"><h3>'+esc(title)+'</h3><div class="bars" style="margin-top:10px">'+(rows.length?rows.map(([l,v,c])=>'<div class="bar"><span>'+esc(l)+'</span><span class="tr"><span style="width:'+(v/mx*100)+'%;'+(c?'background:'+c:'')+'"></span></span><em>'+v+'</em></div>').join(''):'<p class="muted">Nessun dato</p>')+'</div></div>'}
function countBy(eps,fn){const m=new Map();for(const e of eps)for(const k of fn(e)){if(!k)continue;m.set(k,(m.get(k)||0)+1)}return [...m.entries()].sort((a,b)=>b[1]-a[1])}
// dati della pagina Riepilogo: usati dall'app e dalla prima pagina del PDF
function sumData(p){const s=stats(p);
 const iv=[...Array(11)].map((_,i)=>[i+'/10',s.eps.filter(e=>e.intensita===i).length,i]);
 const fasce=[['Notte 0–6',0,6],['Mattina 6–12',6,12],['Pomeriggio 12–18',12,18],['Sera 18–24',18,24]].map(([l,a,b])=>[l,s.eps.filter(e=>{const k=epKey(e);if(e.start.length<11&&(!FH[e.fasciaInizio]||e.fasciaInizio==='tutto il giorno'))return false;const h=+k.slice(11,13);return h>=a&&h<b}).length]);
 const meds=countBy(s.eps,e=>medsOf(e).map(m=>cap(m.nome.trim().toLowerCase())));
 const nomed=s.eps.filter(e=>!medsOf(e).length).length;
 const ms=[];let d=pDate(p.from);d=new Date(d.getFullYear(),d.getMonth(),1);const end=pDate(p.to);
 while(d<=end){const k=dkey(d).slice(0,7);const eps=s.eps.filter(e=>e.start.startsWith(k));const dm=dayMap(eps);const iv2=eps.map(e=>e.intensita).filter(v=>v!=null);
  ms.push([cap(MESI[d.getMonth()])+' '+d.getFullYear(),eps.length,Object.keys(dm).filter(x=>x.startsWith(k)).length,iv2.length?of10(fmt1(iv2.reduce((a,b)=>a+b,0)/iv2.length)):'–',iv2.length?of10(Math.max(...iv2)):'–',eps.filter(e=>medsOf(e).length).length]);d=new Date(d.getFullYear(),d.getMonth()+1,1)}
 return {s,blocks:[['Intensità (0–10)',iv,true],['Ora di inizio',fasce],['Farmaci',[...meds,['Senza farmaco',nomed,'none']]],['Sintomi associati',countBy(s.eps,e=>(e.associati||[]).map(short))],['Sede',countBy(s.eps,e=>(e.sede||[]).map(short))],['Interferenza',countBy(s.eps,e=>[e.interferenza?short(e.interferenza):''])]],ms}}
function renderSum(){const p=period(),D=sumData(p),s=D.s;
 kpis($('#sumKpi'),[[s.n,'episodi'],[s.hd+' / '+s.nd,'giorni con mal di testa'],[of10(fmt1(s.avg)),'intensità media (max '+of10(s.max)+')'],[s.withMed,'episodi con farmaco'],[s.dur==null?'–':fDur(s.dur),'durata media']]);
 $('#sumBlocks').innerHTML=D.blocks.map(([t,rows,isI])=>bars(t,rows.map(r=>[r[0],r[1],isI?icol(r[2])+zb(r[2]):(r[2]==='none'?'var(--mut)':'')]))).join('');
 $('#monthTbl').innerHTML='<thead><tr><th>Mese</th><th class="n">Episodi</th><th class="n">Giorni</th><th class="n">Media</th><th class="n">Max</th><th class="n">Con farmaco</th></tr></thead><tbody>'+D.ms.slice().reverse().map(r=>'<tr><td>'+esc(r[0])+'</td>'+r.slice(1).map(v=>'<td class="n">'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody>'}
function renderExp(){const p=period();const ep=$('#ePeriod');ep.innerHTML=$('#preset').innerHTML;ep.value=$('#preset').value;
 const eps=EPS.filter(e=>inP(e,p)).sort(byKey);const nm=$('#oNote').value,note=nm==='col';const dm=diaryDays(eps,p,nm);const nums=noteNums(eps,dm);
 const cols=['Data e ora inizio cefalea','Sintomi che anticipano la cefalea','Intensità del dolore','Sede del dolore','Tipo di dolore*','Sintomi associati°','Interferenza con le attività','Assunzione di farmaci (quali?)','Data e ora fine dei sintomi'].concat(note?['Note']:[]);
 const pages=[];for(let i=0;i<eps.length;i+=9)pages.push(eps.slice(i,i+9));if(!pages.length)pages.push([]);
 $('#expMsg').textContent=eps.length+' episodi dal '+fD(p.from)+' al '+fD(p.to)+'.';
 $('#pages').innerHTML=pages.map((pg,i)=>'<div class="page"><h4>Diario delle cefalee di '+esc(SET.nome||'…')+'</h4><div style="font-size:11px;margin-bottom:8px">Periodo '+fD(p.from)+' – '+fD(p.to)+(SET.dest?' · Per: '+esc(SET.dest):'')+'</div><table><thead><tr>'+cols.map(c=>'<th>'+esc(c)+'</th>').join('')+'</tr></thead><tbody>'+
  [...Array(9)].map((_,k)=>{const e=pg[k];if(!e)return '<tr>'+cols.map(()=>'<td></td>').join('')+'</tr>';const r=rowText(e);
   const cells=[r.inizio+(nums.has(e)?'\nNota '+nums.get(e)+' (in fondo)':''),r.prodromi,(r.intensita==null?'':r.intensita+'/10')+(e.faccia!=null&&e.faccia!==e.intensita?(r.intensita==null?'':'\n')+'faccia scelta: '+e.faccia+'/10':''),r.sede,r.tipo,r.associati,r.interferenza,r.farmaci,r.fine].concat(note?[r.note]:[]);
   return '<tr>'+cells.map(c=>'<td>'+esc(c).replace(/\n/g,'<br>')+'</td>').join('')+'</tr>'}).join('')+'</tbody></table><div class="pn">Pagina '+(i+1)+' della tabella</div></div>').join('')+(()=>{const ap=appendix(eps,dm,nm,nm==='none'?[]:perIn(p));return ap.length?'<div class="page"><h4>Diario dei giorni e note</h4>'+ap.map(a=>'<p style="font-size:12px;margin:8px 0"><b>'+esc(a.title)+'</b><br>'+esc(a.text).replace(/\n/g,'<br>')+'</p>').join('')+'</div>':''})()}
// Diario dei giorni per il PDF: ogni giorno con racconto (o con note sugli episodi) riceve un numero; le righe
// della tabella rimandano al diario del loro giorno; in fondo ogni giorno compare una sola volta.
function diaryDays(eps,p,mode){if(mode==='none')return new Map();const ds=new Set();for(const e of eps){const d=e.start.slice(0,10);if(DAYS.has(d)||(mode==='end'&&e.note&&e.note.trim()))ds.add(d)}
 for(const d of DAYS.keys())if(d>=p.from&&d<=p.to)ds.add(d);const m=new Map();[...ds].sort().forEach((d,i)=>m.set(d,i+1));return m}
function noteNums(eps,dm){const m=new Map();for(const e of eps){const n=dm.get(e.start.slice(0,10));if(n)m.set(e,n)}return m}
function appendix(eps,dm,mode,pers){const a=[];for(const [d,n] of dm){const L=eps.filter(e=>e.start.slice(0,10)===d).sort(byKey);const o=DAYS.get(d);
  let t=(L.length?dayEpsLine(d)+'\n\n':'')+(o?o.testo.trim():'');
  if(mode==='end'){const ne=L.filter(e=>e.note&&e.note.trim());if(ne.length)t+=(o?'\n\n':'')+'Note sugli episodi:\n'+ne.map(e=>'– '+(startLbl(e).replace('ore ','')||'ora non indicata')+': '+e.note.trim()).join('\n')}
  a.push({k:d+'T00',n,title:'Nota '+n+' · '+cap(pDate(d).toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long',year:'numeric'})),text:t.trim()})}
 for(const x of pers)if(x.testo)a.push({k:x.from+'T01',title:x.from===x.to?'Note del '+fD(x.from):'Periodo dal '+fD(x.from)+' al '+fD(x.to),text:x.testo});
 return a.sort((x,y)=>x.k.localeCompare(y.k))}
// ---- Terapie e integratori (periodi di assunzione continuativa) ----
const terEnd=t=>t.al||today();const terOn=d=>TER.filter(t=>t.dal<=d&&d<=terEnd(t));
const nDays=(a,b)=>Math.round((pDate(b)-pDate(a))/864e5)+1;
function firstDate(){let f=today();for(const e of EPS)if(e.start.slice(0,10)<f)f=e.start.slice(0,10);for(const k of DAYS.keys())if(k<f)f=k;return f}
function winStats(dm,a,b){if(!a||!b||a>b)return null;let hd=0,n=0;for(let k=a;k<=b;k=addDays(k,1)){n++;if(dm[k])hd++}const eps=EPS.filter(e=>{const x=e.start.slice(0,10);return x>=a&&x<=b});const iv=eps.map(e=>e.intensita).filter(v=>v!=null);return{a,b,n,hd,wk:hd/n*7,avg:iv.length?iv.reduce((x,y)=>x+y,0)/iv.length:null,eps:eps.length}}
function terCompare(t,dm){dm=dm||dayMap(EPS);const end=terEnd(t),len=nDays(t.dal,end),f=firstDate(),pe=addDays(t.dal,-1),ps=[f,addDays(t.dal,-len)].sort()[1];
 const post=t.al&&t.al<today()?winStats(dm,addDays(t.al,1),[today(),addDays(t.al,len)].sort()[0]):null;return{pre:pe>=f?winStats(dm,ps,pe):null,dur:winStats(dm,t.dal,end),post}}
const cmpCell=(w,f)=>w?f(w):'–';
function cmpRows(c){return [['Giorni del periodo',w=>String(w.n)],['Con mal di testa',w=>w.hd+' · '+fmt1(w.wk)+'/sett.'],['Intensità media',w=>w.avg==null?'–':of10(fmt1(w.avg))]].map(([l,f])=>[l,cmpCell(c.pre,f),cmpCell(c.dur,f),cmpCell(c.post,f)])}
function terMeta(t){const on=!t.al;return (t.dose?t.dose+' · ':'')+'dal '+fD(t.dal)+(t.al?' al '+fD(t.al):'')+' · '+(on?'in corso, ':'')+nDays(t.dal,terEnd(t))+' giorni'+(t.da?' · indicato da '+t.da:'')}
function terCard(t,dm){const c=terCompare(t,dm);
 return '<div class="ter'+(!t.al?' on':'')+'"><button class="perh" type="button" data-tid="'+esc(t.id)+'"><span class="tdot"></span><b>'+esc(t.nome)+'</b><span class="tchip">'+(t.tipo==='farmaco'?'farmaco':'integratore')+'</span><span class="ed">Modifica</span></button>'+
 '<div class="tmeta">'+esc(terMeta(t))+'</div>'+(t.note?'<p class="tnote">'+esc(t.note)+'</p>':'')+
 '<table class="tcmp"><thead><tr><th></th><th>Prima</th><th>Durante</th><th>Dopo</th></tr></thead><tbody>'+cmpRows(c).map(r=>'<tr><td>'+esc(r[0])+'</td>'+r.slice(1).map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+
 '<p class="muted tfoot">Prima e dopo: stesso numero di giorni del periodo di assunzione (o quelli disponibili nel diario).</p></div>'}
function renderTer(){const el=$('#terList');if(!el)return;const dm=dayMap(EPS);const L=TER.slice().sort((a,b)=>(!a.al===!b.al?(a.dal<b.dal?1:-1):(!a.al?-1:1)));
 el.innerHTML=L.length?L.map(t=>terCard(t,dm)).join(''):'<p class="muted" style="margin-top:14px">Nessuna terapia registrata.</p>';
 $('#terNames').innerHTML=[...new Set(['Magnesio','Riboflavina (vitamina B2)','Melatonina','Coenzima Q10',...TER.map(t=>t.nome)])].map(n=>'<option value="'+esc(n)+'">').join('')}
function openTer(t){editTid=t?t.id:null;$('#tTitle').textContent=t?'Modifica terapia o integratore':'Nuova terapia o integratore';$('#tDel').style.display=t?'':'none';
 $('#tN').value=t?t.nome:'';$('#tK').value=t?t.tipo||'integratore':'integratore';$('#tDose').value=t?t.dose||'':'';$('#tDal').value=t?t.dal:today();$('#tAl').value=t?t.al||'':'';$('#tOn').checked=t?!t.al:true;$('#tAl').disabled=$('#tOn').checked;
 $('#tDa').value=t?t.da||'':'';$('#tNote').value=t?t.note||'':'';$('#tsheet').classList.add('on');$('#tsheet').scrollTop=0;document.body.style.overflow='hidden'}
function closeTer(){$('#tsheet').classList.remove('on');document.body.style.overflow=''}
function renderAll(){$('#ttl').textContent='Diario delle cefalee';renderList();renderCal();renderSum();renderTer();try{legend()}catch(e){}if($('#v-exp').classList.contains('on'))renderExp()}

/* ---------- navigazione ---------- */
function show(v){$$('.view').forEach(s=>s.classList.toggle('on',s.id==='v-'+v));$$('nav.bar button').forEach(b=>b.setAttribute('aria-current',b.dataset.v===v));if(v==='exp')renderExp();if(v==='sum')renderSum();window.scrollTo(0,0)}
$$('nav.bar button').forEach(b=>b.addEventListener('click',()=>show(b.dataset.v)));
$('#prevM').onclick=()=>{calM=new Date(calM.getFullYear(),calM.getMonth()-1,1);renderCal()};
$('#nextM').onclick=()=>{calM=new Date(calM.getFullYear(),calM.getMonth()+1,1);renderCal()};
$('#cal').addEventListener('click',e=>{const b=e.target.closest('[data-d]');if(!b)return;selDay=b.dataset.d===selDay?null:b.dataset.d;renderCal()});
$('#dayList').addEventListener('click',e=>{const n=e.target.closest('[data-newday]');if(n)openForm(null,n.dataset.newday)});
document.addEventListener('click',e=>{const dh=e.target.closest('.ddh,[data-newdiary]');if(dh){openDay(dh.dataset.day||dh.dataset.newdiary);return}const m=e.target.closest('.more');if(m){const n=m.previousElementSibling,open=!n.classList.contains('open');n.classList.toggle('open',open);m.textContent=open?'Mostra meno':'Leggi di più';m.setAttribute('aria-expanded',open);return}
 const q=e.target.closest('.perh');if(q){const p=PER.find(x=>x.id===q.dataset.pid);if(p)openPer(p);return}const b=e.target.closest('.eph');if(b){const ep=EPS.find(x=>x.id===b.dataset.id);if(ep)openForm(ep)}});
$('#preset').addEventListener('change',()=>{const c=$('#preset').value==='custom';$('#customDates').style.display=c?'grid':'none';if(c&&!$('#pFrom').value){$('#pFrom').value=addDays(today(),-89);$('#pTo').value=today()}renderSum()});
['#pFrom','#pTo'].forEach(s=>$(s).addEventListener('change',renderSum));
$('#ePeriod').addEventListener('change',()=>{$('#preset').value=$('#ePeriod').value;$('#preset').dispatchEvent(new Event('change'));if($('#preset').value==='custom')show('sum');else renderExp()});
$('#oNote').addEventListener('change',renderExp);
try{const m=localStorage.getItem('dc.mpp');if(m&&/^[1-6]$/.test(m))$('#oMpp').value=m}catch(e){}
$('#oMpp').addEventListener('change',()=>{try{localStorage.setItem('dc.mpp',$('#oMpp').value)}catch(e){}});
let setT;function saveSet(){SET.nome=$('#sName').value.trim();SET.dest=$('#sDest').value.trim();renderAll();clearTimeout(setT);setT=setTimeout(async()=>{try{await app.store.put('cfg:main',{nome:SET.nome,dest:SET.dest});scheduleSync(1500)}catch(err){toast('Impostazioni non salvate')}},800)}
$('#sName').addEventListener('input',saveSet);$('#sDest').addEventListener('input',saveSet);

/* ---------- modulo ---------- */
const sel={};
function buildChips(){$$('.chips[data-g]').forEach(c=>{const g=c.dataset.g;c.innerHTML=OPT[g].map(o=>'<button type="button" class="chip" aria-pressed="false" data-o="'+esc(o)+'">'+esc(o)+'</button>').join('')})}
buildChips();
$('#nrs').innerHTML=[...Array(11)].map((_,i)=>'<button type="button" class="n" data-n="'+i+'" aria-pressed="false" style="background:'+icol(i)+';color:'+iink(i)+zb(i)+'">'+i+'</button>').join('');
function liamName(){return SET.nome||'il bambino'}
function updLiam(){const box=$('#liamBox');box.hidden=!WBF;if(!WBF)return;$('#liamBtn').textContent=sel.faccia==null?'Mostra le facce a '+liamName():'Fai scegliere di nuovo';
 $('#liamSel').innerHTML=sel.faccia==null?'':'<img class="wbf" src="'+WBF[sel.faccia/2]+'" alt=""><span>Faccia scelta da '+esc(liamName())+'</span>';
 const n=$('#liamNote');const diff=sel.faccia!=null&&sel.intensita!=null&&sel.intensita!==sel.faccia;n.hidden=!diff;if(diff)n.textContent='Hai indicato '+sel.intensita+'/10; la faccia scelta da '+liamName()+' corrisponde a '+sel.faccia+'/10. Nel resoconto compaiono entrambe.'}
function openPick(){if(!WBF)return;const g=$('#fpg');g.innerHTML=WBF.map((u,k)=>'<button type="button" data-f="'+(k*2)+'"'+(sel.faccia===k*2?' class="on"':'')+'><img src="'+u+'" alt=""></button>').join('');$('#fpick').hidden=false}
function closePick(){$('#fpick').hidden=true}
function setN(i){sel.intensita=i;$$('#nrs .n').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.n===i));
 $('#face').innerHTML=i==null?'<span class="muted">Tocca un numero da 0 (nessun dolore) a 10 (il peggior male).</span>':'<div><b>'+i+'/10</b><div class="muted">'+esc(WB[i]||WB[i-1]+' / '+WB[i+1])+'</div></div>';updLiam()}
$('#nrs').addEventListener('click',e=>{const b=e.target.closest('.n');if(b)setN(+b.dataset.n===sel.intensita?null:+b.dataset.n)});
$('#liamBtn').addEventListener('click',openPick);$('#fpx').addEventListener('click',closePick);
$('#fpg').addEventListener('click',e=>{const b=e.target.closest('button[data-f]');if(!b)return;const f=+b.dataset.f,prev=sel.faccia;sel.faccia=f;if(sel.intensita==null||sel.intensita===prev)setN(f);else updLiam();closePick()});
$('#form').addEventListener('click',e=>{const b=e.target.closest('.chip');if(!b)return;const g=b.parentElement.dataset.g;const on=b.getAttribute('aria-pressed')!=='true';
 if(g==='interferenza'||(g==='prodromi'&&b.dataset.o==='Nessuno')||(g==='prodromi'&&on))b.parentElement.querySelectorAll('.chip').forEach(x=>{if(g==='interferenza'||(b.dataset.o==='Nessuno'?x!==b:x.dataset.o==='Nessuno'))x.setAttribute('aria-pressed','false')});
 b.setAttribute('aria-pressed',on)});
function medRow(m={}){const d=document.createElement('div');d.className='med';
 d.innerHTML='<div><label class="f">Farmaco</label><input type="text" list="medNames" class="mN" value="'+esc(m.nome||'')+'" placeholder="Nome"></div><div><label class="f">Dose</label><input type="text" class="mD" value="'+esc(m.dose||'')+'" placeholder="es. 250 mg"></div><button type="button" class="x" aria-label="Rimuovi farmaco">✕</button><div><label class="f">Data</label><input type="date" class="mG" value="'+esc(m.data||$('#sD').value||today())+'"></div><div><label class="f">Ora</label><input type="time" class="mO" value="'+esc(m.ora||'')+'"></div>'+
 '<div class="medfx"><select class="mE" aria-label="Effetto del farmaco"><option value="">Effetto: non indicato</option><option>Passato</option><option>Migliorato</option><option>Nessun effetto</option></select></div>';
 d.querySelector('.mE').value=m.effetto||'';d.querySelector('.x').onclick=()=>d.remove();$('#meds').append(d)}
$('#addMed').onclick=()=>{$('#noMed').checked=false;medRow({ora:nowT()})};
function medHist(){const c=new Map();for(const e of EPS)for(const m of medsOf(e)){const k=m.nome.trim()+'\u0001'+(m.dose||'').trim();const v=c.get(k)||{nome:m.nome.trim(),dose:(m.dose||'').trim(),n:0,last:''};v.n++;if(e.start>v.last)v.last=e.start;c.set(k,v)}return [...c.values()].sort((a,b)=>b.n-a.n||(b.last>a.last?1:-1))}
function renderMedQuick(){const h=medHist();const names=[...new Set(['Paracetamolo','Ibuprofene',...h.map(x=>x.nome)])];$('#medNames').innerHTML=names.map(n=>'<option value="'+esc(n)+'">').join('');
 const q=$('#medQuick');q.hidden=!h.length;q.innerHTML=h.length?'<span class="muted">Già usati:</span>'+h.slice(0,6).map((x,i)=>'<button type="button" class="chip" data-i="'+i+'">+ '+esc(x.nome+(x.dose?' '+x.dose:''))+'</button>').join(''):'';q._h=h}
$('#medQuick').addEventListener('click',ev=>{const b=ev.target.closest('button[data-i]');if(!b)return;const x=$('#medQuick')._h[+b.dataset.i];$('#noMed').checked=false;medRow({nome:x.nome,dose:x.dose,ora:nowT()})});
$('#noMed').addEventListener('change',()=>{if($('#noMed').checked)$('#meds').innerHTML=''});
$('#ongoing').addEventListener('change',()=>{$('#endBox').style.display=$('#ongoing').checked?'none':'grid'});
function openForm(e,day){editId=e?e.id:null;$('#fTitle').textContent=e?'Modifica episodio':'Nuovo episodio';$('#fDel').style.display=e?'':'none';
 e=e||{start:(day||today())+(day&&day!==today()?'':'T'+nowT())};
 $('#sD').value=e.start.slice(0,10);$('#sT').value=e.start.length>10?e.start.slice(11,16):'';$('#sF').value=e.fasciaInizio||'';$('#eF').value=e.fasciaFine||'';
 $('#eD').value=e.end?e.end.slice(0,10):'';$('#eT').value=e.end&&e.end.length>10?e.end.slice(11,16):'';
 $('#ongoing').checked=!!e.ongoing;$('#endBox').style.display=e.ongoing?'none':'grid';
 for(const g of Object.keys(OPT)){const v=g==='interferenza'?[e.interferenza]:(e[g]||[]);$$('.chips[data-g='+g+'] .chip').forEach(b=>b.setAttribute('aria-pressed',v.includes(b.dataset.o)))}
 for(const k of ['sedeAltro','tipoAltro','prodromiAltro','associatiAltro','interfNote','note'])$('#'+k).value=e[k]||'';
 $('#meds').innerHTML='';renderMedQuick();(e.farmaci||[]).forEach(medRow);$('#noMed').checked=!!e.noMed;
 sel.faccia=e.faccia??null;setN(e.intensita??null);updDlink();$('#sheet').classList.add('on');$('#sheet').scrollTop=0;document.body.style.overflow='hidden'}
function closeForm(){$('#sheet').classList.remove('on');document.body.style.overflow=''}
$('#fClose').onclick=closeForm;$('#newBtn').onclick=()=>openForm(null);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#sheet').classList.contains('on'))closeForm()});
function readForm(){const g=k=>$$('.chips[data-g='+k+'] .chip[aria-pressed=true]').map(b=>b.dataset.o);
 const sd=$('#sD').value;if(!sd)return null;const start=sd+($('#sT').value?'T'+$('#sT').value:'');const fasciaInizio=$('#sT').value?'':$('#sF').value;
 const ongoing=$('#ongoing').checked;let end='';if(!ongoing&&($('#eD').value||$('#eT').value)){end=($('#eD').value||sd)+($('#eT').value?'T'+$('#eT').value:'')}const fasciaFine=(!ongoing&&!$('#eT').value)?$('#eF').value:'';
 const farmaci=$$('#meds .med').map(r=>({nome:r.querySelector('.mN').value.trim(),dose:r.querySelector('.mD').value.trim(),data:r.querySelector('.mG').value,ora:r.querySelector('.mO').value,effetto:r.querySelector('.mE').value})).filter(m=>m.nome);
 return{start,end,ongoing,fasciaInizio,fasciaFine,intensita:sel.intensita??null,faccia:sel.faccia??null,sede:g('sede'),sedeAltro:$('#sedeAltro').value.trim(),tipo:g('tipo'),tipoAltro:$('#tipoAltro').value.trim(),
  prodromi:g('prodromi'),prodromiAltro:$('#prodromiAltro').value.trim(),associati:g('associati'),associatiAltro:$('#associatiAltro').value.trim(),
  interferenza:g('interferenza')[0]||'',interfNote:$('#interfNote').value.trim(),farmaci,noMed:$('#noMed').checked&&!farmaci.length,note:$('#note').value.trim()}}
$('#fSave').onclick=async()=>{const d=readForm();if(!d){toast('Indica almeno la data di inizio');$('#sD').focus();return}
 if(d.end&&d.end<d.start){toast('La fine è prima dell’inizio: controlla le date');return}
 const old=editId&&EPS.find(x=>x.id===editId);if(old){for(const k of Object.keys(old))if(!(k in d)&&k!=='id')d[k]=old[k]}d.updated=new Date().toISOString();d.created=old?.created||d.updated;d.fonte=old?.fonte||'app';
 const btn=$('#fSave');btn.disabled=true;btn.textContent='Salvataggio…';
 try{d.id=editId||uid();await putEp(d);closeForm();toast('Episodio salvato')}
 catch(err){toast('Non salvato: '+(err.message||'riprova'))}
 finally{btn.disabled=false;btn.textContent='Salva'}};
let delArm=0;$('#fDel').onclick=async()=>{if(Date.now()-delArm>4000){delArm=Date.now();$('#fDel').textContent='Tocca ancora per eliminare';setTimeout(()=>$('#fDel').textContent='Elimina',4000);return}
 try{await rmEp(editId);closeForm();toast('Episodio eliminato')}catch(err){toast('Non eliminato: riprova')}$('#fDel').textContent='Elimina'};

/* ---------- diario del giorno ---------- */
function dayEpsLine(d){const L=EPS.filter(e=>e.start.slice(0,10)===d).sort(byKey);if(!L.length)return 'Nessun mal di testa registrato in questo giorno.';
 return (L.length===1?'1 episodio: ':L.length+' episodi: ')+L.map(e=>(startLbl(e).replace('ore ','')||'ora non indicata')+(e.end&&e.end.length>10&&e.end.slice(0,10)===d?'–'+e.end.slice(11,16):'')+(e.intensita!=null?' ('+e.intensita+'/10)':'')).join(' · ')}
function openDay(d){d=d||today();const o=DAYS.get(d);$('#dD').value=d;$('#dD').dataset.orig=o?d:'';$('#dTxt').value=o?o.testo:'';$('#dEps').textContent=dayEpsLine(d);
 $('#dDel').style.display=o?'':'none';$('#dsheet').classList.add('on');$('#dsheet').scrollTop=0;document.body.style.overflow='hidden'}
function closeDay(){$('#dsheet').classList.remove('on');if(!$('#sheet').classList.contains('on'))document.body.style.overflow='';updDlink()}
$('#dClose').onclick=closeDay;$('#newDay').onclick=()=>openDay(today());
$('#dD').addEventListener('change',()=>{const d=$('#dD').value;$('#dEps').textContent=d?dayEpsLine(d):'';if(!$('#dD').dataset.orig&&DAYS.has(d)){$('#dTxt').value=DAYS.get(d).testo;$('#dD').dataset.orig=d;$('#dDel').style.display=''}});
$('#dSave').onclick=async()=>{const d=$('#dD').value,t=$('#dTxt').value.replace(/\s+$/,'');if(!d){toast('Indica il giorno');return}const orig=$('#dD').dataset.orig;const b=$('#dSave');b.disabled=true;
 try{if(orig&&orig!==d){if(DAYS.has(d)){toast('Quel giorno ha già un diario: apri quello');b.disabled=false;return}await rmDay(orig)}
  if(t.trim())await putDay(d,t);else if(DAYS.has(d))await rmDay(d);closeDay();toast('Diario salvato')}catch(err){toast('Non salvato: '+(err.message||'riprova'))}finally{b.disabled=false}};
let ddelArm=0;$('#dDel').onclick=async()=>{if(Date.now()-ddelArm>4000){ddelArm=Date.now();$('#dDel').textContent='Tocca ancora per eliminare';setTimeout(()=>$('#dDel').textContent='Elimina',4000);return}
 try{await rmDay($('#dD').dataset.orig||$('#dD').value);closeDay();toast('Diario eliminato')}catch(err){toast('Non eliminato: riprova')}$('#dDel').textContent='Elimina'};
function updDlink(){const d=$('#sD').value;if(!d){$('#dlinkSub').textContent='';return}const has=DAYS.has(d);$('#dlinkSub').textContent=dayLbl(d)+' · '+(has?'già scritto':'non ancora scritto');$('#dlinkBtn').textContent=has?'Apri':'Scrivi'}
$('#dlinkBtn').onclick=()=>openDay($('#sD').value||today());$('#sD').addEventListener('change',updDlink);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#dsheet').classList.contains('on')){e.stopImmediatePropagation();closeDay()}},true);

/* ---------- note di periodo ---------- */
function openPer(p){editPid=p?p.id:null;$('#pTitle').textContent=p?'Modifica nota di periodo':'Nuova nota di periodo';$('#pDel').style.display=p?'':'none';
 $('#pF').value=p?p.from:today();$('#pT').value=p?p.to:today();$('#pTxt').value=p?p.testo||'':'';$('#psheet').classList.add('on');$('#psheet').scrollTop=0;document.body.style.overflow='hidden'}
function closePer(){$('#psheet').classList.remove('on');document.body.style.overflow=''}
$('#newTer').onclick=()=>openTer(null);$('#tClose').onclick=closeTer;$('#tOn').onchange=()=>{$('#tAl').disabled=$('#tOn').checked;if($('#tOn').checked)$('#tAl').value='';else if(!$('#tAl').value)$('#tAl').value=today()};
$('#terList').addEventListener('click',e=>{const b=e.target.closest('[data-tid]');if(b)openTer(TER.find(t=>t.id===b.dataset.tid))});
$('#tSave').onclick=async()=>{const nome=$('#tN').value.trim(),dal=$('#tDal').value,al=$('#tOn').checked?'':$('#tAl').value;if(!nome){toast('Scrivi il nome');return}if(!dal){toast('Indica la data di inizio');return}if(al&&al<dal){toast('La fine è prima dell’inizio');return}
 const old=editTid?TER.find(t=>t.id===editTid):null;await putTer({...(old||{}),id:editTid||uid(),nome,tipo:$('#tK').value,dose:$('#tDose').value.trim(),dal,al,da:$('#tDa').value.trim(),note:$('#tNote').value.trim(),updated:Date.now()});closeTer();toast('Salvato')};
$('#tDel').onclick=async()=>{if(!editTid)return;if(!confirm('Eliminare questa terapia?'))return;await rmTer(editTid);closeTer();toast('Eliminata')};
$('#newPer').onclick=()=>openPer(null);$('#pClose').onclick=closePer;
$('#pSave').onclick=async()=>{let f=$('#pF').value,t=$('#pT').value||f;if(!f){toast('Indica la data di inizio');return}if(t<f)[f,t]=[t,f];
 const d={from:f,to:t,testo:$('#pTxt').value.trim(),updated:new Date().toISOString()};const b=$('#pSave');b.disabled=true;
 try{d.id=editPid||uid();await putPer(d);closePer();toast('Nota salvata')}
 catch(err){toast('Non salvata: riprova tra poco')}finally{b.disabled=false}};
let pdelArm=0;$('#pDel').onclick=async()=>{if(Date.now()-pdelArm>4000){pdelArm=Date.now();$('#pDel').textContent='Tocca ancora per eliminare';setTimeout(()=>$('#pDel').textContent='Elimina',4000);return}
 try{await rmPer(editPid);closePer();toast('Nota eliminata')}catch(err){toast('Non eliminata: riprova')}$('#pDel').textContent='Elimina'};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#psheet').classList.contains('on'))closePer();if(e.key==='Escape'&&$('#tsheet').classList.contains('on'))closeTer()});
const perIn=p=>PER.filter(x=>x.to>=p.from&&x.from<=p.to).sort((a,b)=>a.from.localeCompare(b.from));

/* ---------- export ---------- */
function loadJsPDF(){if(window.jspdf)return Promise.resolve(window.jspdf.jsPDF);return new Promise((ok,ko)=>{const s=document.createElement('script');s.src='vendor/jspdf.umd.min.js';s.onload=()=>ok(window.jspdf.jsPDF);s.onerror=ko;document.head.append(s)})}
// Su iPhone apre il foglio di condivisione (Salva su File, Mail, AirDrop…); sul Mac scarica il file.
async function save(filename,data,type){const blob=data instanceof Blob?data:new Blob([data],{type});const file=new File([blob],filename,{type:blob.type||type});
 if(navigator.canShare&&navigator.canShare({files:[file]})&&matchMedia('(pointer: coarse)').matches){try{await navigator.share({files:[file]})}catch(e){}return}
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500)}
// Le faccine diventano immagini per il PDF (jsPDF non disegna SVG).
async function svgPNG(svg){const img=new Image();img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" '));await img.decode();const c=document.createElement('canvas');c.width=c.height=120;c.getContext('2d').drawImage(img,0,0,120,120);return c.toDataURL('image/png')}
async function facePNGs(){if(WBF)return WBF.slice();const out=[];for(let k=0;k<6;k++){const svg=calFace(k*2).replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" color="'+(k>=4?'#ffffff':'#1b1f33')+'" ');
 const img=new Image();img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);await img.decode();const c=document.createElement('canvas');c.width=c.height=120;c.getContext('2d').drawImage(img,0,0,120,120);out.push(c.toDataURL('image/png'))}return out}
$('#pdfBtn').onclick=async()=>{const b=$('#pdfBtn');b.disabled=true;b.textContent='Preparo il PDF…';
 try{const J=await loadJsPDF();const p=period();const eps=EPS.filter(e=>inP(e,p)).sort(byKey);
  let faces=null;try{faces=await facePNGs();faces.pill=await svgPNG(PILL.replace('<svg ','<svg color="#1b1f33" '));faces.pillW=await svgPNG(PILL.replace('<svg ','<svg color="#ffffff" '))}catch(e){}
  const opts={faces,wb:!!(WBF&&faces),eps,from:p.from,to:p.to,nome:SET.nome,dest:SET.dest,summary:$('#oSum').checked,mpp:+$('#oMpp').value||2,noteMode:$('#oNote').value,...(()=>{const nm=$('#oNote').value,dm=diaryDays(eps,p,nm);return{nums:noteNums(eps,dm),app:appendix(eps,dm,nm,nm==='none'?[]:perIn(p))}})(),stats:stats(p),sumd:sumData(p),...(()=>{const dm=dayMap(EPS);const ts=TER.filter(t=>t.dal<=p.to&&terEnd(t)>=p.from).sort((a,b)=>a.dal<b.dal?-1:1);const td=new Set();for(let k=p.from;k<=p.to;k=addDays(k,1))if(terOn(k).length)td.add(k);return{ters:ts.map(t=>({nome:t.nome,tipo:t.tipo,meta:terMeta(t),rows:cmpRows(terCompare(t,dm))})),terDays:td}})(),dayMap:dayMap(eps),today:today()};
  let doc=buildPDF(J,opts);
  if(opts.nums&&opts.nums.size){for(let pass=0;pass<3;pass++){const pg=doc._pg;const same=opts.pages&&[...pg].every(([k,v])=>opts.pages.get(k)===v);if(same)break;opts.pages=new Map(pg);doc=buildPDF(J,opts)}}
  await save('Diario cefalea '+(SET.nome||'')+' '+p.from+' - '+p.to+'.pdf',doc.output('blob'),'application/pdf')}
 catch(err){toast('Non riesco a creare il PDF: '+(err&&err.message||'riprova'))}
 finally{b.disabled=false;b.textContent='Scarica PDF'}};
$('#csvBtn').onclick=()=>{const p=period();const eps=EPS.filter(e=>inP(e,p)).sort(byKey);
 const H=['Inizio','Sintomi che anticipano','Intensità','Sede','Tipo','Sintomi associati','Interferenza','Farmaci','Fine','Durata (min)','Nota sull’episodio','Diario del giorno'];
 const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
 const rows=eps.map(e=>{const r=rowText(e);return[e.start.replace('T',' ')+(e.fasciaInizio?' '+e.fasciaInizio:''),r.prodromi,r.intensita??'',r.sede,r.tipo,r.associati,r.interferenza,r.farmaci,(e.end||'').replace('T',' ')+(e.fasciaFine?(e.end?' ':e.start.slice(0,10)+' ')+e.fasciaFine:''),durMin(e)??'',r.note,(DAYS.get(e.start.slice(0,10))||{}).testo||''].map(q).join(';')});
 save('Diario cefalea '+p.from+' - '+p.to+'.csv','\ufeff'+[H.map(q).join(';'),...rows].join('\r\n'),'text/csv')};

/*PDF-START*/
function buildPDF(JsPDF,o){
 const doc=new JsPDF({orientation:'landscape',unit:'mm',format:'a4'});
 const W=297,M=10,TW=W-2*M,TOP=30,BODY_END=186;
 const RGB=i=>rgbOf(i);
 let terPage=false;
 const terBox=(x,y,w)=>{doc.setFont('helvetica','bold');doc.setFontSize(9);doc.setTextColor(20);doc.text('Terapie e integratori',x,y);y+=5;
  for(const t of o.ters){doc.setFillColor(20,140,120);doc.rect(x,y-2.6,3,1.2,'F');doc.setFont('helvetica','bold');doc.setFontSize(8.5);doc.text(t.nome+' ('+(t.tipo==='farmaco'?'farmaco':'integratore')+')',x+4.5,y-1.6);
   doc.setFont('helvetica','normal');doc.setFontSize(7.2);doc.setTextColor(60);const mt=doc.splitTextToSize(t.meta,w);doc.text(mt.slice(0,2),x,y+2.4);y+=2.4+mt.slice(0,2).length*3.2;
   const c0=w*.33,cw3=(w-c0)/3;doc.setFontSize(7);doc.setTextColor(110);['Prima','Durante','Dopo'].forEach((h,i)=>doc.text(h,x+c0+cw3*(i+1)-1,y+1,{align:'right'}));doc.setDrawColor(210);doc.line(x,y+2,x+w,y+2);y+=5;
   doc.setTextColor(30);for(const r of t.rows){doc.setFontSize(7);doc.text(doc.splitTextToSize(r[0],c0-1)[0],x,y);r.slice(1).forEach((v,i)=>{const vv=String(v);doc.setFont('helvetica',i===1?'bold':'normal');doc.text(vv,x+c0+cw3*(i+1)-1,y,{align:'right'})});doc.setFont('helvetica','normal');doc.setDrawColor(235);doc.line(x,y+1.4,x+w,y+1.4);y+=4.2}
   y+=4;doc.setTextColor(20)}
  doc.setFontSize(6.5);doc.setTextColor(110);doc.text(doc.splitTextToSize('Prima e dopo: stesso numero di giorni del periodo di assunzione (o quelli disponibili nel diario).',w),x,y-1);doc.setTextColor(20);doc.setDrawColor(90)};
 const head=()=>{doc.setFont('helvetica','bold');doc.setFontSize(15);doc.setTextColor(20);doc.text('Diario delle cefalee di '+(o.nome||'________________'),M,15);
  doc.setFont('helvetica','normal');doc.setFontSize(9);doc.setTextColor(70);
  doc.text('Periodo dal '+fD(o.from)+' al '+fD(o.to)+(o.dest?'   ·   Per: '+o.dest:''),M,21.5);doc.setTextColor(20)};
 const foot=()=>{doc.setFontSize(7.5);doc.setTextColor(60);
  doc.text('Intensità: scala NRS 0–10 (0 = nessun dolore, 10 = massimo dolore provato). Wong-Baker: 0 nessun male · 2 un po\' di male · 4 un po\' più di male · 6 ancora più male · 8 molto più male · 10 il peggior male.',M,193);
  doc.text('*Tipo: gravativo, pulsante.   °Sintomi associati: vertigine, vomito, fonofobia, fotofobia.   Resoconto compilato dalla famiglia il '+fD(o.today)+'.',M,197.5);doc.setTextColor(20)};
 const KEY_TOP=BODY_END-16;
 // Legenda dei calendari in fondo a ogni pagina di riepilogo: 6 fasce con faccina e dicitura del foglio della clinica.
 const keyFoot=()=>{let y=KEY_TOP;doc.setFontSize(7.5);doc.setTextColor(70);const kt='Ogni casella colorata è un giorno con mal di testa; il numero è l\'intensità massima del giorno (con più episodi vale il più forte). La capsula indica che ha assunto un farmaco; grigio = intensità non indicata.'+(o.terDays&&o.terDays.size?' Barra verde in fondo alla casella = giorni in terapia (vedi prima pagina).':'');if(doc.getTextWidth(kt)>TW)doc.setFontSize(7.5*TW/doc.getTextWidth(kt));doc.text(kt,M,y);
  const lw=30,fw=o.faces?6.4:0;BANDS.forEach((b,k)=>{const x=M+k*(lw+2);doc.setFillColor(b.c[0],b.c[1],b.c[2]);doc.roundedRect(x,y+2.5,lw,9,1.2,1.2,k===0?(doc.setDrawColor(201,204,216),doc.setLineWidth(.3),'FD'):'F');if(o.faces)doc.addImage(o.faces[k],'PNG',x+1.2,y+3.8,fw,fw);const tx=x+fw+(lw-fw)/2;doc.setFont('helvetica','bold');doc.setFontSize(7);doc.setTextColor(k>=4?255:30);doc.text(b.l,tx,y+6.3,{align:'center'});doc.setFont('helvetica','normal');doc.setFontSize(5.3);doc.text(b.t.replace('’',"'").toUpperCase(),tx,y+9.4,{align:'center'})});
  if(o.wb){doc.setFont('helvetica','normal');doc.setFontSize(6);doc.setTextColor(90);const rx=doc.internal.pageSize.getWidth()-M;doc.text('Facce: Wong-Baker FACES® Pain Rating Scale',rx,y+6,{align:'right'});doc.text('©1983 Wong-Baker FACES Foundation. Used with permission.',rx,y+9.4,{align:'right'})}
  doc.setTextColor(20);foot()};
 let first=true;
 if(o.summary){head();const s=o.stats;doc.setFont('helvetica','bold');doc.setFontSize(11);doc.text('Riepilogo del periodo',M,TOP);
  const k=[[String(s.n),'episodi'],[s.hd+' / '+s.nd,'giorni con mal di testa'],[of10(fmt1(s.avg)),'intensità media'],[of10(s.max),'intensità massima'],[String(s.withMed),'episodi con farmaco'],[s.dur==null?'–':fDur(s.dur),'durata media']];
  const kw=TW/k.length;k.forEach(([v,l],i)=>{const x=M+i*kw;doc.setFillColor(242,243,249);doc.roundedRect(x,TOP+3,kw-3,17,2,2,'F');doc.setFont('helvetica','bold');doc.setFontSize(14);doc.text(v,x+3,TOP+11.5);doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(80);doc.text(l,x+3,TOP+16.5);doc.setTextColor(20)});
  // prima pagina: solo il riepilogo (come la pagina Riepilogo dell'app); i calendari partono dalla pagina seguente
  {const D=o.sumd,bx0=M,by0=TOP+28,LW=TW*0.68,bw3=(LW-8)/3,bh=(BODY_END-by0-6)/2;
   D.blocks.forEach(([t,rows,isI],bi)=>{const bx=bx0+(bi%3)*(bw3+4),by=by0+Math.floor(bi/3)*(bh+6);doc.setDrawColor(225,227,236);doc.setLineWidth(.3);doc.roundedRect(bx,by,bw3,bh,2,2,'S');
    doc.setFont('helvetica','bold');doc.setFontSize(9);doc.setTextColor(20);doc.text(t,bx+3,by+6);doc.setFont('helvetica','normal');
    if(!rows.length){doc.setFontSize(8);doc.setTextColor(120);doc.text('Nessun dato',bx+3,by+12);doc.setTextColor(20);return}
    const rr=rows.slice(0,11),rh=Math.min(5.2,(bh-11)/rr.length),mx=Math.max(1,...rr.map(r=>r[1])),lw=isI?10:Math.min(34,bw3*.42),tx=bx+3+lw,tw=bw3-6-lw-8;
    rr.forEach((r,ri)=>{const yy=by+10+ri*rh;doc.setFontSize(7.5);doc.setTextColor(40);doc.text(doc.splitTextToSize(String(r[0]),lw-1)[0],bx+3,yy+rh*.68);
     doc.setFillColor(238,239,245);doc.roundedRect(tx,yy+rh*.18,tw,rh*.64,1,1,'F');
     if(r[1]){const c=isI?RGB(r[2]):(r[2]==='none'?[150,154,170]:[53,64,168]);doc.setFillColor(c[0],c[1],c[2]);doc.roundedRect(tx,yy+rh*.18,Math.max(1.2,tw*r[1]/mx),rh*.64,1,1,isI&&r[2]===0?(doc.setDrawColor(201,204,216),'FD'):'F')}
     doc.setTextColor(20);doc.text(String(r[1]),bx+bw3-3,yy+rh*.68,{align:'right'})})});
   const tx0=M+LW+6,tW=TW-LW-6,cwM=[tW*.34,tW*.13,tW*.13,tW*.14,tW*.12,tW*.14];let ty=by0;
   doc.setFont('helvetica','bold');doc.setFontSize(9);doc.text('Mese per mese',tx0,ty+6);ty+=10;
   const hdr=['Mese','Episodi','Giorni','Media','Max','Farmaco'];doc.setFontSize(7);doc.setTextColor(90);let xx=tx0;hdr.forEach((h,hi)=>{doc.text(h,hi?xx+cwM[hi]-1:xx,ty,{align:hi?'right':'left'});xx+=cwM[hi]});
   doc.setDrawColor(200);doc.line(tx0,ty+1.5,tx0+tW,ty+1.5);doc.setFont('helvetica','normal');doc.setTextColor(20);ty+=5.5;
   const rowsM=D.ms,rhM=Math.min(5.5,(BODY_END-ty-2)/Math.max(1,rowsM.length));
   rowsM.forEach(r=>{let x2=tx0;doc.setFontSize(7.5);r.forEach((v,vi)=>{doc.text(String(v),vi?x2+cwM[vi]-1:x2,ty,{align:vi?'right':'left'});x2+=cwM[vi]});doc.setDrawColor(235);doc.line(tx0,ty+1.6,tx0+tW,ty+1.6);ty+=rhM});
   doc.setDrawColor(90);doc.setLineWidth(.3);
   const TS=o.ters||[];if(TS.length){const need=10+TS.length*27;if(ty+6+need<=BODY_END)terBox(tx0,ty+6,tW);else terPage=true}}
  foot();doc.addPage();head();
  if(terPage){terBox(M,TOP+2,TW*.55);foot();doc.addPage();head()}
  const months=[];let d=pDate(o.from);d=new Date(d.getFullYear(),d.getMonth(),1);while(d<=pDate(o.to)){months.push(new Date(d));d=new Date(d.getFullYear(),d.getMonth()+1,1)}
  // mesi per pagina scelti nell'esportazione (1-6): colonne e righe, caselle dimensionate per riempire la pagina
  const n=Math.min(6,Math.max(1,o.mpp||2)),cols=n<=3?n:(n===4?2:3),rows=Math.ceil(n/cols),gX=12,gY=8,hH=8.5;
  const avail=KEY_TOP-TOP-14,chH=(avail-(rows-1)*gY-rows*hH)/(6*rows),cwW=(TW-(cols-1)*gX)/(7*cols);
  const cw=Math.min(cwW,chH*1.35),ch=Math.min(chH,cw*0.85),bw=7*cw,mH=hH+6*ch,kk=ch/15;
  const y0=TOP+4,rows1=rows;
  let page=0,slot=0,capN=cols*rows1;if(!capN){keyFoot();doc.addPage();head();page=1;capN=cols*rows}
  for(const md of months){if(slot>=capN){keyFoot();doc.addPage();head();page++;slot=0;capN=cols*rows}
   const col=slot%cols,rw=Math.floor(slot/cols),y=(page===0?y0:TOP+4)+rw*(mH+gY);slot++;
   const x=M+col*(bw+gX),yy=md.getFullYear(),mo=md.getMonth();doc.setFont('helvetica','bold');doc.setFontSize(kk<.8?10:12);doc.text(cap(MESI[mo])+' '+yy,x,y);
   doc.setFont('helvetica','normal');doc.setFontSize(kk<.8?7:8.5);['Lu','Ma','Me','Gi','Ve','Sa','Do'].forEach((w,i)=>doc.text(w,x+i*cw+cw/2,y+5.3,{align:'center'}));
   const st=(new Date(yy,mo,1).getDay()+6)%7,nd=new Date(yy,mo+1,0).getDate();
   for(let dd=1;dd<=nd;dd++){const pos=st+dd-1,cx=x+(pos%7)*cw,cy=y+hH-1+Math.floor(pos/7)*ch;const key=yy+'-'+pad(mo+1)+'-'+pad(dd);const ob=o.dayMap[key];const inside=key>=o.from&&key<=o.to;
    if(ob){const c=RGB(ob.max);doc.setFillColor(c[0],c[1],c[2])}else doc.setFillColor(inside?240:250,inside?241:250,inside?246:250);
    doc.roundedRect(cx+.4,cy+.4,cw-.8,ch-.8,1,1,ob&&ob.max===0?(doc.setDrawColor(201,204,216),doc.setLineWidth(.3),'FD'):'F');const dark=ob&&ob.max!=null&&ob.max>=7;doc.setTextColor(dark?255:(inside?40:170));
    doc.setFont('helvetica',ob?'bold':'normal');doc.setFontSize(Math.min(11,Math.max(5.5,8*kk)));doc.text(String(dd),cx+Math.max(1,1.6*kk),cy+Math.max(2.4,3.6*kk));doc.setFont('helvetica','normal');
    if(ob){const fs=ch*.41,fx=cx+cw/2-fs/2,fy=cy+ch*.273;if(ob.max!=null&&o.faces)doc.addImage(o.faces[bandOf(ob.max)],'PNG',fx,fy,fs,fs);doc.setFont('helvetica','bold');doc.setFontSize(Math.min(13,Math.max(6,9*kk)));doc.text(ob.max==null?'n.d.':ob.max+'/10',cx+cw/2,cy+ch-Math.max(1.1,1.5*kk),{align:'center'});doc.setFont('helvetica','normal')}
    if(o.terDays&&o.terDays.has(key)){doc.setFillColor(20,140,120);doc.roundedRect(cx+cw*.14,cy+ch-.4-.75*Math.max(.7,kk),cw*.72,.6*Math.max(.7,kk),.3,.3,'F')}
    if(ob&&ob.med){const ps=Math.max(2.3,3.4*kk);if(o.faces&&o.faces.pill)doc.addImage(ob.max!=null&&ob.max>=7?o.faces.pillW:o.faces.pill,'PNG',cx+cw-ps-1.2*kk,cy+.9*kk,ps,ps);else{doc.setFillColor(53,64,168);doc.circle(cx+cw-2.4*kk,cy+2.4*kk,1.1*kk,'F')}}doc.setTextColor(20)}
   }
    keyFoot();first=false}
 const NOTECOL=o.noteMode==='col',nums=o.nums||new Map();
 const cols=NOTECOL?[['Data e ora inizio cefalea',25],['Sintomi che anticipano la cefalea',27],['Intensità del dolore',20],['Sede del dolore',26],['Tipo di dolore*',19],['Sintomi associati°',27],['Interferenza con le attività',28],['Assunzione di farmaci (quali?)',41],['Data e ora fine dei sintomi',25],['Note',39]]
  :[['Data e ora inizio cefalea',28],['Sintomi che anticipano la cefalea',32],['Intensità del dolore',23],['Sede del dolore',30],['Tipo di dolore*',24],['Sintomi associati°',32],['Interferenza con le attività',32],['Assunzione di farmaci (quali?)',46],['Data e ora fine dei sintomi',30]];
 const HH=13,minH=(BODY_END-TOP-HH)/9,LH=3.3;
 const tableHead=()=>{let x=M;doc.setFont('helvetica','bold');doc.setFontSize(8);doc.setDrawColor(90);doc.setLineWidth(.3);
  for(const [l,w] of cols){doc.setFillColor(236,238,244);doc.rect(x,TOP,w,HH,'FD');const ls=doc.splitTextToSize(l,w-3);const y0=TOP+HH/2-(ls.length-1)*LH/2+1;ls.forEach((t,i)=>doc.text(t,x+w/2,y0+i*LH,{align:'center'}));x+=w}doc.setFont('helvetica','normal')};
 const prep=e=>{const r=rowText(e);const vals=[r.inizio+(nums.has(e)?'\nNota '+nums.get(e)+' · pag. '+(o.pages?(o.pages.get(nums.get(e))||''):'000'):''),r.prodromi,null,r.sede,r.tipo,r.associati,r.interferenza,r.farmaci,r.fine].concat(NOTECOL?[r.note]:[]);doc.setFontSize(8);
  const lines=vals.map((v,i)=>v==null?[]:doc.splitTextToSize(String(v),cols[i][1]-3));doc.setFontSize(6.3);const fdiff=e.faccia!=null&&e.faccia!==e.intensita;const wb=[...(fdiff?doc.splitTextToSize('faccia scelta: '+e.faccia+'/10',cols[2][1]-2):[])];doc.setFontSize(8);
  const h=Math.max(minH,...lines.map(l=>l.length*LH+4),12.5+wb.length*2.6);return{e,lines,wb,h}};
 const rows=o.eps.map(prep);const pages=[];let cur=[],used=0;
 for(const r of rows){if(cur.length&&(cur.length>=9||used+r.h>BODY_END-TOP-HH)){pages.push(cur);cur=[];used=0}cur.push(r);used+=r.h}
 if(cur.length||!pages.length)pages.push(cur);
 for(const pg of pages){if(!first)doc.addPage();first=false;head();tableHead();let y=TOP+HH;doc.setDrawColor(90);doc.setLineWidth(.3);
  const filled=pg.reduce((a,r)=>a+r.h,0);const blanks=Math.max(0,Math.floor((BODY_END-TOP-HH-filled)/minH+.001));
  const all=pg.concat([...Array(Math.min(blanks,9-pg.length))].map(()=>({blank:true,h:minH})));
  for(const r of all){let x=M;for(let i=0;i<cols.length;i++){const w=cols[i][1];doc.rect(x,y,w,r.h);
    if(!r.blank){if(i===2){const v=r.e.intensita;if(v!=null){const c=RGB(v);doc.setFillColor(c[0],c[1],c[2]);doc.roundedRect(x+w/2-7.5,y+2.2,15,7.6,3.8,3.8,v===0?(doc.setDrawColor(201,204,216),doc.setLineWidth(.3),'FD'):'F');doc.setFont('helvetica','bold');doc.setFontSize(9.5);doc.setTextColor(v>=7?255:20);doc.text(v+'/10',x+w/2,y+7.3,{align:'center'});doc.setDrawColor(90);doc.setLineWidth(.3);doc.setTextColor(20);doc.setFont('helvetica','normal');doc.setFontSize(6.3);r.wb.forEach((t,k)=>doc.text(t,x+w/2,y+13+k*2.6,{align:'center'}))}}
     else{doc.setFontSize(8);r.lines[i].forEach((t,k)=>doc.text(t,x+1.5,y+4.2+k*LH))}}
    x+=w}y+=r.h}
  foot()}
 const PG=new Map();doc._pg=PG;const app=o.app||[];if(app.length){doc.addPage();head();doc.setFont('helvetica','bold');doc.setFontSize(12);doc.text('Diario dei giorni e note',M,TOP);let y=TOP+8;
  for(const a of app){doc.setFont('helvetica','normal');doc.setFontSize(9.5);const t=doc.splitTextToSize(a.text,TW);const need=6+Math.min(t.length,3)*4.3;if(y+need>BODY_END){foot();doc.addPage();head();y=TOP}
   doc.setFont('helvetica','bold');doc.setFontSize(9.5);if(a.n)PG.set(a.n,doc.getNumberOfPages());doc.text(a.title,M,y);y+=4.8;doc.setFont('helvetica','normal');
   for(const line of t){if(y>BODY_END){foot();doc.addPage();head();y=TOP}doc.text(line,M,y);y+=4.3}y+=3.5}
  foot()}
 const n=doc.getNumberOfPages();for(let i=1;i<=n;i++){doc.setPage(i);doc.setFontSize(9);doc.setTextColor(40);doc.text('Pagina n° '+i+' di '+n,W-M,203,{align:'right'})}
 return doc}
/*PDF-END*/

/* ---------- impostazioni: database, dati, dispositivo ---------- */
const DONE_IMPORT='Importati';
function openSettings(){renderSettings();$('#ssheet').classList.add('on');$('#ssheet').scrollTop=0;document.body.style.overflow='hidden'}
function closeSettings(){$('#ssheet').classList.remove('on');document.body.style.overflow=''}
function dbFields(){const c=app.sync.cfg;return '<label class="f" for="cUrl">Indirizzo del progetto Supabase</label><input type="url" id="cUrl" value="'+esc(c.url||'')+'" placeholder="https://xxxx.supabase.co" autocomplete="off">'+
 '<label class="f" for="cKey" style="margin-top:8px">Chiave pubblica (anon o publishable)</label><input type="text" id="cKey" value="'+esc(c.key||'')+'" autocomplete="off" spellcheck="false">'+
 (c.fromLedger?'<p class="muted" style="margin:6px 0 0">Indirizzo e chiave sono quelli del Bilancio: va bene usare lo stesso progetto.</p>':'')+
 '<label class="f" for="cEm" style="margin-top:8px">Email dell’utente Supabase</label><input type="text" inputmode="email" id="cEm" value="'+esc((c.session&&c.session.email)||'')+'" autocomplete="username">'+
 '<label class="f" for="cPw" style="margin-top:8px">Password dell’utente Supabase</label><input type="password" id="cPw" autocomplete="current-password">'}
function renderSettings(){const c=app.sync.cfg,on=app.sync.loggedIn;
 $('#sBody').innerHTML=replaceBox()+migrBox()+'<fieldset><legend>Database e sincronizzazione</legend>'+
  (on?'<p style="margin:0 0 4px">Collegato come <b>'+esc(c.session.email||'')+'</b></p><p class="muted" id="sStat" style="margin:0 0 10px">'+esc(app.status.msg||'')+'</p><div class="row"><button class="btn pri" id="sNow" type="button">Sincronizza ora</button><button class="btn" id="sOut" type="button">Scollega</button></div>'
  :'<p class="muted" style="margin:0 0 8px">Senza database il diario resta solo su questo dispositivo. Con il database lo trovi su iPhone e Mac (e sul telefono di chi usa lo stesso utente).</p>'+dbFields()+'<p class="muted" id="sErr" style="color:var(--danger)" hidden></p><button class="btn pri" id="sIn" type="button" style="margin-top:10px;width:100%">Accedi e sincronizza</button>')+
  '</fieldset><fieldset><legend>Dati</legend>'+
  '<p class="muted" style="margin:0 0 8px">'+EPS.length+' episodi e '+PER.length+' note di periodo su questo dispositivo.</p>'+
  '<div class="row"><label class="btn" for="fImp" style="display:inline-flex;align-items:center">Importa dati (JSON)</label><input type="file" id="fImp" accept=".json,application/json" hidden>'+
  '<button class="btn" id="sExp" type="button">Esporta dati leggibili</button></div>'+
  '<p class="muted" style="margin:10px 0 0">I dati leggibili e il CSV non sono cifrati: conservali con cura.</p>'+
  '</fieldset><fieldset><legend>Backup</legend>'+
  '<p class="muted" style="margin:0 0 8px">'+(bkLast()?'Ultimo backup '+agoTxt(bkLast()):'Nessun backup ancora')+'. Il backup è cifrato con la password dell’archivio e si chiama sempre «'+BK_FILE+'»: su iPhone scegli «Salva su File», sempre nella stessa cartella di iCloud Drive, e sostituisce il precedente.</p>'+
  '<label class="f" for="sBkFreq">Promemoria backup</label><select id="sBkFreq">'+BK_FREQ.map(([k,l])=>'<option value="'+k+'"'+(BK.freq===k?' selected':'')+'>'+l+'</option>').join('')+'</select>'+
  '<p class="muted" style="margin:6px 0 8px">Quando è il momento, all’apertura dell’app compare l’avviso «Esegui backup ora».</p>'+
  '<div class="row"><button class="btn pri" id="sBak" type="button">Salva backup cifrato</button><label class="btn" for="fBak" style="display:inline-flex;align-items:center">Ripristina backup</label><input type="file" id="fBak" accept=".json,application/json" hidden></div>'+
  '</fieldset><fieldset><legend>Scala del dolore</legend>'+(SCALE?'<img class="scthumb" src="'+esc(SCALE.src)+'" alt="Scala del dolore caricata"><p class="muted" style="margin:6px 0 8px">'+esc(SCALE.nome||'')+' · mostrata nella scheda dell’episodio, sopra i numeri.</p>':'<p class="muted" style="margin:0 0 8px">Carica l’immagine della scala che usi con la neurologa (per esempio quella scaricata dal sito Wong-Baker FACES per uso personale). Viene mostrata così com’è, resta cifrata sui tuoi dispositivi e nel tuo database e non viene pubblicata.</p>')+
  '<div class="row"><label class="btn" for="fScale" style="display:inline-flex;align-items:center">'+(SCALE?'Sostituisci immagine':'Carica la scala del dolore')+'</label><input type="file" id="fScale" accept="image/png,image/jpeg,image/webp" hidden>'+(SCALE?'<button class="btn del" id="sScaleDel" type="button">Rimuovi</button>':'')+'</div>'+
  '</fieldset><fieldset><legend>Password dell’archivio</legend><p class="muted" style="margin:0 0 8px">Cifra tutto il diario: qui, sugli altri dispositivi e nel database. Se la cambi, gli altri dispositivi te la chiederanno alla prossima apertura.</p>'+
  '<button class="btn" id="pwOpen" type="button">Cambia password</button><div id="pwBox" hidden style="margin-top:10px">'+
  '<label class="f" for="pwOld">Password attuale</label><input type="password" id="pwOld" autocomplete="current-password">'+
  '<label class="f" for="pwNew">Nuova password (almeno 8 caratteri)</label><input type="password" id="pwNew" autocomplete="new-password">'+
  '<label class="f" for="pwNew2">Ripeti la nuova password</label><input type="password" id="pwNew2" autocomplete="new-password">'+
  '<p class="muted" style="margin:8px 0 0">Prima del cambio conviene salvare un backup (sezione Backup). I backup salvati finora restano apribili, anche dopo il cambio, con la password attuale. Se dimentichi la nuova password il diario non si può recuperare.</p>'+
  '<p class="err" id="pwErr" hidden></p><div class="row" style="margin-top:10px"><button class="btn" id="pwCancel" type="button">Annulla</button><button class="btn pri" id="pwGo" type="button">Cambia password</button></div></div>'+
  '</fieldset><fieldset><legend>Questo dispositivo</legend><p class="muted" style="margin:0 0 8px">L’app chiede la password dell’archivio a ogni apertura e si blocca da sola dopo 15 minuti in background.</p><div class="row"><button class="btn" id="sLock" type="button">Blocca ora</button><button class="btn del" id="sWipe" type="button">Cancella i dati da questo dispositivo</button></div>'+
  '<p class="muted" style="margin:8px 0 0">«Cancella» toglie il diario solo da qui: resta nel database e sugli altri dispositivi.</p></fieldset>'+'<p class="muted" style="margin:18px 0 0;text-align:center">Diario delle cefalee · versione '+APP_VERSION+'<br><button class="more" id="sUpd" type="button" style="padding:6px 0 0">Cerca aggiornamenti</button></p>'}
$('#gear').onclick=openSettings;$('#sClose').onclick=closeSettings;
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#ssheet').classList.contains('on'))closeSettings()});
$('#ssheet').addEventListener('click',async e=>{const t=e.target.closest('button');if(!t)return;
 if(t.id==='sIn'){const err=$('#sErr');err.hidden=true;t.disabled=true;t.textContent='Collego…';
  try{app.sync.setServer($('#cUrl').value,$('#cKey').value);await app.sync.signIn($('#cEm').value.trim(),$('#cPw').value);await runSync(true);renderSettings();toast('Database collegato')}
  catch(ex){err.hidden=false;err.textContent=ex.message;t.disabled=false;t.textContent='Accedi e sincronizza'}}
 if(t.id==='sNow'){await runSync(true);renderSettings()}
 if(t.id==='sRepNo'){PENDING=null;renderSettings()}
 if(t.id==='sMigBak'){const b=await app.store.exportBackup();await save('Diario cefalea - backup cifrato '+today()+'.json',JSON.stringify(b),'application/json')}
 if(t.id==='sMigOk'){t.disabled=true;t.textContent='Converto…';try{const n=await runMigr();toast('Fatto: '+n+' giorni con il loro diario')}catch(ex){toast(ex.message)}renderSettings()}
 if(t.id==='sRepOk'){t.disabled=true;t.textContent='Sostituisco…';try{await runReplace()}catch(ex){toast(ex.message)}renderSettings()}
 if(t.id==='sUpd'){t.disabled=true;t.textContent='Controllo…';await checkUpdate();t.disabled=false;t.textContent='Cerca aggiornamenti'}
 if(t.id==='sScaleDel'){await app.store.remove('img:scale');SCALE=null;showScale();scheduleSync(500);renderSettings();toast('Immagine rimossa')}
 if(t.id==='sOut'){app.sync.signOut();app.status={state:'off',msg:''};renderStatus();renderSettings()}
 if(t.id==='sExp'){const data={app:'diario-cefalea',tipo:'dati-leggibili',esportato:new Date().toISOString(),impostazioni:{nome:SET.nome,dest:SET.dest},episodi:EPS.slice().sort(byKey),periodi:PER.slice().sort((a,b)=>a.from.localeCompare(b.from)),giorni:[...DAYS.values()].sort((a,b)=>a.data.localeCompare(b.data)).map(o=>({data:o.data,testo:o.testo}))};
  await save('Diario cefalea - dati leggibili '+today()+'.json',JSON.stringify(data,null,1),'application/json')}
 if(t.id==='sBak'){await exportBackup()}
 if(t.id==='sLock'){lockApp()}if(t.id==='pwOpen'){$('#pwBox').hidden=false;t.hidden=true;$('#pwOld').focus()}if(t.id==='pwCancel'){$('#pwBox').hidden=true;$('#pwOpen').hidden=false;['pwOld','pwNew','pwNew2'].forEach(i=>$('#'+i).value='');$('#pwErr').hidden=true}if(t.id==='pwGo'){await changePw()}
 if(t.id==='sWipe'){if(t.dataset.arm!=='1'){t.dataset.arm='1';t.textContent='Tocca ancora: cancello da questo dispositivo';setTimeout(()=>{t.dataset.arm='';t.textContent='Cancella i dati da questo dispositivo'},5000);return}
  app.sync.signOut();await app.store.wipe();location.reload()}});
$('#ssheet').addEventListener('change',async e=>{if(e.target.id==='sBkFreq'){BK.freq=e.target.value;localStorage.removeItem(LS_SNZ);await putBk();showBkRem();toast('Promemoria aggiornato');return}
 const f=e.target.files&&e.target.files[0];if(!f)return;
 if(e.target.id==='fScale'){try{await loadScale(f)}catch(ex){toast(ex.message)}e.target.value='';renderSettings();return}
 try{const data=JSON.parse(await f.text());
  if(e.target.id==='fImp')await importReadable(data);
  if(e.target.id==='fBak'){let n;try{n=await app.store.importBackup(data,null)}catch(ex){if(ex.code!=='oldpw')throw ex;const pw=prompt('Questo backup è stato salvato con una password precedente dell’archivio. Inseriscila per ripristinarlo:');if(!pw)return;n=await app.store.importBackup(data,pw)}await loadAll();scheduleSync(300);toast(n+' elementi ripristinati')}}
 catch(ex){toast(ex.message||'File non leggibile')}
 e.target.value='';renderSettings()});
// Dati leggibili: il file esportato da questa app o quello preparato dal diario in PDF.
let PENDING=null;
// Un file con «sostituisci: import-pdf» rimpiazza gli episodi importati dal PDF; quelli inseriti a mano restano.
function replaceBox(){if(!PENDING)return '';const old=EPS.filter(e=>e.fonte==='import-pdf').length;
 return '<div class="banner" style="margin:0 0 12px"><b>Sostituire i dati importati dal PDF?</b><br>Tolgo i '+old+' episodi importati in precedenza e li sostituisco con i '+PENDING.episodi.length+' del nuovo file (e le sue '+PENDING.periodi.length+' note di periodo). Gli episodi che hai registrato tu nell’app non vengono toccati; le modifiche fatte a mano su quelli importati andrebbero perse.<div class="row" style="margin-top:10px"><button class="btn pri" id="sRepOk" type="button">Sostituisci</button><button class="btn" id="sRepNo" type="button">Annulla</button></div></div>'}
// Passaggio al diario del giorno: sposta i racconti importati dagli episodi al diario della loro giornata.
// Nessun testo viene riscritto: viene solo spostato. Intensità, orari e altri campi non vengono toccati.
const REFNOTE=/^(\d+° episodio del giorno: il racconto completo è nella nota del 1° episodio|Vedi nota del \d\d\.\d\d: il diario descrive insieme)/;
// Il racconto importato sta sul primo episodio importato del giorno; gli altri episodi importati hanno un rimando
// automatico (riconosciuto dal testo, anche se l'episodio è stato modificato). Note scritte a mano negli altri episodi restano lì.
function migrPlan(){const first=new Map();for(const e of EPS.filter(e=>e.fonte==='import-pdf').sort(byKey)){const d=e.start.slice(0,10);if(!first.has(d))first.set(d,e.id)}
 const move=[],clear=[];for(const e of EPS){const t=(e.note||'').trim();if(!t)continue;if(REFNOTE.test(t))clear.push(e);else if(e.fonte==='import-pdf'&&first.get(e.start.slice(0,10))===e.id)move.push(e)}
 return{move,clear,pers:PER.filter(p=>p.from===p.to)}}
function migrCands(){const m=migrPlan();return{a:m.move.length,b:m.clear.length,c:m.pers.length,tot:m.move.length+m.clear.length+m.pers.length}}
function migrBox(){if(MIGR)return '';const m=migrCands();if(!m.tot)return '';
 return '<div class="banner" style="margin:0 0 12px"><b>Passa al diario del giorno</b><br>'+
  (m.a?'• i racconti di '+m.a+' episodi importati diventano il diario del loro giorno;<br>':'')+(m.b?'• tolgo '+m.b+' rimandi automatici «vedi la nota del 1° episodio»; le note che hai scritto tu sugli episodi restano dove sono;<br>':'')+(m.c?'• '+m.c+' note di periodo di un solo giorno diventano diari del giorno.<br>':'')+
  'Il testo non viene modificato, viene solo spostato. Intensità, orari e tutto quello che hai aggiunto restano come sono. Gli episodi inseriti da te nell’app non vengono toccati.'+
  '<div class="row" style="margin-top:10px"><button class="btn" id="sMigBak" type="button">1 · Salva un backup cifrato</button><button class="btn pri" id="sMigOk" type="button">2 · Converti</button></div></div>'}
async function runMigr(){if(app.sync.loggedIn)await runSync(true);
 const byDay=new Map(),add=(d,t)=>{if(!t||!t.trim())return;if(!byDay.has(d))byDay.set(d,[]);byDay.get(d).push(t)};
 const putE=async e=>{const {id,...x}=e;await app.store.put('ep:'+id,x)};
 const plan=migrPlan(),strip=e=>{const x={...e};delete x.rifNota;return x};
 for(const e of plan.move.sort(byKey)){add(e.start.slice(0,10),e.note);await putE({...strip(e),note:''})}
 for(const e of plan.clear){await putE({...strip(e),note:''})}
 for(const e of EPS.filter(e=>e.rifNota&&!plan.clear.includes(e)&&!plan.move.includes(e)))await putE(strip(e));
 for(const p of plan.pers){add(p.from,p.testo);await app.store.remove('per:'+p.id)}
 for(const [d,ts] of byDay){const old=DAYS.get(d);await app.store.put('day:'+d,{testo:[old&&old.testo,...ts].filter(Boolean).join('\n\n'),updated:new Date().toISOString()})}
 await app.store.put('cfg:migr',{diario:true});await loadAll();scheduleSync(300);return byDay.size}
async function runReplace(){const data=PENDING;PENDING=null;const keep=new Set(data.episodi.map(e=>e.id));let n=0;
 for(const e of EPS.filter(e=>e.fonte==='import-pdf'&&!keep.has(e.id))){await app.store.remove('ep:'+e.id);n++}
 await importReadable({...data,sostituisci:undefined},true);toast('Sostituiti: '+n+' episodi tolti, '+data.episodi.length+' importati')}
async function importReadable(data,confirmed){if(data&&data.sostituisci==='import-pdf'&&!confirmed){if(!Array.isArray(data.episodi))throw new Error('Il file non contiene episodi del diario');PENDING=data;return}const eps=Array.isArray(data.episodi)?data.episodi:null,pers=Array.isArray(data.periodi)?data.periodi:[];
 if(!eps)throw new Error('Il file non contiene episodi del diario');
 let n=0;const tot=eps.length+pers.length;
 for(const e of eps){if(!validEp(e))continue;const {id,...x}=e;await app.store.put('ep:'+(id||uid()),x);n++;if(n%10===0)toast('Importo '+n+' di '+tot+'…')}
 for(const p of pers){if(!validPer(p))continue;const {id,...x}=p;await app.store.put('per:'+(id||uid()),x);n++}
 for(const g of (Array.isArray(data.giorni)?data.giorni:[])){if(!g||!/^\d{4}-\d\d-\d\d$/.test(g.data)||typeof g.testo!=='string')continue;await app.store.put('day:'+g.data,{testo:g.testo,updated:new Date().toISOString()});n++}
 const imp=data.impostazioni||{};if(imp.nome||imp.dest){await app.store.put('cfg:main',{nome:imp.nome||SET.nome,dest:imp.dest||SET.dest})}
 await loadAll();scheduleSync(300);toast(DONE_IMPORT+' '+n+' elementi')}

// Il file viene salvato byte per byte: nessun ritaglio, ridimensionamento o colore.
async function loadScale(f){if(!/^image\/(png|jpeg|webp)$/.test(f.type))throw new Error('Scegli un’immagine PNG, JPEG o WebP');if(f.size>3*1024*1024)throw new Error('Immagine troppo grande (massimo 3 MB)');
 const src=await new Promise((ok,ko)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>ko(new Error('Immagine non leggibile'));r.readAsDataURL(f)});
 SCALE={src,nome:f.name,caricata:new Date().toISOString()};await app.store.put('img:scale',SCALE);showScale();scheduleSync(500);toast('Scala del dolore caricata')}

// Controlla la versione pubblicata; se è diversa svuota la copia offline e ricarica (i dati non vengono toccati).
async function checkUpdate(){let latest=null;
 try{const r=await fetch('version.json?t='+Date.now(),{cache:'no-store'});if(r.ok)latest=(await r.json()).version}catch(e){}
 if(latest&&latest===APP_VERSION){toast('Hai già l’ultima versione ('+APP_VERSION+')');return}
 toast(latest?'Scarico la versione '+latest+'…':'Ricarico l’app…');
 try{const reg=navigator.serviceWorker&&(await navigator.serviceWorker.getRegistration());if(reg)await reg.update();if(window.caches)for(const k of await caches.keys())await caches.delete(k)}catch(e){}
 setTimeout(()=>location.reload(),600)}

/* ---------- sincronizzazione ---------- */
let syncTimer=null,syncing=false,syncAgain=false;
function scheduleSync(delay=1500){clearTimeout(syncTimer);syncTimer=setTimeout(()=>runSync(),delay)}
async function runSync(force){if(!app.store||!app.store.key||!app.sync.loggedIn){renderStatus();return}
 if(syncing){syncAgain=true;return}syncing=true;
 try{app.status={state:'busy',msg:'Sincronizzo…'};renderStatus();const r=await app.sync.run(app.store);
  if(r.pulled)await loadAll();app.status={state:'ok',msg:'Sincronizzato alle '+nowT()}}
 catch(e){if(e.code==='rekeyed'){const k=app.store.key;app.status={state:'err',msg:e.message};syncing=false;renderRekey(e.rmeta,k);return}app.status={state:'err',msg:e.message};if(force)toast(e.message)}
 finally{syncing=false;renderStatus();const st=$('#sStat');if(st)st.textContent=app.status.msg;if(syncAgain){syncAgain=false;scheduleSync(500)}}}
function renderStatus(){const d=$('#syncdot');if(!d)return;const s=app.sync.loggedIn?app.status.state:'off';d.className='syncdot '+s;
 d.title=app.sync.loggedIn?(app.status.msg||'Database collegato'):'Solo su questo dispositivo';d.setAttribute('aria-label',d.title)}

/* ---------- avvio: creazione, collegamento e sblocco ---------- */
function gate(html){const g=$('#gate');g.innerHTML='<div class="gin">'+html+'</div>';g.hidden=false;$('#appRoot').hidden=true}
function renderWelcome(){gate('<h1>Diario delle cefalee</h1><p class="muted">Gli episodi sono cifrati su questo dispositivo con una password che scegli tu, e sincronizzati sul tuo database Supabase.</p>'+
 '<button class="btn pri big" id="gNew">Inizia su questo dispositivo</button><button class="btn big" id="gJoin" style="margin-top:10px">Ho già il diario su un altro dispositivo</button>');
 $('#gNew').onclick=renderCreate;$('#gJoin').onclick=renderJoin}
function renderCreate(){gate('<h1>Crea l’archivio</h1><p class="muted">La password cifra il diario. Ti verrà chiesta solo la prima volta su ogni dispositivo: salvala nel Portachiavi iCloud o nel tuo gestore password, perché <b>senza password i dati non si recuperano</b>.</p>'+
 '<form id="gf" novalidate><label class="f" for="p1">Password dell’archivio</label><input type="password" id="p1" autocomplete="new-password">'+
 '<label class="f" for="p2" style="margin-top:8px">Ripeti la password</label><input type="password" id="p2" autocomplete="new-password">'+
 '<p class="err" id="gErr" hidden></p><div class="row" style="margin-top:14px"><button type="button" class="btn" id="gBack">Indietro</button><button class="btn pri" style="flex:1">Crea</button></div></form>');
 $('#gBack').onclick=renderWelcome;
 $('#gf').onsubmit=async e=>{e.preventDefault();const a=$('#p1').value,b=$('#p2').value,er=$('#gErr');
  if(a.length<8){er.hidden=false;er.textContent='Almeno 8 caratteri.';return}if(a!==b){er.hidden=false;er.textContent='Le due password non coincidono.';return}
  await app.store.createVault(a);await enter();toast('Archivio creato. Ora collega il database e importa i dati dalle Impostazioni (ingranaggio).')}}
function renderJoin(){gate('<h1>Collega questo dispositivo</h1><p class="muted">Inserisci i dati del database e la password dell’archivio scelta sul primo dispositivo.</p><form id="gf" novalidate>'+dbFields()+
 '<label class="f" for="vp" style="margin-top:8px">Password dell’archivio</label><input type="password" id="vp" autocomplete="current-password">'+
 '<p class="err" id="gErr" hidden></p><div class="row" style="margin-top:14px"><button type="button" class="btn" id="gBack">Indietro</button><button class="btn pri" style="flex:1" id="gGo">Collega</button></div></form>');
 $('#gBack').onclick=renderWelcome;
 $('#gf').onsubmit=async e=>{e.preventDefault();const er=$('#gErr'),b=$('#gGo');er.hidden=true;b.disabled=true;b.textContent='Collego…';
  try{app.sync.setServer($('#cUrl').value,$('#cKey').value);await app.sync.signIn($('#cEm').value.trim(),$('#cPw').value);
   const rm=await app.sync.remoteMeta();if(!rm)throw new Error('Nel database non c’è ancora un diario: crealo prima sul primo dispositivo e collegalo al database.');
   await app.store.adoptMeta(rm,$('#vp').value);await app.sync.run(app.store);await enter();toast('Dispositivo collegato')}
  catch(ex){er.hidden=false;er.textContent=ex.message;b.disabled=false;b.textContent='Collega'}}}
// ---- Cambio password ----
async function changePw(){const a=$('#pwOld').value,b=$('#pwNew').value,c=$('#pwNew2').value,er=$('#pwErr'),btn=$('#pwGo');const fail=m=>{er.hidden=false;er.textContent=m};er.hidden=true;
 if(!a)return fail('Inserisci la password attuale.');if(b.length<8)return fail('La nuova password deve avere almeno 8 caratteri.');if(b!==c)return fail('Le due nuove password non coincidono.');if(a===b)return fail('La nuova password è uguale a quella attuale.');
 if(!confirm('Cambiare la password dell’archivio? Su ogni altro dispositivo ti verrà chiesta la nuova password.'))return;
 clearTimeout(syncTimer);while(syncing)await new Promise(r=>setTimeout(r,200));syncing=true;btn.disabled=true;btn.textContent='Cambio in corso…';
 try{const online=app.sync.loggedIn;
  if(online){try{await app.sync.run(app.store)}catch(ex){throw new Error('Prima del cambio devo allineare il database, ma non ci riesco: '+ex.message+' Riprova quando sei connesso.')}}
  const p=await app.store.prepareRekey(a,b);
  if(online){try{await app.sync.pushRekey(p.records,p.meta)}catch(ex){throw new Error('Cambio non riuscito, la password resta quella di prima. '+ex.message)}}
  await app.store.commitRekey(p,!online);
  localStorage.removeItem(LS_BK);BK.last=0;await putBk();
  syncing=false;await loadAll();renderSettings();showBkRem();toast('Password cambiata');
  alert('Password cambiata.'+(online?' Sugli altri dispositivi ti verrà chiesta la nuova password alla prossima apertura.':'')+' Salva subito un nuovo backup: quelli fatti finora si aprono con la password di prima.')}
 catch(ex){fail(ex.message&&ex.message.startsWith('Password errata')?'La password attuale non è corretta.':ex.message)}
 finally{syncing=false;const b2=$('#pwGo');if(b2){b2.disabled=false;b2.textContent='Cambia password'}scheduleSync(800)}}
// La password è stata cambiata su un altro dispositivo: chiede la nuova e aggiorna la copia locale.
function renderRekey(rmeta,oldKey){$('#appRoot').hidden=true;
 gate('<h1>Nuova password dell’archivio</h1><p class="muted">La password dell’archivio è stata cambiata su un altro dispositivo. Inserisci la nuova password per aggiornare anche questo.</p><form id="gf" novalidate><label class="f" for="np">Nuova password</label><input type="password" id="np" autocomplete="current-password">'+
 (oldKey?'':'<label class="f" for="op">Password di prima</label><input type="password" id="op" autocomplete="off"><p class="muted" style="margin:6px 0 0">Serve per conservare le modifiche fatte qui e non ancora sincronizzate. Se non la ricordi lascia vuoto: il diario verrà riscaricato dal database.</p>')+
 '<p class="err" id="gErr" hidden></p><button class="btn pri big" style="margin-top:14px">Aggiorna</button></form>');
 $('#gf').onsubmit=async e=>{e.preventDefault();const er=$('#gErr');er.hidden=true;
  try{let k=oldKey;if(!k){const op=$('#op').value;if(op){try{k=await app.store.keyFor(await app.store.getMeta(),op)}catch{throw new Error('La password di prima non è corretta.')}}
     else{const n=(await app.store.counts()).dirty;if(n&&!confirm(n+' modifiche fatte su questo dispositivo non sono ancora sincronizzate e andranno perse. Continuare?'))return}}
   try{await app.store.adoptRekey(rmeta,$('#np').value,k)}catch{throw new Error('La nuova password non è corretta.')}
   app.sync.resetCursor();await enter();toast('Archivio aggiornato con la nuova password')}
  catch(ex){er.hidden=false;er.textContent=ex.message}}}
function renderLock(){gate('<h1>Diario delle cefalee</h1><form id="gf" novalidate><label class="f" for="lp">Password dell’archivio</label><input type="password" id="lp" autocomplete="current-password">'+
 '<p class="err" id="gErr" hidden></p><button class="btn pri big" style="margin-top:14px">Apri</button></form>');
 $('#gf').onsubmit=async e=>{e.preventDefault();const pw=$('#lp').value;try{await app.store.unlock(pw);await enter()}catch(ex){
  try{if(app.sync.loggedIn){const lm=await app.store.getMeta(),rm=await app.sync.remoteMeta();if(rm&&lm&&rm.salt!==lm.salt&&(rm.prev||[]).includes(lm.salt)){await app.store.keyFor(rm,pw);renderRekey(rm,null);$('#np').value=pw;return}}}catch(x){}
  $('#gErr').hidden=false;$('#gErr').textContent=ex.message}}}
async function enter(){$('#gate').hidden=true;$('#gate').innerHTML='';$('#appRoot').hidden=false;await loadAll();renderStatus();showBkRem();scheduleSync(300)}
// iPhone (app sulla schermata Home): dopo che la tastiera si chiude, iOS a volte lascia la «finestra» più corta
// e le barre fisse in basso restano a metà schermo. Le riallineo al bordo reale dello schermo.
function fixBottomBars(){const vv=window.visualViewport;if(!vv)return;const d=Math.round(vv.height+vv.offsetTop-window.innerHeight);
 document.documentElement.style.setProperty('--vvfix',(Math.abs(d)>1?d:0)+'px')}
if(window.visualViewport){visualViewport.addEventListener('resize',fixBottomBars);visualViewport.addEventListener('scroll',fixBottomBars)}
window.addEventListener('resize',fixBottomBars);
document.addEventListener('focusout',()=>setTimeout(()=>{window.scrollTo(window.scrollX,window.scrollY);fixBottomBars()},120));
// ---- Backup con promemoria (come in The Ledger) ----
const BK_FREQ=[['day','Ogni giorno',1],['week','Ogni settimana',7],['2weeks','Ogni due settimane',14],['month','Ogni mese',30],['never','Mai',0]];
const BK_FILE='diario-cefalee-backup.json',LS_BK='dc.lastBackup',LS_SNZ='dc.backupSnooze';let BK={freq:'week',last:0};
function bkLast(){return Math.max(+localStorage.getItem(LS_BK)||0,+BK.last||0)}
function agoTxt(t){const d=Math.floor((Date.now()-t)/864e5);return d<=0?'oggi':d===1?'ieri':d+' giorni fa'}
function backupDue(){const f=BK_FREQ.find(x=>x[0]===BK.freq)||BK_FREQ[1];if(!f[2]||!EPS.length)return false;if(Date.now()<(+localStorage.getItem(LS_SNZ)||0))return false;
 const last=bkLast();if(!last)return true;const due=new Date(last);due.setHours(0,0,0,0);due.setDate(due.getDate()+f[2]);return Date.now()>=due.getTime()}
function showBkRem(){const el=$('#bkrem');if(!el)return;if(!app.store||!app.store.key||!backupDue()){el.hidden=true;el.innerHTML='';return}const last=bkLast();
 el.innerHTML='<div class="in"><div><b>È ora di fare il backup</b><br><span>'+(last?'Ultimo backup '+agoTxt(last):'Non hai ancora fatto un backup')+'.</span></div><div class="row"><button class="btn" type="button" id="bkLater">Più tardi</button><button class="btn pri" type="button" id="bkNow">Esegui backup ora</button></div></div>';el.hidden=false}
async function putBk(){try{await app.store.put('cfg:backup',{bkFreq:BK.freq,bkLast:BK.last});scheduleSync(1500)}catch(e){}}
async function exportBackup(){const data=await app.store.exportBackup();const blob=new Blob([JSON.stringify(data)],{type:'application/json'});const file=new File([blob],BK_FILE,{type:'application/json'});
 try{if(navigator.canShare&&navigator.canShare({files:[file]})&&matchMedia('(pointer: coarse)').matches)await navigator.share({files:[file],title:'Backup del Diario delle cefalee'});
  else{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=BK_FILE;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500)}}
 catch(e){if(e&&e.name==='AbortError')return;toast('Backup non riuscito');return}
 const now=Date.now();localStorage.setItem(LS_BK,String(now));localStorage.removeItem(LS_SNZ);BK.last=now;await putBk();showBkRem();toast('Backup pronto');if($('#ssheet').classList.contains('on'))renderSettings()}
document.addEventListener('click',e=>{if(e.target.id==='bkNow')exportBackup();if(e.target.id==='bkLater'){const t=new Date();t.setHours(24,0,0,0);localStorage.setItem(LS_SNZ,String(t.getTime()));showBkRem()}});
// ---- Blocco: password a ogni apertura e dopo 15 minuti in background ----
let hiddenAt=0;
function lockApp(){try{app.store.lock()}catch(e){}location.reload()}
async function boot(){legend();renderAll();fixBottomBars();
 app.store=await new Store().open();
 const meta=await app.store.getMeta();
 try{await app.store.setKV('key',null)}catch(e){}
 if(!meta)renderWelcome();else renderLock();
 $('#lockBtn').onclick=lockApp;
 document.addEventListener('visibilitychange',()=>{if(document.hidden){hiddenAt=Date.now();return}if(!app.store.key)return;if(hiddenAt&&Date.now()-hiddenAt>15*60000){lockApp();return}scheduleSync(200)});
 setInterval(()=>{if(app.store.key&&!document.hidden)scheduleSync(0)},5*60000);
 if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{})}
boot().catch(e=>{gate('<h1>Qualcosa non va</h1><p>'+esc(e.message)+'</p>')});

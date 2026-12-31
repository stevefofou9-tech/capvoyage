// CapVoyage « Cap » : icônes, formats, dates, cadran et composants. Script classique, sans dépendance.
const CAP=(()=>{
const P={
 food:'<path d="M6 3v7a2 2 0 0 0 4 0V3M8 3v18M17 21V3c-2.500 1-3.500 4-3.500 7.500H17"/>',
 train:'<rect x="5" y="3.500" width="14" height="14" rx="3"/><path d="M5 11h14M8.500 14.500h.01M15.500 14.500h.01M8 17.500 6 21M16 17.500l2 3.500"/>',
 home:'<path d="M3.500 11 12 4l8.500 7M6 9.500V20h12V9.500M10 20v-6h4v6"/>',
 ticket:'<path d="M3 7h18v3.500a1.500 1.500 0 0 0 0 3V17H3v-3.500a1.500 1.500 0 0 0 0-3zM14 7v10"/>',
 bag:'<path d="M5 8h14l1 13H4zM8.500 11V7a3.500 3.500 0 0 1 7 0v4"/>',
 heart:'<path d="M12 20.500C5 16 3 12.500 3 9.300A4.700 4.700 0 0 1 12 7.500a4.700 4.700 0 0 1 9 1.800c0 3.200-2 6.700-9 11.200z"/>',
 wifi:'<path d="M2.500 9a14 14 0 0 1 19 0M5.500 12.500a9.500 9.500 0 0 1 13 0M8.700 16a5 5 0 0 1 6.600 0M12 19.500h.01"/>',
 more:'<path d="M5.500 12h.01M12 12h.01M18.500 12h.01" stroke-width="3.200"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',left:'<path d="m15 5-7 7 7 7"/>',right:'<path d="m9 5 7 7-7 7"/>',x:'<path d="M6 6l12 12M18 6 6 18"/>',check:'<path d="m5 12.500 4.500 4.500L19 7.500"/>',
 newtrip:'<path d="M12.500 20H6a2.500 2.500 0 0 1-2.500-2.500v-8A2.500 2.500 0 0 1 6 7h12a2.500 2.500 0 0 1 2.500 2.500V12M8.500 7V5a1.500 1.500 0 0 1 1.500-1.500h4A1.500 1.500 0 0 1 15.500 5v2M18.500 15.500v6M15.500 18.500h6"/>',
 list:'<path d="M10 6h10M10 12h10M10 18h10"/><path d="m3.500 6 1.300 1.300L7 5M3.500 12l1.300 1.300L7 11M3.500 18l1.300 1.300L7 17"/>',
 cal:'<rect x="3" y="4.500" width="18" height="16.500" rx="3"/><path d="M3 9.500h18M8 2.500v4M16 2.500v4"/>',
 wallet:'<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10.500h18M16.500 14.800h.01"/>',
 back:'<path d="M9 5h11v14H9l-6-7zM12 9.500l5 5M17 9.500l-5 5"/>',trash:'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
 bulb:'<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900c.6.500 1 1.200 1 2.100h5c0-.9.400-1.600 1-2.100A6 6 0 0 0 12 3z"/>',
 pin:'<path d="M12 21c4.500-4.300 7-7.800 7-11a7 7 0 0 0-14 0c0 3.200 2.500 6.700 7 11z"/><circle cx="12" cy="10" r="2.500"/>',search:'<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>',
 user:'<circle cx="12" cy="8" r="4"/><path d="M4.500 20c.7-4 3.700-6 7.500-6s6.800 2 7.500 6"/>',duo:'<circle cx="8" cy="8.500" r="3.300"/><circle cx="16.500" cy="8.500" r="3.300"/><path d="M2 19.500c.4-3.500 2.700-5.500 6-5.500 2 0 3.500.7 4.500 2M12.500 19.500c.4-3.500 1.700-5.500 4-5.500 3 0 5 2 5.500 5.500"/>',
 crew:'<circle cx="12" cy="7.500" r="3.200"/><circle cx="4.800" cy="10" r="2.300"/><circle cx="19.200" cy="10" r="2.300"/><path d="M6.500 20c.4-4 2.500-6 5.500-6s5.100 2 5.500 6M1.500 18c.2-2.300 1.300-3.700 3.300-3.700M22.500 18c-.2-2.300-1.300-3.700-3.300-3.700"/>',
 family:'<circle cx="7.500" cy="7" r="3"/><circle cx="17" cy="9" r="2.600"/><circle cx="12.500" cy="14.500" r="2"/><path d="M2.500 20c.3-5 2-7.500 5-7.500 1 0 1.800.2 2.500.7M21.500 20c-.2-3.800-1.700-6-4.500-6-.7 0-1.300.1-1.800.4M9 21c.2-2.300 1.300-3.500 3.500-3.500S15.800 18.700 16 21"/>',
 city:'<path d="M4 21V8l6-3v16M10 21V10h10v11M13.500 14h.01M16.500 14h.01M13.500 17.500h.01M16.500 17.500h.01M7 11h.01M7 15h.01M2 21h20"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2.500V5M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300l1.800 1.800M16.900 16.900l1.800 1.800M5.300 18.700l1.800-1.800M16.900 7.100l1.800-1.800"/>',
 hill:'<path d="M2.500 19 9 7l4 7 2.500-4 6 9z"/>',route:'<circle cx="6" cy="18.500" r="2.500"/><circle cx="18" cy="5.500" r="2.500"/><path d="M8.500 18.500H16a3.500 3.500 0 0 0 0-7H8a3 3 0 0 1 0-6h7.500"/>',
 cloud:'<path d="M7 18.500a4.500 4.500 0 0 1-.500-9 6 6 0 0 1 11.500 1.500 3.800 3.800 0 0 1-.500 7.500z"/><path d="m9.500 13.500 2 2 3.500-4"/>',off:'<path d="M7 18.500a4.500 4.500 0 0 1-.500-9M10 6.300A6 6 0 0 1 18 11a3.800 3.800 0 0 1 1.500 6.500M3.500 3.500l17 17"/>',clash:'<path d="M12 3.500 22 20.500H2zM12 10v4.500M12 17.500h.01"/>'};
const ic=n=>`<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
const MARK='<circle cx="14" cy="14" r="12.500" fill="none" stroke="currentColor" stroke-width="2.600"/><path d="M19.800 8.200 16 16l-7.800 3.800L12 12z" fill="currentColor"/>';
const logo=`<svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">${MARK}</svg>`;
const CAT={food:'Manger',train:'Transport',home:'Logement',ticket:'Sorties',bag:'Achats',heart:'Santé',wifi:'Internet',more:'Autre'};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Montants
const RATE=655.957,NB='\u00a0';
const nf=(n,d=0)=>new Intl.NumberFormat('fr-FR',{minimumFractionDigits:d,maximumFractionDigits:d}).format(n);
const split=(whole,cents,unit)=>`<span class="mn">${whole}<i>${cents?','+cents:''}${NB}${unit}</i></span>`;
const eur=(n,full)=>{n=Math.abs(n);const c=full||(n<1000&&Math.round(n*100)%100),s=nf(n,c?2:0).split(',');return split(s[0],s[1],'€')};
const euT=n=>nf(n,n<1000&&Math.round(n*100)%100?2:0)+NB+'€',fcfa=n=>nf(n)+NB+'FCFA';
const inE=e=>e.cur==='XAF'?e.a/RATE:e.a,sum=l=>l.reduce((s,e)=>s+inE(e),0);
const by=l=>Object.entries(l.reduce((o,e)=>(o[e.c]=(o[e.c]||0)+inE(e),o),{})).sort((a,b)=>b[1]-a[1]);
// Dates (ISO locale, midi pour éviter les changements d'heure)
const D=s=>new Date(s+'T12:00'),iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const add=(s,n)=>{const d=D(s);d.setDate(d.getDate()+n);return iso(d)},gap=(a,b)=>Math.round((D(b)-D(a))/864e5);
const F=(s,o)=>new Intl.DateTimeFormat('fr-FR',o).format(D(s)).replace(/\b1 (?=[a-zéû])/,'1er ');
const now=/^\d{4}-\d\d-\d\d$/.test(new URLSearchParams(location.search).get('d')||'')?new URLSearchParams(location.search).get('d'):iso(new Date());
const yr=s=>s.slice(0,4)===now.slice(0,4)?{}:{year:'numeric'};
const day=(s,long)=>{const g=gap(s,now);return g===0?"Aujourd'hui":g===1?'Hier':g===-1?'Demain':F(s,long?{weekday:'long',day:'numeric',month:'long',...yr(s)}:{...(Math.abs(g)<300?{weekday:'short'}:{}),day:'numeric',month:'short',...yr(s)}).replace(/^./,c=>c.toUpperCase())};
const span=(a,b)=>`${F(a,a.slice(0,7)===b.slice(0,7)?{day:'numeric'}:{day:'numeric',month:'short'}).replace(/^1$/,'1er')} au ${F(b,{day:'numeric',month:a.slice(0,7)===b.slice(0,7)?'long':'short',...yr(b)})}`;
// Cap réel depuis le point de départ, sinon cadran sans aiguille
const FROM=[48.86,2.35],r=d=>d*Math.PI/180;
const bearing=([a,o])=>{const y=Math.sin(r(o-FROM[1]))*Math.cos(r(a)),x=Math.cos(r(FROM[0]))*Math.sin(r(a))-Math.sin(r(FROM[0]))*Math.cos(r(a))*Math.cos(r(o-FROM[1]));return (Math.atan2(y,x)*180/Math.PI+360)%360};
const ticks=Array.from({length:72},(_,i)=>{const a=i*5,m=a%90===0?26:a%30===0?18:10;return `<path d="M200 14v${m}" transform="rotate(${a} 200 200)" stroke-width="${a%30?1.5:3}" opacity="${a%30?.55:.95}"/>`}).join('');
const dial=ll=>`<svg class="dial" viewBox="0 0 400 400" fill="none" stroke="currentColor" aria-hidden="true">${ticks}${ll?`<g class="n" style="transform:rotate(${bearing(ll)}deg)" stroke="none" fill="currentColor"><path d="M200 58 224 200h-48z"/><path d="M200 342 224 200h-48z" opacity=".28"/></g>`:'<circle cx="200" cy="200" r="16" fill="currentColor" stroke="none"/>'}</svg>`;
const mini=ll=>`<svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="15" fill="none" stroke="currentColor" opacity=".5" stroke-width="1.500"/>${ll?`<g transform="rotate(${bearing(ll)} 17 17)" fill="currentColor"><path d="M17 4 21 17h-8z"/><path d="M17 30 21 17h-8z" opacity=".35"/></g>`:'<circle cx="17" cy="17" r="3" fill="currentColor"/>'}</svg>`;
const hash=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>9};
// Composants
const disc=c=>`<span class="disc ${c}">${ic(c)}</span>`;
const pad=()=>`<div class="pad">${['1','2','3','4','5','6','7','8','9',',','0','<'].map(k=>`<button data-a="key" data-v="${k}" aria-label="${k==='<'?'Effacer':k===','?'Virgule':k}">${k==='<'?ic('back'):k}</button>`).join('')}</div>`;
const cats=(on,a='save')=>`<div class="cats">${Object.keys(CAT).map(c=>`<button data-a="${a}" data-v="${c}" ${on===undefined?'':`aria-pressed="${on===c}"`}>${disc(c)}${CAT[c]}</button>`).join('')}</div>`;
const stack=(l,max)=>`<div class="stack" aria-hidden="true">${l.map(([c,v])=>`<i class="${c}" style="${max?`width:${v/max*100}%`:`flex:${v}`}"></i>`).join('')}</div>`;
const expRow=(e,sub)=>`<button class="row ${e.wait?'wait':''}" data-a="edit" data-v="${e.id}">${disc(e.c)}<span class="g"><b>${esc(e.n||CAT[e.c])}</b>${sub||e.wait||e.n?`<small>${[e.n?CAT[e.c]:'',sub,e.wait?'à envoyer':''].filter(Boolean).join(', ')}</small>`:''}</span><span class="v">${e.cur==='XAF'?fcfa(e.a)+`<small>${euT(inE(e))}</small>`:euT(e.a)}</span></button>`;
// Calendrier : sel [début, fin], in [début, fin] teinte le séjour, min/max bornent
const cal=({m,sel=[],tint=[],min,max,a='day'})=>{const d=D(m),y=d.getFullYear(),mo=d.getMonth(),off=(new Date(y,mo,1).getDay()+6)%7,len=new Date(y,mo+1,0).getDate(),[s,e]=sel,[ts,te]=tint;let h='<i></i>'.repeat(off);
 for(let k=1;k<=len;k++){const x=iso(new Date(y,mo,k,12)),on=x===s||x===e,mid=(s&&e&&x>s&&x<e)||(ts&&x>=ts&&x<=te);h+=`<button data-a="${a}" data-v="${x}" class="${on?'on':mid?'in':''} ${x===now?'now':''}" ${on?'aria-pressed="true"':''} ${(min&&x<min)||(max&&x>max)?'disabled':''} aria-label="${F(x,{weekday:'long',day:'numeric',month:'long'})}">${k}</button>`}
 const first=iso(new Date(y,mo,1,12)),last=iso(new Date(y,mo+1,0,12));
 return `<div class="cal-h"><button class="ib" data-a="mon" data-v="-1" aria-label="Mois précédent" ${min&&first<=min?'disabled style="visibility:hidden"':''}>${ic('left')}</button><b aria-live="polite">${F(m,{month:'long',year:'numeric'})}</b><button class="ib" data-a="mon" data-v="1" aria-label="Mois suivant" ${max&&last>=max?'disabled style="visibility:hidden"':''}>${ic('right')}</button></div><div class="cal">${['L','M','M','J','V','S','D'].map(x=>`<span aria-hidden="true">${x}</span>`).join('')}${h}</div>`};
// Un montant ne déborde jamais : il se réduit
const fit=root=>root.querySelectorAll('.amount').forEach(a=>{a.style.fontSize='';const w=a.clientWidth,s=a.firstElementChild;if(s&&s.offsetWidth>w)a.style.fontSize=parseFloat(getComputedStyle(a).fontSize)*w/s.offsetWidth*.985+'px'});
const calm=matchMedia('(prefers-reduced-motion:reduce)');
return {P,ic,logo,MARK,CAT,esc,RATE,NB,nf,split,eur,euT,fcfa,inE,sum,by,D,iso,add,gap,F,now,day,span,bearing,dial,mini,hash,disc,pad,cats,stack,expRow,cal,fit,calm}})();

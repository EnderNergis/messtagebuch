'use strict';
{
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const p2=n=>String(n).padStart(2,'0'),ymd=d=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate()),hm=d=>p2(d.getHours())+':'+p2(d.getMinutes());
const D=s=>new Date(s+'T12:00'),kurz=s=>s.slice(8)+'.'+s.slice(5,7)+'.',mitJahr=s=>kurz(s)+s.slice(0,4),lang=s=>D(s).toLocaleDateString('de-DE',{weekday:'long',day:'numeric',month:'long'});
/* Mehrzeilige Felder wachsen mit, gespeichert wird eine Zeile */
const eine=t=>String(t).replace(/\s+/g,' ').trim(),wachse=()=>document.querySelectorAll('textarea').forEach(t=>{if(!t.offsetParent)return;t.style.height='auto';t.style.height=t.scrollHeight+2+'px'});
addEventListener('input',wachse);addEventListener('resize',wachse);addEventListener('toggle',wachse,true);
const komma=n=>String(n).replace('.',','),dez=s=>{const t=String(s).trim().replace(',','.');return t===''?null:/^\d+(\.\d+)?$/.test(t)?+t:NaN};

/* Übliche Uhrzeiten für Messen und Tabletten, änderbar unter „Mehr“ */
const UM={m:'11:00',a:'23:00'},umOk=u=>Object.fromEntries(Object.entries(UM).map(([k,v])=>[k,/^([01]\d|2[0-3]):[0-5]\d$/.test(u?.[k])?u[k]:v]));let um=UM;const uhrT=t=>t.replace(/^0/,'').replace(':00','')+' Uhr';
/* ---------- Speicher: nur auf diesem Gerät (IndexedDB) ---------- */
let idb=null;const kanal='BroadcastChannel' in self?new BroadcastChannel('messtagebuch'):null;
const oeffne=()=>new Promise((ok,nein)=>{const r=indexedDB.open('messtagebuch',1);r.onupgradeneeded=()=>r.result.createObjectStore('docs');r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();ok(r.result)};r.onerror=()=>nein(r.error)});
const schreibe=ops=>new Promise((ok,nein)=>{const t=idb.transaction('docs','readwrite'),s=t.objectStore('docs');for(const[o,k,v]of ops)o==='set'?s.put(v,k):o==='leer'?s.clear():s.delete(k);t.oncomplete=()=>ok();t.onerror=t.onabort=()=>nein(t.error)}).then(async()=>{kanal?.postMessage(1);await laden()});
/* Änderung an den Daten: Zeitpunkt merken und danach in den Ordner sichern */
const speichere=ops=>schreibe([...ops,['set','einstellungen/app',{...app,geaendert:Date.now()}]]).then(()=>{status('');ordnerSichern()});
const alleDocs=()=>new Promise((ok,nein)=>{const m={},r=idb.transaction('docs').objectStore('docs').openCursor();r.onsuccess=()=>{const c=r.result;if(!c)return ok(m);m[c.key]=c.value;c.continue()};r.onerror=()=>nein(r.error)});
const FEHLER='Speichern hat nicht geklappt. Ist der Speicher des Geräts voll oder ein privates Fenster offen?';

let roh={},E=[],T={},plan=[],ziele={},person={},app={},planEd=[],planNeu=false,zielNeu=false,nameNeu=false,editId=null,tab='ein',tag=ymd(new Date()),wieviel=30;
async function laden(){const d=await alleDocs();roh=d;E=[];T={};for(const[k,v]of Object.entries(d)){if(k.startsWith('messungen/'))E.push({...v,id:k.slice(10)});else if(k.startsWith('tabletten/'))T[k.slice(10)]=v}
 E.sort((a,b)=>sortZ(a).localeCompare(sortZ(b)));plan=d['einstellungen/plan']?.mittel||[];um=umOk(d['einstellungen/plan']?.um);$('tzm').innerHTML='Morgens<small>'+uhrT(um.m)+'</small>';$('tza').innerHTML='Abends<small>'+uhrT(um.a)+'</small>';ziele=d['einstellungen/ziele']||{};person=d['einstellungen/person']||{};app=d['einstellungen/app']||{};
 if(!planNeu){planEd=plan.map(x=>({...x}));$('umm').value=um.m;$('uma').value=um.a;zeigPlanEd()}if(!zielNeu)zeigZiele();if(!nameNeu)$('name').value=person.name||'';alles()}
kanal&&(kanal.onmessage=()=>laden());

/* ---------- Einheit, Tageszeit, Zielbereich ---------- */
const MMOL=18.016,mm=()=>ziele.einheit==='mmol',fz=v=>v==null?'–':mm()?(v/MMOL).toFixed(1).replace('.',','):String(Math.round(v)),einh=()=>mm()?'mmol/l':'mg/dl';
const nachUhr=t=>t<='12:00'?'morgens':t>='17:00'?'abends':'tagsüber',zone=e=>e.tz||nachUhr(e.zeit),uz=e=>e.zeit||'ohne Uhrzeit',sortZ=e=>e.datum+(e.zeit||(e.tz==='abends'?'20:00':'09:00'));
const vorEssen=e=>['nüchtern','vor dem Essen'].includes(e.kontext);
const FARBE={gruen:'im Zielbereich',gelb:'über dem Zielbereich',blau:'unter dem Zielbereich',rot:'ab deiner roten Grenze',grau:'kein Zielwert eingetragen'};
const stufe=e=>{const z=ziele;if(e.sys==null)return'';if((z.sysRot!=null&&e.sys>=z.sysRot)||(z.diaRot!=null&&e.dia>=z.diaRot))return'rot';if(z.sysVon!=null&&e.sys<z.sysVon)return'blau';if((z.sysBis!=null&&e.sys>z.sysBis)||(z.diaBis!=null&&e.dia>z.diaBis))return'gelb';return z.sysBis!=null&&z.diaBis!=null?'gruen':'grau'};
const stufeZ=e=>{const z=ziele,v=e.zucker;if(v==null)return'';const r=x=>mm()?Math.round(x/MMOL*10):Math.round(x),bis=vorEssen(e)?z.zBis:z.zNach;if(z.zRot!=null&&r(v)>=r(z.zRot))return'rot';if(z.zVon!=null&&r(v)<r(z.zVon))return'blau';return bis==null?'grau':r(v)>r(bis)?'gelb':'gruen'};
const hatZiel=()=>[...ZF,...ZZ].some(i=>ziele[i]!=null),hatRot=()=>['sysRot','diaRot','zRot'].some(i=>ziele[i]!=null);
const punkt=f=>f?`<span class="p" role="img" aria-label="${FARBE[f]}" style="background:var(--${f})"></span>`:'';

/* ---------- Formular ---------- */
const symVon=()=>symOk(E.find(x=>x.id===editId)?.symptome);
const F=['bp','zucker','kontext','notiz','datum','zeit'];
/* Werte ab 100 beginnen mit 1 oder 2, alle anderen sind zweistellig */
const teile=z=>{const t=[];for(let i=0;i<3&&z;i++){const n=/^[12]/.test(z)?3:2;t.push(z.slice(0,n));z=z.slice(n)}return t},voll=t=>t.length===(/^[12]/.test(t)?3:2);
const bpT=()=>teile($('bp').value.replace(/\D/g,''));
const bpInfo=()=>{const[a,b,c]=bpT();$('bpinfo').textContent=a?`Oben ${a}, unten ${b||'–'}, Puls ${c||'–'}`:'Nur Ziffern tippen, die Schrägstriche kommen von selbst.'};
$('bp').oninput=ev=>{const f=$('bp'),weg=(ev.inputType||'').startsWith('delete'),vor=f.value.slice(0,f.selectionStart).replace(/\D/g,'').length,ende=f.selectionStart===f.value.length,t=bpT();
 let v=t.join('/');if(!weg&&t.length&&t.length<3&&voll(t.at(-1)))v+='/';f.value=v;let c=v.length;if(!ende){c=0;for(let n=0;c<v.length&&n<vor;c++)if(v[c]!=='/')n++}f.setSelectionRange(c,c);bpInfo()};
let kFest=false,tz='',tzFest=false;
const kAuto=()=>{const u=$('zeit').value||hm(new Date());if(!tzFest){const n=nachUhr(u);tz=n==='tagsüber'?'':n}
 $('tzm').setAttribute('aria-pressed',tz==='morgens');$('tza').setAttribute('aria-pressed',tz==='abends');$('tzinfo').textContent=tz?'':'Zwischen 12 und 17 Uhr: bitte wählen, sonst steht die Messung unter „tagsüber“.';
 if(!kFest)$('kontext').value=(tz?tz==='morgens':u<='12:00')?'nüchtern':'vor dem Essen'};
$('tzm').onclick=$('tza').onclick=ev=>{tz=ev.currentTarget.dataset.z;tzFest=true;kAuto()};$('kontext').onchange=()=>kFest=true;$('zucker').addEventListener('input',kAuto);$('zeit').addEventListener('input',()=>{tzFest=false;kAuto()});
const leer=()=>{F.forEach(i=>$(i).value='');kFest=tzFest=false;kAuto();$('ruhe').checked=false;editId=null;$('detail').open=false;$('formtitel').textContent='Neue Messung';$('abbrechen').hidden=true;$('fehler').textContent='';bpInfo()};
const ber=(v,a,b,n)=>{if(v==null)return null;if(!Number.isInteger(v)||v<a||v>b)throw n+': bitte eine Zahl von '+a+' bis '+b+' eingeben.';return v};
function zuckerEin(id,n){const v=dez($(id).value);if(v==null)return null;const[a,b]=mm()?[1,50]:[20,900];if(!(v>=a&&v<=b))throw n+': bitte einen Wert von '+a+' bis '+b+' '+einh()+' eingeben. Die Einheit lässt sich unter „Mehr“ ändern.';return mm()?v*MMOL:Math.round(v)}
$('f').onsubmit=async ev=>{ev.preventDefault();$('fehler').textContent=$('hinweis').textContent='';let e={};
 try{const[a,b,c]=bpT();e.sys=ber(a?+a:null,50,299,'Oberer Wert');e.dia=ber(b?+b:null,30,199,'Unterer Wert');e.puls=ber(c?+c:null,25,250,'Puls');e.zucker=zuckerEin('zucker','Blutzucker');e.notiz=eine($('notiz').value);
  if((e.sys==null)!==(e.dia==null))throw'Bitte beide Blutdruckwerte eintragen.';if(e.sys!=null&&e.sys<=e.dia)throw'Der obere Wert muss größer sein als der untere.';if(e.sys==null&&e.zucker==null&&!e.notiz&&!symVon().length)throw'Bitte mindestens einen Wert eintragen.';
  const n=new Date(),jetzt=hm(n),heute=ymd(n),aendern=!$('abbrechen').hidden;kAuto();e.datum=$('datum').value||heute;e.zeit=$('zeit').value;
  if(e.datum>heute||(e.datum===heute&&e.zeit>jetzt))throw'Der Zeitpunkt liegt in der Zukunft.';
  if(e.zeit&&tz&&nachUhr(e.zeit)!=='tagsüber'&&nachUhr(e.zeit)!==tz)throw'Die Uhrzeit '+e.zeit+' passt nicht zu „'+tz+'“. Bitte eins von beiden ändern.';
  if(!e.zeit&&!aendern&&e.datum===heute&&(!tz||nachUhr(jetzt)===tz))e.zeit=jetzt;if(!e.zeit&&!tz)throw'Bitte Morgens oder Abends wählen.';
  if(!e.zeit&&e.datum===heute&&tz==='abends'&&jetzt<'17:00')throw'Heute Abend liegt noch in der Zukunft. Für einen früheren Tag bitte das Datum angeben.';
  e.tz=tz;e.kontext=e.zucker==null?'':$('kontext').value;e.ruhe=$('ruhe').checked;const sy=symVon();if(sy.length)e.symptome=sy;
 }catch(x){if(typeof x!=='string')console.error(x);$('fehler').textContent=typeof x==='string'?x:'Bitte Eingaben prüfen.';return}
 const id=editId||'m'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);$('speichern').disabled=true;
 try{await speichere([['set','messungen/'+id,e]]);leer();$('hinweis').textContent='Gespeichert: '+[wert(e),e.zucker!=null?fz(e.zucker)+' '+einh():''].filter(Boolean).join(', ')+' ('+zone(e)+', '+kurz(e.datum)+')';navigator.storage?.persist?.().then(dauer).catch(()=>{})}catch(x){console.error(x);$('fehler').textContent=FEHLER}
 $('speichern').disabled=false};
$('abbrechen').onclick=leer;
function bearbeite(id){const e=E.find(x=>x.id===id);if(!e)return;leer();editId=id;$('bp').value=e.sys!=null?[e.sys,e.dia,e.puls].filter(q=>q!=null).join('/'):'';$('zucker').value=e.zucker!=null?fz(e.zucker):'';$('notiz').value=e.notiz||'';$('datum').value=e.datum;$('zeit').value=e.zeit;kFest=!!e.kontext;if(kFest)$('kontext').value=e.kontext;tz=zone(e)==='tagsüber'?'':zone(e);tzFest=true;kAuto();$('ruhe').checked=!!e.ruhe;bpInfo();$('detail').open=true;$('formtitel').textContent='Messung ändern';$('abbrechen').hidden=false;$('hinweis').textContent='';zeig('ein');scrollTo(0,0)}

/* ---------- Tabletten ---------- */
const ZEIT=[['m','Morgens'],['mi','Mittags'],['a','Abends'],['n','Zur Nacht']];
const reihe=()=>plan.flatMap(m=>ZEIT.filter(([k])=>m[k]>0).map(([k])=>({k:k+'|'+m.name,t:k,n:m[k],name:m.name})));
function zeigTab(){const h=ymd(new Date());$('tagname').textContent=tag===h?'Heute':lang(tag);$('tv').disabled=tag>=h;const g=T[tag]?.genommen||[],r=reihe();
 $('tabs').innerHTML=!r.length?'<p>Noch kein Plan. Unter „Mehr“ kannst du deine Mittel eintragen.</p>':ZEIT.filter(([t])=>r.some(x=>x.t===t)).map(([t,n])=>`<div><h3>${n}${um[t]?', '+uhrT(um[t]):''}</h3>${r.filter(x=>x.t===t).map(x=>`<label class="chk"><input type="checkbox" data-k="${esc(x.k)}" ${g.includes(x.k)?'checked':''}><span><strong>${esc(komma(x.n))} ×</strong> ${esc(x.name)}</span></label>`).join('')}</div>`).join('')}
let kette=Promise.resolve();
$('tabs').onchange=ev=>{const k=ev.target.dataset.k;if(!k)return;const t=tag,an=ev.target.checked;kette=kette.then(()=>{const g=new Set(T[t]?.genommen||[]);an?g.add(k):g.delete(k);return speichere([g.size?['set','tabletten/'+t,{genommen:[...g],geplant:reihe().length}]:['weg','tabletten/'+t]])}).catch(e=>{console.error(e);zeigTab();status(FEHLER)})};
const schieb=n=>{const d=D(tag);d.setDate(d.getDate()+n);tag=ymd(d);zeigTab()};$('tz').onclick=()=>schieb(-1);$('tv').onclick=()=>schieb(1);
function zeigPlanEd(){$('planedit').innerHTML=planEd.map((m,i)=>`<div class="plan"><label>Mittel und Stärke<textarea id="pn${i}" data-i="${i}" data-f="name" rows="1" maxlength="80">${esc(m.name)}</textarea></label><div>${[['m','Früh'],['mi','Mittag'],['a','Abend'],['n','Nacht']].map(([k,n])=>`<label>${n}<input id="p${k}${i}" data-i="${i}" data-f="${k}" inputmode="decimal" value="${esc(komma(m[k]||0))}"></label>`).join('')}<button data-x="${i}" aria-label="${esc(m.name||'Zeile')} entfernen">×</button></div></div>`).join('')}
$('planedit').oninput=ev=>{const d=ev.target.dataset;planEd[d.i][d.f]=ev.target.value;planNeu=true};
$('planedit').onclick=ev=>{const x=ev.target.dataset.x;if(x==null)return;planEd.splice(x,1);planNeu=true;zeigPlanEd();wachse()};
$('planplus').onclick=()=>{planEd.push({name:'',m:0,mi:0,a:0,n:0});planNeu=true;zeigPlanEd();wachse();$('pn'+(planEd.length-1)).focus()};
$('umm').oninput=$('uma').oninput=()=>planNeu=true;
$('plansave').onclick=async()=>{const n=[],zu={m:$('umm').value,a:$('uma').value};if(!zu.m||!zu.a||zu.m>=zu.a){$('planmsg').textContent='Bitte beide Uhrzeiten eingeben, morgens vor abends.';return}for(const m of planEd){const x={name:eine(m.name)};if(!x.name)continue;for(const[k,t]of ZEIT){const v=dez(m[k]??0)??0;if(!(v>=0&&v<=20)){$('planmsg').textContent=x.name+', '+t+': bitte eine Anzahl von 0 bis 20 eingeben.';return}x[k]=v}if(n.some(y=>y.name===x.name)){$('planmsg').textContent=x.name+' steht doppelt im Plan.';return}n.push(x)}
 try{planNeu=false;await speichere([['set','einstellungen/plan',{mittel:n,um:zu}]]);$('planmsg').textContent='Plan gespeichert.'}catch(e){planNeu=true;console.error(e);$('planmsg').textContent=FEHLER}};

/* ---------- Zielwerte ---------- */
const ZF=['sysVon','sysBis','diaBis','sysRot','diaRot'],ZZ=['zVon','zBis','zNach','zRot'];
function zeigZiele(){$('einheit').value=mm()?'mmol':'mg';ZF.forEach(i=>$(i).value=ziele[i]??'');ZZ.forEach(i=>$(i).value=ziele[i]!=null?fz(ziele[i]):'')}
$('zf').oninput=()=>zielNeu=true;
/* Einheit wechselt sofort, eingetragene Ziele werden umgerechnet */
$('einheit').onchange=async()=>{const vor={...ziele};try{const z={...ziele,einheit:$('einheit').value};for(const i of ZZ){try{z[i]=zuckerEin(i,'')}catch{}}zielNeu=false;await schreibe([['set','einstellungen/ziele',z]]);$('zucker').value='';$('zmsg').textContent='Einheit: '+einh()}catch(e){ziele=vor;console.error(e);$('zmsg').textContent=FEHLER}};
$('zf').onsubmit=async ev=>{ev.preventDefault();const z={einheit:ziele.einheit||'mg'};try{const N={sysVon:'Oben von',sysBis:'Oben bis',diaBis:'Unten bis',zVon:'Vor Essen von',zBis:'Vor Essen bis',zNach:'Danach bis',sysRot:'Rot ab, oben',diaRot:'Rot ab, unten',zRot:'Rot ab, Zucker'};ZF.forEach(i=>z[i]=ber(dez($(i).value),30,299,N[i]));ZZ.forEach(i=>z[i]=zuckerEin(i,N[i]));
  if((z.sysBis==null)!==(z.diaBis==null))throw'Bitte „Oben bis“ und „Unten bis“ zusammen eintragen.';if(z.sysBis!=null&&z.sysBis<=z.diaBis)throw'„Oben bis“ muss größer sein als „Unten bis“.';if(z.sysVon!=null&&z.sysBis!=null&&z.sysVon>=z.sysBis)throw'„Oben von“ muss kleiner sein als „Oben bis“.';if(z.zVon!=null&&z.zBis!=null&&z.zVon>=z.zBis)throw'„Vor Essen von“ muss kleiner sein als „Vor Essen bis“.';for(const[r,...b]of[['sysRot','sysVon','sysBis'],['diaRot','diaBis'],['zRot','zVon','zBis','zNach']])if(z[r]!=null&&b.some(i=>z[i]!=null&&z[r]<=z[i]))throw'Die rote Grenze muss über deinem Zielbereich liegen.'
 }catch(x){if(typeof x!=='string')console.error(x);$('zmsg').textContent=typeof x==='string'?x:'Bitte Eingaben prüfen.';return}
 try{zielNeu=false;await speichere([['set','einstellungen/ziele',z]]);$('zmsg').textContent='Zielwerte gespeichert.'}catch(e){zielNeu=true;console.error(e);$('zmsg').textContent=FEHLER}};

/* ---------- Auswertung ---------- */
['tage','tage2'].forEach(i=>{$(i).innerHTML='<option value="7">7 Tage</option><option value="14">14 Tage</option><option value="30">30 Tage</option><option value="90">90 Tage</option><option value="99999">Alles</option>';$(i).onchange=()=>{$('tage').value=$('tage2').value=$(i).value;alles()}});
const abTag=()=>{const n=+$('tage').value;if(n>9999)return'0';const d=new Date();d.setDate(d.getDate()-n+1);return ymd(d)},im=()=>E.filter(e=>e.datum>=abTag());
const mw=(a,k)=>a.reduce((s,e)=>s+e[k],0)/a.length;
const wert=(e,l='–')=>e.sys!=null?e.sys+'/'+e.dia+(e.puls!=null?'/'+e.puls:''):'';
const stern=e=>e.sys==null||e.ruhe?'':'*';
function stat(){const a=im(),wo=(x,t)=>x.filter(e=>zone(e)===t),b=a.filter(e=>e.sys!=null&&zone(e)!=='tagsüber'),z=a.filter(e=>e.zucker!=null&&zone(e)!=='tagsüber'),mit=a.filter(e=>zone(e)==='tagsüber'&&(e.sys!=null||e.zucker!=null)).length;
 const bd=x=>{const q=x.filter(e=>e.puls!=null);return x.length?[mw(x,'sys'),mw(x,'dia'),...(q.length?[mw(q,'puls')]:[])].map(Math.round).join('/'):'–'},zu=x=>x.length?fz(mw(x,'zucker')):'–';
 let g=0,p=0,n=0;for(const[d,x]of Object.entries(T))if(d>=abTag()){n++;g+=x.genommen.length;p+=Math.max(x.geplant||0,x.genommen.length)}
 return{a,f:[['Blutdruck morgens',bd(wo(b,'morgens'))],['Blutdruck abends',bd(wo(b,'abends'))],['Zucker morgens',zu(wo(z,'morgens'))],['Zucker abends',zu(wo(z,'abends'))]],
 txt:`Morgens: bis einschließlich 12 Uhr, abends: ab 17 Uhr, oder wie beim Eintragen gewählt. Blutdruck: oberer Wert/unterer Wert/Puls. Mittelwerte aus ${b.length} Blutdruckmessungen (davon ${b.filter(e=>e.ruhe).length} sicher in Ruhe) und ${z.length} Zuckerwerten in ${einh()}.`+(mit?` Tagsüber gemessen und nicht gezählt: ${mit}.`:'')+(p?` Tabletten: ${g} von ${p} abgehakt an ${n} ${n===1?'Tag':'Tagen'} mit Einträgen.`:'')}}
const RANG=['grau','gruen','gelb','blau','rot'];
/* Verlaufskurve: gleichmäßiges Gitternetz, Zielbereich als Fläche, Antippen zeigt die Werte eines Tages */
const KURVE={};
function kurve(id,a,K,f,o){const svg=$(id),w=svg.clientWidth,h=300;if(!w)return;svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
 const L={morgens:{},abends:{}},mehr=(p,q)=>{const d=RANG.indexOf(f(p))-RANG.indexOf(f(q));return d>0||(d===0&&p[K]>q[K])};a.forEach(e=>{const l=L[zone(e)];if(l&&e[K]!=null&&(!l[e.datum]||mehr(e,l[e.datum])))l[e.datum]=e});
 const tg=[...new Set([...Object.keys(L.morgens),...Object.keys(L.abends)])].sort(),zeichen=(t,F)=>t==='morgens'?`<path d="M0-7.5 7.5 0 0 7.5-7.5 0Z" ${F}/>`:`<circle r="6.5" ${F}/>`,muster=(t,x)=>`<span><svg class="m" viewBox="-15 -9 30 18" aria-hidden="true">${x}</svg>${t}</span>`;
 const reihe=t=>`stroke="var(--${t==='abends'?'ink':'violett'})" stroke-width="2.5" fill="none" ${t==='morgens'?'stroke-dasharray="6 4"':''}`;
 if(!tg.length){delete KURVE[id];$(id+'i').textContent=$(id+'l').textContent='';svg.innerHTML=`<text x="${w/2}" y="140" text-anchor="middle">Noch keine Werte in diesem Zeitraum</text>`;return}
 const v=['morgens','abends'].flatMap(t=>Object.values(L[t]).map(e=>e[K])),mi=Math.min(o.min,...v),ma=Math.max(o.max,...v),st=[1,2,5,10].map(n=>n*o.schritt).find(n=>(ma-mi)/n<=8)||20*o.schritt,lo=Math.floor((mi-st*.15)/st)*st,hi=Math.ceil((ma+st*.3)/st)*st;
 $(id+'l').innerHTML=['morgens','abends'].map(t=>muster(t,`<path d="M-15 0H15" ${reihe(t)}/>`+zeichen(t,`fill="var(--zone)" stroke="var(--${t==='abends'?'ink':'violett'})" stroke-width="2"`))).join('')+(o.bis!=null?muster(o.zielT+' '+(o.von!=null?o.fmt(o.von)+'–':'bis ')+o.fmt(o.bis),'<rect x="-13" y="-7" width="26" height="14" rx="3" fill="var(--gruen)" fill-opacity=".28"/>'):'')+(o.nach!=null&&o.nach<hi?muster('sonst bis '+o.fmt(o.nach),'<path d="M-15 0H15" stroke="var(--gruen)" stroke-width="2"/>'):'')+(o.rot!=null&&o.rot<hi?muster('rot ab '+o.fmt(o.rot),'<path d="M-15 0H15" stroke="var(--rot)" stroke-width="2"/>'):'');
 const l=40,r=w-10,ob=22,un=h-30,t0=+D(tg[0]),t1=+D(tg.at(-1)),x=d=>t1===t0?(l+r)/2:l+16+(r-l-32)*(D(d)-t0)/(t1-t0),y=q=>ob+(un-ob)*(hi-q)/(hi-lo),n=Math.round((t1-t0)/864e5),px=n?(r-l-32)/n:99,gr=px>=16?1:px>=8?.7:.4,dick=px>=8?2.5:1.2;
 let s='';if(o.bis!=null){const oben=y(Math.min(o.bis,hi)),unten=y(o.von!=null?Math.max(o.von,lo):lo);if(unten>oben)s+=`<rect x="${l}" y="${oben}" width="${r-l}" height="${unten-oben}" fill="var(--gruen)" fill-opacity=".2"/>`}
 for(let q=lo;q<=hi+st/9;q+=st)s+=`<line class="g" x1="${l}" x2="${r}" y1="${y(q)}" y2="${y(q)}"/><text x="${l-7}" y="${y(q)+4.5}" text-anchor="end">${o.achse(q)}</text>`;
 /* senkrecht: jeder Tag, bei langen Zeiträumen nur so viele, wie Platz haben */
 const jede=[1,2,3,7,14,28,56,91,182,364].find(m=>m*px>=46)||Math.ceil(46/px),netz=px>=11?1:jede;for(let i=0;i<=n;i+=netz){const d=new Date(t1);d.setDate(d.getDate()-i);const t=ymd(d),X=x(t);if(X<l)break;s+=`<line class="g" x1="${X}" x2="${X}" y1="${ob}" y2="${un}"/>`;if(i%jede===0)s+=`<text x="${X}" y="${h-9}" text-anchor="middle">${kurz(t)}</text>`}
 for(const[q,c]of[[o.nach,'gruen'],[o.rot,'rot']])if(q!=null&&q>lo&&q<hi)s+=`<line x1="${l}" x2="${r}" y1="${y(q)}" y2="${y(q)}" stroke="var(--${c})" stroke-width="2"/>`;
 s+=`<line id="${id}w" class="w" y1="${ob}" y2="${un}"/>`;
 for(const t in L)s+=`<polyline ${reihe(t).replace('2.5',dick)} stroke-linejoin="round" points="${tg.filter(d=>L[t][d]).map(d=>x(d)+','+y(L[t][d][K])).join(' ')}"/>`;
 for(const t in L)for(const d of tg){const e=L[t][d];if(!e)continue;const q=L[t==='abends'?'morgens':'abends'][d],hoch=!q||e[K]>q[K]||(e[K]===q[K]&&t==='abends');s+=`<g transform="translate(${x(d)} ${y(e[K])})"><g transform="scale(${gr})">${zeichen(t,`fill="var(--${f(e)})" stroke="var(--zone)" stroke-width="2"`)}</g>${px>=(mm()?46:38)?`<text class="v" y="${hoch?-13:23}" text-anchor="middle">${o.fmt(e[K])}</text>`:''}</g>`}
 svg.innerHTML=s;KURVE[id]={tg,x,L,o,f,tag:tg.includes(KURVE[id]?.tag)?KURVE[id].tag:tg.at(-1)};waehle(id)}
function waehle(id,tag){const k=KURVE[id];if(!k)return;if(tag)k.tag=tag;const X=k.x(k.tag);$(id+'w').setAttribute('x1',X);$(id+'w').setAttribute('x2',X);
 $(id+'i').innerHTML=`<b>${kurz(k.tag)}${k.o.einheit||''}</b>`+['morgens','abends'].map(t=>{const e=k.L[t][k.tag];return`<span>${t} ${e?punkt(k.f(e))+'<b>'+esc(k.o.text(e))+'</b>':'–'}</span>`}).join('')}
['c1','c2'].forEach(id=>{const s=$(id),zu=ev=>{const k=KURVE[id];if(!k)return;const X=ev.clientX-s.getBoundingClientRect().left;waehle(id,k.tg.reduce((p,q)=>Math.abs(k.x(q)-X)<Math.abs(k.x(p)-X)?q:p))};
 s.onpointerdown=zu;s.onpointermove=ev=>{if(ev.pointerType==='mouse'||ev.buttons)zu(ev)};
 s.onkeydown=ev=>{const k=KURVE[id],n={ArrowLeft:-1,ArrowRight:1}[ev.key];if(!k||!n)return;ev.preventDefault();waehle(id,k.tg[Math.max(0,Math.min(k.tg.length-1,k.tg.indexOf(k.tag)+n))])}});
const charts=()=>{const a=im(),z=ziele,g=mm()?MMOL:1;
 kurve('c1',a,'sys',stufe,{von:z.sysVon,bis:z.sysBis,rot:z.sysRot,min:100,max:160,schritt:20,fmt:String,achse:String,zielT:'Ziel',text:e=>e.sys+'/'+e.dia});
 kurve('c2',a,'zucker',stufeZ,{von:z.zVon,bis:z.zBis,nach:z.zNach,rot:z.zRot,min:75,max:190,schritt:mm()?2*g:20,fmt:fz,achse:q=>String(Math.round(q/g)),zielT:'Ziel vor dem Essen',einheit:' in '+einh(),text:e=>fz(e.zucker)})};
/* Ein Tag je Zeile, morgens und abends nebeneinander */
function tage(a){const m={};for(const e of a){const t=m[e.datum]??={d:e.datum,bm:[],ba:[],zm:[],za:[],n:[]},o=zone(e),k=o==='morgens'?'m':'a',w=wert(e),x=[],u=e.zeit||'';
 if(o==='tagsüber'){if(w)x.push(w+stern(e));if(e.zucker!=null)x.push('Zucker '+fz(e.zucker))}else{if(w)t['b'+k].push([u,w+stern(e),stufe(e)]);if(e.zucker!=null)t['z'+k].push([u,fz(e.zucker),stufeZ(e)])}
 if(e.kontext&&!(o==='morgens'&&e.kontext==='nüchtern'))x.push('Zucker '+(e.kontext==='sonst'?'zu anderer Zeit':e.kontext));x.push(...(e.symptome||[]));if(e.notiz)x.push(e.notiz);if(x.length)t.n.push((e.zeit?e.zeit+' Uhr':o)+': '+x.join(', '))}return Object.values(m)}
const zelle=x=>x.length?x.map(([t,w,f])=>`<strong>${esc(w)}</strong><br><small class="soft">${punkt(f)}${esc(t)}</small>`).join('<br>'):'–';
const zusatz=e=>[e.sys!=null&&!e.ruhe?'ohne Angabe zur Ruhe':'',e.kontext&&'Zucker '+(e.kontext==='sonst'?'zu anderer Zeit':e.kontext),...(e.symptome||[]),e.notiz].filter(Boolean).join(', ');
function alles(){const s=stat();document.querySelectorAll('.einheit').forEach(x=>x.textContent=einh());
 $('mittel').innerHTML=$('mittel2').innerHTML=s.f.map(([n,v])=>`<div><b>${v}</b>${n}</div>`).join('');$('basis').textContent=$('basis2').textContent=s.txt;
 const ab=[...E].reverse();$('mehrliste').hidden=ab.length<=wieviel;
 $('liste').innerHTML=ab.length?ab.slice(0,wieviel).map(e=>`<div class="e"><div><span class="soft">${esc(mitJahr(e.datum))}, ${esc(zone(e))}, ${esc(uz(e))}</span><br><strong>${punkt(stufe(e))}${esc(wert(e))}${wert(e)&&e.zucker!=null?' · ':''}${e.zucker!=null?punkt(stufeZ(e))+fz(e.zucker)+' '+einh():''}</strong><br><span class="soft">${esc(zusatz(e))}</span></div><div class="row"><button data-e="${esc(e.id)}">Ändern</button><button data-d="${esc(e.id)}">Löschen</button></div></div>`).join(''):'<p>Noch keine Messung. Unter „Eintragen“ geht es los.</p>';
 $('tab').innerHTML=tage(s.a).reverse().map(t=>`<tr${t.n.length?' class="mn"':''}><td>${kurz(esc(t.d))}</td>${[['Blutdruck morgens',t.bm],['Blutdruck abends',t.ba],['Zucker morgens',t.zm],['Zucker abends',t.za]].map(([l,x])=>`<td><span class="lb">${l}</span>${zelle(x)}</td>`).join('')}</tr>${t.n.length?`<tr><td colspan="5" class="soft">${t.n.map(esc).join('<br>')}</td></tr>`:''}`).join('')||'<tr><td colspan="5">Keine Werte im Zeitraum.</td></tr>';
 $('planliste').innerHTML=plan.length?`<table><thead><tr><th>Mittel</th><th>Früh<br>${um.m}</th><th>Mittag</th><th>Abend<br>${um.a}</th><th>Nacht</th></tr></thead><tbody>${plan.map(m=>`<tr><td>${esc(m.name)}</td>${ZEIT.map(([k])=>`<td>${m[k]?esc(komma(m[k])):'–'}</td>`).join('')}</tr>`).join('')}</tbody></table>`:'<p>Kein Plan hinterlegt.</p>';
 $('zielhin').hidden=hatZiel();const da=new Set(E.flatMap(e=>[stufe(e),stufeZ(e)]));$('leg').innerHTML=Object.entries(FARBE).filter(([k])=>k==='grau'?da.has(k):k!=='rot'||hatRot()).map(([k,t])=>`<span>${punkt(k)}${t[0].toUpperCase()+t.slice(1)}</span>`).join('');
 $('zielinfo').textContent=hatZiel()?'Grüne Fläche: dein eingetragener Zielbereich. Bei mehreren Messungen zählt die auffälligste.':'Für Farben unter „Mehr“ die mit der Praxis vereinbarten Zielwerte eintragen.';

 zeigTab();charts();wachse();zeigSich()}
$('zielhin').onclick=()=>{zeig('mehr');$('zf').scrollIntoView()};
$('mehrliste').onclick=()=>{wieviel+=50;alles()};
let geloescht=null;
$('liste').onclick=async ev=>{const d=ev.target.dataset;if(d.e)bearbeite(d.e);if(d.d){const e=E.find(x=>x.id===d.d);if(!e)return;try{await speichere([['weg','messungen/'+e.id]]);if(editId===e.id)leer();geloescht=e;$('undo').hidden=false}catch(x){console.error(x);status(FEHLER)}}};
$('zurueck').onclick=async()=>{if(!geloescht)return;const{id,...b}=geloescht;try{await speichere([['set','messungen/'+id,b]]);geloescht=null;$('undo').hidden=true}catch(x){console.error(x);status(FEHLER)}};

/* ---------- Arztbericht ---------- */
const zr=()=>{const a=im();return $('tage').selectedOptions[0].textContent+(a.length?' ('+mitJahr(a[0].datum)+' bis '+mitJahr(a.at(-1).datum)+')':'')};
const zielText=()=>{const z=ziele,t=[];if(z.sysBis!=null)t.push('Blutdruck '+(z.sysVon!=null?'oben '+z.sysVon+' bis '+z.sysBis:'oben bis '+z.sysBis)+', unten bis '+z.diaBis);if(z.zBis!=null)t.push('Zucker vor dem Essen '+(z.zVon!=null?fz(z.zVon)+' bis ':'bis ')+fz(z.zBis));if(z.zNach!=null)t.push('sonst bis '+fz(z.zNach)+' '+einh());if(z.sysRot!=null||z.diaRot!=null)t.push('Blutdruck rot ab '+[z.sysRot!=null?'oben '+z.sysRot:'',z.diaRot!=null?'unten '+z.diaRot:''].filter(Boolean).join(' oder '));if(z.zRot!=null)t.push('Zucker rot ab '+fz(z.zRot)+' '+einh());return t.join('; ')};
$('name').oninput=()=>nameNeu=true;$('name').onchange=async()=>{try{nameNeu=false;await speichere([['set','einstellungen/person',{name:eine($('name').value)}]])}catch(e){nameNeu=true;console.error(e);$('pdfmsg').textContent=FEHLER}};
async function gib(name,typ,daten){let f=new File([daten],name,{type:typ});const teilbar=x=>matchMedia('(pointer:coarse)').matches&&navigator.canShare?.({files:[x]});if(typ==='application/json'&&istIos&&!teilbar(f)){const t=new File([daten],name.replace(/json$/,'txt'),{type:'text/plain'});if(teilbar(t))f=t}
 if(teilbar(f)){try{await navigator.share({files:[f]});return true}catch(e){if(e.name==='AbortError')return false}}
 const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);return true}
$('kopie').onclick=async()=>{const s=stat(),t=['Messtagebuch',eine($('name').value),'Zeitraum: '+zr(),zielText()&&'Zielwerte: '+zielText(),'',...s.f.map(x=>x.join(': ')),s.txt,'','Messwerte',...s.a.map(e=>[mitJahr(e.datum)+' '+zone(e)+' '+uz(e),wert(e)&&wert(e)+stern(e),e.zucker!=null?'Zucker '+fz(e.zucker):'',zusatz(e)].filter(Boolean).join(' | ')),'','Tabletten (früh-mittag-abend-nacht), früh '+uhrT(um.m)+', abends '+uhrT(um.a),...plan.map(m=>m.name+': '+ZEIT.map(([k])=>komma(m[k]||0)).join('-'))].filter(x=>x!=null&&x!==false).join('\n');try{await navigator.clipboard.writeText(t);$('pdfmsg').textContent='Text kopiert.'}catch{$('pdfmsg').textContent='Kopieren wurde vom Gerät abgelehnt.'}};
function bauPdf(){const d=new jspdf.jsPDF(),s=stat(),dick=(g=10)=>{d.setFont('helvetica','bold');d.setFontSize(g)},duenn=(g=9)=>{d.setFont('helvetica','normal');d.setFontSize(g)};let y=20;
 const rein=t=>String(t).replace(/[–—]/g,'-').replace(/[„“”]/g,'"').replace(/[‚‘’]/g,"'"),seite=n=>{if(y+n>280){d.addPage();y=20;return true}},z=(t,g=10,f=duenn)=>{f(g);for(const l of d.splitTextToSize(rein(t),180)){if(seite(6))f(g);d.text(l,15,y);y+=g*.5}};
 z('Messtagebuch Blutdruck und Blutzucker',18,dick);y+=1;if(eine($('name').value))z('Name: '+eine($('name').value),11);z('Zeitraum: '+zr()+', erstellt am '+new Date().toLocaleDateString('de-DE'),11);if(zielText())z('Eingetragene Zielwerte: '+zielText(),10);y+=4;
 s.f.forEach(([n,v],i)=>{dick(17);d.text(rein(v),15+i*46,y+4);duenn();d.text(n,15+i*46,y+9)});y+=17;z(s.txt,9);y+=4;
 const X=[15,34,82,130,163],kopf=()=>{dick();d.text('Blutdruck/Puls',X[1],y);d.text('Zucker '+einh(),X[3],y);y+=5;['Tag','morgens','abends','morgens','abends'].forEach((t,i)=>d.text(t,X[i],y));y+=2;d.setDrawColor(0);d.line(15,y,195,y);y+=5};kopf();
 const RGB={rot:[190,20,5],gelb:[150,95,0],gruen:[25,110,45],blau:[30,85,170]};
 for(const t of tage(s.a)){duenn();const b=t.n.flatMap(q=>d.splitTextToSize(rein(q),158)),sp=[t.bm,t.ba,t.zm,t.za],h=Math.max(1,...sp.map(q=>q.length))*5;if(seite(Math.min(h,200)+Math.min(b.length,10)*4+4))kopf();
  dick();d.text(kurz(t.d),X[0],y);sp.forEach((q,i)=>q.length?q.forEach(([u,w,f],j)=>{dick();d.setTextColor(...(RGB[f]||[0,0,0]));d.text(w,X[i+1],y+j*5);d.setTextColor(0,0,0);const br=d.getTextWidth(w);duenn(8);d.text(u,X[i+1]+br+2,y+j*5)}):d.text('-',X[i+1],y));y+=h;duenn();for(const l of b){if(seite(5)){kopf();duenn()}d.text(l,X[1],y);y+=4}d.setDrawColor(200);d.line(15,y-2.5,195,y-2.5);y+=2.5}
 y+=2;if(zielText())z('Farben: grün im eingetragenen Zielbereich, gelb darüber, blau darunter'+(hatRot()?', rot ab der eingetragenen roten Grenze':'')+'.',9);z('* 5 Minuten Ruhe vor der Messung nicht angegeben. Zucker morgens ist nüchtern, wenn nichts anderes dabeisteht.',9);
 if(plan.length){y+=5;seite(25);z('Aktuelle Tabletten (früh - mittag - abend - nacht), früh '+uhrT(um.m)+', abends '+uhrT(um.a),11,dick);y+=1;plan.forEach(m=>z(m.name+':  '+ZEIT.map(([k])=>komma(m[k]||0)).join(' - '),10))}return d.output('arraybuffer')}
self.__pdf=bauPdf;
$('pdf').onclick=async()=>{try{$('pdfmsg').textContent=await gib('Messtagebuch-'+ymd(new Date())+'.pdf','application/pdf',bauPdf())?'PDF erstellt.':'Nicht gespeichert.'}catch(e){console.error(e);$('pdfmsg').textContent='PDF geht hier gerade nicht. Bitte „Als Text kopieren“ nutzen.'}};

/* ---------- Sicherung ---------- */
const kannOrdner='showDirectoryPicker'in self,istIos=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1),INTERN=['einstellungen/app','einstellungen/ordner'],leerApp=()=>!E.length&&!plan.length;
const inhalt=()=>JSON.stringify({app:'messtagebuch',version:1,erstellt:new Date().toISOString(),docs:Object.fromEntries(Object.entries(roh).filter(([k])=>!INTERN.includes(k)))});
const ordner=()=>roh['einstellungen/ordner']?.handle,wann=t=>new Date(t).toLocaleString('de-DE',{dateStyle:'short',timeStyle:'short'});
let ordnerFehler='',fund=null;
function zeigSich(){const h=ordner(),neu=(app.geaendert||0)>(app.sicherung||0),tage=app.sicherung?(Date.now()-app.sicherung)/864e5:null;
 $('start').hidden=!leerApp();$('ordner2').hidden=!kannOrdner;$('ordnerbox').hidden=!kannOrdner;$('iphone').hidden=!istIos;
 $('sichinfo').textContent=app.sicherung?'Letzte Sicherung: '+wann(app.sicherung)+(neu?'. Seitdem gab es Änderungen.':'.'):'Noch keine Sicherung gespeichert.';
 $('ordnerinfo').textContent=!h?'Wähle einmal einen Ordner. Danach legt die App dort nach jeder Änderung eine Sicherung ab.':ordnerFehler||('Aktiv im Ordner „'+h.name+'“. Es bleiben die letzten 10 Tage mit Änderungen erhalten.');
 $('ordner').textContent=!h?'Ordner wählen':ordnerFehler?'Erneut erlauben':'Anderen Ordner wählen';$('ordnerweg').hidden=!h;
 const faellig=!h&&E.length>=3&&neu&&(tage==null||tage>=7);$('sichbar').hidden=!(faellig||(h&&ordnerFehler));$('sichtext').textContent=h&&ordnerFehler?ordnerFehler:tage==null?'Noch keine Sicherung. Lege jetzt eine an.':'Letzte Sicherung vor '+Math.floor(tage)+' Tagen.';$('sichgo').textContent=h&&ordnerFehler?'Erlauben':'Jetzt sichern'}
async function exportiere(wo){const t=Date.now(),sag=m=>{$('sichmsg').textContent=$('exportmsg').textContent='';$(wo).textContent=m};if(leerApp())return sag('Es gibt noch keine Einträge zum Herunterladen.');const n=E.length;
 try{if(await gib('Messtagebuch-Sicherung-'+ymd(new Date())+'.json','application/json',inhalt())){await schreibe([['set','einstellungen/app',{...app,sicherung:t}]]);sag('Backup mit '+n+(n===1?' Messung':' Messungen')+' erstellt. Prüfe kurz, ob die Datei am gewünschten Ort liegt.')}else sag('Nicht gespeichert.')}catch(e){console.error(e);sag('Das Herunterladen hat nicht geklappt.')}}
$('export').onclick=()=>exportiere('sichmsg');$('export2').onclick=()=>exportiere('exportmsg');
$('sichgo').onclick=()=>ordner()?erlaube():exportiere('sichmsg');
/* Eigene Dateinamen je Installation: Nach einem Datenverlust wird nie eine alte Sicherung überschrieben */
const NAME=/^Messtagebuch-Sicherung-([a-z0-9]{6}-)?\d{4}-\d\d-\d\d\.json$/;
let sKette=Promise.resolve();
const ordnerSichern=()=>sKette=sKette.then(async()=>{const h=ordner();if(!h||leerApp())return;const t=Date.now();
 try{if(await h.queryPermission({mode:'readwrite'})!=='granted'){let p='prompt';try{p=await h.requestPermission({mode:'readwrite'})}catch{}if(p!=='granted'){ordnerFehler='Die automatische Sicherung braucht wieder deine Erlaubnis für den Ordner.';return zeigSich()}}
  const id=roh['einstellungen/ordner'].id,f=await h.getFileHandle('Messtagebuch-Sicherung-'+id+'-'+ymd(new Date())+'.json',{create:true}),w=await f.createWritable();await w.write(inhalt());await w.close();
  ordnerFehler='';await schreibe([['set','einstellungen/app',{...app,sicherung:t}]]);
  const alt=[];for await(const n of h.keys())if(NAME.test(n)&&n.includes('-'+id+'-'))alt.push(n);for(const n of alt.sort().slice(0,-10))await h.removeEntry(n)
 }catch(e){console.error(e);ordnerFehler=e.name==='NotFoundError'?'Der Sicherungsordner wurde nicht gefunden. Bitte neu wählen.':'Die automatische Sicherung hat nicht geklappt. Bitte Ordner prüfen.';zeigSich()}});
async function erlaube(){try{if(await ordner().requestPermission({mode:'readwrite'})==='granted')return ordnerSichern()}catch(e){console.error(e)}await waehleOrdner()}
async function neueste(h){let b=null;for await(const[n,f]of h.entries()){if(f.kind!=='file'||!NAME.test(n))continue;try{const x=await f.getFile(),j=JSON.parse(await x.text());if(j.app==='messtagebuch'&&j.docs&&(!b||x.lastModified>b.zeit))b={j,zeit:x.lastModified,n:Object.keys(j.docs).filter(k=>k.startsWith('messungen/')&&!roh[k]).length}}catch{}}return b}
async function waehleOrdner(){let h;try{h=await showDirectoryPicker({id:'messtagebuch',mode:'readwrite'})}catch(e){if(e.name!=='AbortError'){console.error(e);$('sichmsg').textContent='Dieser Ordner lässt sich nicht verwenden. Bitte einen anderen wählen.'}return}
 try{const b=await neueste(h);ordnerFehler='';await schreibe([['set','einstellungen/ordner',{handle:h,id:Math.random().toString(36).slice(2,8).padEnd(6,'0')}]]);
  if(b&&b.n){fund=b;$('fundtext').textContent='Im Ordner liegt eine Sicherung vom '+wann(b.zeit)+' mit '+b.n+(b.n===1?' Messung, die':' Messungen, die')+' hier fehlen. Einlesen?';$('fund').hidden=false;zeig('mehr');$('fund').scrollIntoView({block:'center'})}else{$('fund').hidden=true;await ordnerSichern();$('sichmsg').textContent=leerApp()?'Ordner gemerkt. Gesichert wird ab der ersten Messung.':'Ordner gemerkt und Sicherung abgelegt.'}
 }catch(e){console.error(e);$('sichmsg').textContent='Der Ordner konnte nicht eingerichtet werden.'}}
$('ordner').onclick=()=>ordner()&&ordnerFehler?erlaube():waehleOrdner();$('ordner2').onclick=waehleOrdner;
$('ordnerweg').onclick=async()=>{try{ordnerFehler='';await schreibe([['weg','einstellungen/ordner']]);$('fund').hidden=true;$('sichmsg').textContent='Automatische Sicherung ausgeschaltet. Vorhandene Dateien bleiben im Ordner.'}catch(e){console.error(e);$('sichmsg').textContent=FEHLER}};
$('fundja').onclick=async()=>{const m=await liesEin(fund.j,'neu');$('fund').hidden=true;$('sichmsg').textContent=m};$('fundnein').onclick=()=>{$('fund').hidden=true;ordnerSichern();$('sichmsg').textContent='Nicht eingelesen. Die alte Datei bleibt im Ordner.'};
const dauer=async()=>{try{const p=await navigator.storage?.persisted?.();$('dauer').textContent=p===true?'Der Browser hat zugesagt, die Daten nicht von selbst zu löschen.':p===false?'Der Browser hat nicht zugesagt, die Daten dauerhaft zu behalten. Sichere deshalb regelmäßig.':''}catch{}};dauer();
const zahlOk=(v,a,b)=>typeof v==='number'&&v>=a&&v<=b?v:null,txt=(v,n)=>typeof v==='string'?v.slice(0,n):'',tagOk=d=>/^\d{4}-\d\d-\d\d$/.test(d)&&!isNaN(D(d));
/* Beschwerden aus dem Tagebuch in Claude bleiben erhalten */
const symOk=a=>Array.isArray(a)?a.filter(x=>typeof x==='string'&&x).slice(0,15).map(x=>x.slice(0,80)):[];
/* Nur bekannte Felder mit gültigen Werten übernehmen */
function pruefe(k,v){if(!v||typeof v!=='object')return null;let m;
 if((m=k.match(/^messungen\/[\w-]{1,40}$/))){const e={sys:zahlOk(v.sys,50,299),dia:zahlOk(v.dia,30,199),puls:zahlOk(v.puls,25,250),zucker:zahlOk(v.zucker,15,910),notiz:txt(v.notiz,200),datum:txt(v.datum,10),zeit:/^([01]\d|2[0-3]):[0-5]\d$/.test(v.zeit)?v.zeit:'',tz:['morgens','abends'].includes(v.tz)?v.tz:'',kontext:['nüchtern','vor dem Essen','nach dem Essen','sonst'].includes(v.kontext)?v.kontext:'',ruhe:v.ruhe===true};const sy=symOk(v.symptome);if(sy.length)e.symptome=sy;if(e.sys==null||e.dia==null)e.sys=e.dia=e.puls=null;return tagOk(e.datum)&&(e.zeit||e.tz)&&(e.sys!=null||e.zucker!=null||e.notiz||sy.length)?e:null}
 if((m=k.match(/^tabletten\/(.+)$/)))return tagOk(m[1])&&Array.isArray(v.genommen)?{genommen:v.genommen.filter(x=>typeof x==='string').slice(0,200).map(x=>x.slice(0,90)),geplant:zahlOk(v.geplant,0,400)||0}:null;
 if(k==='einstellungen/plan')return Array.isArray(v.mittel)?{mittel:v.mittel.slice(0,60).filter(x=>x&&txt(x.name,80)).map(x=>({name:txt(x.name,80),...Object.fromEntries(ZEIT.map(([z])=>[z,zahlOk(x[z],0,20)||0]))})),um:umOk(v.um)}:null;
 if(k==='einstellungen/ziele')return{einheit:v.einheit==='mmol'?'mmol':'mg',...Object.fromEntries(ZF.map(i=>[i,zahlOk(v[i],30,299)])),...Object.fromEntries(ZZ.map(i=>[i,zahlOk(v[i],15,910)]))};
 if(k==='einstellungen/person')return{name:txt(v.name,80)};return null}
/* Einlesen: Neues kommt immer dazu. Weicht Vorhandenes ab, entscheidet der Nutzer. */
const mKey=e=>[e.datum,e.zeit||e.tz,e.sys,e.dia,e.puls,e.zucker].map(x=>x??'').join('|'),MESS='messungen/';
let offenJ=null;
async function liesEin(j,modus){try{if(j?.app!=='messtagebuch'||!j.docs||typeof j.docs!=='object')throw 0;
  const neu=[],anders=[],da=new Set(E.map(mKey));let x=0,gleich=0,gut=0;
  for(const[k,v]of Object.entries(j.docs)){if(INTERN.includes(k))continue;const p=pruefe(k,v),m=k.startsWith(MESS);if(!p){x++;continue}gut++;
   if(roh[k]){if(JSON.stringify(pruefe(k,roh[k]))===JSON.stringify(p)){if(m)gleich++}else anders.push(['set',k,p])}else if(m&&da.has(mKey(p)))gleich++;else neu.push(['set',k,p])}
  if(!gut)throw 0;
  if(anders.length&&!modus){const a=anders.filter(o=>o[1].startsWith(MESS)).length,t=anders.filter(o=>o[1].startsWith('tabletten/')).length,hat=k=>anders.some(o=>o[1]==='einstellungen/'+k),n=neu.filter(o=>o[1].startsWith(MESS)).length;
   offenJ=j;$('jtext').textContent=(n?n+(n===1?' neue Messung':' neue Messungen')+' in der Datei. ':'')+'In der Datei anders als hier: '+[a&&a+(a===1?' Messung':' Messungen'),t&&'Tabletten an '+t+(t===1?' Tag':' Tagen'),hat('plan')&&'der Medikamentenplan',hat('ziele')&&'die Farbgrenzen',hat('person')&&'der Name'].filter(Boolean).join(', ')+'.';
   $('jfrage').hidden=false;zeig('mehr');$('jfrage').scrollIntoView({block:'center'});return'Bitte wählen, was übernommen werden soll.'}
  const ops=modus==='neu'?neu:[...neu,...anders];if(ops.length){if(ops.some(o=>o[1].startsWith('einstellungen/')))planNeu=zielNeu=nameNeu=false;await speichere(ops)}
  const n=ops.filter(o=>o[1].startsWith(MESS)).length;
  return n+(n===1?' Messung':' Messungen')+' eingelesen.'+(gleich?' '+gleich+(gleich===1?' war':' waren')+' schon da.':'')+(x?' Ungültig und übersprungen: '+x+'.':'')+(ops.some(o=>o[1]==='einstellungen/ziele')?' Farbgrenzen übernommen.':hatZiel()?'':' In dieser Datei stehen keine Farbgrenzen, deshalb bleiben die Punkte grau. Trage unter „Mehr“ Zielwerte ein.')
 }catch(e){if(e)console.error(e);return e?'Das Einlesen hat nicht ganz geklappt. Bitte die Datei noch einmal einlesen.':'Das ist keine lesbare Sicherung aus dieser App. Es wurde nichts geändert.'}}
const jEnde=async m=>{const j=offenJ;offenJ=null;$('jfrage').hidden=true;$('sichmsg').textContent=m&&j?await liesEin(j,m):'Nicht eingelesen. Es wurde nichts geändert.'};
$('jalle').onclick=()=>jEnde('alle');$('jneu').onclick=()=>jEnde('neu');$('jnein').onclick=()=>jEnde();
$('import').onchange=$('import2').onchange=async ev=>{const el=ev.target,f=el.files[0];if(!f)return;let j=null;try{if(f.size<2e7)j=JSON.parse(await f.text())}catch{}el.value='';offenJ=null;$('jfrage').hidden=true;const m=await liesEin(j);$('sichmsg').textContent=$('startmsg').textContent=m;if(!leerApp()&&el.id==='import2')$('hinweis').textContent=m};
$('weg').oninput=()=>$('weggo').disabled=$('weg').value.trim()!=='LÖSCHEN';
$('weggo').onclick=async()=>{try{planNeu=zielNeu=nameNeu=false;await schreibe([['leer']]);geloescht=null;$('undo').hidden=true;$('weg').value='';$('weggo').disabled=true;$('fund').hidden=true;leer();$('sichmsg').textContent='Alle Daten wurden von diesem Gerät gelöscht.'}catch(e){console.error(e);$('sichmsg').textContent='Löschen hat nicht geklappt.'}};

/* ---------- Ansicht, Installation, Offline ---------- */
function zeig(t){tab=t;['ein','verlauf','arzt','mehr'].forEach(i=>$(i).hidden=i!==t);document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.t===t));charts();wachse()}
document.querySelector('nav').onclick=ev=>{const t=ev.target.dataset.t;if(t){zeig(t);scrollTo(0,0)}};
{const l=document.querySelector('.lauf'),s=l.firstElementChild;for(let i=1;i<28;i++){const k=s.cloneNode(true);k.className='kopie';k.setAttribute('aria-hidden','true');l.append(k)}}
$('tickerzu').onclick=()=>{zeig('mehr');$('backup').scrollIntoView()};$('tickerhalt').onclick=()=>{const h=$('ticker').classList.toggle('halt');$('tickerhalt').setAttribute('aria-pressed',h);$('tickerhalt').setAttribute('aria-label',h?'Laufband starten':'Laufband anhalten');$('tickerhalt').textContent=h?'▶':'❚❚'};
/* Offizielle Nachrichten: GitHub holt sie regelmäßig, die App liest nur die eigene news.json */
function zeigNews(alle){try{const l=alle.filter(m=>typeof m.titel==='string'&&/^https:\/\/([\w-]+\.)*(bundesgesundheitsministerium|rki)\.de\//.test(m.link)&&tagOk(m.datum)).slice(0,8);if(!l.length)return;
 const z=document.createElement('div');z.className='zug';for(const kopie of[false,true]){const s=document.createElement('span');if(kopie){s.className='kopie';s.setAttribute('aria-hidden','true')}for(const m of l){const a=document.createElement('a'),b=document.createElement('b');b.textContent=String(m.quelle).slice(0,40)+', '+kurz(m.datum);a.append(b,' '+m.titel.slice(0,180));a.href=m.link;a.target='_blank';a.rel='noopener noreferrer';if(kopie)a.tabIndex=-1;s.append(a)}z.append(s)}
 $('newslauf').replaceChildren(z);$('news').hidden=false;z.style.animationDuration=Math.max(30,z.scrollWidth/2/45)+'s'}catch(e){console.warn('Nachrichten nicht lesbar',e)}}
fetch('news.json',{cache:'no-store'}).then(async r=>r.ok&&zeigNews((await r.json()).meldungen)).catch(e=>console.warn('Nachrichten nicht geladen',e));
$('newshalt').onclick=()=>{const h=$('news').classList.toggle('halt');$('newshalt').setAttribute('aria-pressed',h);$('newshalt').setAttribute('aria-label',h?'Nachrichten starten':'Nachrichten anhalten');$('newshalt').textContent=h?'▶':'❚❚'};
function status(t){$('state').textContent=t;$('state').hidden=!t}
let heute0=ymd(new Date());const datum=()=>{const h=ymd(new Date());if(tag===heute0)tag=h;heute0=h;$('heute').textContent=lang(h)};datum();
document.addEventListener('visibilitychange',()=>{if(!document.hidden){datum();kAuto();if(idb)zeigTab()}});
const ro=new ResizeObserver(charts);ro.observe($('c1'));
const alsApp=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true,ios=istIos;
let weg=false;try{weg=sessionStorage.getItem('installweg')==='1'}catch{}
if(!alsApp&&!weg&&ios){$('installtext').textContent='Bitte zuerst installieren: in Safari auf Teilen, dann „Zum Home-Bildschirm“. Erst in der installierten App Werte eintragen, sonst fehlen sie dort.';$('install').hidden=false}
let frage=null;addEventListener('beforeinstallprompt',ev=>{ev.preventDefault();frage=ev;if(weg)return;$('installtext').textContent='Als App auf dem Gerät ablegen?';$('installgo').hidden=false;$('install').hidden=false});
$('installgo').onclick=async()=>{$('install').hidden=true;await frage?.prompt()};$('installweg').onclick=()=>{$('install').hidden=true;try{sessionStorage.setItem('installweg','1')}catch{}};
if('serviceWorker'in navigator&&location.protocol.startsWith('http')){const hatte=!!navigator.serviceWorker.controller;let neu=false;navigator.serviceWorker.register('sw.js').then(r=>{const zeigU=w=>{if(w&&navigator.serviceWorker.controller){$('update').hidden=false;$('updatego').onclick=()=>w.postMessage('jetzt')}};zeigU(r.waiting);document.addEventListener('visibilitychange',()=>{if(!document.hidden)r.update().catch(()=>{})});r.onupdatefound=()=>{const w=r.installing;w.onstatechange=()=>w.state==='installed'&&r.waiting===w&&setTimeout(()=>r.waiting===w&&zeigU(w),1500)}}).catch(console.error);navigator.serviceWorker.oncontrollerchange=()=>{if(!hatte||neu)return;neu=true;const offen=editId||planNeu||zielNeu||nameNeu||[...document.querySelectorAll('#ein input[inputmode],#notiz')].some(x=>x.value);if(offen){$('update').hidden=false;$('updatego').onclick=()=>location.reload()}else location.reload()}}
kAuto();bpInfo();
oeffne().then(d=>{idb=d;return laden()}).then(()=>$('speichern').disabled=false).catch(e=>{console.error(e);status('Dieser Browser erlaubt kein Speichern, zum Beispiel in einem privaten Fenster. Bitte normal öffnen.')});
}

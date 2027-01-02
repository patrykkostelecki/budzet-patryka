'use strict';
{
// ---- Dane. Kwoty trzymamy w groszach, żeby sumy były dokładne. ----
const KEY='wydatki-v1';
const CATS=['Jedzenie','Dom i rachunki','Transport','Restauracje','Zdrowie','Rozrywka','Ubrania','Abonamenty','Subskrypcje','Ubezpieczenia','Raty','Inne'];
const INC=['Wypłata','Premia','Zwrot','Inne'];
const TYPES={out:'Wydatek',in:'Wpływ',save:'Odkładam'};
const empty=()=>({v:1,tx:[],fixed:[],budget:0,goal:0,limits:{}});
let canSave=true,S=empty();
const okDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d);
const okAmt=n=>Number.isSafeInteger(n)&&n>0;
function clean(o){
  if(!o||o.v!==1||!Array.isArray(o.tx)||!Array.isArray(o.fixed))throw Error('format');
  const n=x=>okAmt(x)?x:0,s=x=>String(x??'').slice(0,200);
  const r={v:1,budget:n(o.budget),goal:n(o.goal),limits:{},
    tx:o.tx.filter(t=>t&&TYPES[t.type]&&okAmt(t.amount)&&okDate(t.date)).map(t=>({id:s(t.id)||uid(),type:t.type,amount:t.amount,cat:s(t.cat),date:t.date,note:s(t.note),...(t.fixedId?{fixedId:s(t.fixedId),fm:s(t.fm)}:{})})),
    fixed:o.fixed.filter(f=>f&&okAmt(f.amount)&&f.name).map(f=>({id:s(f.id)||uid(),name:s(f.name),amount:f.amount,cat:s(f.cat),day:Math.min(31,Math.max(1,f.day|0)),from:s(f.from)}))};
  for(const c of CATS)if(okAmt(o.limits?.[c]))r.limits[c]=o.limits[c];
  return r;
}
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,8)}
let broken=false;
try{const raw=localStorage.getItem(KEY);
  if(raw){try{S=clean(JSON.parse(raw))}catch{localStorage.setItem(KEY+'-uszkodzone',raw);broken=true}}
  localStorage.setItem(KEY+'-test','1');localStorage.removeItem(KEY+'-test');
}catch{canSave=false}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S));canSave=true}catch{canSave=false}render()}

// ---- Pomocnicze ----
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt()+';');
const f2=new Intl.NumberFormat('pl-PL',{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:'always'});
const f0=new Intl.NumberFormat('pl-PL',{maximumFractionDigits:0,useGrouping:'always'});
const zl=g=>(g%100?f2:f0).format(g/100)+'\u00a0zł';
const zl0=g=>f0.format(Math.trunc(g/100))+'\u00a0zł';
const pad=n=>String(n).padStart(2,'0');
const today=()=>{const d=new Date();return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`};
const shift=(m,k)=>{const [y,q]=m.split('-').map(Number),d=new Date(y,q-1+k,1);return `${d.getFullYear()}-${pad(d.getMonth()+1)}`};
const days=m=>{const [y,q]=m.split('-').map(Number);return new Date(y,q,0).getDate()};
const mName=m=>{const [y,q]=m.split('-').map(Number),s=new Date(y,q-1,1).toLocaleDateString('pl-PL',{month:'long',year:'numeric'});return s[0].toUpperCase()+s.slice(1)};
const dName=d=>{const [y,q,k]=d.split('-').map(Number);return new Date(y,q-1,k).toLocaleDateString('pl-PL',{weekday:'long',day:'numeric',month:'long'})};
const parse=s=>{s=String(s).replace(/[\s\u00a0]|zł/g,'').replace(',','.');return /^\d{1,9}(\.\d{0,2})?$/.test(s)?Math.round(parseFloat(s)*100):NaN};
const asInput=g=>g?(g/100).toFixed(g%100?2:0).replace('.',','):'';
const sum=a=>a.reduce((s,t)=>s+t.amount,0);

let tab='month',month=today().slice(0,7),seen=month,q='',qc='';
function stats(m){
  const tx=S.tx.filter(t=>t.date.startsWith(m)),by=k=>tx.filter(t=>t.type===k);
  const fixed=S.fixed.filter(f=>f.from<=m).map(f=>({...f,due:`${m}-${pad(Math.min(f.day,days(m)))}`,paid:S.tx.find(t=>t.fixedId===f.id&&t.fm===m)})).sort((a,b)=>a.day-b.day);
  const out=by('out');
  return{tx,out,spent:sum(out),income:sum(by('in')),saved:sum(by('save')),fixed,wait:sum(fixed.filter(f=>!f.paid))};
}

// ---- Widoki ----
function vMonth(){
  const s=stats(month),cur=today().slice(0,7),left=S.budget-s.spent-s.wait;
  let head;
  if(S.budget){
    const n=month===cur?days(month)-+today().slice(8)+1:0;
    const wait=s.wait?` Odjęte są też niezapłacone opłaty stałe: ${zl(s.wait)}.`:'';
    head=`<p class="soft">${left<0?'Ponad budżet':'Zostało do wydania'}</p><p class="big ${left<0?'bad':''}">${zl0(Math.abs(left))}</p>
    <p class="soft">${left>0&&n?`To ${zl0(Math.floor(left/n))} dziennie do końca miesiąca.`:`Budżet: ${zl(S.budget)}.`}${wait}</p>`;
  }else head=`<p class="soft">Wydane w tym miesiącu</p><p class="big">${zl0(s.spent)}</p><div class="stack"><button class="btn q" data-go="set">Ustaw budżet miesięczny</button></div>`;
  const cats=[...new Set([...CATS,...s.out.map(t=>t.cat)])].map(c=>({c,v:sum(s.out.filter(t=>t.cat===c)),l:S.limits[c]||0})).filter(x=>x.v||x.l).sort((a,b)=>b.v-a.v);
  const top=Math.max(1,...cats.map(x=>x.v));
  const total=sum(S.tx.filter(t=>t.type==='save'));
  return `<section class="hero">${head}<svg id="chart" role="img" aria-label="Wydatki narastająco: ${zl(s.spent)}"></svg><p id="read" class="soft"></p></section>
  <section class="trio"><div><span>Wpływy</span><b class="in">${zl0(s.income)}</b></div><div><span>Wydatki</span><b class="out">${zl0(s.spent)}</b></div><div><span>Saldo</span><b class="${s.income-s.spent-s.saved<0?'bad':''}">${zl0(s.income-s.spent-s.saved).replace('-','−')}</b></div></section>
  <section><h2>Na co idą pieniądze</h2>${cats.length?cats.map(({c,v,l})=>{const over=l&&v>l;
    return `<div class="cat"><div class="two"><span>${esc(c)}</span><span>${zl(v)}${l?` <span class="soft">z ${zl(l)}</span>`:''}</span></div><div class="bar"><i class="${over?'over':''}" style="width:${Math.min(100,v/(l||top)*100)}%"></i></div>${over?`<p class="err">Limit przekroczony o ${zl(v-l)}</p>`:l&&v>=l*.8?`<p class="soft">Do limitu zostało ${zl(l-v)}</p>`:''}</div>`}).join(''):'<p class="soft">Nie ma jeszcze wydatków. Dodaj pierwszy różowym przyciskiem na dole.</p>'}</section>
  <section><h2>Oszczędności</h2><div class="two"><span>Odłożone w tym miesiącu</span><span>${zl(s.saved)}${S.goal?` <span class="soft">z ${zl(S.goal)}</span>`:''}</span></div>${S.goal?`<div class="bar"><i class="sv" style="width:${Math.min(100,s.saved/S.goal*100)}%"></i></div>`:''}<div class="two" style="margin-top:12px"><span class="soft">Razem od początku</span><span>${zl(total)}</span></div></section>`;
}
const rowTx=t=>`<button class="row" data-edit="${esc(t.id)}"><span class="t">${esc(t.note||t.cat||TYPES[t.type])}<small>${esc(t.type==='save'?'Oszczędności':t.note?t.cat:TYPES[t.type])}</small></span><b class="${t.type}">${t.type==='in'?'+':'−'}${zl(t.amount)}</b></button>`;
function results(){
  const n=q.trim().toLowerCase(),a=S.tx.filter(t=>t.date.startsWith(month)&&(!qc||(TYPES[qc]?t.type===qc:t.type==='out'&&t.cat===qc))&&(!n||(t.note+' '+t.cat).toLowerCase().includes(n))).sort((x,y)=>y.date.localeCompare(x.date)||(y.id>x.id?1:-1));
  let d='',h='';
  for(const t of a){if(t.date!==d){d=t.date;h+=`<p class="day">${dName(d)}</p>`}h+=rowTx(t)}
  return h||`<p class="soft" style="margin-top:20px">${n||qc?'Nic nie pasuje do wyszukiwania.':'Brak wpisów w tym miesiącu.'}</p>`;
}
const opt=(v,t,x)=>`<option value="${esc(v)}" ${v===x?'selected':''}>${esc(t)}</option>`;
const vList=()=>`<section><div class="find"><input id="q" type="search" aria-label="Szukaj" placeholder="Szukaj" value="${esc(q)}"><select id="qc" aria-label="Filtr">${opt('','Wszystko',qc)}${opt('out','Wydatki',qc)}${opt('in','Wpływy',qc)}${opt('save','Oszczędności',qc)}${CATS.map(c=>opt(c,c,qc)).join('')}</select></div><div id="res">${results()}</div></section>`;
function vFixed(){
  const s=stats(month),t=today();
  return `<section><p class="soft">Do zapłaty w tym miesiącu</p><p class="big">${zl0(s.wait)}</p></section><section>
  ${s.fixed.map(f=>`<div class="row"><button class="t" data-fix="${esc(f.id)}" style="border:0;background:none;padding:6px 0;text-align:start">${esc(f.name)}<small class="${!f.paid&&f.due<t?'bad':''}">${f.paid?'Zapłacone':f.due<t?`Po terminie, był ${+f.due.slice(8)}. dnia`:`Do ${+f.due.slice(8)}. dnia miesiąca`}</small></button><b>${zl(f.paid?f.paid.amount:f.amount)}</b><button class="btn s ${f.paid?'q':''}" data-pay="${esc(f.id)}">${f.paid?'Cofnij':'Zapłać'}</button></div>`).join('')||'<p class="soft">Dodaj czynsz, abonamenty i raty. Aplikacja co miesiąc przypomni, co czeka na zapłatę.</p>'}
  <div class="stack"><button class="btn q" id="newfix">Dodaj stałą opłatę</button></div></section>`;
}
const vSet=()=>`<section><h2>Plan na miesiąc</h2><div class="stack"><label>Budżet na wydatki<input id="budget" data-num inputmode="decimal" placeholder="np. 4000" value="${asInput(S.budget)}"></label><label>Ile chcesz odkładać<input id="goal" data-num inputmode="decimal" placeholder="np. 500" value="${asInput(S.goal)}"></label></div></section>
<section><h2>Limity kategorii</h2><p class="soft">Puste pole oznacza brak limitu.</p>${CATS.map((c,i)=>`<label class="lim">${esc(c)}<input id="lim${i}" data-num data-cat="${esc(c)}" inputmode="decimal" placeholder="zł" value="${asInput(S.limits[c])}"></label>`).join('')}</section>
<section><h2>Kopia zapasowa</h2><p class="soft">Dane są tylko na tym urządzeniu. Co jakiś czas zapisz kopię. Możesz ją też wczytać na drugim urządzeniu, ale zastąpi wtedy jego dane.</p><div class="stack"><button class="btn" id="backup">Zapisz kopię</button><button class="btn q" id="restore">Wczytaj kopię</button><button class="btn q" id="csv">Eksportuj do Excela (CSV)</button><input id="file" type="file" accept=".json,application/json" hidden><button class="btn d" id="wipe">Usuń wszystkie dane</button></div></section>`;

function render(){
  $('#warn').hidden=canSave;
  const m=tab!=='set';
  $('#title').textContent=m?mName(month):'Ustawienia';
  for(const b of document.querySelectorAll('.nav'))b.style.visibility=m?'':'hidden';
  for(const b of document.querySelectorAll('[data-tab]'))b.dataset.tab===tab?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current');
  $('#view').className=tab;
  $('#view').innerHTML={month:vMonth,list:vList,fixed:vFixed,set:vSet}[tab]();
  if(tab==='month')chart();
}
function go(t){tab=t;render();$('#view').scrollTop=0}

function chart(){
  const el=$('#chart');if(!el)return;
  const s=stats(month),n=days(month),cur=today().slice(0,7),W=el.clientWidth,H=el.clientHeight||200,b=24,B=S.budget;
  const last=Math.max(month<cur?n:month===cur?+today().slice(8):1,...s.out.map(t=>+t.date.slice(8)));
  const c=[];let a=0;for(let d=1;d<=last;d++){a+=sum(s.out.filter(t=>+t.date.slice(8)===d));c.push(a)}
  const max=Math.max(B,a,100)*1.18,x=d=>6+(d-1)/(n-1)*(W-12),y=v=>H-b-v/max*(H-b-4);
  const line=c.map((v,i)=>`${i?'L':'M'}${x(i+1).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  el.setAttribute('viewBox',`0 0 ${W} ${H}`);
  el.innerHTML=`<path d="${line}L${x(last)} ${H-b}L6 ${H-b}Z" fill="#2b5c62"/><path d="M0 ${H-b}H${W}" stroke="#3d638c"/>
  ${B?`<path d="M0 ${y(B)}H${W}" stroke="#fff" stroke-dasharray="4 5"/><text x="0" y="${y(B)-8}">Budżet ${zl0(B)}</text>`:''}
  <path d="${line}" fill="none" stroke="${B&&a>B?'#f2a7b8':'#a5ec9f'}" stroke-width="2.5" stroke-linejoin="round"/>
  <g id="cur"><path stroke="#b5c9de" opacity="0"/><circle r="5" cx="${x(last)}" cy="${y(a)}" fill="#fff" stroke="#153758" stroke-width="2"/></g>
  ${[1,10,20,n].map(d=>`<text x="${x(d)}" y="${H-5}" text-anchor="${d===1?'start':d===n?'end':'middle'}">${d}</text>`).join('')}`;
  const say=d=>{$('#read').textContent=s.out.length?`Do ${d}. dnia wydane: ${zl(c[d-1])}`:''};say(last);
  const at=(d,on)=>{const k=$('#cur circle'),p=$('#cur path');k.setAttribute('cx',x(d));k.setAttribute('cy',y(c[d-1]));p.setAttribute('d',`M${x(d)} 0V${H-b}`);p.setAttribute('opacity',on?.6:0);say(d)};
  el.onpointermove=el.onpointerdown=e=>{const r=el.getBoundingClientRect();at(Math.min(last,Math.max(1,Math.round((e.clientX-r.left-6)/(W-12)*(n-1))+1)),1)};
  el.onpointerleave=el.onpointercancel=()=>at(last,0);
}

// ---- Okna ----
const sheet=$('#sheet');
sheet.addEventListener('click',e=>{if(e.target===sheet||e.target.closest('[data-close]'))sheet.close()});
function openTx(t){
  let type=t?.type||'out',cat=t?.cat||'';
  const auto=today();
  sheet.innerHTML=`<form novalidate><div class="seg">${Object.entries(TYPES).map(([k,v])=>`<button type="button" data-type="${k}">${v}</button>`).join('')}</div>
  <input id="amount" inputmode="decimal" autocomplete="off" aria-label="Kwota w złotych" placeholder="0 zł" value="${asInput(t?.amount)}">
  <div class="chips" role="group" aria-label="Kategoria"></div>
  <div class="pair"><label>Data<input id="date" type="date" value="${t?.date||auto}"></label><label>Notatka<input id="note" maxlength="200" autocomplete="off" placeholder="np. zakupy" value="${esc(t?.note||'')}"></label></div>
  <p class="err" role="alert" hidden></p><button class="btn">${t?'Zapisz zmiany':'Dodaj'}</button>
  <div class="pair"><button type="button" class="btn q" data-close>Anuluj</button>${t?'<button type="button" class="btn d" id="del">Usuń</button>':''}</div></form>`;
  const paint=()=>{
    for(const b of sheet.querySelectorAll('[data-type]'))b.setAttribute('aria-pressed',b.dataset.type===type);
    const list=type==='out'?CATS:type==='in'?INC:[];
    $('.chips').hidden=!list.length;
    $('.chips').innerHTML=list.map(c=>`<button type="button" data-c="${esc(c)}" aria-pressed="${c===cat}">${esc(c)}</button>`).join('');
  };paint();
  sheet.querySelector('.seg').onclick=e=>{const b=e.target.closest('[data-type]');if(b&&b.dataset.type!==type){type=b.dataset.type;cat='';paint()}};
  sheet.querySelector('.chips').onclick=e=>{const b=e.target.closest('[data-c]');if(b){cat=b.dataset.c;paint()}};
  sheet.querySelector('form').onsubmit=e=>{
    e.preventDefault();
    const amount=parse($('#amount').value),err=$('.err');
    let date=$('#date').value;if(!t&&date===auto)date=today();
    const bad=!okAmt(amount)?'Wpisz kwotę, na przykład 24,50.':type!=='save'&&!cat?'Wybierz kategorię.':!okDate(date)?'Wybierz datę.':'';
    if(bad){err.textContent=bad;err.hidden=false;return}
    const r={id:t?.id||uid(),type,amount,cat:type==='save'?'':cat,date,note:$('#note').value.trim(),...(t?.fixedId&&type==='out'?{fixedId:t.fixedId,fm:t.fm}:{})};
    S.tx=t?S.tx.map(o=>o.id===t.id?r:o):[...S.tx,r];
    month=date.slice(0,7);sheet.close();save();
  };
  if(t)$('#del').onclick=()=>{S.tx=S.tx.filter(o=>o.id!==t.id);sheet.close();save();toast('Wpis usunięty',()=>{S.tx.push(t);save()})};
  sheet.showModal();if(!t)$('#amount').focus();
}
function openFix(f){
  sheet.innerHTML=`<form novalidate><h2>${f?'Stała opłata':'Nowa stała opłata'}</h2><label>Nazwa<input id="fname" maxlength="100" autocomplete="off" placeholder="np. Czynsz" value="${esc(f?.name||'')}"></label>
  <div class="pair"><label>Kwota<input id="famt" inputmode="decimal" placeholder="zł" value="${asInput(f?.amount)}"></label><label>Dzień płatności<input id="fday" inputmode="numeric" placeholder="1–31" value="${f?.day||''}"></label></div>
  <label>Kategoria<select id="fcat">${CATS.map(c=>opt(c,c,f?.cat||'Dom i rachunki')).join('')}</select></label>
  <p class="err" role="alert" hidden></p><button class="btn">Zapisz</button><div class="pair"><button type="button" class="btn q" data-close>Anuluj</button>${f?'<button type="button" class="btn d" id="del">Usuń</button>':''}</div></form>`;
  sheet.querySelector('form').onsubmit=e=>{
    e.preventDefault();
    const name=$('#fname').value.trim(),amount=parse($('#famt').value),day=+$('#fday').value,err=$('.err');
    const bad=!name?'Wpisz nazwę.':!okAmt(amount)?'Wpisz kwotę.':!(Number.isInteger(day)&&day>=1&&day<=31)?'Podaj dzień od 1 do 31.':'';
    if(bad){err.textContent=bad;err.hidden=false;return}
    const r={id:f?.id||uid(),name,amount,day,cat:$('#fcat').value,from:f?.from||month};
    S.fixed=f?S.fixed.map(o=>o.id===f.id?r:o):[...S.fixed,r];sheet.close();save();
  };
  if(f)$('#del').onclick=()=>{S.fixed=S.fixed.filter(o=>o.id!==f.id);sheet.close();save();toast('Opłata usunięta',()=>{S.fixed.push(f);save()})};
  sheet.showModal();
}
function ask(title,text,yes,fn){
  sheet.innerHTML=`<h2>${title}</h2><p>${text}</p><div class="stack"><button class="btn" id="yes">${yes}</button><button class="btn q" data-close>Anuluj</button></div>`;
  $('#yes').onclick=()=>{sheet.close();fn()};sheet.showModal();
}
let timer;
function toast(text,undo){
  const t=$('#toast');t.firstElementChild.textContent=text;t.lastElementChild.hidden=!undo;
  t.lastElementChild.onclick=()=>{t.hidden=true;undo()};t.hidden=false;clearTimeout(timer);timer=setTimeout(()=>t.hidden=true,6000);
}
async function give(name,type,text){
  const file=new File([text],name,{type});
  if(navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file]});return}catch(e){if(e.name==='AbortError')return}}
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
const cell=v=>{v=String(v);if(/^[=+\-@\t]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'};

// ---- Zdarzenia ----
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||sheet.contains(b))return;
  const d=b.dataset;
  if(d.tab)go(d.tab);else if(d.go)go(d.go);
  else if(d.edit){const t=S.tx.find(t=>t.id===d.edit);if(t)openTx(t)}
  else if(d.fix){const f=S.fixed.find(f=>f.id===d.fix);if(f)openFix(f)}
  else if(d.pay){
    const f=stats(month).fixed.find(f=>f.id===d.pay);if(!f)return;
    if(f.paid)S.tx=S.tx.filter(t=>t.id!==f.paid.id);
    else S.tx.push({id:uid(),type:'out',amount:f.amount,cat:f.cat,date:month===today().slice(0,7)?today():f.due,note:f.name,fixedId:f.id,fm:month});
    save();
  }
  else if(b.id==='add')openTx();else if(b.id==='newfix')openFix();
  else if(b.id==='prev'||b.id==='next'){month=shift(month,b.id==='prev'?-1:1);render()}
  else if(b.id==='backup')give(`wydatki-kopia-${today()}.json`,'application/json',JSON.stringify(S));
  else if(b.id==='csv')give(`wydatki-${today()}.csv`,'text/csv','\ufeff'+[['Data','Rodzaj','Kategoria','Kwota','Notatka'],...[...S.tx].sort((a,b)=>a.date.localeCompare(b.date)).map(t=>[t.date,TYPES[t.type],t.cat,(t.amount/100).toFixed(2).replace('.',','),t.note])].map(r=>r.map(cell).join(';')).join('\r\n'));
  else if(b.id==='restore')$('#file').click();
  else if(b.id==='wipe')ask('Usunąć wszystkie dane?','Znikną wpisy, stałe opłaty i limity. Jeśli chcesz je zachować, najpierw zapisz kopię.','Usuń wszystko',()=>{S=empty();save()});
});
document.addEventListener('input',e=>{if(e.target.id==='q'){q=e.target.value;$('#res').innerHTML=results()}});
document.addEventListener('change',async e=>{
  const t=e.target;
  if(t.id==='qc'){qc=t.value;$('#res').innerHTML=results()}
  else if('num'in t.dataset){
    const v=t.value.trim()?parse(t.value):0;
    if(Number.isNaN(v)){toast('To nie wygląda na kwotę. Nie zapisano.');t.value=asInput(t.dataset.cat?S.limits[t.dataset.cat]:S[t.id]);return}
    if(t.dataset.cat){if(v)S.limits[t.dataset.cat]=v;else delete S.limits[t.dataset.cat]}else S[t.id]=v;
    // Bez przerysowania: użytkownik może być już w następnym polu.
    try{localStorage.setItem(KEY,JSON.stringify(S))}catch{canSave=false;$('#warn').hidden=false}
    t.value=asInput(v);
  }
  else if(t.id==='file'&&t.files[0]){
    try{const n=clean(JSON.parse(await t.files[0].text()));
      ask('Wczytać kopię?',`Kopia ma ${n.tx.length} wpisów. Zastąpi wszystko, co jest teraz w aplikacji.`,'Wczytaj',()=>{S=n;save();toast('Kopia wczytana')});
    }catch{toast('To nie jest kopia z tej aplikacji.')}
    t.value='';
  }
});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden||sheet.open)return;
  const c=today().slice(0,7);if(c!==seen){if(month===seen)month=c;seen=c}
  if(tab==='month'||tab==='fixed')render();
});
addEventListener('resize',()=>{if(tab==='month')chart()});
render();
if(broken)toast('Nie udało się odczytać danych. Wczytaj kopię zapasową.');
navigator.storage?.persist?.().catch(()=>{});
if('serviceWorker'in navigator&&/^https?:$/.test(location.protocol))navigator.serviceWorker.register('sw.js').catch(()=>{});
}

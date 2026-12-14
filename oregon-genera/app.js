'use strict';
const $ = id => document.getElementById(id);
const form = document.querySelector('form'), input = form.querySelector('input');
const families = [...new Set(flora.map(c => c.family))];
const storageKey = 'oregon-genera-v1';
let historyByGenus = {}, typed = false, browsing = false, round = [], results = [], answered = false;
function warn() { $('save').textContent = 'Progress saving unavailable'; }
try { historyByGenus = JSON.parse(localStorage.getItem(storageKey)) || {}; } catch { warn(); }

// Draw two fronds, with progressively shorter pinnae toward each tip.
function frond(x,y,angle,size,color) {
  let paths = '<path d="M0 0 Q-15 -110 0 -235" fill="none" stroke="'+color+'" stroke-width="2"/>';
  for(let i=0;i<19;i++) {
    const t=i/19, length=52*(1-t**2)*(.65+.35*Math.min(1,i/4));
    for(const side of [-1,1]) {
      paths += `<path transform="translate(${-7.5+30*(t-.5)**2} ${-24-i*11}) scale(${side*length/50} 1)" d="M0 0 Q12 -14 50 -24 Q33 -3 0 0"/>`;
    }
  }
  return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${size})" fill="${color}">${paths}</g>`;
}
$('leaves').innerHTML = frond(285,310,-36,1.19,'#659370')+frond(195,312,17,1.06,'#32674e');

function shuffle(cards) {
  const a = cards.slice();
  for(let i=a.length-1;i>0;i--) {
    const j=Math.floor(Math.random()*(i+1));
    [a[i],a[j]]=[a[j],a[i]];
  }
  return a;
}
const record = c => historyByGenus[c.genus];
const missed = c => record(c)?.run === 0;
const learned = c => record(c)?.run >= 3;
function pool() {
  return flora.filter(c => $('scope').value==='native' ? c.native :
    $('scope').value==='miss' ? missed(c) : true);
}
function stats() {
  const cards=pool(), seen=cards.filter(record).length;
  $('total').textContent=`${seen} of ${cards.length} seen`;
  const bar=document.querySelector('progress');
  bar.max=cards.length || 1;
  bar.value=seen;
  bar.setAttribute('aria-label','Genera seen');
  $('learned').textContent=cards.filter(learned).length+' with 3+ correct in a row';
  $('missed').textContent=cards.filter(missed).length+' missed last time';
}
function newRound(retry) {
  const cards=shuffle(pool());
  const due=cards.filter(c=>record(c) && record(c).due<=Date.now())
    .sort((a,b)=>record(a).due-record(b).due);
  const fresh=cards.filter(c=>!record(c));
  const later=cards.filter(c=>record(c) && !due.includes(c))
    .sort((a,b)=>record(a).due-record(b).due);
  // Reserve space for unseen genera even after a long break.
  round=(retry ? shuffle(retry) : [...due.slice(0,5),...fresh,...due.slice(5),...later]).slice(0,10);
  results=[];
  answered=false;
  render();
}
const hintKey = storageKey + '-autoHint';
try { $('autoHint').checked = localStorage.getItem(hintKey) === 'yes'; } catch { warn(); }
let hintLevel = 0;
function showHints(level) {
  const {family} = round[results.length];
  const [trait, examples] = hints[family];
  hintLevel = level;
  $('trait').hidden = level < 1;
  $('examples').hidden = level < 2;
  $('trait').textContent = level ? trait : '';
  $('examples').textContent = level === 2
    ? 'Think of ' + examples + '. The family name starts with ' + family.slice(0,3) + '…' : '';
  $('hint').textContent = ['Show family hint','Give me another hint','Hide hints'][level];
}
$('hint').onclick = () => {
  showHints((hintLevel + 1) % 3);
  if(typed) input.focus();
};
$('autoHint').onchange = () => {
  const enabled = $('autoHint').checked;
  try { localStorage.setItem(hintKey,enabled?'yes':'no'); } catch { warn(); }
  if(enabled && !hintLevel) showHints(1);
};
function render() {
  stats();
  const done=results.length===round.length;
  $('summary').hidden=browsing || !done;
  $('quiz').hidden=browsing || done;
  $('index').hidden=!browsing;
  $('modes').hidden=browsing || done;
  if(browsing) showList();
  photos.setCard(done ? null : round[results.length], browsing);
  if(done) return summary();
  answered=false;
  const c=round[results.length];
  $('hint').hidden=$('autoHint').disabled=false;
  showHints($('autoHint').checked ? 1 : 0);
  $('number').textContent=`Question ${results.length+1} of ${round.length}`;
  $('genus').textContent=c.genus;
  $('genus').className=c.genus.length>12?'long':'';
  $('answers').replaceChildren();
  $('answers').hidden=typed;
  form.hidden=!typed;
  input.value='';
  input.disabled=false;
  form.querySelector('button').disabled=false;
  $('feedback').textContent='';
  $('feedback').className='';
  $('next').hidden=true;
  $('skip').hidden=false;
  $('choice').disabled=$('type').disabled=false;
  if(typed && !browsing) input.focus();
  if(!typed) {
    const others=shuffle(families.filter(f=>f!==c.family)).slice(0,3);
    shuffle([...others,c.family]).forEach((family,i)=>{
      const b=document.createElement('button');
      b.value=family;
      b.innerHTML=`<kbd>${i+1}</kbd>${family}`;
      b.onclick=()=>grade(family);
      $('answers').append(b);
    });
  }
  updateScore();
}
function updateScore() {
  $('score').textContent=results.filter(r=>r.ok).length+' correct';
  $('track').innerHTML=round.map((_,i)=>`<i class="${results[i] ? results[i].ok?'good':'bad' : i===results.length?'current':''}"></i>`).join('');
}
function grade(answer) {
  if(answered || browsing || results.length>=round.length) return;
  answered=true;
  const c=round[results.length], ok=answer.trim().toLowerCase()===c.family.toLowerCase();
  $('hint').hidden=$('autoHint').disabled=true;
  $('trait').hidden=$('examples').hidden=true;
  results.push({c,ok});
  const run=ok?(record(c)?.run || 0)+1:0;
  const delay=[0,1,3,7,14,30][Math.min(5,run)];
  historyByGenus[c.genus]={run,due:Date.now()+delay*86400000};
  try { localStorage.setItem(storageKey,JSON.stringify(historyByGenus)); } catch { warn(); }
  for(const b of $('answers').children) {
    b.disabled=true;
    if(b.value===c.family) b.className='right';
    else if(b.value===answer) b.className='wrong';
  }
  input.disabled=form.querySelector('button').disabled=true;
  $('choice').disabled=$('type').disabled=true;
  $('feedback').className=ok?'':'error';
  $('feedback').innerHTML=`<b>${ok?'Correct!':answer?'Incorrect.':'Answer revealed.'} ${c.genus} belongs to ${c.family}.</b><br>${hints[c.family][0]}<br>Think of ${hints[c.family][1]}.<br>Oregon example · <i>${c.example}</i>`;
  $('skip').hidden=true;
  $('next').hidden=false;
  $('next').textContent=results.length===round.length?'See results →':'Next genus →';
  $('next').focus({preventScroll:true});
  updateScore();
  stats();
}
const errors=()=>results.filter(r=>!r.ok).map(r=>r.c);
function entry(c) {
  const status=!record(c)?'Unseen':missed(c)?'Missed':record(c).run+' in a row';
  return `<div class="entry"><i>${c.genus}</i><span>${c.family}</span><small>${status}</small></div>`;
}
function summary() {
  const wrong=errors();
  $('result').textContent=round.length?`${round.length-wrong.length} of ${round.length} correct`:'No missed genera';
  $('message').textContent=!round.length?'Choose another deck to keep practicing.':wrong.length?'Review these pairs before your next round.':'You got every genus in this round.';
  $('mistakes').innerHTML=wrong.map(entry).join('');
  $('retry').hidden=!wrong.length;
  $('again').hidden=!pool().length;
}
function showList() {
  const q=$('search').value.trim().toLowerCase();
  const matches=pool().filter(c=>(c.genus+' '+c.family).toLowerCase().includes(q));
  $('list').innerHTML=matches.map(entry).join('');
  $('count').textContent=matches.length+' genera · '+new Set(matches.map(c=>c.family)).size+' families';
}
function select(a,b,on) {
  $(a).setAttribute('aria-pressed',String(on));
  $(b).setAttribute('aria-pressed',String(!on));
}
function switchView(index) {
  browsing=index;
  if(!index) photos.resume();
  select('browse','practice',index);
  $('index').hidden=!index;
  $('quiz').hidden=index || (!answered && results.length===round.length);
  $('summary').hidden=index || !$('quiz').hidden;
  $('modes').hidden=$('quiz').hidden;
  if(index) { showList(); $('search').focus(); }
  else if(!$('quiz').hidden && typed && !answered) input.focus();
}
$('browse').onclick=()=>switchView(true);
$('practice').onclick=()=>switchView(false);
$('scope').onchange=()=>{ $('scope').blur(); newRound(); };
$('search').oninput=showList;
$('choice').onclick=$('type').onclick=e=>{
  if(typed===(e.currentTarget.id==='type')) return;
  typed=!typed;
  select('type','choice',typed);
  render();
};
form.onsubmit=e=>{e.preventDefault(); if(input.value.trim()) grade(input.value);};
$('skip').onclick=()=>grade('');
$('next').onclick=()=>{answered=false; render();};
$('retry').onclick=()=>newRound(errors());
$('again').onclick=()=>newRound();
document.addEventListener('keydown',e=>{
  if(browsing || $('quiz').hidden || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target===$('scope')) return;
  if(!answered && !typed && /^[1-4]$/.test(e.key)) $('answers').children[Number(e.key)-1].click();
  if(answered && e.key==='Enter' && e.target===document.body) $('next').click();
});
newRound();

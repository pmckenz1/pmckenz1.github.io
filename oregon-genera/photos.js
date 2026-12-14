// Fetch only on request. No quiz history or location is sent.
const photos = (() => {
  const el = id => document.getElementById(id);
  const toggle = el('photoToggle'), auto = el('autoPhoto'), panel = el('photoPanel');
  const status = el('photoStatus'), holder = el('photoImage'), caption = el('photoCaption');
  const pref = 'oregon-genera-auto-photo';
  try { auto.checked = localStorage.getItem(pref) === 'yes'; } catch {}
  let current, active, deferred, nextAllowed = 0;
  const cache = new Map();
  const normalize = s => s.toLowerCase().replace(/×\s*/g,'').trim();
  const license = code => code === 'cc0' ? 'https://creativecommons.org/publicdomain/zero/1.0/'
    : /^cc-by(?:-nc)?(?:-nd|-sa)?$/.test(code) ? 'https://creativecommons.org/licenses/'+code.slice(3)+'/4.0/' : null;

  async function api(path, params, signal) {
    const wait = Math.max(0, nextAllowed - Date.now());
    if(wait) await new Promise(resolve => setTimeout(resolve, wait));
    if(signal.aborted) throw Error('Cancelled');
    nextAllowed = Date.now()+1100;
    const response = await fetch('https://api.inaturalist.org/v1/'+path+'?'+new URLSearchParams(params),
      {signal,referrerPolicy:'no-referrer',credentials:'omit'});
    if(!response.ok) throw Error('Photo service unavailable');
    return (await response.json()).results;
  }
  function candidate(p, name) {
    if(!p || !license(p.license_code) || !p.attribution || !Number.isInteger(p.id)) return;
    const url = p.medium_url || p.url?.replace('/square.', '/medium.');
    if(!url || !/^https:\/\/(?:static\.inaturalist\.org|inaturalist-open-data\.s3\.amazonaws\.com)\/photos\//.test(url)) return;
    return {url, name, id:p.id, credit:p.attribution, code:p.license_code};
  }
  async function lookup(card, signal) {
    if(cache.has(card.example)) return cache.get(card.example);
    for(const name of [card.example, card.genus]) {
      const genus = name===card.genus;
      const taxa = await api('taxa',{q:name,iconic_taxa:'Plantae',per_page:20},signal);
      const taxon = taxa.find(t=>t.iconic_taxon_name==='Plantae' && t.is_active!==false &&
        normalize(t.name)===normalize(name) && (genus ? t.rank==='genus' : ['species','hybrid','subspecies','variety','form'].includes(t.rank)));
      if(!taxon) continue;
      const featured = candidate(taxon.default_photo,taxon.name);
      if(featured) return featured;
      const observations = await api('observations',{taxon_id:taxon.id,quality_grade:'research',
        photos:true,photo_license:'cc0,cc-by,cc-by-sa,cc-by-nc,cc-by-nc-sa',order_by:'votes',per_page:8},signal);
      for(const obs of observations) {
        const label = obs.taxon?.name;
        if(!label || !normalize(label).startsWith(normalize(name)+' ') && normalize(label)!==normalize(name)) continue;
        for(const p of obs.photos || []) {
          const match = candidate(p,label);
          if(match) return match;
        }
      }
    }
  }
  function hide() {
    active?.abort();
    active=null;
    panel.hidden=caption.hidden=true;
    holder.replaceChildren();
    status.textContent='';
    toggle.textContent='Show photo';
    toggle.setAttribute('aria-expanded','false');
  }
  async function show() {
    if(!current || active) return;
    const card=current, request=active=new AbortController();
    panel.hidden=false;
    toggle.textContent='Hide photo';
    toggle.setAttribute('aria-expanded','true');
    status.textContent='Looking for a photo on iNaturalist…';
    const timer=setTimeout(()=>request.abort(),20000);
    try {
      const p=await lookup(card,request.signal);
      if(active!==request) return;
      if(!p) {
        status.textContent='No matching Creative Commons photo found for '+card.genus+'.';
        return;
      }
      const img=document.createElement('img');
      img.alt='Representative plant · '+p.name;
      img.referrerPolicy='no-referrer';
      await new Promise((resolve,reject)=>{
        img.onload=resolve;
        img.onerror=reject;
        request.signal.addEventListener('abort',reject,{once:true});
        img.src=p.url;
      });
      if(active!==request) return;
      cache.set(card.example,p);
      el('photoName').textContent=p.name===card.genus ? p.name+' (genus example)' : p.name;
      el('photoCredit').href='https://www.inaturalist.org/photos/'+p.id;
      el('photoCredit').textContent='iNaturalist · '+p.credit;
      el('photoLicense').href=license(p.code);
      el('photoLicense').textContent=p.code.toUpperCase().replaceAll('-',' ');
      holder.replaceChildren(img);
      status.textContent='';
      caption.hidden=false;
    } catch {
      if(active!==request) return;
      cache.delete(card.example);
      status.textContent='Photo unavailable. Check your connection or keep practicing without it.';
    } finally { clearTimeout(timer); }
  }
  toggle.onclick=()=>panel.hidden ? show() : hide();
  auto.onchange=()=>{
    try { localStorage.setItem(pref,auto.checked?'yes':'no'); } catch {}
    if(auto.checked) show();
  };
  return {
    setCard(card,browsing) {
      if(current===card && card) return;
      hide();
      current=card;
      deferred=browsing;
      if(auto.checked && !deferred) show();
    },
    resume() {
      if(deferred && auto.checked) show();
      deferred=false;
    }
  };
})();

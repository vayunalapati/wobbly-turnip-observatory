'use strict';
const data=JSON.parse(document.getElementById('data').textContent);
const el=id=>document.getElementById(id);
const taipei=el('app').dataset.source==='google';
let recommended=taipei;
const foodFields=['food','visits','posts','spend'];
const tabelog=el('app').dataset.source==='tabelog';
const sourceScore=r=>tabelog?r.tabelog_rating:r.infatuation_rating;
const reviewCount=r=>tabelog?r.tabelog_reviews:r.google_reviews;
const filterScore=r=>tabelog?r.tabelog_rating:r.google_rating;

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Normalize once per listing during the first text search.
const searchCache=new WeakMap();
const normalizeSearch=value=>value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’']/g,'').replace(/臺/g,'台');
function matchesSearch(r,q){
  if(!searchCache.has(r)){
    const fields=[r.name,...r.shop_types,r.cuisine==='Bakery/Cafe'?'':r.cuisine,r.neighborhood,r.city,r.address,r.google_name,r.local_address,r.borough,r.ifoodie?.name,...(r.ifoodie?.categories||[])];
    searchCache.set(r,normalizeSearch(fields.join(' ')));
  }
  return searchCache.get(r).includes(q);
}
const ids=['shop-type','q','scope','rating','price','google','min','reviews','max-reviews',...(taipei?['max-rating',...foodFields.flatMap(k=>[k+'-min',k+'-max'])]:[]),'sort',...(el('borough')?['borough']:[])];
const defaults=Object.fromEntries(ids.map(id=>[id,el(id).value]));
const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
const duration=()=>reducedMotion.matches?0:350;
const pageSize=50;
let visibleRows=[],page=0,selectedId=null,searchTimer=null;
let map=null,maplibre=null,mapReady=false,mapPromise=null,mapSignature=null,popup=null;
const located=r=>Number.isFinite(r.latitude)&&Number.isFinite(r.longitude);
const metric=el('app').dataset.unit==='km';
const unit=metric?'km':'mi', metersPerUnit=metric?1000:1609.344;
const radii=metric?[0.5,1,2,5,10,25]:[0.25,0.5,1,2,5,10,25];
const defaultRadius=String(metric?2:1);
const distances=new Map();
let origin=null, pending=false, requestNumber=0, previousSort, focusArea=false;
const quickTypes=taipei?['Taiwanese','Beef noodles','Braised pork rice','Dumplings','Hot pot','Breakfast','Street food','Bubble tea','Café','Bakery','Ramen','Vegetarian']:['Bakery','Bar','Café','Dessert','Pizza','Ramen','Sushi','Tacos'];
function updateTypes(rows,selected){
  const counts=new Map();
  for(const r of rows)for(const type of r.shop_types)counts.set(type,(counts.get(type)||0)+1);
  if(selected!=='all'&&!counts.has(selected))counts.set(selected,0);
  const options=types=>types.map(t=>`<option value="${esc(t)}">${esc(t)} (${counts.get(t)})</option>`).join('');
  const group=(title,types)=>types.length?`<optgroup label="${title}">${options(types)}</optgroup>`:'';
  const select=el('shop-type');
  const choices='<option value="all">All types</option>'+
    group('Quick picks',quickTypes.filter(t=>counts.has(t)))+
    group('More types and cuisines',[...counts.keys()].filter(t=>!quickTypes.includes(t)).sort((a,b)=>a.localeCompare(b)));
  if(choices!==select.innerHTML){
    select.innerHTML=choices;
    select.value=selected;
  }
}
function alignResults(){
  const controls=document.querySelector('.explore-controls');
  if(controls)el('app').style.setProperty('--controls-height',controls.offsetHeight+'px');
}
el('radius').innerHTML=radii.map(n=>`<option value="${n}">Within ${n} ${unit}</option>`).join('')+'<option value="all">Any distance</option>';
el('radius').value=defaultRadius;
function metersBetween(a,b){
  const rad=Math.PI/180;
  const h=Math.sin((a.latitude-b.latitude)*rad/2)**2+
    Math.cos(a.latitude*rad)*Math.cos(b.latitude*rad)*Math.sin((a.longitude-b.longitude)*rad/2)**2;
  return 12742000*Math.asin(Math.min(1,Math.sqrt(h)));
}
function distanceHTML(r){
  if(!distances.has(r))return '';
  const meters=distances.get(r), d=meters/metersPerUnit;
  const label=metric&&meters<1000?(meters<10?'&lt;10':Math.round(meters/10)*10)+' m':
    (d<0.1?'&lt;0.1':d.toFixed(d>=10?0:1))+' '+unit;
  return `<span class="distance" title="Straight-line distance">${label}</span>`;
}
function nearbyControls(message=''){
  el('near-label').textContent=pending?'Cancel':origin?(origin.device?'Near me ×':'Map area ×'):'Near me';
  el('near').setAttribute('aria-pressed',String(!!origin));
  el('near-status').textContent=message;
  el('nearest').hidden=el('nearest').disabled=!origin;
  el('radius').hidden=el('origin-key').hidden=!origin;
  el('list-range').hidden=!!origin;
  el('origin-label').textContent=origin?.device?'Your location':'Search center';
  el('app').dataset.nearby=String(!!origin);
  alignResults();
}
function clearNearby(){
  ++requestNumber;
  pending=false;
  if(el('sort').value==='distance')el('sort').value=previousSort||defaults.sort;
  origin=null;
  distances.clear();
  el('radius').value=defaultRadius;
  nearbyControls();
  if(mapReady)map.getSource('origin').setData(collection([]));
}
function startNearby(latitude,longitude,device,accuracy){
  ++requestNumber;
  pending=false;
  if(el('sort').value!=='distance')previousSort=el('sort').value;
  origin={latitude,longitude,device};
  for(const r of data)if(located(r))distances.set(r,metersBetween(origin,r));
  el('sort').value='distance';
  nearbyControls(accuracy>500?'Location is approximate. Use Search here on the map to refine it.':'');
  refreshArea();
}
function refreshArea(){
  clearSelection();
  focusArea=true;
  render();
  document.querySelector('.table').scrollTop=0;
  const panel=el('app').dataset.view==='map'?document.querySelector('.map-card'):el('restaurant-list');
  panel.scrollIntoView({block:'start'});
}
function locate(){
  if(pending||origin){
    const wasActive=!!origin;
    clearNearby();
    if(wasActive)refreshArea();
    return;
  }
  const request=++requestNumber;
  pending=true;
  nearbyControls('Finding your location…');
  function failed(error){
    if(request!==requestNumber)return;
    pending=false;
    const reason=error?.code===1?'Location blocked. Allow location in your browser settings':error?.code===3?'Location timed out. Try again':'Location unavailable. Try again';
    nearbyControls(reason+' or use Search here on the map.');
  }
  try{
    if(!navigator.geolocation)return failed();
    navigator.geolocation.getCurrentPosition(({coords})=>{
      if(request!==requestNumber)return;
      if(!located(coords))return failed();
      startNearby(coords.latitude,coords.longitude,true,coords.accuracy);
    },failed,{enableHighAccuracy:true,timeout:12000,maximumAge:60000});
  }catch{failed()}
}
function showOrigin(){
  if(!origin)return;
  const {latitude,longitude}=origin;
  const center=[longitude,latitude];
  map.getSource('origin').setData({type:'Point',coordinates:center});
  if(el('radius').value==='all'){
    if(selectedId)return;
    if(visibleRows.length)fitResults();
    else map.easeTo({center,zoom:14,duration:duration()});
    return;
  }
  const dy=Number(el('radius').value)*metersPerUnit/111195;
  const dx=dy/Math.max(.001,Math.cos(latitude*Math.PI/180));
  map.fitBounds([[longitude-dx,latitude-dy],[longitude+dx,latitude+dy]],{padding:42,maxZoom:16,duration:duration()});
}
el('near').addEventListener('click',locate);
el('radius').addEventListener('change',refreshArea);
el('search-here').addEventListener('click',()=>{
  if(!mapReady)return;
  const {lat,lng}=map.getCenter();
  if(el('radius').value==='all')el('radius').value=defaultRadius;
  startNearby(lat,lng,false);
});
const mapRatingLabel=r=>{const rating=recommended?r.ifoodie?.rating:tabelog?r.tabelog_rating:(el('app').dataset.hasScores==='false')?r.google_rating:r.infatuation_rating;return Number.isFinite(rating)?rating.toFixed(tabelog?2:1):'—'};
const collection=rows=>({type:'FeatureCollection',features:rows.filter(located).map(r=>({type:'Feature',geometry:{type:'Point',coordinates:[r.longitude,r.latitude]},properties:{id:r.id,rating_label:mapRatingLabel(r),approximate:!taipei&&!(r.location_source.startsWith('Google')||r.location_source==='Tabelog venue coordinates')}}))});
function detailsHTML(r){if(tabelog)return `<p>${esc(r.address)}</p>${r.location_note?`<p>${esc(r.location_note)}</p>`:''}<p>${esc([r.cuisine,r.neighborhood].filter(Boolean).join(' · '))}</p><p><strong>Dinner:</strong> ${esc(r.dinner_budget?.source_text??'Not listed')} ${esc(r.dinner_price??'')}<br><strong>Lunch:</strong> ${esc(r.lunch_budget?.source_text??'Not listed')} ${esc(r.lunch_price??'')}</p>${r.price_fallback?`<p><strong>${esc(r.price_basis)}:</strong> ${esc(r.price_fallback.source_text)}<br><a href="${esc(r.price_source_url)}" target="_blank" rel="noopener">Price evidence ↗</a></p>`:''}${r.price_note?`<p>${esc(r.price_note)}</p>`:''}<p>Shown tier uses ${esc(r.price_basis??'no available budget')}. Budgets are per person in Japanese yen.</p>${r.location_evidence?`<p>${esc(r.location_evidence)}</p><div class="details-links">${(r.location_evidence_urls||[]).map((url,i)=>`<a href="${esc(url)}" target="_blank" rel="noopener">Location evidence ${i+1} ↗</a>`).join('')}</div>`:''}${r.source_status?`<p><strong>Source status:</strong> ${esc(r.source_status)} — verify the current listing.</p>`:''}<div class="details-links"><a href="${esc(r.tabelog_url)}" target="_blank" rel="noopener">Tabelog listing ↗</a><a href="${esc(r.google_search_url)}" target="_blank" rel="noopener">Search Google Maps ↗</a><a href="${esc(r.source_page)}" target="_blank" rel="noopener">Ranking source ↗</a></div><p>Ratings and budgets checked ${esc((r.source_checked_at||'2026-12-17').slice(0,10))}.${r.location_checked_at?' Location checked '+esc(r.location_checked_at.slice(0,10))+'.':''}</p>`;return `<p>${esc(r.address)}${r.city?', '+esc(r.city):''}</p><p>${esc([r.cuisine,r.neighborhood,r.city].filter(Boolean).join(' · '))}</p><div class="details-links"><a href="${esc(r.infatuation_url)}" target="_blank" rel="noopener">Infatuation review ↗</a><a href="${esc(r.google_url||r.google_search_url)}" target="_blank" rel="noopener">Google Maps ↗</a></div>${r.google_name?`<p><strong>Google match:</strong> ${esc(r.google_name)}<br>${esc(r.google_address)}<br>${esc(r.google_match_evidence)}${r.google_match_source?`<br><a href="${esc(r.google_match_source)}" target="_blank" rel="noopener">Match evidence</a>`:''}</p>`:`<p>${esc(r.google_match_status)}</p>`}<p>Checked ${esc(r.google_checked_at)}</p>`}
function mapsURL(r){
  if(!taipei)return tabelog?r.google_search_url:(r.google_url||r.google_search_url);
  const query=encodeURIComponent(r.name+' '+r.address);
  return 'https://www.google.com/maps/search/?api=1&query='+query+'&query_place_id='+encodeURIComponent(r.id);
}
function ifoodieLink(f){
  return f ? 'https://ifoodie.tw/restaurant/'+encodeURIComponent(f.id) : '';
}
function rankingLink(f){
  if(!f?.rank)return '';
  const page=Math.ceil(f.rank/15);
  const params=[page>1?'page='+page:'',f.explicit?'sortby=rating':''].filter(Boolean).join('&');
  const url='https://ifoodie.tw/best/'+encodeURIComponent('台北市')+'/'+encodeURIComponent(f.keyword)+(params?'?'+params:'');
  return `<a class="list-rank" href="${esc(url)}" target="_blank" rel="noopener" title="Open the iFoodie ${esc(f.order)} list">#${f.rank} · ${esc(f.list)} ↗</a>`;
}
function comparePicks(a,b){
  const x=a.ifoodie,y=b.ifoodie;
  return (x?.rank??Infinity)-(y?.rank??Infinity)||(y?.posts??-1)-(x?.posts??-1)||(y?.rating??-1)-(x?.rating??-1);
}
function taipeiCompare(a,b,sort){
  if(sort==='picks')return comparePicks(a,b);
  if(sort==='budget')return (a.ifoodie?.spend??Infinity)-(b.ifoodie?.spend??Infinity);
  const key=sort==='ifoodie'?'rating':sort==='visits'?'reviews':sort;
  return (b.ifoodie?.[key]??-1)-(a.ifoodie?.[key]??-1);
}
function setDirectory(picks){
  if(picks===recommended)return;
  recommended=picks;
  el('picks').setAttribute('aria-pressed',String(picks));
  el('everywhere').setAttribute('aria-pressed',String(!picks));
  el('pin-source').textContent=picks?'iFoodie /5':'Google /5';
  defaults.sort=picks?'picks':'reviews';
  if(el('sort').value==='distance')previousSort=defaults.sort;
  else el('sort').value=defaults.sort;
  clearSelection();
  mapSignature=null;
  render();
  document.querySelector('.table').scrollTop=0;
}
if(taipei){
  el('picks').addEventListener('click',()=>setDirectory(true));
  el('everywhere').addEventListener('click',()=>setDirectory(false));
}
function foodRanges(){
  const ranges=[];
  for(const field of foodFields){
    const low=el(field+'-min').value,high=el(field+'-max').value;
    if(low!==''||high!=='')ranges.push([field==='food'?'rating':field==='visits'?'reviews':field,low===''?0:+low,high===''?Infinity:+high]);
  }
  return ranges;
}
function matchesFood(r,ranges){
  if(recommended&&!(r.ifoodie?.rank&&r.ifoodie.posts>0))return false;
  return ranges.every(([key,min,max])=>{
    const n=r.ifoodie?.[key];
    return Number.isFinite(n)&&n>=min&&n<=max;
  });
}
const money=f=>f?.spend?'NT$'+f.spend.toLocaleString():'—';
const stars=n=>Number.isFinite(n)?'★ '+n.toFixed(1):'—';
const counted=(n,label)=>Number.isFinite(n)?n.toLocaleString()+' '+label+(n===1?'':'s'):'—';
function taipeiRow(r){
  const url=esc(mapsURL(r)),name=esc(r.name),id=esc(r.id),f=r.ifoodie;
  const local=f&&f.name!==r.name?`<span lang="zh-Hant" class="local-name">${esc(f.name)}</span>`:'';
  const food=f?`<a class="google-score" href="${ifoodieLink(f)}" target="_blank" rel="noopener">${stars(f.rating)}</a>
    <span class="metric-note">${counted(f.posts,'blog post')}</span><span class="metric-note">${counted(f.reviews,'review')}</span>`:'—';
  const links=`<div class="details-links">${f?`<a href="${ifoodieLink(f)}" target="_blank" rel="noopener">iFoodie ↗</a>`:''}<a href="${url}" target="_blank" rel="noopener">Google Maps ↗</a></div>`;
  const meta=[r.borough,...r.shop_types.slice(0,2)].join(' · ');
  return `<tr role="row" id="row-${id}"${r.id===selectedId?' class="selected-row"':''}>
    <td role="cell"><div class="pick-strip">${rankingLink(f)}${f?.spend?`<span>${money(f)}</span>`:''}</div><button class="restaurant-select" data-restaurant="${id}" aria-pressed="${r.id===selectedId}" title="Show ${name} on the map">${name}<span aria-hidden="true">↗</span></button>${local}${distanceHTML(r)}<span class="mobile-meta">${esc(meta)}</span></td>
    <td role="cell"><span class="rating-label">iFoodie</span>${food}</td>
    <td role="cell"><span class="rating-label">Google</span><a class="google-score" href="${url}" target="_blank" rel="noopener">${stars(r.google_rating)}</a><span class="metric-note">${counted(r.google_reviews,'review')}</span></td>
    <td role="cell">${money(f)}</td>
    <td role="cell">${esc(r.shop_types.join(', '))}<span class="metric-note">${esc(r.borough)}</span></td>
    <td role="cell" class="details-cell"><span class="desktop-address">${esc(r.address)}</span><details><summary>Details &amp; links</summary><div>${links}<p>${esc(r.address)}</p><p lang="zh-Hant">${esc(r.local_address)}</p><p>${esc(r.cuisine)}</p>${f?`<p>iFoodie · ${esc(f.categories.join(' · '))}</p><p>Average spend per person · ${money(f)}</p>`:''}</div></details></td>
  </tr>`;
}
function taipeiPopup(r){
  const f=r.ifoodie;
  return `<div class="popup-title">${esc(r.name)}</div><div class="popup-type">${distanceHTML(r)}${esc(r.borough)} · ${esc(r.shop_types.slice(0,2).join(' · '))}</div>
    ${f?`<div class="popup-food">${rankingLink(f)} · ${money(f)}<br>iFoodie ${stars(f.rating)} · ${counted(f.posts,'blog post')}<br>${counted(f.reviews,'iFoodie review')}</div>`:''}
    <div class="popup-food">Google ${stars(r.google_rating)} · ${counted(r.google_reviews,'review')}</div>
    <div class="popup-address">${esc(r.local_address||r.address)}</div>
    <div class="popup-links">${f?`<a href="${ifoodieLink(f)}" target="_blank" rel="noopener">iFoodie ↗</a>`:''}<a href="${esc(mapsURL(r))}" target="_blank" rel="noopener">Google Maps ↗</a><button type="button" data-show-list>Back to list</button></div>`;
}
function rowHTML(r){if(taipei)return taipeiRow(r);if(tabelog)return `<tr role="row" id="row-${esc(r.id)}"${r.id===selectedId?' class="selected-row"':''}><td role="cell">${located(r)?`<button class="restaurant-select" data-restaurant="${esc(r.id)}" aria-pressed="${r.id===selectedId}" title="Show ${esc(r.name)} on the map">${esc(r.name)}<span aria-hidden="true">↗</span></button>`:`<a class="restaurant-select" href="${esc(r.tabelog_url)}" target="_blank" rel="noopener">${esc(r.name)}<span aria-hidden="true">↗</span></a><span class="status">Map location unavailable</span>`}${distanceHTML(r)}<span class="mobile-meta">${esc([...r.shop_types,r.neighborhood].filter(Boolean).join(' · '))}</span>${r.source_status?`<span class="status">${esc(r.source_status)}</span>`:''}<a class="desktop-review" href="${esc(r.tabelog_url)}" target="_blank" rel="noopener">Tabelog listing ↗</a></td><td role="cell"><span class="rating-label">Tabelog /5</span><span class="score">${r.tabelog_rating.toFixed(2)}</span><span class="score-unit">/5</span></td><td role="cell"><span class="rating-label">Price · ${esc(r.price_basis??'unlisted')}</span><span class="score">${esc(r.price??'—')}</span></td><td role="cell"><span class="rating-label">Tabelog reviews</span><span class="score">${r.tabelog_reviews.toLocaleString()}</span></td><td role="cell">${r.tabelog_reviews.toLocaleString()}</td><td role="cell">${esc(r.shop_types.join(', '))}</td><td role="cell">${esc(r.neighborhood)}</td><td role="cell" class="details-cell"><details><summary>Details &amp; links</summary><div>${detailsHTML(r)}</div></details></td></tr>`;return `<tr role="row" id="row-${esc(r.id)}"${r.id===selectedId?' class="selected-row"':''}><td role="cell"><button class="restaurant-select" data-restaurant="${esc(r.id)}" aria-pressed="${r.id===selectedId}" title="Show ${esc(r.name)} on the map">${esc(r.name)}<span aria-hidden="true">↗</span></button>${distanceHTML(r)}<span class="mobile-meta">${esc([...r.shop_types,r.neighborhood||r.city].filter(Boolean).join(' · '))}</span><a class="desktop-review" href="${esc(r.infatuation_url)}" target="_blank" rel="noopener">Infatuation review ↗</a></td><td role="cell"><span class="rating-label">Infatuation /10</span><span class="score">${r.infatuation_rating?.toFixed(1)??'—'}</span><span class="score-unit">/10</span></td><td role="cell"><span class="rating-label">Price</span><span class="score">${esc(r.price??'—')}</span></td><td role="cell"><span class="rating-label">Google /5</span>${r.google_rating===null?'—':`<a class="google-score" href="${esc(r.google_url)}" target="_blank" rel="noopener"><span class="star" aria-hidden="true">★</span>${r.google_rating.toFixed(1)}</a>`}<span class="mobile-review-count">${r.google_reviews===null?'Review count unavailable':r.google_reviews.toLocaleString()+' reviews'}</span>${r.google_match_status!=='Matched'?`<span class="status">${esc(r.google_match_status)}</span>`:''}</td><td role="cell">${r.google_reviews?.toLocaleString()??'—'}</td><td role="cell">${esc(r.shop_types.join(', '))}</td><td role="cell">${esc(r.neighborhood)}<br>${esc(r.city)}</td><td role="cell" class="details-cell"><span class="desktop-address">${esc(r.address)}</span><details><summary>Details &amp; links</summary><div>${detailsHTML(r)}</div></details></td></tr>`}
function renderRows(){const start=page*pageSize;el('body').innerHTML=visibleRows.slice(start,start+pageSize).map(rowHTML).join('')||'<tr><td class="empty" colspan="8">No matching restaurants. Try fewer filters.</td></tr>';document.querySelector('.page-status').textContent=visibleRows.length?`${start+1}–${Math.min(start+pageSize,visibleRows.length)} of ${visibleRows.length.toLocaleString()}`:'No results';el('list-range').textContent=visibleRows.length?`${start+1}–${Math.min(start+pageSize,visibleRows.length)} shown`:'';document.querySelectorAll('[data-page]').forEach(b=>b.disabled=+b.dataset.page<0?page===0:start+pageSize>=visibleRows.length);document.querySelector('.pagination').hidden=visibleRows.length<=pageSize}
function clearSelection(){selectedId=null;popup?.remove();popup=null;if(mapReady)map.getSource('selection').setData(collection([]));document.querySelector('.selected-row')?.classList.remove('selected-row');document.querySelector('.restaurant-select[aria-pressed="true"]')?.setAttribute('aria-pressed','false')}
function render(){
  clearTimeout(searchTimer);
  const type=el('shop-type').value;
  const ranges=taipei?foodRanges():[];
  const maxRating=taipei?el('max-rating').value.trim():'';

  const limit=el('radius').value==='all'?Infinity:Number(el('radius').value)*metersPerUnit;
  const q=normalizeSearch(el('q').value).trim(),scope=el('scope').value,rating=el('rating').value,price=el('price').value,google=el('google').value,min=+el('min').value,reviews=+el('reviews').value,maxReviews=el('max-reviews').value.trim(),sort=el('sort').value;visibleRows=data.filter(r=>
    (!taipei||matchesFood(r,ranges))&&
    (maxRating===''||(r.google_rating!==null&&r.google_rating<=+maxRating))&&
    (!origin||distances.get(r)<=limit)&&
    (scope==='all'||(scope==='city'?r.is_city:!r.is_city))&&(!el('borough')||el('borough').value==='all'||r.borough===el('borough').value)&&(rating==='all'||(rating==='rated'?sourceScore(r)!==null:sourceScore(r)===null))&&(price==='all'||(price==='missing'?r.price===null:tabelog?r.price!==null&&r.price.length<=price.length:r.price===price))&&(google==='all'||(google==='complete'?r.google_rating!==null&&r.google_reviews!==null:r.google_rating===null||r.google_reviews===null))&&(!min||(filterScore(r)!==null&&filterScore(r)>=min))&&(!reviews||(reviewCount(r)!==null&&reviewCount(r)>=reviews))&&(maxReviews===''||(reviewCount(r)!==null&&reviewCount(r)<=+maxReviews))&&(!q||matchesSearch(r,q)));
  updateTypes(visibleRows,type);
  if(type!=='all')visibleRows=visibleRows.filter(r=>r.shop_types.includes(type));
  visibleRows.sort((a,b)=>{const diff=taipei&&['picks','budget','ifoodie','posts','visits'].includes(sort)?taipeiCompare(a,b,sort):sort==='distance'?distances.get(a)-distances.get(b):sort==='name'?a.name.localeCompare(b.name):sort==='price'?(a.price?.length??99)-(b.price?.length??99):sort==='google'?(b.google_rating??-1)-(a.google_rating??-1):sort==='reviews'?(reviewCount(b)??-1)-(reviewCount(a)??-1):(sourceScore(b)??-1)-(sourceScore(a)??-1);return diff||(taipei&&sort==='reviews'?(b.google_rating??-1)-(a.google_rating??-1):0)||a.name.localeCompare(b.name)});if(selectedId&&!visibleRows.some(r=>r.id===selectedId))clearSelection();const active=ids.filter(id=>!['q','sort'].includes(id)&&el(id).value!==defaults[id]).length;el('filter-count').textContent=active?String(active):'';el('count').textContent=visibleRows.length.toLocaleString()+' '+(visibleRows.length===1?'place':'places');el('active-type').textContent=type==='all'?'':type;
  el('apply-filters').textContent='Show '+visibleRows.length.toLocaleString()+' '+(visibleRows.length===1?'place':'places');page=0;renderRows();updateMap();
  if(origin&&!visibleRows.length)el('body').innerHTML='<tr><td class="empty" colspan="8">No matches in this area. Increase the radius, change filters or switch cities.</td></tr>';
}
function updateMap(){if(!mapReady||el('app').dataset.view!=='map')return;if(focusArea){
    focusArea=false;
    if(origin)showOrigin();
    else if(!selectedId)fitResults();
  }
  const signature=visibleRows.map(r=>r.id).sort().join(',');if(signature===mapSignature)return;mapSignature=signature;map.getSource('restaurants').setData(collection(visibleRows));const points=visibleRows.filter(located);el('map-status').textContent=points.length?points.length.toLocaleString()+(points.length<visibleRows.length?' of '+visibleRows.length.toLocaleString():'')+' '+(points.length===1?'location':'locations'):origin?'No matches · Try a larger radius':'No matching locations';if(selectedId){const r=visibleRows.find(r=>r.id===selectedId);map.getSource('selection').setData(collection(r?[r]:[]))}}
function fitResults(){if(!mapReady)return;const points=visibleRows.filter(located);if(!points.length)return;clearSelection();const bounds=new maplibre.LngLatBounds();points.forEach(r=>bounds.extend([r.longitude,r.latitude]));if(origin)bounds.extend([origin.longitude,origin.latitude]);map.fitBounds(bounds,{padding:48,maxZoom:15,duration:duration()})}
async function ensureMap(){if(mapReady){map.resize();updateMap();return map}if(mapPromise)return mapPromise;el('map-status').textContent='Loading map…';el('map').innerHTML='';mapPromise=(async()=>{try{maplibre=await import('https://cdn.jsdelivr.net/npm/maplibre-gl@6.20.0/dist/maplibre-gl.mjs');map=new maplibre.Map({container:'map',style:'https://tiles.openfreemap.org/styles/positron',center:JSON.parse(el('app').dataset.center),zoom:12,maxZoom:19,maxPitch:0,dragRotate:false,renderWorldCopies:false});map.addControl(new maplibre.NavigationControl({showCompass:false}),'bottom-right');await new Promise((resolve,reject)=>{map.once('load',resolve);map.once('error',e=>reject(e.error))});map.addSource('restaurants',{type:'geojson',data:collection([]),cluster:true,clusterMaxZoom:14,clusterRadius:44});map.addLayer({id:'clusters',type:'circle',source:'restaurants',filter:['has','point_count'],paint:{'circle-color':'#2c6648','circle-radius':['step',['get','point_count'],17,100,22,1000,27],'circle-stroke-width':2,'circle-stroke-color':'#ffffff','circle-opacity':.94}});map.addLayer({id:'cluster-labels',type:'symbol',source:'restaurants',filter:['has','point_count'],layout:{'text-field':['get','point_count_abbreviated'],'text-font':['Noto Sans Regular'],'text-size':12},paint:{'text-color':'#fff'}});map.addLayer({id:'points',type:'circle',source:'restaurants',filter:['!',['has','point_count']],paint:{'circle-color':['case',['get','approximate'],'#b58e47','#2c6d4a'],'circle-radius':18,'circle-stroke-width':2,'circle-stroke-color':'#fff'}});map.addLayer({id:'point-ratings',type:'symbol',source:'restaurants',filter:['!',['has','point_count']],layout:{'text-field':['get','rating_label'],'text-font':['Noto Sans Regular'],'text-size':12,'text-allow-overlap':true,'text-ignore-placement':true},paint:{'text-color':'#fff'}});map.addSource('selection',{type:'geojson',data:collection([])});map.addLayer({id:'selected-point',type:'circle',source:'selection',paint:{'circle-color':'#d36b48','circle-radius':20,'circle-stroke-color':'#fff','circle-stroke-width':3}});map.addLayer({id:'selected-rating',type:'symbol',source:'selection',layout:{'text-field':['get','rating_label'],'text-font':['Noto Sans Regular'],'text-size':12,'text-allow-overlap':true,'text-ignore-placement':true},paint:{'text-color':'#fff'}});map.addSource('origin',{type:'geojson',data:collection([])});
  map.addLayer({id:'origin-halo',type:'circle',source:'origin',paint:{'circle-color':'#2376e6','circle-radius':15,'circle-opacity':.2}});
  map.addLayer({id:'origin-dot',type:'circle',source:'origin',paint:{'circle-color':'#2376e6','circle-radius':7,'circle-stroke-width':2,'circle-stroke-color':'#fff'}});
  mapReady=true;mapSignature=null;focusArea=!!origin||!selectedId;updateMap();map.on('click',async e=>{const features=map.queryRenderedFeatures([[e.point.x-12,e.point.y-12],[e.point.x+12,e.point.y+12]],{layers:['selected-point','points','clusters']});const feature=features[0];if(!feature)return;if(feature.properties.cluster_id!==undefined){const signature=mapSignature;const zoom=await map.getSource('restaurants').getClusterExpansionZoom(feature.properties.cluster_id).catch(()=>null);if(zoom!==null&&signature===mapSignature)map.easeTo({center:feature.geometry.coordinates,zoom,duration:duration()})}else selectRestaurant(feature.properties.id)});map.on('mousemove',e=>{map.getCanvas().style.cursor=map.queryRenderedFeatures(e.point,{layers:['points','clusters','selected-point']}).length?'pointer':''});return map}catch(error){mapReady=false;map?.remove();map=null;mapPromise=null;el('map-status').textContent='Map unavailable';el('map').innerHTML='<div class="map-error">The map could not load. You can still browse the list and open Google Maps.<br><button type="button" data-retry-map>Try again</button></div>';return null}})();return mapPromise}
function setView(view){alignResults();el('app').dataset.view=view;document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));if(view==='map'){ensureMap();document.querySelector('.map-card').scrollIntoView({block:'start'})}else{if(selectedId){const index=visibleRows.findIndex(r=>r.id===selectedId);if(index>=0&&page!==Math.floor(index/pageSize)){page=Math.floor(index/pageSize);renderRows()}}el('restaurant-list').scrollIntoView({block:'start'})}}
function popupHTML(r){
  if(taipei)return taipeiPopup(r);
  const ratings=tabelog?`<span>${r.tabelog_rating.toFixed(2)}<small> Tabelog · ${r.tabelog_reviews.toLocaleString()} reviews</small></span>`:`${r.infatuation_rating!==null?`<span>${r.infatuation_rating.toFixed(1)}<small> Infatuation</small></span>`:''}<span>★ ${r.google_rating?.toFixed(1)??'—'}<small> (${r.google_reviews?.toLocaleString()??'—'})</small></span>`;
  return `<div class="popup-title">${esc(r.name)}</div><div class="popup-type">${distanceHTML(r)}${esc(r.shop_types.join(' · '))}</div><div class="popup-address">${esc(r.google_address||[r.address,r.city].filter(Boolean).join(', '))}</div>${r.location_status==='address estimate'?'<p class="popup-address">Approximate address. Google Maps may show nearby places; restaurant profile unverified.</p>':''}<div class="popup-rating">${ratings}<span>${esc(r.price??'')}</span></div><div class="popup-links">${taipei?'':`<a href="${esc(tabelog?r.tabelog_url:r.infatuation_url)}" target="_blank" rel="noopener">${tabelog?'Tabelog':'Review'} ↗</a>`}<a href="${esc(mapsURL(r))}" target="_blank" rel="noopener">${tabelog?'Search Google Maps':'Google Maps'} ↗</a><button type="button" data-show-list>Back to list</button></div>`
}
async function selectRestaurant(id,fromList=false){const r=visibleRows.find(r=>r.id===id);if(!r||!located(r))return;selectedId=id;const rowPage=Math.floor(visibleRows.indexOf(r)/pageSize);if(page!==rowPage){page=rowPage;renderRows()}document.querySelector('.selected-row')?.classList.remove('selected-row');document.querySelector('.restaurant-select[aria-pressed="true"]')?.setAttribute('aria-pressed','false');const row=el('row-'+id);row?.classList.add('selected-row');row?.querySelector('button').setAttribute('aria-pressed','true');if(fromList){setView('map');await ensureMap();if(!mapReady||selectedId!==id)return;map.easeTo({center:[r.longitude,r.latitude],zoom:16,duration:duration()})}if(!mapReady)return;map.getSource('selection').setData(collection([r]));popup?.remove();popup=new maplibre.Popup({closeOnClick:false,focusAfterOpen:false,maxWidth:'280px',offset:24}).setLngLat([r.longitude,r.latitude]).setHTML(popupHTML(r)).addTo(map)}
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.maplibregl-popup')){popup?.remove();popup=null}},true);
el('open-filters').addEventListener('click',()=>el('filters').showModal());
el('close-filters').addEventListener('click',()=>el('filters').close());
el('apply-filters').addEventListener('click',()=>{render();el('filters').close()});
el('reset-filters').addEventListener('click',()=>{if(origin)focusArea=true;clearNearby();ids.forEach(id=>el(id).value=defaults[id]);render()});
el('city-picker').addEventListener('change',()=>{window.location.href=el('city-picker').value});
el('fit-map').addEventListener('click',fitResults);
el('body').addEventListener('click',e=>{const b=e.target.closest('[data-restaurant]');if(b)selectRestaurant(b.dataset.restaurant,true)});
el('map').addEventListener('click',e=>{if(e.target.closest('[data-show-list]')){setView('list');el('row-'+selectedId)?.scrollIntoView({block:'center'})}if(e.target.closest('[data-retry-map]'))ensureMap()});
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>setView(b.dataset.view)));
document.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>{clearSelection();page+=+b.dataset.page;renderRows();el('restaurant-list').scrollIntoView({block:'start'})}));
ids.forEach(id=>el(id).addEventListener('input',()=>{if(id==='q'){clearTimeout(searchTimer);searchTimer=setTimeout(render,120)}else render()}));
render();

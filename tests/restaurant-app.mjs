// node tests/restaurant-app.mjs — exercise the production script without network access.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source=fs.readFileSync(new URL('../restaurant-app.js',import.meta.url),'utf8');
for(const [file,datafile] of [['index.html','infatuation-google-restaurants.json'],['nyc.html','infatuation-nyc-google-restaurants.json'],['mexico-city.html','infatuation-mexico-city-google-restaurants.json'],['tokyo.html','tokyo-tabelog-restaurants.json'],['taipei.html','taipei-google-restaurants.json']]){
  const taipei=file==='taipei.html';
  const tokyo=file==='tokyo.html';
  const html=fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
  const payload=JSON.parse(fs.readFileSync(new URL('../'+datafile,import.meta.url),'utf8'));
  const rows=JSON.parse(html.match(/<script id="data" type="application\/json">(.*?)<\/script>/s)[1]);
  assert.deepEqual(rows,JSON.parse(fs.readFileSync(new URL('../'+datafile,import.meta.url),'utf8')).restaurants);
  const nodes=new Map(),documentListeners={};
  const node=(id,value='')=>({id,value,textContent:'',innerHTML:'',dataset:{},listeners:{},open:false,addEventListener(type,fn){this.listeners[type]=fn},setAttribute(){},scrollIntoView(){},showModal(){this.open=true},close(){this.open=false},classList:{add(){},remove(){}},querySelector(){return node('button')}});
  for(const match of html.matchAll(/\bid="([^"]+)"/g))nodes.set(match[1],node(match[1]));
  for(const match of html.matchAll(/<input\b[^>]*\bid="([^"]+)"[^>]*>/g))nodes.get(match[1]).value=match[0].match(/\bvalue="([^"]*)"/)?.[1]??'';
  for(const match of html.matchAll(/<select\b[^>]*\bid="([^"]+)"[^>]*>(.*?)<\/select>/gs)){
    const options=[...match[2].matchAll(/<option\b([^>]*)>(.*?)<\/option>/gs)];
    if(!options.length)continue;
    const selected=options.find(m=>/\bselected\b/.test(m[1]))??options[0];
    nodes.get(match[1]).value=selected[1].match(/\bvalue="([^"]*)"/)?.[1]??selected[2];
  }
  nodes.get('data').textContent=JSON.stringify(rows);
  nodes.get('app').dataset.source=tokyo?'tabelog':taipei?'google':undefined;
  nodes.get('app').dataset.unit=html.match(/data-unit="([^"]+)"/)[1];
  nodes.get('app').dataset.hasScores=html.match(/data-has-scores="([^"]+)"/)[1];
  nodes.get('app').dataset.center=html.match(/data-center='([^']+)'/)[1];
  const pager=[-1,1].map(n=>Object.assign(node('pager'),{dataset:{page:String(n)}}));
  const views=['list','map'].map(view=>Object.assign(node('view'),{dataset:{view}}));
  const status=node('status'),pagination=node('pagination'),mapCard=node('map-card'),table=node('table');
  const ctx={console,setTimeout:fn=>{fn();return 0},clearTimeout(){},window:{location:{},matchMedia:()=>({matches:true})},document:{addEventListener(type,fn){documentListeners[type]=fn},getElementById(id){if(!nodes.has(id)&&id.startsWith('row-'))nodes.set(id,node(id));return nodes.get(id)},querySelectorAll:s=>s==='[data-page]'?pager:s==='[data-view]'?views:[],querySelector:s=>s==='.table'?table:s==='.page-status'?status:s==='.pagination'?pagination:s==='.map-card'?mapCard:null}};
  vm.createContext(ctx);vm.runInContext(source,ctx);
  if(taipei){
    const featured=rows.filter(r=>r.ifoodie?.rank&&r.ifoodie.posts>0);
    const n=()=>Number(nodes.get('count').textContent.split(' ')[0].replaceAll(',',''));
    const set=(id,value)=>{nodes.get(id).value=value;nodes.get(id).listeners.input()};
    assert.equal(featured.length,payload.ifoodie.recommended);
    assert.equal(n(),featured.length);
    assert.equal(new Set(featured.map(r=>r.borough)).size,12);
    assert.equal(new Set(featured.map(r=>r.ifoodie.id)).size,featured.length);
    assert.equal(nodes.get('sort').value,'picks');
    assert.ok(vm.runInContext('visibleRows.every((r,i,a)=>!i||comparePicks(a[i-1],r)<=0)',ctx));
    ctx.pickFood=featured.find(r=>r.ifoodie.rating);
    assert.equal(vm.runInContext('mapRatingLabel(pickFood)',ctx),ctx.pickFood.ifoodie.rating.toFixed(1));
    assert.match(vm.runInContext('popupHTML(pickFood)',ctx),/ifoodie.tw\/restaurant/);
    assert.match(nodes.get('body').innerHTML,/ifoodie.tw\/best/);
    set('food-min','4');set('food-max','4.8');set('spend-max','600');set('posts-min','3');set('visits-min','4');set('reviews','100');
    const filtered=featured.filter(({ifoodie:f,google_reviews:g})=>f.rating>=4&&f.rating<=4.8&&f.spend>0&&f.spend<=600&&f.posts>=3&&f.reviews>=4&&g>=100);
    assert.ok(filtered.length>0);assert.equal(n(),filtered.length);
    set('sort','budget');assert.ok(vm.runInContext('visibleRows.every((r,i,a)=>!i||a[i-1].ifoodie.spend<=r.ifoodie.spend)',ctx));
    nodes.get('reset-filters').listeners.click();assert.equal(n(),featured.length);
    set('q','劉山東');assert.ok(n()>0);assert.match(nodes.get('body').innerHTML,/Liu Shan Dong/);
    nodes.get('reset-filters').listeners.click();
    nodes.get('everywhere').listeners.click();
    assert.equal(n(),rows.length);
  }
  const rated=rows.find(r=>Number.isFinite(r.latitude)&&Number.isFinite(r.longitude)&&Number.isFinite(tokyo?r.tabelog_rating:(taipei||file==='mexico-city.html')?r.google_rating:r.infatuation_rating));
  ctx.rated=rated;
  const expectedLabel=(tokyo?rated.tabelog_rating:(taipei||file==='mexico-city.html')?rated.google_rating:rated.infatuation_rating).toFixed(tokyo?2:1);
  assert.equal(vm.runInContext('collection([rated]).features[0].properties.rating_label',ctx),expectedLabel);
  ctx.unrated={...rated,tabelog_rating:null,infatuation_rating:null,google_rating:null};assert.equal(vm.runInContext('mapRatingLabel(unrated)',ctx),'—');
  if(tokyo){
    for(const r of rows){const query=new URL(r.google_search_url).searchParams.get('query');assert.ok(query.includes(r.name));assert.doesNotMatch(query,/^-?\d+\.\d+,\s*-?\d+\.\d+$/);assert.equal(r.google_url,undefined)}
    ctx.staleLink={...rated,google_url:'https://www.google.com/maps/search/?api=1&query=35.66,139.75'};
    assert.ok(vm.runInContext('popupHTML(staleLink)',ctx).includes(rated.google_search_url.replaceAll('&','&amp;')));assert.ok(!vm.runInContext('popupHTML(staleLink)',ctx).includes('query=35.66,139.75'));
  }
  for(const r of rows){const url=new URL(taipei?ctx.mapsURL(r):r.google_url||r.google_search_url);if(taipei){assert.equal(url.searchParams.get('query_place_id'),r.id);assert.ok(url.searchParams.get('query').includes(r.name))}assert.equal(url.protocol,'https:');assert.equal(url.hostname,'www.google.com');assert.ok(url.searchParams.get('query'));assert.doesNotMatch(url.searchParams.get('query'),/^-?\d+\.\d+,\s*-?\d+\.\d+$/)}
  const count=()=>Number(nodes.get('count').textContent.split(' ')[0].replaceAll(',',''));
  const displayed=()=>[...nodes.get('body').innerHTML.matchAll(/<tr role="row" id="row-([^"]+)"/g)].map(m=>m[1]);
  const input=(id,value)=>{nodes.get(id).value=value;nodes.get(id).listeners.input()};
  const reset=()=>nodes.get('reset-filters').listeners.click();
  const scope=rows.filter(r=>file!=='nyc.html'||r.is_city);
  assert.equal(count(),scope.length);assert.equal(displayed().length,50);
  const first=displayed();pager[1].listeners.click();assert.match(status.textContent,/^51–100/);assert.ok(!displayed().some(id=>first.includes(id)));pager[0].listeners.click();assert.deepEqual(displayed(),first);
  input('reviews','100');input('max-reviews','500');assert.equal(count(),scope.filter(r=>(tokyo?r.tabelog_reviews:r.google_reviews)!==null&&(tokyo?r.tabelog_reviews:r.google_reviews)>=100&&(tokyo?r.tabelog_reviews:r.google_reviews)<=500).length);
  input('reviews','501');assert.equal(count(),0);input('reviews','0');input('max-reviews','0');assert.equal(count(),scope.filter(r=>(tokyo?r.tabelog_reviews:r.google_reviews)===0).length);
  input('max-reviews','');assert.equal(count(),scope.length);input('q','zzzz-no-such-restaurant');assert.equal(count(),0);assert.match(nodes.get('body').innerHTML,/No matching/);reset();assert.equal(count(),scope.length);
  nodes.get('open-filters').listeners.click();assert.equal(nodes.get('filters').open,true);nodes.get('close-filters').listeners.click();assert.equal(nodes.get('filters').open,false);
  if(nodes.has('borough')){const area=file==='nyc.html'?'Brooklyn':taipei?'Daan':'Roma';input('borough',area);assert.equal(count(),scope.filter(r=>r.borough===area).length);reset()}
  if(taipei){
    assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
    assert.equal(new Set(rows.map(r=>r.borough)).size,12);
    assert.equal(vm.runInContext('collection(data).features.length',ctx),rows.length);
    assert.equal(nodes.get('sort').value,'reviews');
    assert.ok(vm.runInContext('visibleRows.every((r,i,a)=>!i||(a[i-1].google_reviews??-1)>=(r.google_reviews??-1))',ctx));
    assert.doesNotMatch(vm.runInContext('popupHTML(rated)',ctx),/undefined|Infatuation/);
    assert.match(nodes.get('body').innerHTML,/Google Maps/);
    input('q','台北市大安區');assert.ok(count()>0);const daanCount=count();
    input('q','臺北市大安區');assert.equal(count(),daanCount);reset();
    input('min','4.2');input('max-rating','4.6');input('reviews','500');input('max-reviews','2000');
    const expected=rows.filter(r=>r.google_rating>=4.2&&r.google_rating<=4.6&&r.google_reviews>=500&&r.google_reviews<=2000);
    assert.ok(expected.length);assert.equal(count(),expected.length);
    assert.ok(displayed().every(id=>expected.some(r=>r.id===id)));
    input('max-rating','4.1');assert.equal(count(),0);reset();
    input('google','complete');assert.equal(count(),payload.rated);
    input('google','missing');assert.equal(count(),rows.length-payload.rated);reset();
    input('sort','google');assert.ok(vm.runInContext('visibleRows.every((r,i,a)=>!i||(a[i-1].google_rating??-1)>=(r.google_rating??-1))',ctx));
    reset();assert.equal(nodes.get('sort').value,'reviews');
  }
  if(tokyo){
    assert.ok(rows.length>=1700);assert.equal(payload.coverage.complete,true);assert.equal(payload.coverage.areas_completed,31);assert.equal(new Set(payload.coverage.areas.map(a=>a.area)).size,31);assert.ok(payload.coverage.areas.every(a=>a.complete&&a.lowest_score<3.7));assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
    assert.ok(rows.every(r=>r.tabelog_rating>=3.7&&r.tabelog_rating<=5&&r.infatuation_rating===null&&r.google_rating===null));
    input('min','4.01');assert.equal(count(),rows.filter(r=>r.tabelog_rating>4).length);assert.equal(count(),payload.coverage.above_four);reset();
    assert.match(html,/Max price/);
    for(const price of ['$','$$','$$$','$$$$']){input('price',price);assert.equal(count(),rows.filter(r=>r.price!==null&&r.price.length<=price.length).length)}reset();
    input('q','Shimbashi Hoshino');assert.equal(count(),1);assert.ok(nodes.get('body').innerHTML.includes(rows.find(r=>r.name==='Shimbashi Hoshino').tabelog_rating.toFixed(2)));assert.match(nodes.get('body').innerHTML,/JPY 60,000 - JPY 79,999/);assert.match(nodes.get('body').innerHTML,/Tabelog reviews/);assert.doesNotMatch(nodes.get('body').innerHTML,/Infatuation \/10|Google \/5/);reset();
    assert.doesNotMatch(html,/class="view-switch" hidden/);
    assert.ok(rows.some(r=>Number.isFinite(r.latitude)&&Number.isFinite(r.longitude)));
    assert.equal(payload.map_coverage.located,rows.filter(r=>r.latitude!==null).length);assert.equal(payload.map_coverage.checked,rows.length);
    assert.equal(vm.runInContext('collection(data).features.length',ctx),payload.map_coverage.located);
    assert.equal(vm.runInContext('collection(data).features.filter(f=>f.properties.approximate).length',ctx),2);
    ctx.unmapped=rows.find(r=>r.latitude===null);if(ctx.unmapped){assert.match(vm.runInContext('rowHTML(unmapped)',ctx),/Map location unavailable/);assert.doesNotMatch(vm.runInContext('rowHTML(unmapped)',ctx),/data-restaurant=/)}
    assert.ok(rows.filter(r=>r.latitude!==null).every(r=>r.latitude>=20&&r.latitude<=37&&r.longitude>=138&&r.longitude<=154));
    assert.equal(rows.filter(r=>r.location_source==='Tabelog venue coordinates'&&r.location_source_url===r.tabelog_url).length,1716);
    assert.equal(rows.filter(r=>r.location_source==='Google matched listing').length,7);assert.equal(rows.filter(r=>r.location_source==='Public address geocode (approximate)').length,2);
    ctx.estimate=rows.find(r=>r.location_status==='address estimate');assert.match(vm.runInContext('popupHTML(estimate)',ctx),/Approximate address.*profile unverified/);
    assert.equal(rows.filter(r=>r.price===null).length,1);assert.equal(rows.filter(r=>r.price_fallback).length,5);
    for(const id of ['13006970','13008704','13240670'])assert.equal(rows.find(r=>r.id===id).price,'$');assert.equal(rows.find(r=>r.id==='13219503').price,'$$$$');
    input('price','missing');assert.equal(count(),1);assert.match(nodes.get('body').innerHTML,/Bar P.M.9/);reset();
    console.log(file+': cutoff, source labels, budgets, tiers, score and review filters passed');
  }
  assert.ok(rows.every(r=>r.shop_types.length&&r.shop_types.every(t=>t.trim())));
  for(const type of ['Bakery','Ramen']){
    const expected=scope.filter(r=>r.shop_types.includes(type));
    assert.ok(expected.length>0);
    input('shop-type',type);assert.equal(count(),expected.length);
    assert.ok(displayed().every(id=>expected.some(r=>r.id===id)));
    reset();
  }
  if(tokyo){
    assert.ok(rows.filter(r=>r.cuisine==='Bread').every(r=>r.shop_types.includes('Bakery')));
    assert.ok(rows.filter(r=>r.cuisine==='Ramen').every(r=>r.shop_types.includes('Ramen')&&!r.shop_types.includes('Bakery')));
  }
  let cameraMoves=0,sourceUpdates=0,selectedData,originData,points;
  const bakery=scope.find(r=>r.shop_types.includes('Bakery'));
  ctx.fakeMap={getCenter:()=>({lat:bakery.latitude,lng:bakery.longitude}),resize(){},easeTo(){cameraMoves++},fitBounds(){cameraMoves++},getSource:id=>({setData(value){if(id==='restaurants'){sourceUpdates++;points=value}else if(id==='origin')originData=value;else selectedData=value}})};
  ctx.fakeLib={Popup:class{remove(){}setLngLat(){return this}setHTML(){return this}addTo(){return this}},LngLatBounds:class{extend(){return this}}};
  vm.runInContext("map=fakeMap;maplibre=fakeLib;mapReady=true;mapSignature=null;el('app').dataset.view='map';updateMap()",ctx);
  assert.equal(sourceUpdates,1);
  if(taipei){
    nodes.get('picks').listeners.click();assert.equal(points.features.length,payload.ifoodie.recommended);
    input('posts-min','2');assert.equal(points.features.length,count());reset();
    nodes.get('everywhere').listeners.click();assert.equal(points.features.length,rows.length);assert.equal(cameraMoves,0);
  }
  const beforeSort=sourceUpdates;input('sort','name');assert.equal(sourceUpdates,beforeSort,'Sorting must not rebuild the map source');assert.equal(cameraMoves,0);
  const pick=vm.runInContext('visibleRows.find((r,i)=>i>=50&&i<100&&located(r)).id',ctx);ctx.pick=pick;
  if(tokyo){assert.match(vm.runInContext('popupHTML(visibleRows.find(r=>r.id===pick))',ctx),/Tabelog/);assert.doesNotMatch(vm.runInContext('popupHTML(visibleRows.find(r=>r.id===pick))',ctx),/Infatuation|undefined/)}
  await vm.runInContext('selectRestaurant(pick)',ctx);
  assert.equal(cameraMoves,0,'Tapping an individual pin must preserve the map view');assert.equal(selectedData.features[0].properties.id,pick);assert.match(status.textContent,/^51–100/);
  await vm.runInContext('selectRestaurant(pick,true)',ctx);assert.equal(cameraMoves,1,'Selecting from the list should focus its location');assert.equal(nodes.get('app').dataset.view,'map');
  const popupBefore=vm.runInContext('popup',ctx),cameraBeforeDismiss=cameraMoves;
  documentListeners.pointerdown({target:{closest:()=>({})}});assert.equal(vm.runInContext('popup',ctx),popupBefore,'Interaction inside the popup must keep it open');
  documentListeners.pointerdown({target:{closest:()=>null}});assert.equal(vm.runInContext('popup',ctx),null,'An outside click must dismiss the popup');assert.equal(cameraMoves,cameraBeforeDismiss,'Dismissing must preserve the map view');assert.equal(vm.runInContext('selectedId',ctx),pick);
  await vm.runInContext('selectRestaurant(pick)',ctx);assert.ok(vm.runInContext('popup',ctx),'A later pin click must open a new popup');
  const cameraBeforeFilter=cameraMoves;input('max-reviews','0');assert.equal(cameraMoves,cameraBeforeFilter,'Filtering must preserve the map view');
  vm.runInContext("setView('list')",ctx);const updatesBeforeList=sourceUpdates;input('max-reviews','');assert.equal(sourceUpdates,updatesBeforeList,'List filtering should avoid map source work');vm.runInContext("setView('map')",ctx);assert.ok(sourceUpdates>updatesBeforeList);assert.equal(cameraMoves,cameraBeforeFilter);
  reset();
  const click=id=>nodes.get(id).listeners.click();
  let success,failure;
  ctx.navigator={geolocation:{getCurrentPosition(ok,fail){success=ok;failure=fail}}};
  click('near');failure({code:1});assert.match(nodes.get('near-status').textContent,/blocked/);
  assert.equal(count(),scope.length);
  click('near');click('near');success({coords:bakery});assert.equal(count(),scope.length,'Cancel must ignore delayed GPS');
  input('shop-type','Bakery');click('near');success({coords:bakery});
  assert.equal(nodes.get('sort').value,'distance');
  assert.ok(count()>0&&count()<scope.length);
  assert.match(nodes.get('body').innerHTML,/class="distance"/);
  assert.equal(points.features.length,count());
  assert.equal(originData.coordinates[0],bakery.longitude);
  const dist=vm.runInContext('visibleRows.map(r=>distances.get(r))',ctx);
  assert.equal(dist[0],0);assert.ok(dist.every((n,i)=>!i||n>=dist[i-1]));
  assert.ok(dist.at(-1)<=(tokyo||(taipei||file==='mexico-city.html')?2000:1609.344));
  assert.ok(Math.abs(vm.runInContext('metersBetween({latitude:0,longitude:0},{latitude:0,longitude:1})',ctx)-111195)<1);
  nodes.get('radius').value='all';nodes.get('radius').listeners.change();
  assert.equal(count(),scope.filter(r=>r.shop_types.includes('Bakery')).length);
  click('near');assert.equal(originData.features.length,0);assert.equal(nodes.get('shop-type').value,'Bakery');
  click('search-here');assert.equal(nodes.get('origin-label').textContent,'Search center');
  assert.equal(originData.coordinates[1],bakery.latitude);
  reset();assert.equal(count(),scope.length);assert.ok(nodes.get('radius').hidden);
  console.log(file+': data preserved; filters, pagination, sheet and map camera behavior passed');
}

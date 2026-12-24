import {academic,amount,signed,normal,compare,peers,permitSeries,csv,mon} from './model.mjs';
const $=id=>document.getElementById(id);
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
const txt=(id,str)=>$(id).textContent=str;
const option=(v,t)=>new Option(t,v);
const params=new URLSearchParams(location.hash.slice(1));
let data,schools,permits,editions,selected,cur,extra=false,checked;
const labels=['Total','Canadian','International','Unreported status'];
function download(name,rows){
 const a=node('a');a.href=URL.createObjectURL(new Blob(['\ufeff',csv(rows)],{type:'text/csv;charset=utf-8'}));a.download='campus-shift-'+name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
function url(){
 const o={school:cur,from:$('start').value,to:$('end').value,edition:selected.sha256.slice(0,16)};
 if($('dli').value!=='')o.row=$('dli').value;
 if($('period').value)o.month=$('period').value;
 const u=new URL(location.href);u.hash=new URLSearchParams(o).toString();$('share').href=u.href;
 history.replaceState(null,'',u.href);
}
function fill(id,items,preferred){
 const el=$(id);el.replaceChildren(...items.map(([key,title])=>option(key,title)));
 if(items.some(([k])=>String(k)===String(preferred)))el.value=preferred;
 el.disabled=!items.length;
}
function findPlaces(){
 const term=normal($('search').value);
 const entries=Object.entries(schools).filter(([k,x])=>normal(x.name+' '+x.region+' '+(data.presets[k]||'')).includes(term)||({250:'kpu',227:'ubc'}[k]===term)).sort((a,b)=>b[1].aggregate-a[1].aggregate||a[1].name.localeCompare(b[1].name));
 fill('place',entries.map(([k,x])=>[k,x.name+(x.aggregate?'':' · '+x.region)]),cur);
 txt('matches',term?entries.length+' matches. '+(entries.length?'Choose a result above.':'Keeping the previous comparison.'):'');
 if(entries.length&&$('place').value!==cur)selectSchool($('place').value,false);
}
function selectSchool(k,clear=true,initial=false){
 if(!schools[k])return;
 cur=k;
 if(clear){$('search').value='';findPlaces()}
 const ys=Object.keys(schools[k].values).filter(y=>schools[k].values[y][0]!=null);
 let end=initial?params.get('to'):$('end').value;
 if(!ys.slice(1).includes(end))end=ys.at(-1);
 fill('end',(ys.length>1?ys.slice(1):ys).map(y=>[y,academic(y)]),end);
 fillStarts(initial?params.get('from'):$('start').value);
 if(ys.length<2)$('start').disabled=true;
 $('permitSearch').value='';
 $('period').value=initial&&Number(params.get('month'))<=12&&Number(params.get('month'))>=0?String(+params.get('month')):'0';
 const match=schools[k].permit;
 let preferred=initial&&params.has('row')?params.get('row'):match;
 findPermits(preferred);
 extra=false;render();
}
function fillStarts(preferred){
 const ys=Object.keys(schools[cur].values).filter(y=>schools[cur].values[y][0]!=null&&+y<+$('end').value);
 fill('start',ys.map(y=>[y,academic(y)]),ys.includes(preferred)?preferred:ys.at(-1));
}
function render(){
 const x=schools[cur], a=$('start').value,b=$('end').value;
 const {start,end,changes,story}=compare(x,a,b);
 txt('placeMeta',(x.aggregate?'Published area total':x.region)+' · Statistics Canada');
 txt('subject',x.name);
 txt('years',a?academic(a)+' to '+academic(b)+' · overall change':'Single available fall');
 txt('change',signed(changes[0]));txt('story',story);
 let warning='';
 if((cur==='227'||cur==='226'||cur==='1')&&[a,b].includes('2024')&&schools['227'].flags['2024']==='E')warning='UBC’s 2024/25 submission is incomplete. Use figures that include UBC with caution.';
 if(cur==='258'&&a<'2024'&&b==='2024')warning='Nunavut Arctic College reported directly in 2024/25 after years of imputed data.';
 if(x.region==='Ontario'&&a&&+a<2015&&+b>=2015)warning='Ontario college reporting changed in 2015/16. Earlier years may have a break in reporting.';
 if(cur==='1'&&a==='2023'&&b==='2024'&&changes[2]===-39585)warning+=' This table shows 39,585 fewer international enrolments. The national release reports 39,582 fewer. Counts are rounded independently.';
 if(x.notes)warning+=' Check the source table for school or area notes '+x.notes.replaceAll(';',', ')+'.';
 $('caution').hidden=!warning;txt('caution',warning.trim());
 const years=data.enrolment.years;
 const top=Math.max(1,...years.flatMap(y=>(x.values[y]||[]).slice(1,3)).filter(Number.isFinite));
 const plot=$('trend');plot.replaceChildren();
 years.forEach(y=>{
  const vals=x.values[y]||[], label=academic(y)+' · Canadian '+amount(vals[1])+' · International '+amount(vals[2]);
  const mark=node('button',null,'mark'+(y==a||y==b?' pick':''));
  mark.title=label;mark.setAttribute('aria-label',label);mark.disabled=vals[0]==null;
  for(let i=1;i<=2;i++){
   const bar=node('i',null,i===1?'can':'abroad');bar.style.height=vals[i]==null?'0':(vals[i]/top*100)+'%';mark.append(bar);
  }
  mark.onclick=()=>{
   if(y===+b)return;
   const lo=Math.min(y,+b),hi=Math.max(y,+b);
   $('end').value=String(hi);fillStarts(String(lo));render();
  };
  plot.append(mark);
 });
 txt('low',academic(years[0]));txt('high',academic(years.at(-1)));
 txt('scale','Bars run from zero to '+amount(top)+' enrolments. Missing counts have no bar. Select an earlier year for the baseline or a later year to move the comparison forward.');
 const h=node('tr');['Status',a?academic(a):'Earlier',academic(b),'Change'].forEach(n=>h.append(node('th',n)));
 $('head').replaceChildren(h);$('body').replaceChildren();
 for(const i of [1,2,3,0]){
  const r=node('tr');r.append(node('th',labels[i]));[amount(start[i]),amount(end[i]),signed(changes[i])].forEach(v=>r.append(node('td',v)));$('body').append(r);
 }
 txt('evidence','Table coordinates '+cur+'.1.1.1.1.[1–4].1 · geography '+x.name+' · all education levels, institution types, registration statuses, fields and genders. The four status codes are total, Canadian, international and unreported.');
 for(const btn of $('examples').children)btn.setAttribute('aria-pressed',String(btn.dataset.id===cur));
 $('csv').onclick=()=>download(cur,[['Area','Province or area','Fall starting year',...labels,'Flag','Edition'],...years.filter(y=>x.values[y]).map(y=>[x.name,x.region,y,...x.values[y],x.flags[y],selected.checked_at])]);
 drawPeers();url();
}
function drawPeers(){
 const x=schools[cur],a=$('start').value,b=$('end').value;
 $('nearby').hidden=!a;if(!a)return;
 txt('peerTitle',x.region==='Canada'?'Across Canada':'Across '+x.region);
 txt('peerScope',x.region+' · '+academic(a)+' to '+academic(b)+' · institutions with both counts in each year and no quality flags.');
 const peer=peers(schools,x.region,a,b,$('sort').value);
 const show=extra?peer:peer.slice(0,6);
 $('peers').replaceChildren();
 for(const row of show){
  const tr=node('tr'),h=node('th'),link=node('button',row.x.name);
  link.onclick=()=>{selectSchool(row.k);$('focus').scrollIntoView()};h.append(link);tr.append(h);
  for(const v of [row.dom,row.int,row.total])tr.append(node('td',signed(v)));
  $('peers').append(tr);
 }
 $('expand').hidden=peer.length<=6;txt('expand',extra?'Show fewer':'Show all');
 txt('peerCount',peer.length?'Showing '+show.length+' of '+peer.length+' matching institutions.':'No comparable schools match this condition.');
}
function findPermits(preferred=null){
 const term=normal($('permitSearch').value);
 const rows=permits.items.map((x,i)=>[i,x]).filter(([,x])=>normal(x.name+' '+x.region).includes(term)).sort((a,b)=>a[1].name.localeCompare(b[1].name));
 fill('dli',rows.map(([i,x])=>[i,x.name+(x.kind==='Total'?' · total':' · '+x.region+' · '+x.kind)]),preferred);
 if(!term&&(preferred==null||!Object.hasOwn(permits.items,preferred))){$('dli').value=''}
 renderPermits();
}
function renderPermits(){
 const field=$('dli'),auto=schools[cur].permit;
 $('pcsv').disabled=field.value==='';
 $('permitChart').replaceChildren();
 if(field.value===''){
  txt('matchNote',field.disabled?'No permit records match the search.':'No single school match. Select a permit record independently below.');
  txt('permitLabel','');txt('permitEvidence','');url();return;
 }
 const item=permits.items[+field.value];
 txt('matchNote',auto===+field.value?'Paired by institution or area name and geography.':'Independent selection. This permit record may refer to a different institution.');
 txt('permitLabel',item.name+' · '+item.region+' · '+item.kind);
 const rows=permitSeries(permits,item,+$('period').value),max=Math.max(1,...rows.map(x=>x.value));
 for(const {label,value,partial} of rows){
  const row=node('div',null,'permitRow'+(partial?' partial':''));
  const track=node('div'),bar=node('i');bar.style.width=(value==null?0:value/max*100)+'%';track.append(bar);
  row.append(node('span',label),track,node('b',value==null?'Hidden':amount(value)));$('permitChart').append(row);
 }
 txt('permitEvidence','First worksheet, row '+item.row+' · permit holders through '+permits.through+'. Hidden means suppressed. Stripes indicate a partial year. Compare the same month across years using Period.');
 $('pcsv').onclick=()=>download('permits-'+item.row,[['School or area','Region','Institution type','Period','Permit holders','Suppressed','Partial year','Captured'],...rows.map(r=>[item.name,item.region,item.kind,r.label,r.value,r.value==null,r.partial,selected.checked_at])]);url();
}
async function load(url){const r=await fetch(url);if(!r.ok)throw Error('Unable to open '+url);return r.json()}
async function openEdition(i,initial){
 $('explorer').hidden=true;
 selected=editions[i];$('edition').value=i;
 data=await load('./data/history/'+selected.file);schools=data.enrolment.places;permits=data.permits;
 txt('status',amount(selected.institutions)+' institutions · Fall '+academic(data.enrolment.years[0])+' to '+academic(selected.academic_year)+' · IRCC through '+permits.through);
 txt('capture','Edition first recorded '+selected.checked_at.slice(0,10)+' UTC · '+amount(selected.permit_rows)+' IRCC institution records. Last successful check '+checked.checked_at.slice(0,10)+' UTC.');
 if(checked.ircc_cached)txt('status',$('status').textContent+' · IRCC unavailable at last attempt. Showing the file checked '+checked.ircc_checked_at.slice(0,10)+'.');
 $('examples').replaceChildren();
 for(const [key,title] of Object.entries(data.presets)){
  const button=node('button',title);button.dataset.id=key;button.onclick=()=>selectSchool(key);$('examples').append(button);
 }
 selectSchool(Object.hasOwn(schools,initial?params.get('school'):cur)?(initial?params.get('school'):cur):'152',true,initial);
 $('explorer').hidden=false;
}
$('share').onclick=async e=>{
 if(e.metaKey||e.ctrlKey||e.shiftKey)return;
 e.preventDefault();
 try{await navigator.clipboard.writeText($('share').href);txt('share','Copied link');setTimeout(()=>txt('share','Copy comparison link'),2500)}
 catch{window.prompt('Copy this link',$('share').href)}
};
for(const a of document.querySelectorAll('header nav a[href^="#"]'))a.onclick=e=>{
 if(e.metaKey||e.ctrlKey||e.shiftKey)return;
 e.preventDefault();$(a.hash.slice(1)).scrollIntoView();
};
function problem(){txt('status','This edition could not be opened. Reload the page or choose another archived edition.');$('explorer').hidden=true}
$('search').oninput=findPlaces;$('place').onchange=()=>selectSchool($('place').value,false);
$('start').onchange=render;$('end').onchange=()=>{fillStarts($('start').value);render()};
$('sort').onchange=()=>{extra=false;drawPeers()};$('expand').onclick=()=>{extra=!extra;drawPeers()};
$('permitSearch').oninput=()=>findPermits($('dli').value);$('dli').onchange=$('period').onchange=renderPermits;
fill('period',[[0,'Annual totals'],...mon.map((m,i)=>[i+1,m+' only'])],0);
$('edition').onchange=()=>openEdition(+$('edition').value,false).catch(problem);
try{
 [editions,checked]=await Promise.all([load('./data/history/index.json'),load('./data/status.json')]);
 editions.reverse();
 fill('edition',editions.map((e,i)=>[i,e.checked_at.slice(0,16).replace('T',' ')+' UTC']),0);
 const i=editions.findIndex(e=>e.sha256.startsWith(params.get('edition')||''));
 await openEdition(Math.max(i,0),i>=0);
 if(i<0)txt('capture','Requested edition unavailable. Showing the latest edition from '+selected.checked_at+'.');
 if(['#permits','#notes'].includes('#'+[...params.keys()][0]))$([...params.keys()][0]).scrollIntoView();
}catch(e){console.error(e);problem()}

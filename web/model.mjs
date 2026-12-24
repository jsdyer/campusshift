export const mon='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
export const academic=y=>y+'/'+String(+y+1).slice(-2);
export const amount=x=>Number.isFinite(x)?x.toLocaleString('en-CA'):'—';
export const signed=x=>(x>0?'+':'')+amount(x);
export const normal=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'');
export function difference(a,b){return Number.isFinite(a)&&Number.isFinite(b)?b-a:null}
export function compare(x,a,b){
 const start=x.values[a]||[], end=x.values[b]||[];
 const changes=Array.from({length:4},(_,i)=>difference(start[i],end[i]));
 const [,can,int]=changes;
 let story='Choose two years with both categories available.';
 if(can!=null&&int!=null){
  if(int<0&&can>0)story='Canadian enrolment gains covered '+(can/-int*100).toLocaleString('en-CA',{maximumFractionDigits:1})+'% of the international decline.';
  else if(int<0)story=can<0?'Both Canadian and international enrolments fell.':'Canadian enrolments held steady while international enrolments fell.';
  else if(int>0)story=can>0?'Both Canadian and international enrolments grew.':can===0?'International enrolments grew while Canadian enrolments held steady.':'International enrolments grew while Canadian enrolments fell.';
  else story='International enrolments held steady.';
 }
 return {start,end,changes,story};
}
export function peers(places,region,a,b,mode) {
 const seq=[];
 for(const [k,x] of Object.entries(places)){
  if(x.aggregate||(region!=='Canada'&&x.region!==region)||x.flags[a]||x.flags[b]) continue;
  const [total,dom,int]=compare(x,a,b).changes;
  if([total,dom,int].includes(null))continue;
  if(mode==='offset'&&!(int<0&&dom>=-int))continue;
  if(mode==='drop'&&int>=0||mode==='gain'&&int<=0||mode==='all'&&total<=0)continue;
  seq.push({k,x,total,dom,int});
 }
 return seq.sort((a,b)=>mode==='all'?b.total-a.total:mode==='gain'?b.int-a.int:a.int-b.int);
}
export function permitSeries(p,item,period) {
 const [year,month]=p.through.split('-').map(Number);
 return p.years.flatMap((y,i)=>{
  if(+period>0&&y===year&&+period>month)return [];
  const partial=period==0&&y===year&&month<12;
  const label=period==0?(partial?'Jan–'+mon[month-1]+' '+y:String(y)):mon[period-1]+' '+y;
  const value=item.values[period==0?i:p.years.length+12*i+Number(period)-1];
  return [{label,value,partial}];
 });
}
export function csv(rows){
 return rows.map(r=>r.map(v=>{
 const text=String(v??'');
 const safe=typeof v==='string'&&/^[\s]*[=+@-]/.test(text)?"'"+text:text;
 return '"'+safe.replaceAll('"','""')+'"';
 }).join(',')).join('\r\n');
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {compare,peers,permitSeries,csv,normal,academic} from '../web/model.mjs';
const item={region:'Nova Scotia',values:{2023:[120,60,60,0],2024:[126,84,42,0]},flags:{}};
test('fall change and coverage allow gains above the loss',()=>{
 const x=compare(item,'2023','2024');
 assert.deepEqual(x.changes,[6,24,-18,0]);
 assert.match(x.story,/133.3%/);
 assert.deepEqual(compare(item,'2021','2024').changes,[null,null,null,null]);
 assert.equal(academic(2024),'2024/25');
});
test('exclude missing and flagged schools, filter by region',()=>{
 const places={a:item,b:{...item,region:'Ontario'},c:{...item,flags:{2024:'E'}},d:{...item,aggregate:true},e:{...item,values:{2023:[100,100,null,0]}}};
 assert.deepEqual(peers(places,'Nova Scotia',2023,2024,'offset').map(r=>r.k),['a']);
 assert.equal(peers(places,'Canada',2023,2024,'drop').length,2);
 assert.equal(peers(places,'Canada',2023,2024,'gain').length,0);
});
test('permits use published totals, identify partial years and skip future months',()=>{
 const p={years:[2025,2026],through:'2026-02'},r={values:[100,15,5,...Array(11).fill(10),null,10]};
 assert.deepEqual(permitSeries(p,r,0).at(-1),{value:15,label:'Jan–Feb 2026',partial:true});
 assert.equal(permitSeries(p,r,1).at(-1).value,null);
 assert.equal(permitSeries(p,r,3).length,1);
 assert.equal(permitSeries(p,r,2).at(-1).value,10);
});
test('accent tolerant search, CSV escaping and missing values',()=>{
 assert.equal(normal('CÉGEP - 2'),'cegep2');
 assert.equal(csv([['=form','ab"cd',null,-5]]),'"\'=form","ab""cd","","-5"');
});

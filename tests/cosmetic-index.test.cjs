const {test}=require('node:test'),assert=require('node:assert/strict'),CI=require('../extension/cosmetic-index.js'),data=require('../extension/rules/easylist-cosmetic.json'),meta=require('../extension/rules/easylist-meta.json');
const doc={querySelector(s){if(s==='bad[')throw Error('Invalid selector');return null;}};
function element({id='',classes=[],matches=()=>false,closest=()=>null,query=()=>null,articles=[]}={}){
 return {id,classList:classes,matches,closest,querySelector:query,querySelectorAll:()=>articles};
}
test('full conservative generic list compiled with no arbitrary 750-selector truncation',()=>{
 assert.ok(data.generic.length>=5000);assert.equal(data.generic.length,meta.genericSelectors);
 const index=CI.build(data.generic,doc);assert.equal(index.size,data.generic.length);
 assert.ok(index.exact>=5000);
 const cls=data.generic.findLast(s=>s.startsWith('.')&&/^\.[A-Za-z_][A-Za-z0-9_-]*$/.test(s)).slice(1);
 assert.ok(index.matches(element({classes:[cls]})));assert.equal(index.matches(element({classes:[cls+'-unrelated']})),false);
});
test('exact ID, class tokens and case-sensitive matches; duplicate selectors removed',()=>{
 const index=CI.build(['.ad-banner','#ad-slot','.ad-banner'],doc);
 assert.equal(index.size,2);assert.ok(index.matches(element({id:'ad-slot'})));assert.ok(index.matches(element({classes:['normal','ad-banner']})));
 for(const e of [element({id:'ad-slot-extra'}),element({classes:['my-ad-banner','Ad-banner']})])assert.equal(index.matches(e),false);
});
test('complex selector fallback and invalid selectors',()=>{
 const index=CI.build(['div > .ad-child','bad['],doc);
 assert.equal(index.size,1);assert.ok(index.matches(element({matches:s=>s==='div > .ad-child'})));
});
test('structural safeguards preserve navigation, forms, downloads and multi-article regions',()=>{
 assert.equal(CI.protectsStructure(element()),false);
 for(const e of [element({matches:()=>true}),element({closest:()=>({})}),element({query:()=>({})}),element({articles:[{},{}]})])assert.equal(CI.protectsStructure(e),true);
});

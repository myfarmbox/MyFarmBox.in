const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../phone-orders/phone-orders.js'), 'utf8');
function node() {
  return {children:[], value:'', textContent:'', append(...items){this.children.push(...items);},
    replaceChildren(...items){this.children=items;}, setAttribute(){},
    scrollIntoView(){this.scrolled=true;}, showModal(){this.open=true;}, close(){this.open=false;}};
}
async function setup() {
  const nodes=new Map(), listeners={}, calls=[];
  const $=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);};
  const catalog=[{name:'Tomato',variants:[{id:'tomato',label:'1 kg',price:10000,net:1,unit:'kg'}]}];
  const draft={id:'PHONE-example-000000',version:1,status:'Draft',at:'2026-12-26T08:00:00Z',payload:{memberId:'member1',address:'Address',lines:[{variant:'tomato',quantity:1,preparation:{peeled:false,chopped:false}}],note:''}};
  let saveError=false, submitError=false, boot;
  const MFB={el:()=>node(),auth:fn=>{boot=fn;},signout(){},api:async(action,data)=>{
    calls.push({action,data});
    if(action==='teamPhoneBoot')return {catalog,drafts:[draft]};
    if(action==='teamPhoneMemberProfile')return {name:'Member',id:'member1',address:'Address',coins:50000,openingReady:true};
    if(action==='teamPhoneSave'){if(saveError)throw Error('Session expired');return {id:data.id,version:data.version+1,status:'Draft'};}
    if(action==='teamPhoneSubmit'){if(submitError)throw Error('Your Coins balance is negative. Load Coins before ordering again.');return {id:data.id,version:1,status:'Submitted',order:'ORDER-1'};}
    throw Error(action);
  }};
  const context=vm.createContext({MFB,document:{getElementById:$},window:{addEventListener:(name,fn)=>listeners[name]=fn},crypto:{randomUUID:()=> 'example-new-000000'},Intl,confirm:()=>true,location:{reload(){}}});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../assets/preparation.js'),'utf8'),context);
  // No preparation controls are needed to exercise persistence and submission.
  context.MFBPreparation.controls=()=>node();
  vm.runInContext(source,context);await boot();$('drafts').children[0].onclick();await Promise.resolve();
  return {$,calls,listeners,failSave:()=>saveError=true,failSubmit:()=>submitError=true};
}
(async()=>{
  const failed=await setup();
  failed.$('note').value='Keep these details';failed.$('note').oninput();failed.failSave();
  await failed.$('submit').onclick();
  assert.ok(!failed.$('review').open,'failed save must not open confirmation');
  assert.match(failed.$('status').textContent,/Draft was not saved.*Session expired/);
  assert.equal(failed.$('note').value,'Keep these details');
  let prevented=false;failed.listeners.beforeunload({preventDefault(){prevented=true;}});
  assert.ok(prevented,'unsaved entries must warn before navigation');
  const blocked=await setup();blocked.failSubmit();
  await blocked.$('submit').onclick();assert.ok(blocked.$('review').open);
  await blocked.$('confirmSubmit').onclick();
  assert.match(blocked.$('status').textContent,/Order was not confirmed.*negative/,'boot must preserve the failure reason');
  assert.ok(blocked.$('editorStatus').scrolled);
  assert.equal(blocked.$('save').disabled,false,'blocked order remains editable');
  const success=await setup();
  await success.$('submit').onclick();await success.$('confirmSubmit').onclick();
  assert.match(success.$('status').textContent,/Order ORDER-1 confirmed/);
  assert.equal(success.calls.filter(c=>c.action==='teamPhoneSubmit').length,1);
  assert.equal(success.$('save').disabled,true);
  console.log('Phone order save failure, navigation protection, blocked submission and success checks passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});

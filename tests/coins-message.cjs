'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const message=require('../assets/coins-message.js');
assert.match(message.build({name:'Priya',amount:250000,coinsAfter:324000}),/₹2,500 and added 2,500 MFB Coins/);
assert.match(message.build({name:'Priya',amount:250000,coinsAfter:-10000}),/after this payment: -100 MFB Coins/);
for(const balance of [null,undefined,'100',NaN])assert.doesNotMatch(message.build({amount:10000,coinsAfter:balance}),/balance/);
for(const amount of [0,-100,null,NaN,1.1])assert.equal(message.build({amount}),'');
class Node{constructor(){this.children=[];this.hidden=false;}append(...ns){this.children.push(...ns);}replaceChildren(){this.children=[];}setAttribute(){}focus(){this.focused=true;}select(){this.selected=true;}}
const host=new Node();let copied;
const ctx=vm.createContext({Intl,MFB:{el:(tag,text)=>Object.assign(new Node(),{tag,textContent:text})},document:{getElementById:()=>host},navigator:{clipboard:{writeText:async text=>{copied=text;}}}});
vm.runInContext(fs.readFileSync(require.resolve('../assets/coins-message.js'),'utf8'),ctx);
(async()=>{const ui=ctx.MFBCoinsMessage;ui.show({name:'Priya',amount:250000});const [summary,preview,copy,status]=host.children[0].children;await copy.onclick();assert.equal(copied,preview.value);assert.match(status.textContent,/Message copied/);ctx.navigator.clipboard.writeText=async()=>{throw Error('denied');};await copy.onclick();assert.equal(preview.selected,true);assert.equal(copy.disabled,false);assert.match(status.textContent,/Copy unavailable/);ui.show({amount:0});assert.equal(host.hidden,true);assert.equal(host.children.length,0);ui.show({amount:10000});ui.clear();assert.equal(host.children.length,0);console.log('Coins messages: amount units, missing/negative balance, zero credit, copy and fallback, sign-out cleanup passed');})().catch(e=>{console.error(e);process.exitCode=1;});

// Requires development-only linkedom.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {parseHTML}=require('linkedom');
function setup(standalone=false){
 const {window}=parseHTML(fs.readFileSync(__dirname+'/../team/index.html','utf8')),events={};
 const browser={matchMedia:()=>({matches:standalone,addEventListener(){}}),addEventListener:(name,callback)=>{events[name]=callback;}};
 vm.runInNewContext(fs.readFileSync(__dirname+'/../assets/team-install.js','utf8'),{window:browser,document:window.document,navigator:{}});
 return {button:window.document.getElementById('installTeamDesk'),help:window.document.getElementById('teamInstallHelp'),close:window.document.getElementById('closeTeamInstallHelp'),events};
}
(async()=>{
 const manual=setup();assert.equal(manual.button.hidden,false);
 assert.equal(manual.button.querySelector('img').getAttribute('src'),'app-icon-192.png');
 await manual.button.onclick();assert.equal(manual.help.hidden,false);assert(manual.help.textContent.includes('In Brave'));
 manual.close.onclick();assert.equal(manual.help.hidden,true);
 const native=setup();let prompts=0,prevented=false;
 native.events.beforeinstallprompt({preventDefault(){prevented=true;},async prompt(){prompts++;},userChoice:Promise.resolve({outcome:'accepted'})});
 assert.equal(prompts,0,'Never open the install prompt without a tap');
 await native.button.onclick();assert.equal(prompts,1);assert.equal(prevented,true);
 native.events.appinstalled();assert.equal(native.button.hidden,true);
 const dismissed=setup();dismissed.events.beforeinstallprompt({preventDefault(){},async prompt(){},userChoice:Promise.resolve({outcome:'dismissed'})});
 await dismissed.button.onclick();assert.equal(dismissed.button.hidden,false);assert.equal(dismissed.help.hidden,false);
 const failed=setup();failed.events.beforeinstallprompt({preventDefault(){},async prompt(){throw Error('Unavailable');}});
 await failed.button.onclick();assert.equal(failed.help.hidden,false);assert.equal(failed.button.disabled,false);
 assert.equal(setup(true).button.hidden,true);
 console.log('Team Desk install checks passed: black icon, Brave help, explicit native prompt, dismissal, errors and installed mode.');
})().catch(error=>{console.error(error);process.exitCode=1;});

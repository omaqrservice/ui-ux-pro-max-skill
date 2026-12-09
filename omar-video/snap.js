const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('file://'+__dirname+'/omar.html');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(800);
const ts=process.argv.slice(2).map(Number);
for(const t of ts){await p.evaluate(t=>seek(t),t);await p.screenshot({path:`/tmp/claude-0/s/271588705764/scratchpad/o_${t}.png`})}
console.log('errors',errs);await b.close()})();

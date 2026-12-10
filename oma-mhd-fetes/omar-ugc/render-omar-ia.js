// node render-omar-ia.js -> omar-ia-1..4.mp4 (4 angles « boosté à l IA ») (1080x1920, 30 i/s, voix off décalée de 0,4 s)
const {chromium}=require('playwright');const fs=require('fs');const {execFileSync}=require('child_process');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920}});
for(const v of (process.env.V||'1,2,3,4').split(',')){
 const out=`/tmp/omar-ia-frames-${v}`;fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
 await p.goto(`file://${__dirname}/omar-ia.html?v=${v}`);await p.evaluate(()=>window.ready);await p.waitForTimeout(400);
 const N=Math.round(await p.evaluate(()=>window.DURATION)*30);
 for(let i=0;i<N;i++){await p.evaluate(t=>seek(t),i/30);await p.screenshot({path:`${out}/f${String(i).padStart(5,'0')}.jpg`,type:'jpeg',quality:92})}
 execFileSync('ffmpeg',['-v','error','-y','-framerate','30','-i',`${out}/f%05d.jpg`,'-i',`${__dirname}/../audio/vo-omar-ia-${v}.mp3`,'-filter_complex','[1:a]adelay=400|400,loudnorm=I=-15:TP=-1.5:LRA=9,aresample=48000,apad[a]','-map','0:v','-map','[a]','-b:a','192k','-c:v','libx264','-preset','slow','-crf','18','-pix_fmt','yuv420p','-c:a','aac','-shortest','-movflags','+faststart',`${__dirname}/omar-ia-${v}.mp4`],{stdio:'inherit'});
 fs.rmSync(out,{recursive:true,force:true});console.log('ok',v,N);}
await b.close();})();

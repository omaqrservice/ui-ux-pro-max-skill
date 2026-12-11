// node render-omahub.js -> omahub-pub.mp4 (1080x1920, 30 i/s, voix off décalée de 2,2 s)
const {chromium}=require('playwright');const fs=require('fs');const {execFileSync}=require('child_process');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920}});
 const out='/tmp/omahub-frames';fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
 await p.goto(`file://${__dirname}/omahub-pub.html`);await p.evaluate(()=>window.ready);await p.waitForTimeout(400);
 const N=Math.round(await p.evaluate(()=>window.DURATION)*30);
 for(let i=0;i<N;i++){await p.evaluate(t=>seek(t),i/30);await p.screenshot({path:`${out}/f${String(i).padStart(5,'0')}.jpg`,type:'jpeg',quality:92})}
 execFileSync('ffmpeg',['-v','error','-y','-framerate','30','-i',`${out}/f%05d.jpg`,'-i',`${__dirname}/../audio/vo-omahub-pub.mp3`,'-filter_complex','[1:a]adelay=2200|2200,loudnorm=I=-15:TP=-1.5:LRA=9,aresample=48000,apad[a]','-map','0:v','-map','[a]','-b:a','192k','-c:v','libx264','-preset','slow','-crf','18','-pix_fmt','yuv420p','-c:a','aac','-shortest','-movflags','+faststart',`${__dirname}/omahub-pub.mp4`],{stdio:'inherit'});
 fs.rmSync(out,{recursive:true,force:true});console.log('ok',N);await b.close();})();

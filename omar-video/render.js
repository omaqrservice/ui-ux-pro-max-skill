// node render.js  -> omar-video-voix.mp4 (1080x1920, 30 i/s, voix off décalée de 0,4 s)
const {chromium}=require('playwright');const fs=require('fs');const {execFileSync}=require('child_process');
const out=process.env.FRAMES||'/tmp/omar-frames';
(async()=>{fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920}});
await p.goto('file://'+__dirname+'/omar.html');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(800);
const D=await p.evaluate(()=>window.DURATION);const N=Math.round(D*30);
for(let i=0;i<N;i++){await p.evaluate(t=>seek(t),i/30);await p.screenshot({path:`${out}/f${String(i).padStart(5,'0')}.jpg`,type:'jpeg',quality:92})}
await b.close();
execFileSync('ffmpeg',['-v','error','-y','-framerate','30','-i',`${out}/f%05d.jpg`,'-i',__dirname+'/vo-omar.mp3','-filter_complex','[1:a]adelay=400|400,loudnorm=I=-15:TP=-1.5:LRA=9,aresample=48000,apad[a]','-map','0:v','-map','[a]','-c:v','libx264','-preset','slow','-crf','18','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',__dirname+'/omar-video-voix.mp4'],{stdio:'inherit'});
console.log('ok',N)})();

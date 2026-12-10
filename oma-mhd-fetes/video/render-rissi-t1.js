// node render-rissi-t1.js -> bande-annonce-noel-de-rissi.mp4 (1080x1920, 30 i/s, voix décalée de 0,5 s)
const {chromium}=require('playwright');const fs=require('fs');const {execFileSync}=require('child_process');
const out=process.env.FRAMES||'/tmp/rissi-t1-frames';
(async()=>{fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920}});
await p.goto('file://'+__dirname+'/rissi-t1-trailer.html');await p.evaluate(()=>window.ready);await p.waitForTimeout(500);
const N=Math.round(await p.evaluate(()=>window.DURATION)*30);
for(let i=0;i<N;i++){await p.evaluate(t=>seek(t),i/30);await p.screenshot({path:`${out}/f${String(i).padStart(5,'0')}.jpg`,type:'jpeg',quality:92})}
await b.close();
execFileSync('ffmpeg',['-v','error','-y','-framerate','30','-i',`${out}/f%05d.jpg`,'-i',__dirname+'/../audio/vo-rissi-t1-trailer.mp3','-filter_complex','[1:a]adelay=500|500,loudnorm=I=-15:TP=-1.5:LRA=9,aresample=48000,apad[a]','-map','0:v','-map','[a]','-c:v','libx264','-preset','slow','-crf','18','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',__dirname+'/bande-annonce-noel-de-rissi.mp4'],{stdio:'inherit'});
console.log('ok',N)})();

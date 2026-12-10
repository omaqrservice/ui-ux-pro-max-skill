// node render-2027-v5.js -> oma-mhd-2026-2027-v5-voix.mp4 (1080x1920, 30 i/s, voix off décalée de 0,6 s)
const {chromium}=require('playwright');const fs=require('fs');const {execFileSync}=require('child_process');
const out=process.env.FRAMES||'/tmp/fetes2027v5-frames';
(async()=>{if(!fs.existsSync(__dirname+'/clip-frames/f0599.jpg')){fs.mkdirSync(__dirname+'/clip-frames',{recursive:true});execFileSync('ffmpeg',['-v','error','-y','-ss','11.0','-t','9.0','-i',__dirname+'/../rush/salon-oma.mp4','-vf','fps=30,scale=1080:1920:flags=lanczos','-q:v','3','-start_number','330',__dirname+'/clip-frames/f%04d.jpg'])}
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920}});
await p.goto('file://'+__dirname+'/fetes-2027-v5.html');await p.evaluate(()=>document.fonts.ready);await p.evaluate(()=>window.ready);await p.waitForTimeout(800);
const N=Math.round(await p.evaluate(()=>window.DURATION)*30);
for(let i=0;i<N;i++){await p.evaluate(t=>seek(t),i/30);await p.evaluate(()=>window.settle&&window.settle());await p.screenshot({path:`${out}/f${String(i).padStart(5,'0')}.jpg`,type:'jpeg',quality:92})}
await b.close();
execFileSync('ffmpeg',['-v','error','-y','-framerate','30','-i',`${out}/f%05d.jpg`,'-i',__dirname+'/../audio/vo-fetes-2027-v4.mp3','-filter_complex','[1:a]adelay=600|600,loudnorm=I=-15:TP=-1.5:LRA=9,aresample=48000,apad[a]','-map','0:v','-map','[a]','-c:v','libx264','-preset','slow','-crf','18','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',__dirname+'/oma-mhd-2026-2027-v5-voix.mp4'],{stdio:'inherit'});
console.log('ok',N)})();

// node earth-render.js [outdir] [step]
// Rend les plans satellite (globe 3D MapLibre + imagerie Esri World Imagery) image par image.
// Les temps sont ceux de la voix off ; l'image n° i correspond au temps vidéo i/30 (voix + 1,6 s).
// Nécessite un serveur local : (cd earth && python3 -m http.server 8765)
const {chromium}=require('playwright');const fs=require('fs');
const OUT=process.argv[2]||'/tmp/noe-earth';const STEP=+(process.argv[3]||1);const O=1.6,FPS=30;
const P={fortaleza:[15.2821,-4.2633],radisson:[15.28386,-4.27618],fleuve:[15.2823,-4.2770],brazza:[15.283,-4.268]};
const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
// t (voix), lon, lat, zoom, pitch, bearing, congo (surlignage du pays)
const PATHS=[
 [[0.25,-18,9,2.2,0,0,0],[1.9,15.0,-1.6,2.75,0,0,1],[2.75,15.2,-2.6,3.9,0,0,1],[4.35,...P.brazza,12.2,35,-8,0],[7.3,...P.fortaleza,18.6,60,-40,0]],
 [[24.9,15.286,-4.270,13.0,40,12,0],[26.7,...P.radisson,18.5,60,-15,0],[29.9,...P.radisson,18.8,62,-45,0],[30.6,...mid(P.radisson,P.fleuve),18.0,58,-52,0],[31.4,...P.fleuve,18.7,62,-60,0],
  [33.3,...P.fleuve,18.9,62,-85,0],[33.95,...mid(P.fleuve,P.fortaleza),16.4,52,-95,0],[34.65,...P.fortaleza,18.5,60,-105,0],[36.2,...P.fortaleza,18.9,62,-125,0]],
];
const ss=x=>x*x*(3-2*x);
// interpolation monotone (Fritsch-Carlson) d'un canal
function mono(ts,vs,t){const n=ts.length;if(t<=ts[0])return vs[0];if(t>=ts[n-1])return vs[n-1];
 const d=[],m=[];for(let i=0;i<n-1;i++)d.push((vs[i+1]-vs[i])/(ts[i+1]-ts[i]));
 for(let i=0;i<n;i++)m[i]=0;
 for(let i=1;i<n-1;i++){if(d[i-1]*d[i]>0){const w1=2*(ts[i+1]-ts[i])+(ts[i]-ts[i-1]),w2=(ts[i+1]-ts[i])+2*(ts[i]-ts[i-1]);m[i]=(w1+w2)/(w1/d[i-1]+w2/d[i])}}
 let i=0;while(t>ts[i+1])i++;const h=ts[i+1]-ts[i],s=(t-ts[i])/h,s2=s*s,s3=s2*s;
 return (2*s3-3*s2+1)*vs[i]+(s3-2*s2+s)*h*m[i]+(-2*s3+3*s2)*vs[i+1]+(s3-s2)*h*m[i+1]}
function camAt(K,t){const ts=K.map(k=>k[0]),ch=j=>mono(ts,K.map(k=>k[j]),t);
 const zoom=ch(3),pitch=ch(4),bearing=ch(5),congo=Math.max(0,Math.min(1,ch(6)))*Math.max(0,Math.min(1,(7-zoom)/2));
 let i=0;while(i<K.length-2&&t>K[i+1][0])i++;const a=K[i],b=K[i+1];
 const s=ss(Math.max(0,Math.min(1,(t-a[0])/(b[0]-a[0]))));
 // le décalage écran vers la cible diminue en douceur, quel que soit le zoom
 const f=Math.pow(2,a[3]-zoom)*(1-s);
 const b3d=0.42*Math.max(0,Math.min(1,(zoom-15.5)/1.5));
 return {lon:b[1]+(a[1]-b[1])*f,lat:b[2]+(a[2]-b[2])*f,zoom,pitch,bearing,congo,b3d}}
(async()=>{fs.mkdirSync(OUT,{recursive:true});
 const br=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const p=await br.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>console.log('ERR',e.message));
 await p.goto('http://localhost:8765/earth.html');await p.evaluate(()=>window.mapReady);
 for(const K of PATHS){const f0=Math.ceil((K[0][0]+O)*FPS),f1=Math.floor((K[K.length-1][0]+O)*FPS);
  for(let f=f0;f<=f1;f+=STEP){const file=`${OUT}/e${String(f).padStart(5,'0')}.jpg`;if(fs.existsSync(file))continue;
   await p.evaluate(c=>window.cam(c),camAt(K,f/FPS-O));await p.screenshot({path:file,type:'jpeg',quality:90});
   if(f%30==0)console.log('frame',f,((f/FPS)-O).toFixed(2))}}
 await br.close();console.log('ok')})();

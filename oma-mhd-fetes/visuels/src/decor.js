/* Oma MHD — motifs festifs communs (étincelles 4 branches, guirlande lumineuse, confettis).
   Tout est déterministe (PRNG à graine) : même rendu à chaque exécution.
   Chaque page définit window.DECOR = {garlands, stars, confetti, dust} puis appelle buildDecor(). */
(function(){
const NS='http://www.w3.org/2000/svg';
const C={lime:'#c8f03c',or:'#f2d27a',blanc:'#f4f6ee'};
function rng(seed){let s=seed>>>0||1;return()=>{s^=s<<13;s>>>=0;s^=s>>17;s^=s<<5;s>>>=0;return s/4294967296}}
function el(tag,attrs,parent){const e=document.createElementNS(NS,tag);for(const k in attrs)e.setAttribute(k,attrs[k]);if(parent)parent.appendChild(e);return e}
function starPath(r){const k=r*.16;return `M0 ${-r} Q${k} ${-k} ${r} 0 Q${k} ${k} 0 ${r} Q${-k} ${k} ${-r} 0 Q${-k} ${-k} 0 ${-r}Z`}

function avoidRects(pad){
  const st=document.getElementById('stage').getBoundingClientRect();
  return [...document.querySelectorAll('[data-avoid]')].map(e=>{const r=e.getBoundingClientRect();
    return {x:r.left-st.left-pad,y:r.top-st.top-pad,w:r.width+2*pad,h:r.height+2*pad}});
}
function hits(x,y,rs){return rs.some(r=>x>r.x&&x<r.x+r.w&&y>r.y&&y<r.y+r.h)}

window.buildDecor=function(){
  const D=window.DECOR||{};const stage=document.getElementById('stage');
  const W=stage.offsetWidth,H=stage.offsetHeight;
  let svg=document.getElementById('decor');svg.innerHTML='';
  svg.setAttribute('width',W);svg.setAttribute('height',H);svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
  const defs=el('defs',{},svg);
  for(const [n,c] of Object.entries(C)){
    const g=el('radialGradient',{id:'glow-'+n},defs);
    el('stop',{offset:'0','stop-color':c,'stop-opacity':'.55'},g);
    el('stop',{offset:'.45','stop-color':c,'stop-opacity':'.14'},g);
    el('stop',{offset:'1','stop-color':c,'stop-opacity':'0'},g);
  }
  const avoid=avoidRects(D.pad==null?36:D.pad);

  /* Guirlandes : courbe fine + ampoules rondes lime / or */
  (D.garlands||[]).forEach((g,gi)=>{
    const [x1,y1]=g.from,[x2,y2]=g.to,[cx,cy]=g.ctrl;
    const d=`M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}`;
    el('path',{d,fill:'none',stroke:'#f4f6ee',"stroke-opacity":g.wire||.28,'stroke-width':2.2,'stroke-linecap':'round'},svg);
    const p=el('path',{d,fill:'none',stroke:'none'},svg);const L=p.getTotalLength();
    const n=g.bulbs||14;
    for(let i=0;i<n;i++){
      const t=(i+.5)/n;const pt=p.getPointAtLength(L*t);
      const col=(g.pattern||['lime','or'])[i%(g.pattern||['lime','or']).length];
      const r=g.r||7;
      el('circle',{cx:pt.x,cy:pt.y+r+5,r:r*4.2,fill:`url(#glow-${col})`},svg);
      el('rect',{x:pt.x-3.5,y:pt.y-1,width:7,height:7,rx:2,fill:'#3a4233'},svg);
      el('circle',{cx:pt.x,cy:pt.y+r+5,r,fill:C[col]},svg);
      el('circle',{cx:pt.x-r*.3,cy:pt.y+r+5-r*.3,r:r*.32,fill:'#fff','fill-opacity':.7},svg);
    }
  });

  /* Grandes étincelles placées à la main */
  (D.stars||[]).forEach(([x,y,r,col,op])=>{
    const g=el('g',{transform:`translate(${x} ${y})`},svg);
    el('circle',{r:r*1.5,fill:`url(#glow-${col||'lime'})`,opacity:.8},g);
    el('path',{d:starPath(r),fill:C[col||'lime'],'fill-opacity':op==null?1:op},g);
  });

  /* Confettis géométriques : ronds + bâtonnets arrondis, hors zones de texte */
  if(D.confetti){
    const {seed=7,n=40,area=[0,0,W,H]}=D.confetti;const R=rng(seed);let placed=0,guard=0;
    const cols=['lime','lime','blanc','or'];
    while(placed<n&&guard++<4000){
      const x=area[0]+R()*area[2],y=area[1]+R()*area[3];
      if(hits(x,y,avoid))continue;
      const col=C[cols[Math.floor(R()*cols.length)]];const op=.45+R()*.45;
      if(R()<.5) el('circle',{cx:x,cy:y,r:3+R()*4,fill:col,'fill-opacity':op},svg);
      else{const l=14+R()*12;el('rect',{x:-l/2,y:-3.5,width:l,height:7,rx:3.5,fill:col,'fill-opacity':op,transform:`translate(${x} ${y}) rotate(${Math.floor(R()*180)})`},svg)}
      placed++;
    }
  }
  /* Poussière d'étincelles : petites étoiles discrètes */
  if(D.dust){
    const {seed=3,n=24,area=[0,0,W,H]}=D.dust;const R=rng(seed);let placed=0,guard=0;
    while(placed<n&&guard++<4000){
      const x=area[0]+R()*area[2],y=area[1]+R()*area[3];
      if(hits(x,y,avoid))continue;
      const r=5+R()*9,col=R()<.55?'or':'lime';
      el('path',{d:starPath(r),fill:C[col],'fill-opacity':.35+R()*.45,transform:`translate(${x} ${y})`},svg);
      placed++;
    }
  }
};
window.addEventListener('load',()=>document.fonts.ready.then(()=>{window.buildDecor();document.body.dataset.ready='1'}));
})();

/* Petite bibliothèque d'icônes (traits, encre) pour les 4 métiers */
window.ICONS={
  web:'<svg viewBox="0 0 24 24" fill="none" stroke="#121411" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18"/><path d="M6.5 6.5h.01M9 6.5h.01"/><path d="M9.5 13l-2 2 2 2M14.5 13l2 2-2 2"/></svg>',
  design:'<svg viewBox="0 0 24 24" fill="none" stroke="#121411" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 2-2 0-1.4-1.2-1.6-1.2-3 0-1 .8-2 2-2H17a4 4 0 0 0 4-4c0-3.9-4-7-9-7z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10.5" cy="7" r="1.2"/><circle cx="15.5" cy="7.5" r="1.2"/></svg>',
  video:'<svg viewBox="0 0 24 24" fill="none" stroke="#121411" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3.5"/><path d="M10 9.2v5.6l4.8-2.8z" fill="#121411"/></svg>',
  ia:'<svg viewBox="0 0 24 24" fill="none" stroke="#121411" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6z"/><path d="M18.5 14.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/></svg>'
};
window.METIERS=[['web','Sites & applis web'],['design','Design & branding'],['video','Vidéo & motion'],['ia','IA & automatisation']];

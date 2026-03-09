import { useState, useRef, useCallback, useEffect } from "react";

// ═══════════════════════════════════════════════════════════════════
// PALETTES
// ═══════════════════════════════════════════════════════════════════
const PALETTES = {
  "1-Bit B&W": [[0,0,0],[255,255,255]],
  "CGA": [[0,0,0],[85,255,255],[255,85,255],[255,255,255]],
  "Gameboy": [[15,56,15],[48,98,48],[139,172,15],[155,188,15]],
  "NES": [[0,0,0],[124,124,124],[188,188,188],[252,252,252],[168,0,32],[228,92,16],[248,216,120],[0,120,0],[0,168,0],[120,120,0],[0,0,168],[0,88,248],[88,216,84],[252,116,180],[248,56,0],[252,160,68]],
  "Nolstag-OS": [[35,25,30],[75,45,50],[140,80,65],[200,140,90],[230,200,150],[45,55,70],[60,100,120],[100,160,170],[160,210,200],[220,235,220]],
  "Cybergum": [[20,0,40],[80,0,80],[160,0,120],[255,50,100],[255,120,180],[0,200,255],[0,255,180],[180,255,80],[255,255,100],[255,200,60]],
  "Pastel": [[255,179,186],[255,223,186],[255,255,186],[186,255,201],[186,225,255],[219,186,255]],
  "Sepia": [[44,30,20],[80,55,35],[130,90,55],[180,140,90],[220,190,140],[245,230,200]],
  "Vapor": [[255,113,206],[1,205,254],[5,255,161],[185,103,255],[255,251,150],[75,0,130]],
  "Sunset": [[20,10,30],[80,20,60],[160,40,50],[220,100,40],[250,180,60],[255,240,150]],
  "Ocean": [[5,10,30],[10,40,80],[20,80,130],[50,140,180],[120,200,210],[200,240,240]],
  "Mono Green": [[0,10,0],[0,40,0],[0,80,0],[0,140,0],[0,200,0],[0,255,0]],
  "Mono Amber": [[20,10,0],[60,30,0],[120,60,0],[180,100,0],[220,160,0],[255,200,0]],
  "Handheld": [[48,44,46],[87,82,80],[134,126,112],[174,162,137],[203,193,167],[227,221,206]],
};

const COLOR_MODES = ["Mono", "Tonal", "RGB", "Indexed"];

// ═══════════════════════════════════════════════════════════════════
// ALGORITHM CATEGORIES
// ═══════════════════════════════════════════════════════════════════
const ALGO_CATEGORIES = {
  "ERROR DIFFUSION": [
    "Floyd-Steinberg", "Atkinson", "Sierra", "Sierra Two-Row", "Sierra Lite",
    "Stucki", "Burkes", "Jarvis-Judice-Ninke", "Pigeon", "Fan",
    "Shiau-Fan", "Shiau-Fan 2", "Stevenson-Arce"
  ],
  "ORDERED / BAYER": [
    "Bayer 2x2", "Bayer 4x4", "Bayer 8x8", "Bayer 16x16",
    "Clustered Dot 4x4", "Clustered Dot 8x8"
  ],
  "HALFTONE": [
    "Halftone Dot", "Halftone Line", "Halftone Diamond",
    "Halftone Ellipse", "Halftone Square"
  ],
  "MODULATION": [
    "FM Modulation", "AM Modulation", "Wave Modulation",
    "Contour Modulation"
  ],
  "PATTERN": [
    "Cross-Hatch", "Bi-Thread", "Diagonal Weave",
    "Herringbone", "Basket Weave", "Linen"
  ],
  "NOISE / TEXTURE": [
    "Random", "Blue Noise", "Stipple",
    "Grain", "Diffusion Noise"
  ],
  "SPECIAL": [
    "Threshold", "Stripe", "Spiral",
    "Concentric", "Voronoi"
  ]
};

const ALL_ALGOS = Object.values(ALGO_CATEGORIES).flat();

// ═══════════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════════
function lumin(r, g, b) { return 0.299*r + 0.587*g + 0.114*b; }

function closestColor(r, g, b, pal) {
  let minD = Infinity, best = pal[0];
  for (const c of pal) {
    const d = (r-c[0])**2 + (g-c[1])**2 + (b-c[2])**2;
    if (d < minD) { minD = d; best = c; }
  }
  return best;
}

function preProcess(data, w, h, brightness, contrast, blur, sharpAmt, noise) {
  const f = (259 * (contrast + 255)) / (255 * (259 - contrast));
  for (let i = 0; i < data.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      let v = data[i+c] + brightness;
      v = f * (v - 128) + 128;
      data[i+c] = Math.max(0, Math.min(255, v));
    }
  }
  if (blur > 0) {
    const cp = new Uint8ClampedArray(data);
    const r = blur, sz = (2*r+1)**2;
    for (let y=0;y<h;y++) for(let x=0;x<w;x++) {
      let sr=0,sg=0,sb=0;
      for(let dy=-r;dy<=r;dy++) for(let dx=-r;dx<=r;dx++) {
        const nx=Math.min(w-1,Math.max(0,x+dx)), ny=Math.min(h-1,Math.max(0,y+dy));
        const j=(ny*w+nx)*4; sr+=cp[j]; sg+=cp[j+1]; sb+=cp[j+2];
      }
      const j=(y*w+x)*4; data[j]=sr/sz; data[j+1]=sg/sz; data[j+2]=sb/sz;
    }
  }
  if (sharpAmt > 0) {
    const cp = new Uint8ClampedArray(data);
    const k=[-1,-1,-1,-1,8+sharpAmt,-1,-1,-1,-1], kS=k.reduce((a,b)=>a+b)||1;
    for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++) for(let c=0;c<3;c++) {
      let s=0,ki=0;
      for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++) s+=cp[((y+dy)*w+(x+dx))*4+c]*k[ki++];
      data[(y*w+x)*4+c]=Math.max(0,Math.min(255,s/kS));
    }
  }
  if (noise > 0) {
    for(let i=0;i<data.length;i+=4) {
      const n=(Math.random()-0.5)*noise*2;
      data[i]=Math.max(0,Math.min(255,data[i]+n));
      data[i+1]=Math.max(0,Math.min(255,data[i+1]+n));
      data[i+2]=Math.max(0,Math.min(255,data[i+2]+n));
    }
  }
}

// ═══════════════════════════════════════════════════════════════════
// BAYER & THRESHOLD MATRICES
// ═══════════════════════════════════════════════════════════════════
function bayerMatrix(n) {
  if (n===1) return [[0]];
  const half=bayerMatrix(n/2), hn=half.length;
  const m=Array.from({length:n},()=>Array(n).fill(0));
  for(let y=0;y<hn;y++) for(let x=0;x<hn;x++) {
    const v=half[y][x]*4;
    m[y][x]=v; m[y][x+hn]=v+2; m[y+hn][x]=v+3; m[y+hn][x+hn]=v+1;
  }
  return m;
}
const B2=bayerMatrix(2),B4=bayerMatrix(4),B8=bayerMatrix(8),B16=bayerMatrix(16);

const CLUSTER4=[[12,5,6,13],[4,0,1,7],[11,3,2,8],[15,10,9,14]];
const CLUSTER8=(()=>{
  const m=Array.from({length:8},()=>Array(8).fill(0));
  for(let y=0;y<8;y++) for(let x=0;x<8;x++){
    const cx=x-3.5,cy=y-3.5;
    m[y][x]=Math.round(Math.sqrt(cx*cx+cy*cy)*4);
  }
  const flat=m.flat(),mn=Math.min(...flat),mx=Math.max(...flat);
  for(let y=0;y<8;y++) for(let x=0;x<8;x++) m[y][x]=Math.round((m[y][x]-mn)/(mx-mn)*63);
  return m;
})();

// Blue noise tile (interleaved gradient noise)
const BLUE16=(()=>{
  const m=Array.from({length:16},()=>Array(16).fill(0));
  for(let y=0;y<16;y++) for(let x=0;x<16;x++)
    m[y][x]=((0.06711056*x+0.00583715*y)*52.9829189)%1.0;
  return m;
})();

// ═══════════════════════════════════════════════════════════════════
// ERROR DIFFUSION KERNELS
// ═══════════════════════════════════════════════════════════════════
const ED_KERNELS = {
  "Floyd-Steinberg": {div:16,spread:[[1,0,7],[-1,1,3],[0,1,5],[1,1,1]]},
  "Atkinson": {div:8,spread:[[1,0,1],[2,0,1],[-1,1,1],[0,1,1],[1,1,1],[0,2,1]]},
  "Sierra": {div:32,spread:[[1,0,5],[2,0,3],[-2,1,2],[-1,1,4],[0,1,5],[1,1,4],[2,1,3],[-1,2,2],[0,2,3],[1,2,2]]},
  "Sierra Two-Row": {div:16,spread:[[1,0,4],[2,0,3],[-2,1,1],[-1,1,2],[0,1,3],[1,1,2],[2,1,1]]},
  "Sierra Lite": {div:4,spread:[[1,0,2],[-1,1,1],[0,1,1]]},
  "Stucki": {div:42,spread:[[1,0,8],[2,0,4],[-2,1,2],[-1,1,4],[0,1,8],[1,1,4],[2,1,2],[-2,2,1],[-1,2,2],[0,2,4],[1,2,2],[2,2,1]]},
  "Burkes": {div:32,spread:[[1,0,8],[2,0,4],[-2,1,2],[-1,1,4],[0,1,8],[1,1,4],[2,1,2]]},
  "Jarvis-Judice-Ninke": {div:48,spread:[[1,0,7],[2,0,5],[-2,1,3],[-1,1,5],[0,1,7],[1,1,5],[2,1,3],[-2,2,1],[-1,2,3],[0,2,5],[1,2,3],[2,2,1]]},
  "Pigeon": {div:16,spread:[[1,0,7],[0,1,5],[-1,1,2],[1,1,2]]},
  "Fan": {div:16,spread:[[1,0,7],[-1,1,1],[0,1,3],[1,1,5]]},
  "Shiau-Fan": {div:8,spread:[[1,0,4],[-2,1,1],[-1,1,1],[0,1,2]]},
  "Shiau-Fan 2": {div:16,spread:[[1,0,4],[2,0,2],[-3,1,1],[-2,1,1],[-1,1,2],[0,1,4],[1,1,2]]},
  "Stevenson-Arce": {div:200,spread:[[2,0,32],[-3,1,12],[-1,1,26],[1,1,30],[3,1,16],[-2,2,12],[0,2,26],[2,2,12],[-3,3,5],[-1,3,12],[1,3,12],[3,3,5]]},
};

// ═══════════════════════════════════════════════════════════════════
// MAIN DITHERING ENGINE
// ═══════════════════════════════════════════════════════════════════
function ditherImage(imageData, opts) {
  const {algorithm,colorMode,palette,dpiScale,brightness,contrast,blur,sharpenAmt,noise,halftoneAngle}=opts;
  const w=imageData.width, h=imageData.height;
  const data=new Uint8ClampedArray(imageData.data);
  const colors=PALETTES[palette]||PALETTES["1-Bit B&W"];
  const scale=Math.max(1,Math.round(72/dpiScale));

  preProcess(data,w,h,brightness,contrast,blur,sharpenAmt,noise);

  const quantize=(r,g,b)=>{
    if(colorMode==="Mono"||colorMode==="Tonal"){const l=lumin(r,g,b);return closestColor(l,l,l,colors);}
    return closestColor(r,g,b,colors);
  };

  // ─── ERROR DIFFUSION ─────────────────────────────────────────
  if(ED_KERNELS[algorithm]){
    const k=ED_KERNELS[algorithm];
    const eR=new Float32Array(w*h),eG=new Float32Array(w*h),eB=new Float32Array(w*h);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const idx=(y*w+x)*4, ei=y*w+x;
      const r=data[idx]+eR[ei], g=data[idx+1]+eG[ei], b=data[idx+2]+eB[ei];
      const c=quantize(r,g,b);
      data[idx]=c[0]; data[idx+1]=c[1]; data[idx+2]=c[2];
      const er=r-c[0], eg=g-c[1], eb=b-c[2];
      for(const[dx,dy,wt] of k.spread){
        const nx=x+dx,ny=y+dy;
        if(nx>=0&&nx<w&&ny>=0&&ny<h){
          const ni=ny*w+nx;
          eR[ni]+=er*wt/k.div; eG[ni]+=eg*wt/k.div; eB[ni]+=eb*wt/k.div;
        }
      }
    }
    return new ImageData(data,w,h);
  }

  // ─── ORDERED / BAYER ──────────────────────────────────────────
  const ordDither=(matrix)=>{
    const n=matrix.length, mx=n*n;
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const idx=(y*w+x)*4;
      const sx=Math.floor(x/scale)%n, sy=Math.floor(y/scale)%n;
      const th=((matrix[sy][sx]+0.5)/mx-0.5)*255;
      const c=quantize(data[idx]+th,data[idx+1]+th,data[idx+2]+th);
      data[idx]=c[0]; data[idx+1]=c[1]; data[idx+2]=c[2];
    }
  };
  if(algorithm==="Bayer 2x2"){ordDither(B2);return new ImageData(data,w,h);}
  if(algorithm==="Bayer 4x4"){ordDither(B4);return new ImageData(data,w,h);}
  if(algorithm==="Bayer 8x8"){ordDither(B8);return new ImageData(data,w,h);}
  if(algorithm==="Bayer 16x16"){ordDither(B16);return new ImageData(data,w,h);}
  if(algorithm==="Clustered Dot 4x4"){ordDither(CLUSTER4);return new ImageData(data,w,h);}
  if(algorithm==="Clustered Dot 8x8"){ordDither(CLUSTER8);return new ImageData(data,w,h);}

  // ─── HALFTONE VARIANTS ────────────────────────────────────────
  if(algorithm.startsWith("Halftone")){
    const aRad=(halftoneAngle*Math.PI)/180;
    const ds=Math.max(2,scale*3);
    const cs=Math.cos(aRad),sn=Math.sin(aRad);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const idx=(y*w+x)*4;
      const rx=x*cs+y*sn, ry=-x*sn+y*cs;
      const cx=((rx%ds)+ds)%ds-ds/2, cy=((ry%ds)+ds)%ds-ds/2;
      let dist;
      if(algorithm==="Halftone Dot") dist=Math.sqrt(cx*cx+cy*cy)/(ds*0.7);
      else if(algorithm==="Halftone Line") dist=Math.abs(cy)/(ds*0.5);
      else if(algorithm==="Halftone Diamond") dist=(Math.abs(cx)+Math.abs(cy))/(ds*0.7);
      else if(algorithm==="Halftone Ellipse") dist=Math.sqrt(cx*cx*1.5+cy*cy)/(ds*0.7);
      else dist=Math.max(Math.abs(cx),Math.abs(cy))/(ds*0.5);
      const l=lumin(data[idx],data[idx+1],data[idx+2])/255;
      if(colorMode==="Mono"||colorMode==="Tonal"){
        const on=l>dist;
        const c=on?colors[colors.length-1]:colors[0];
        data[idx]=c[0];data[idx+1]=c[1];data[idx+2]=c[2];
      } else {
        for(let ch=0;ch<3;ch++) data[idx+ch]=(data[idx+ch]/255)>dist?255:0;
        const c=closestColor(data[idx],data[idx+1],data[idx+2],colors);
        data[idx]=c[0];data[idx+1]=c[1];data[idx+2]=c[2];
      }
    }
    return new ImageData(data,w,h);
  }

  // ─── FM MODULATION ────────────────────────────────────────────
  if(algorithm==="FM Modulation"){
    const freq=Math.max(0.5,12/scale);
    for(let y=0;y<h;y++){
      let phase=0;
      for(let x=0;x<w;x++){
        const idx=(y*w+x)*4;
        const l=lumin(data[idx],data[idx+1],data[idx+2])/255;
        phase+=freq*(1-l*0.9);
        const wave=Math.sin(phase*Math.PI*2);
        const th=(wave+1)/2;
        const on=l>th;
        const c=quantize(on?255:0,on?255:0,on?255:0);
        data[idx]=c[0];data[idx+1]=c[1];data[idx+2]=c[2];
      }
    }
    return new ImageData(data,w,h);
  }

  // ─── AM MODULATION ────────────────────────────────────────────
  if(algorithm==="AM Modulation"){
    const freq=Math.max(1,8/scale);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const idx=(y*w+x)*4;
      const l=lumin(data[idx],data[idx+1],data[idx+2])/255;
      const carrier=(Math.sin(x*freq*0.3)*Math.sin(y*freq*0.3)+1)/2;
      const mod=carrier*l;
      const c=quantize(mod>0.5?255:0,mod>0.5?255:0,mod>0.5?255:0);
      data[idx]=c[0];data[idx+1]=c[1];data[idx+2]=c[2];
    }
    return new ImageData(data,w,h);
  }

  // ─── WAVE MODULATION ──────────────────────────────────────────
  if(algorithm==="Wave Modulation"){
    const freq=Math.max(0.5,10/scale);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const idx=(y*w+x)*4;
      const l=lumin(data[idx],data[idx+1],data[idx+2])/255;
      const wave=Math.sin(y*freq*0.5+l*Math.PI*4);
      const th=(wave+1)/2;
      const on=l>th*0.7;
      const c=quantize(on?255:0,on?255:0,on?255:0);
      data[idx]=c[0];data[idx+1]=c[1];data[idx+2]=c[2];
    }
    return new ImageData(data,w,h);
  }

  // ─── CONTOUR MODULATION ───────────────────────────────────────
  if(algorithm==="Contour Modulation"){
    const freq=Math.max(0.3,6/scale);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const idx=(y*w+x)*4;
      const l=lumin(data[idx],data[idx+1],data[idx+2])/255;
      const lR=x<w-1?lumin(data[idx+4],data[idx+5],data[idx+6])/255:l;
      const lD=y<h-1?lumin(data[((y+1)*w+x)*4],data[((y+1)*w+x)*4+1],data[((y+1)*w+x)*4+2])/255:l;
      const angle=Math.atan2(lD-l,lR-l);
      const phase=(x*Math.cos(angle)+y*Math.sin(angle))*freq;
      const wave=(Math.sin(phase*Math.PI*2+l*Math.PI*6)+1)/2;
      const on=l>wave*0.6;
      const c=quantize(on?255:0,on?255:0,on?255:0);
      data[idx]=c[0];data[idx+1]=c[1];data[idx+2]=c[2];
    }
    return new ImageData(data,w,h);
  }

  // ─── BI-THREAD ────────────────────────────────────────────────
  if(algorithm==="Bi-Thread"){
    const s=Math.max(2,scale*2);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const idx=(y*w+x)*4;
      const l=lumin(data[idx],data[idx+1],data[idx+2])/255;
      const t1=((x+y)%s)/s;
      const t2=((x-y+1000*s)%s)/s;
      const pattern=Math.min(t1,t2);
      const on=l>pattern;
      const c=quantize(on?255:0,on?255:0,on?255:0);
      data[idx]=c[0];data[idx+1]=c[1];data[idx+2]=c[2];
    }
    return new ImageData(data,w,h);
  }

  // ─── CROSS-HATCH ──────────────────────────────────────────────
  if(algorithm==="Cross-Hatch"){
    const s=Math.max(2,scale*2);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const idx=(y*w+x)*4;
      const l=lumin(data[idx],data[idx+1],data[idx+2])/255;
      const d1=((x+y)%(s*2))<s?1:0;
      const d2=((x-y+1000*s)%(s*2))<s?1:0;
      const hz=(y%(s*2))<s?1:0;
      const vt=(x%(s*2))<s?1:0;
      let on;
      if(l<0.2) on=true;
      else if(l<0.4) on=d1||d2||hz;
      else if(l<0.6) on=d1||d2;
      else if(l<0.8) on=d1;
      else on=false;
      const c=on?colors[0]:colors[colors.length-1];
      data[idx]=c[0];data[idx+1]=c[1];data[idx+2]=c[2];
    }
    return new ImageData(data,w,h);
  }

  // ─── DIAGONAL WEAVE ───────────────────────────────────────────
  if(algorithm==="Diagonal Weave"){
    const s=Math.max(3,scale*3);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const idx=(y*w+x)*4;
      const l=lumin(data[idx],data[idx+1],data[idx+2])/255;
      const d=((x*2+y)%s)/s;
      const a=((x+y*2+1000*s)%s)/s;
      const on=l>(d+a)/2;
      const c=quantize(on?255:0,on?255:0,on?255:0);
      data[idx]=c[0];data[idx+1]=c[1];data[idx+2]=c[2];
    }
    return new ImageData(data,w,h);
  }

  // ─── HERRINGBONE ──────────────────────────────────────────────
  if(algorithm==="Herringbone"){
    const s=Math.max(3,scale*3);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const idx=(y*w+x)*4;
      const l=lumin(data[idx],data[idx+1],data[idx+2])/255;
      const block=Math.floor(y/s)%2;
      const pattern=block===0?((x+y)%s)/s:((x-y+1000*s)%s)/s;
      const on=l>pattern;
      const c=quantize(on?255:0,on?255:0,on?255:0);
      data[idx]=c[0];data[idx+1]=c[1];data[idx+2]=c[2];
    }
    return new ImageData(data,w,h);
  }

  // ─── BASKET WEAVE ─────────────────────────────────────────────
  if(algorithm==="Basket Weave"){
    const s=Math.max(4,scale*4);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const idx=(y*w+x)*4;
      const l=lumin(data[idx],data[idx+1],data[idx+2])/255;
      const bx=Math.floor(x/s)%2,by=Math.floor(y/s)%2;
      const pattern=(bx^by)===0?(x%s)/s:(y%s)/s;
      const on=l>pattern;
      const c=quantize(on?255:0,on?255:0,on?255:0);
      data[idx]=c[0];data[idx+1]=c[1];data[idx+2]=c[2];
    }
    return new ImageData(data,w,h);
  }

  // ─── LINEN ────────────────────────────────────────────────────
  if(algorithm==="Linen"){
    const s=Math.max(2,scale*2);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const idx=(y*w+x)*4;
      const l=lumin(data[idx],data[idx+1],data[idx+2])/255;
      const t1=(x%s)/s, t2=(y%s)/s;
      const jitter=(Math.sin(x*0.7+y*1.3)*0.5+0.5)*0.3;
      const pattern=(t1*t2+jitter)/1.3;
      const on=l>pattern;
      const c=quantize(on?255:0,on?255:0,on?255:0);
      data[idx]=c[0];data[idx+1]=c[1];data[idx+2]=c[2];
    }
    return new ImageData(data,w,h);
  }

  // ─── RANDOM ───────────────────────────────────────────────────
  if(algorithm==="Random"){
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const idx=(y*w+x)*4;
      const th=(Math.random()-0.5)*255;
      const c=quantize(data[idx]+th,data[idx+1]+th,data[idx+2]+th);
      data[idx]=c[0];data[idx+1]=c[1];data[idx+2]=c[2];
    }
    return new ImageData(data,w,h);
  }

  // ─── BLUE NOISE ───────────────────────────────────────────────
  if(algorithm==="Blue Noise"){
    const n=BLUE16.length;
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const idx=(y*w+x)*4;
      const th=(BLUE16[y%n][x%n]-0.5)*255;
      const c=quantize(data[idx]+th,data[idx+1]+th,data[idx+2]+th);
      data[idx]=c[0];data[idx+1]=c[1];data[idx+2]=c[2];
    }
    return new ImageData(data,w,h);
  }

  // ─── STIPPLE ──────────────────────────────────────────────────
  if(algorithm==="Stipple"){
    const cs=Math.max(2,scale*2);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const idx=(y*w+x)*4;
      const l=lumin(data[idx],data[idx+1],data[idx+2])/255;
      const cX=Math.floor(x/cs),cY=Math.floor(y/cs);
      const hash=((cX*73856093)^(cY*19349663))&0xFFFF;
      const dX=hash%cs, dY=(hash>>4)%cs;
      const lX=x%cs, lY=y%cs;
      const dist=Math.sqrt((lX-dX)**2+(lY-dY)**2);
      const radius=(1-l)*cs*0.7;
      const on=dist<radius;
      const c=on?colors[0]:colors[colors.length-1];
      data[idx]=c[0];data[idx+1]=c[1];data[idx+2]=c[2];
    }
    return new ImageData(data,w,h);
  }

  // ─── GRAIN ────────────────────────────────────────────────────
  if(algorithm==="Grain"){
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const idx=(y*w+x)*4;
      const l=lumin(data[idx],data[idx+1],data[idx+2])/255;
      const grainAmt=(1-Math.abs(l-0.5)*2)*0.6+0.1;
      const th=(Math.random()-0.5)*grainAmt;
      const on=l>0.5+th;
      const c=quantize(on?255:0,on?255:0,on?255:0);
      data[idx]=c[0];data[idx+1]=c[1];data[idx+2]=c[2];
    }
    return new ImageData(data,w,h);
  }

  // ─── DIFFUSION NOISE ──────────────────────────────────────────
  if(algorithm==="Diffusion Noise"){
    let carry=0;
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const idx=(y*w+x)*4;
      const l=lumin(data[idx],data[idx+1],data[idx+2])+carry*0.5;
      const th=128+(Math.random()-0.5)*80;
      const on=l>th;
      carry=l-(on?255:0);
      const c=quantize(on?255:0,on?255:0,on?255:0);
      data[idx]=c[0];data[idx+1]=c[1];data[idx+2]=c[2];
    }
    return new ImageData(data,w,h);
  }

  // ─── THRESHOLD ────────────────────────────────────────────────
  if(algorithm==="Threshold"){
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const idx=(y*w+x)*4;
      const c=quantize(data[idx],data[idx+1],data[idx+2]);
      data[idx]=c[0];data[idx+1]=c[1];data[idx+2]=c[2];
    }
    return new ImageData(data,w,h);
  }

  // ─── STRIPE ───────────────────────────────────────────────────
  if(algorithm==="Stripe"){
    const s=Math.max(2,scale*2);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const idx=(y*w+x)*4;
      const l=lumin(data[idx],data[idx+1],data[idx+2])/255;
      const on=l>(y%s)/s;
      const c=on?colors[colors.length-1]:colors[0];
      data[idx]=c[0];data[idx+1]=c[1];data[idx+2]=c[2];
    }
    return new ImageData(data,w,h);
  }

  // ─── SPIRAL ───────────────────────────────────────────────────
  if(algorithm==="Spiral"){
    const cxC=w/2,cyC=h/2,freq=Math.max(0.5,8/scale);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const idx=(y*w+x)*4;
      const l=lumin(data[idx],data[idx+1],data[idx+2])/255;
      const dx=x-cxC,dy=y-cyC;
      const dist=Math.sqrt(dx*dx+dy*dy);
      const angle=Math.atan2(dy,dx);
      const spiral=((angle/(Math.PI*2)+dist*freq*0.01)%1+1)%1;
      const on=l>spiral;
      const c=quantize(on?255:0,on?255:0,on?255:0);
      data[idx]=c[0];data[idx+1]=c[1];data[idx+2]=c[2];
    }
    return new ImageData(data,w,h);
  }

  // ─── CONCENTRIC ───────────────────────────────────────────────
  if(algorithm==="Concentric"){
    const cxC=w/2,cyC=h/2,freq=Math.max(0.5,6/scale);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const idx=(y*w+x)*4;
      const l=lumin(data[idx],data[idx+1],data[idx+2])/255;
      const dx=x-cxC,dy=y-cyC;
      const ring=((Math.sqrt(dx*dx+dy*dy)*freq*0.05)%1+1)%1;
      const on=l>ring;
      const c=quantize(on?255:0,on?255:0,on?255:0);
      data[idx]=c[0];data[idx+1]=c[1];data[idx+2]=c[2];
    }
    return new ImageData(data,w,h);
  }

  // ─── VORONOI ──────────────────────────────────────────────────
  if(algorithm==="Voronoi"){
    const cs=Math.max(4,scale*5);
    const gW=Math.ceil(w/cs)+2, gH=Math.ceil(h/cs)+2;
    const pts=[];
    for(let gy=0;gy<gH;gy++) for(let gx=0;gx<gW;gx++){
      const hash=((gx*73856093)^(gy*19349663))&0xFFFF;
      pts.push([(gx+(hash%100)/100)*cs,(gy+((hash>>8)%100)/100)*cs]);
    }
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const idx=(y*w+x)*4;
      const l=lumin(data[idx],data[idx+1],data[idx+2])/255;
      let minD=Infinity,minD2=Infinity;
      const gx=Math.floor(x/cs),gy=Math.floor(y/cs);
      for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){
        const gi=(gy+dy+1)*gW+(gx+dx+1);
        if(gi>=0&&gi<pts.length){
          const d=Math.sqrt((x-pts[gi][0])**2+(y-pts[gi][1])**2);
          if(d<minD){minD2=minD;minD=d;}else if(d<minD2){minD2=d;}
        }
      }
      const edge=minD2-minD;
      const on=l>edge/cs*1.5;
      const c=quantize(on?255:0,on?255:0,on?255:0);
      data[idx]=c[0];data[idx+1]=c[1];data[idx+2]=c[2];
    }
    return new ImageData(data,w,h);
  }

  return new ImageData(data,w,h);
}

// ═══════════════════════════════════════════════════════════════════
// UI
// ═══════════════════════════════════════════════════════════════════
const F="'IBM Plex Mono',monospace";

const Slider=({label,value,onChange,min=0,max=100,step=1,unit=""})=>(
  <div style={{marginBottom:12}}>
    <div style={{display:"flex",justifyContent:"space-between",fontSize:10,fontFamily:F,color:"#777",marginBottom:4}}>
      <span style={{letterSpacing:0.5}}>{label}</span>
      <span style={{color:"#ff3e3e",fontWeight:500}}>{value}{unit}</span>
    </div>
    <input type="range" min={min} max={max} step={step} value={value}
      onChange={e=>onChange(Number(e.target.value))}
      style={{width:"100%",accentColor:"#ff3e3e",height:2,cursor:"pointer"}} />
  </div>
);

export default function DitherToneApp(){
  const [image,setImage]=useState(null);
  const [videoSrc,setVideoSrc]=useState(null);
  const [mediaType,setMediaType]=useState(null);
  const [algorithm,setAlgorithm]=useState("Floyd-Steinberg");
  const [colorMode,setColorMode]=useState("Mono");
  const [palette,setPalette]=useState("1-Bit B&W");
  const [dpiScale,setDpiScale]=useState(72);
  const [brightness,setBrightness]=useState(0);
  const [contrast,setContrast]=useState(0);
  const [blurAmt,setBlurAmt]=useState(0);
  const [sharpenAmt,setSharpenAmt]=useState(0);
  const [noise,setNoise]=useState(0);
  const [halftoneAngle,setHalftoneAngle]=useState(45);
  const [processing,setProcessing]=useState(false);
  const [activeTab,setActiveTab]=useState("algo");
  const [isPlaying,setIsPlaying]=useState(false);
  const [expandedCat,setExpandedCat]=useState("ERROR DIFFUSION");
  const [isRecording,setIsRecording]=useState(false);
  const [recordProgress,setRecordProgress]=useState(0);
  const [zoom,setZoom]=useState(1);
  const [panOffset,setPanOffset]=useState({x:0,y:0});
  const isPanningRef=useRef(false);
  const panStartRef=useRef({x:0,y:0});
  const panOffsetStartRef=useRef({x:0,y:0});

  // ─── ANIMATION STATE ──────────────────────────────────────────
  const [animType,setAnimType]=useState("None");
  const [animSpeed,setAnimSpeed]=useState(50);
  const [animIntensity,setAnimIntensity]=useState(50);
  const [animPlaying,setAnimPlaying]=useState(false);
  const [animDuration,setAnimDuration]=useState(3);
  const [animExporting,setAnimExporting]=useState(false);
  const [animExportProgress,setAnimExportProgress]=useState(0);
  const animFrameIdRef=useRef(null);
  const animStartTimeRef=useRef(0);
  const animRecorderRef=useRef(null);
  const animChunksRef=useRef([]);

  const canvasRef=useRef(null);
  const origCanvasRef=useRef(null);
  const videoRef=useRef(null);
  const animFrameRef=useRef(null);
  const fileInputRef=useRef(null);
  const mediaRecorderRef=useRef(null);
  const recordedChunksRef=useRef([]);

  // ═══════════════════════════════════════════════════════════════
  // ANIMATION DEFINITIONS
  // ═══════════════════════════════════════════════════════════════
  const ANIM_TYPES = {
    "None": null,
    "Breathe": {desc:"DPI pulses slowly in and out",
      apply:(t,spd,int,opts)=>{
        const cycle=Math.sin(t*spd*0.04)*0.5+0.5;
        const range=int*0.01*opts.dpiScale*0.8;
        return {...opts, dpiScale:Math.max(4,opts.dpiScale-range+range*2*cycle)};
      }},
    "Glitch": {desc:"Random offsets, noise bursts, hard cuts",
      apply:(t,spd,int,opts)=>{
        const rate=spd*0.05;
        const burst=Math.random()<rate*0.15;
        const n=burst? int*1.5 : opts.noise;
        const b=burst? (Math.random()-0.5)*int*1.2 : opts.brightness;
        const c=burst? opts.contrast+(Math.random()-0.5)*int*0.8 : opts.contrast;
        return {...opts, noise:n, brightness:b, contrast:c, _glitchShift:burst?Math.floor((Math.random()-0.5)*int*0.4):0};
      }},
    "Scan": {desc:"Luminance scanline sweeps vertically",
      apply:(t,spd,int,opts)=>{
        const pos=(t*spd*0.03)%1;
        return {...opts, _scanPos:pos, _scanInt:int};
      }},
    "Flicker": {desc:"Random threshold jitter per frame",
      apply:(t,spd,int,opts)=>{
        const jitter=(Math.random()-0.5)*int*0.8;
        const noiseJitter=Math.random()*int*0.5;
        return {...opts, brightness:opts.brightness+jitter, noise:opts.noise+noiseJitter};
      }},
    "Wave": {desc:"Sinusoidal DPI distortion across rows",
      apply:(t,spd,int,opts)=>{
        return {...opts, _waveTime:t*spd*0.04, _waveInt:int};
      }},
    "Drift": {desc:"Halftone angle slowly rotates",
      apply:(t,spd,int,opts)=>{
        const angle=(t*spd*0.5)%360;
        return {...opts, halftoneAngle:angle};
      }},
    "Strobe": {desc:"Alternates brightness sharply",
      apply:(t,spd,int,opts)=>{
        const on=Math.sin(t*spd*0.1)>0;
        const shift=on?int*0.6:-int*0.6;
        return {...opts, brightness:opts.brightness+shift};
      }},
    "RGB Split": {desc:"Color channels shift horizontally",
      apply:(t,spd,int,opts)=>{
        const shift=Math.sin(t*spd*0.04)*int*0.15;
        return {...opts, _rgbSplit:shift};
      }},
    "Noise Pulse": {desc:"Noise amount oscillates rhythmically",
      apply:(t,spd,int,opts)=>{
        const pulse=Math.abs(Math.sin(t*spd*0.06));
        return {...opts, noise:pulse*int*1.5};
      }},
    "Pixelate Pulse": {desc:"DPI drops low then snaps back",
      apply:(t,spd,int,opts)=>{
        const raw=(t*spd*0.03)%1;
        const curve=raw<0.2? 1-raw*5 : (raw-0.2)/0.8;
        const dpi=opts.dpiScale*(0.15+0.85*curve);
        return {...opts, dpiScale:Math.max(4,dpi)};
      }},
  };

  // Render a single animation frame (image on static source)
  const renderAnimFrame=useCallback((t)=>{
    if(!origCanvasRef.current||!canvasRef.current) return;
    const orig=origCanvasRef.current;
    const ctx=orig.getContext("2d",{willReadFrequently:true});

    const baseOpts={algorithm,colorMode,palette,dpiScale,brightness,contrast,
      blur:blurAmt,sharpenAmt,noise,halftoneAngle};

    const animDef=ANIM_TYPES[animType];
    const spd=animSpeed, intens=animIntensity;
    const opts=animDef?animDef.apply(t,spd,intens,baseOpts):baseOpts;

    // Handle special effects that need pixel manipulation
    let imgData=ctx.getImageData(0,0,orig.width,orig.height);
    const w=orig.width, h=orig.height, px=imgData.data;

    // RGB Split: shift channels on the source before dithering
    if(opts._rgbSplit && Math.abs(opts._rgbSplit)>0.5){
      const shift=Math.round(opts._rgbSplit);
      const copy=new Uint8ClampedArray(px);
      for(let y=0;y<h;y++) for(let x=0;x<w;x++){
        const idx=(y*w+x)*4;
        const srcR=Math.min(w-1,Math.max(0,x+shift));
        const srcB=Math.min(w-1,Math.max(0,x-shift));
        px[idx]=copy[(y*w+srcR)*4];
        px[idx+2]=copy[(y*w+srcB)*4+2];
      }
    }

    // Glitch horizontal shift
    if(opts._glitchShift && opts._glitchShift!==0){
      const copy=new Uint8ClampedArray(px);
      const blockH=Math.max(2,Math.floor(h*0.05));
      const startY=Math.floor(Math.random()*(h-blockH));
      for(let y=startY;y<startY+blockH&&y<h;y++){
        const shift=opts._glitchShift;
        for(let x=0;x<w;x++){
          const srcX=Math.min(w-1,Math.max(0,x+shift));
          const dst=(y*w+x)*4, src=(y*w+srcX)*4;
          px[dst]=copy[src]; px[dst+1]=copy[src+1]; px[dst+2]=copy[src+2];
        }
      }
    }

    // Build modified imageData for dithering
    const modData=new ImageData(new Uint8ClampedArray(px),w,h);
    const result=ditherImage(modData,{...opts,_glitchShift:undefined,_rgbSplit:undefined,_scanPos:undefined,_scanInt:undefined,_waveTime:undefined,_waveInt:undefined});
    const rpx=result.data;

    // Scanline post-effect
    if(opts._scanPos!==undefined){
      const scanY=Math.floor(opts._scanPos*h);
      const thick=Math.max(4,Math.floor(h*0.04));
      const intensity=opts._scanInt/100;
      for(let y=Math.max(0,scanY-thick);y<Math.min(h,scanY+thick);y++){
        const dist=Math.abs(y-scanY)/thick;
        const boost=(1-dist)*intensity*180;
        for(let x=0;x<w;x++){
          const idx=(y*w+x)*4;
          rpx[idx]=Math.min(255,rpx[idx]+boost);
          rpx[idx+1]=Math.min(255,rpx[idx+1]+boost);
          rpx[idx+2]=Math.min(255,rpx[idx+2]+boost);
        }
      }
    }

    // Wave post-effect: apply per-row DPI variation is expensive,
    // instead apply brightness wave for visible effect
    if(opts._waveTime!==undefined){
      const wt=opts._waveTime, wi=opts._waveInt/100;
      for(let y=0;y<h;y++){
        const wave=Math.sin(y*0.05+wt)*wi*60;
        for(let x=0;x<w;x++){
          const idx=(y*w+x)*4;
          rpx[idx]=Math.min(255,Math.max(0,rpx[idx]+wave));
          rpx[idx+1]=Math.min(255,Math.max(0,rpx[idx+1]+wave));
          rpx[idx+2]=Math.min(255,Math.max(0,rpx[idx+2]+wave));
        }
      }
    }

    const out=canvasRef.current;
    out.width=w; out.height=h;
    out.getContext("2d").putImageData(result,0,0);
  },[algorithm,colorMode,palette,dpiScale,brightness,contrast,blurAmt,sharpenAmt,noise,halftoneAngle,animType,animSpeed,animIntensity]);

  // Animation preview loop
  const animLoop=useCallback((timestamp)=>{
    if(!animStartTimeRef.current) animStartTimeRef.current=timestamp;
    const t=(timestamp-animStartTimeRef.current)/1000;
    renderAnimFrame(t);
    animFrameIdRef.current=requestAnimationFrame(animLoop);
  },[renderAnimFrame]);

  const startAnimPreview=useCallback(()=>{
    if(animType==="None"||(!image&&!videoSrc))return;
    animStartTimeRef.current=0;
    setAnimPlaying(true);
    animFrameIdRef.current=requestAnimationFrame(animLoop);
  },[animType,image,videoSrc,animLoop]);

  const stopAnimPreview=useCallback(()=>{
    if(animFrameIdRef.current) cancelAnimationFrame(animFrameIdRef.current);
    animFrameIdRef.current=null;
    setAnimPlaying(false);
    // Re-render static
    if(image) processImage();
  },[image]);

  // Toggle animation preview
  const toggleAnimPreview=()=>{
    if(animPlaying) stopAnimPreview();
    else startAnimPreview();
  };

  // Stop animation when type changes to None
  useEffect(()=>{
    if(animType==="None"&&animPlaying) stopAnimPreview();
  },[animType]);

  // ─── ANIMATION EXPORT ─────────────────────────────────────────
  const startAnimExport=useCallback(()=>{
    const c=canvasRef.current;
    if(!c||animType==="None") return;
    animChunksRef.current=[];
    const mimeTypes=["video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm"];
    let mimeType=mimeTypes.find(t=>MediaRecorder.isTypeSupported(t))||"video/webm";
    const stream=c.captureStream(30);
    const recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:8000000});
    animRecorderRef.current=recorder;
    recorder.ondataavailable=(e)=>{if(e.data&&e.data.size>0)animChunksRef.current.push(e.data);};
    recorder.onstop=()=>{
      const blob=new Blob(animChunksRef.current,{type:mimeType});
      const url=URL.createObjectURL(blob);
      const link=document.createElement("a");
      link.download=`dithertone-${animType.toLowerCase().replace(/\s+/g,"-")}-anim.webm`;
      link.href=url; link.click();
      URL.revokeObjectURL(url);
      setAnimExporting(false);
      setAnimExportProgress(0);
    };

    const dur=animDuration;
    const startT=performance.now();

    const exportLoop=(timestamp)=>{
      const elapsed=(timestamp-startT)/1000;
      const progress=Math.min(100,Math.round((elapsed/dur)*100));
      setAnimExportProgress(progress);
      renderAnimFrame(elapsed);
      if(elapsed<dur){
        animFrameIdRef.current=requestAnimationFrame(exportLoop);
      } else {
        // Finish
        setTimeout(()=>{
          if(recorder.state==="recording") recorder.stop();
        },200);
        animFrameIdRef.current=null;
      }
    };

    recorder.start(100);
    setAnimExporting(true);
    setAnimExportProgress(0);
    animFrameIdRef.current=requestAnimationFrame(exportLoop);
  },[animType,animDuration,renderAnimFrame]);

  const stopAnimExport=useCallback(()=>{
    if(animFrameIdRef.current) cancelAnimationFrame(animFrameIdRef.current);
    animFrameIdRef.current=null;
    const rec=animRecorderRef.current;
    if(rec&&rec.state==="recording") rec.stop();
    setAnimExporting(false);
  },[]);

  const processImage=useCallback(()=>{
    if(!origCanvasRef.current||!canvasRef.current) return;
    const orig=origCanvasRef.current;
    const ctx=orig.getContext("2d",{willReadFrequently:true});
    const imgData=ctx.getImageData(0,0,orig.width,orig.height);
    const result=ditherImage(imgData,{
      algorithm,colorMode,palette,dpiScale,brightness,contrast,
      blur:blurAmt,sharpenAmt,noise,halftoneAngle
    });
    const out=canvasRef.current;
    out.width=orig.width; out.height=orig.height;
    out.getContext("2d").putImageData(result,0,0);
  },[algorithm,colorMode,palette,dpiScale,brightness,contrast,blurAmt,sharpenAmt,noise,halftoneAngle]);

  useEffect(()=>{
    if(mediaType==="image"&&image){
      setProcessing(true);
      requestAnimationFrame(()=>{processImage();setProcessing(false);});
    }
  },[processImage,image,mediaType]);

  const processVideoFrame=useCallback(()=>{
    const v=videoRef.current;
    if(!v||v.paused||v.ended){setIsPlaying(false);return;}
    const orig=origCanvasRef.current;
    orig.width=v.videoWidth; orig.height=v.videoHeight;
    orig.getContext("2d").drawImage(v,0,0);
    const mx=320;
    let sw=orig.width,sh=orig.height;
    if(sw>mx){sh=Math.round(sh*mx/sw);sw=mx;}
    const sc=document.createElement("canvas");
    sc.width=sw;sc.height=sh;
    sc.getContext("2d").drawImage(orig,0,0,sw,sh);
    const result=ditherImage(sc.getContext("2d").getImageData(0,0,sw,sh),{
      algorithm,colorMode,palette,dpiScale,brightness,contrast,
      blur:blurAmt,sharpenAmt,noise,halftoneAngle
    });
    const out=canvasRef.current;
    out.width=sw;out.height=sh;
    out.getContext("2d").putImageData(result,0,0);
    animFrameRef.current=requestAnimationFrame(processVideoFrame);
  },[algorithm,colorMode,palette,dpiScale,brightness,contrast,blurAmt,sharpenAmt,noise,halftoneAngle]);

  const handleFile=(e)=>{
    const file=e.target.files[0]; if(!file)return;
    if(animFrameRef.current)cancelAnimationFrame(animFrameRef.current);
    setIsPlaying(false);
    if(file.type.startsWith("video/")){
      setMediaType("video");setImage(null);setVideoSrc(URL.createObjectURL(file));
    } else {
      setMediaType("image");setVideoSrc(null);
      const reader=new FileReader();
      reader.onload=(ev)=>{
        const img=new Image();
        img.onload=()=>{
          let w=img.width,h=img.height;
          const mx=800;
          if(w>mx||h>mx){const r=Math.min(mx/w,mx/h);w=Math.round(w*r);h=Math.round(h*r);}
          const orig=origCanvasRef.current;
          orig.width=w;orig.height=h;
          orig.getContext("2d").drawImage(img,0,0,w,h);
          setImage(img);
        };
        img.src=ev.target.result;
      };
      reader.readAsDataURL(file);
    }
  };

  const handleVideoPlay=()=>{
    const v=videoRef.current;if(!v)return;
    if(v.paused){v.play();setIsPlaying(true);animFrameRef.current=requestAnimationFrame(processVideoFrame);}
    else{v.pause();setIsPlaying(false);if(animFrameRef.current)cancelAnimationFrame(animFrameRef.current);}
  };

  useEffect(()=>{
    if(mediaType==="video"&&isPlaying){
      if(animFrameRef.current)cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current=requestAnimationFrame(processVideoFrame);
    }
  },[processVideoFrame,mediaType,isPlaying]);

  // ─── EXPORT: image (PNG) ────────────────────────────────────
  const downloadImage=()=>{
    const c=canvasRef.current;if(!c)return;
    const link=document.createElement("a");
    link.download=`dithered-${algorithm.toLowerCase().replace(/\s+/g,"-")}.png`;
    link.href=c.toDataURL("image/png");link.click();
  };

  // ─── EXPORT: video (WebM) via MediaRecorder ────────────────
  const startVideoExport=()=>{
    const c=canvasRef.current;
    const v=videoRef.current;
    if(!c||!v) return;

    // Reset video to beginning
    v.currentTime=0;
    recordedChunksRef.current=[];

    // Pick a supported mime type
    const mimeTypes=["video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm","video/mp4"];
    let mimeType=mimeTypes.find(t=>MediaRecorder.isTypeSupported(t))||"video/webm";

    const stream=c.captureStream(30); // 30 fps
    const recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:5000000});
    mediaRecorderRef.current=recorder;

    recorder.ondataavailable=(e)=>{
      if(e.data&&e.data.size>0) recordedChunksRef.current.push(e.data);
    };

    recorder.onstop=()=>{
      const blob=new Blob(recordedChunksRef.current,{type:mimeType});
      const url=URL.createObjectURL(blob);
      const link=document.createElement("a");
      const ext=mimeType.includes("mp4")?"mp4":"webm";
      link.download=`dithered-${algorithm.toLowerCase().replace(/\s+/g,"-")}.${ext}`;
      link.href=url;
      link.click();
      URL.revokeObjectURL(url);
      setIsRecording(false);
      setRecordProgress(0);
    };

    // Track progress
    const duration=v.duration||10;
    const progressInterval=setInterval(()=>{
      if(!videoRef.current||videoRef.current.paused||videoRef.current.ended){
        clearInterval(progressInterval);
        return;
      }
      setRecordProgress(Math.min(100,Math.round((videoRef.current.currentTime/duration)*100)));
    },200);

    // Stop recording when video ends
    const onEnded=()=>{
      clearInterval(progressInterval);
      // Small delay to ensure last frames are captured
      setTimeout(()=>{
        if(recorder.state==="recording") recorder.stop();
        v.removeEventListener("ended",onEnded);
        v.loop=true; // restore loop
        setIsPlaying(false);
      },300);
    };
    v.loop=false; // disable loop so it ends
    v.addEventListener("ended",onEnded);

    // Start recording, then play
    recorder.start(100); // collect data every 100ms
    setIsRecording(true);
    setRecordProgress(0);
    v.play();
    setIsPlaying(true);
    if(animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    animFrameRef.current=requestAnimationFrame(processVideoFrame);
  };

  const stopVideoExport=()=>{
    const recorder=mediaRecorderRef.current;
    const v=videoRef.current;
    if(recorder&&recorder.state==="recording"){
      recorder.stop();
    }
    if(v){v.pause();v.loop=true;}
    setIsPlaying(false);
  };

  const handleExport=()=>{
    if(mediaType==="video"){
      if(isRecording) stopVideoExport();
      else startVideoExport();
    } else {
      downloadImage();
    }
  };

  const tabs=[
    {id:"algo",label:"ALGO",count:ALL_ALGOS.length},
    {id:"color",label:"COLOR"},
    {id:"adjust",label:"ADJUST"},
    {id:"scale",label:"SCALE"},
    {id:"anim",label:"ANIM"},
  ];

  const catForAlgo=Object.entries(ALGO_CATEGORIES).find(([,algos])=>algos.includes(algorithm));

  return(
    <div style={{display:"flex",flexDirection:"column",height:"100vh",width:"100%",
      background:"#0a0a0a",color:"#e0e0e0",fontFamily:F,overflow:"hidden"}}>
      <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@300;400;500;600;700&display=swap" rel="stylesheet"/>
      <style>{`@keyframes pulse{0%,100%{opacity:1}50%{opacity:0.6}}`}</style>

      {/* HEADER */}
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",
        padding:"8px 16px",borderBottom:"1px solid #181818",flexShrink:0,
        background:"linear-gradient(180deg,#111 0%,#0a0a0a 100%)"}}>
        <div style={{display:"flex",alignItems:"center",gap:10}}>
          <div style={{width:26,height:26,background:"#ff3e3e",borderRadius:4,
            display:"flex",alignItems:"center",justifyContent:"center",
            fontSize:13,fontWeight:700,color:"#000"}}>D</div>
          <span style={{fontSize:12,fontWeight:600,letterSpacing:3,color:"#fff"}}>DITHERTONE</span>
          <span style={{fontSize:8,color:"#ff3e3e",fontWeight:700,letterSpacing:2,
            background:"#ff3e3e18",padding:"2px 6px",borderRadius:3,border:"1px solid #ff3e3e33"}}>WEB</span>
        </div>
        <div style={{display:"flex",gap:6}}>
          <button onClick={()=>fileInputRef.current?.click()} style={{
            background:"#ff3e3e",color:"#000",border:"none",padding:"5px 14px",
            fontSize:9,fontFamily:F,fontWeight:700,cursor:"pointer",letterSpacing:2,borderRadius:3
          }}>UPLOAD</button>
          {(image||videoSrc)&&<button onClick={handleExport} style={{
            background:isRecording?"#ff3e3e":"transparent",
            color:isRecording?"#000":"#666",
            border:isRecording?"none":"1px solid #282828",padding:"5px 14px",
            fontSize:9,fontFamily:F,fontWeight:isRecording?700:500,cursor:"pointer",letterSpacing:2,borderRadius:3,
            animation:(isRecording||animExporting)?"pulse 1s infinite":""
          }}>{isRecording?`⏺ REC ${recordProgress}%`:animExporting?`⏺ ANIM ${animExportProgress}%`:mediaType==="video"?"EXPORT VIDEO":"EXPORT PNG"}</button>}
        </div>
        <input ref={fileInputRef} type="file" accept="image/*,video/*" onChange={handleFile} style={{display:"none"}}/>
      </div>

      <div style={{display:"flex",flex:1,overflow:"hidden"}}>
        {/* SIDEBAR */}
        <div style={{width:272,flexShrink:0,borderRight:"1px solid #181818",
          display:"flex",flexDirection:"column",overflow:"hidden",background:"#0c0c0c"}}>

          <div style={{display:"flex",borderBottom:"1px solid #181818",flexShrink:0}}>
            {tabs.map(t=>(
              <button key={t.id} onClick={()=>setActiveTab(t.id)} style={{
                flex:1,background:activeTab===t.id?"#151515":"transparent",
                color:activeTab===t.id?"#ff3e3e":"#444",border:"none",
                padding:"7px 0",fontSize:7.5,fontFamily:F,cursor:"pointer",
                letterSpacing:1.5,fontWeight:700,
                borderBottom:activeTab===t.id?"2px solid #ff3e3e":"2px solid transparent"
              }}>{t.label}{t.count?` (${t.count})`:""}</button>
            ))}
          </div>

          <div style={{flex:1,overflow:"auto",padding:"10px 10px"}}>
            {activeTab==="algo"&&Object.entries(ALGO_CATEGORIES).map(([cat,algos])=>(
              <div key={cat} style={{marginBottom:4}}>
                <button onClick={()=>setExpandedCat(expandedCat===cat?null:cat)} style={{
                  background:expandedCat===cat?"#151515":"transparent",
                  border:"none",width:"100%",textAlign:"left",padding:"6px 8px",
                  fontFamily:F,fontSize:8,fontWeight:700,letterSpacing:2,
                  color:expandedCat===cat?"#ff3e3e":"#444",cursor:"pointer",
                  borderRadius:3,display:"flex",justifyContent:"space-between",alignItems:"center"
                }}>
                  <span>{cat}</span>
                  <span style={{display:"flex",alignItems:"center",gap:6}}>
                    <span style={{fontSize:8,color:"#333",fontWeight:400}}>{algos.length}</span>
                    <span style={{fontSize:9,color:"#333"}}>{expandedCat===cat?"−":"+"}</span>
                  </span>
                </button>
                {expandedCat===cat&&(
                  <div style={{padding:"4px 0 4px 4px"}}>
                    {algos.map(a=>(
                      <button key={a} onClick={()=>setAlgorithm(a)} style={{
                        background:algorithm===a?"#1c1c1c":"transparent",
                        color:algorithm===a?"#ff3e3e":"#777",
                        border:algorithm===a?"1px solid #ff3e3e22":"1px solid transparent",
                        padding:"5px 10px",fontSize:10.5,fontFamily:F,
                        cursor:"pointer",textAlign:"left",borderRadius:3,
                        width:"100%",display:"block",marginBottom:1,
                        fontWeight:algorithm===a?600:400
                      }}>{a}</button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {activeTab==="color"&&<>
              <div style={{fontSize:8,color:"#444",letterSpacing:2,marginBottom:8,fontWeight:700}}>COLOR MODE</div>
              <div style={{display:"flex",gap:3,marginBottom:18,flexWrap:"wrap"}}>
                {COLOR_MODES.map(m=>(
                  <button key={m} onClick={()=>setColorMode(m)} style={{
                    background:colorMode===m?"#ff3e3e":"#161616",
                    color:colorMode===m?"#000":"#777",
                    border:colorMode===m?"none":"1px solid #222",
                    padding:"4px 10px",fontSize:9,fontFamily:F,cursor:"pointer",
                    borderRadius:3,fontWeight:600
                  }}>{m}</button>
                ))}
              </div>
              <div style={{fontSize:8,color:"#444",letterSpacing:2,marginBottom:8,fontWeight:700}}>PALETTE</div>
              <div style={{display:"flex",flexDirection:"column",gap:2}}>
                {Object.keys(PALETTES).map(p=>(
                  <button key={p} onClick={()=>setPalette(p)} style={{
                    background:palette===p?"#181818":"transparent",
                    border:palette===p?"1px solid #ff3e3e22":"1px solid transparent",
                    padding:"5px 8px",cursor:"pointer",borderRadius:3,
                    display:"flex",alignItems:"center",gap:8,width:"100%",textAlign:"left"
                  }}>
                    <div style={{display:"flex",gap:1.5,flexShrink:0}}>
                      {PALETTES[p].slice(0,8).map((c,i)=>(
                        <div key={i} style={{width:8,height:8,borderRadius:1.5,
                          background:`rgb(${c[0]},${c[1]},${c[2]})`,border:"1px solid #333"}}/>
                      ))}
                    </div>
                    <span style={{fontSize:9.5,fontFamily:F,color:palette===p?"#ff3e3e":"#666",
                      fontWeight:palette===p?600:400}}>{p}</span>
                  </button>
                ))}
              </div>
            </>}

            {activeTab==="adjust"&&<>
              <div style={{fontSize:8,color:"#444",letterSpacing:2,marginBottom:12,fontWeight:700}}>PRE-PROCESSING</div>
              <Slider label="Brightness" value={brightness} onChange={setBrightness} min={-100} max={100}/>
              <Slider label="Contrast" value={contrast} onChange={setContrast} min={-100} max={100}/>
              <Slider label="Blur" value={blurAmt} onChange={setBlurAmt} min={0} max={5}/>
              <Slider label="Sharpen" value={sharpenAmt} onChange={setSharpenAmt} min={0} max={10}/>
              <Slider label="Noise" value={noise} onChange={setNoise} min={0} max={100}/>
              {algorithm.startsWith("Halftone")&&<>
                <div style={{height:1,background:"#1a1a1a",margin:"12px 0"}}/>
                <div style={{fontSize:8,color:"#444",letterSpacing:2,marginBottom:12,fontWeight:700}}>HALFTONE</div>
                <Slider label="Angle" value={halftoneAngle} onChange={setHalftoneAngle} min={0} max={90} unit="deg"/>
              </>}
            </>}

            {activeTab==="scale"&&<>
              <div style={{fontSize:8,color:"#444",letterSpacing:2,marginBottom:12,fontWeight:700}}>DPI SCALE</div>
              <Slider label="DPI" value={dpiScale} onChange={setDpiScale} min={4} max={300} unit=" DPI"/>
              <div style={{display:"flex",gap:4,flexWrap:"wrap",marginTop:12}}>
                {[4,8,12,18,36,42,72,110,150,200,300].map(d=>(
                  <button key={d} onClick={()=>setDpiScale(d)} style={{
                    background:dpiScale===d?"#ff3e3e":"#161616",
                    color:dpiScale===d?"#000":"#555",
                    border:dpiScale===d?"none":"1px solid #222",
                    padding:"3px 10px",fontSize:9,fontFamily:F,
                    cursor:"pointer",borderRadius:3,fontWeight:600
                  }}>{d}</button>
                ))}
              </div>
              <div style={{marginTop:20,fontSize:9,color:"#333",lineHeight:1.7}}>
                Lower DPI creates larger pattern cells.
                Higher DPI produces finer, tighter detail.
              </div>
            </>}

            {activeTab==="anim"&&<>
              <div style={{fontSize:8,color:"#444",letterSpacing:2,marginBottom:10,fontWeight:700}}>ANIMATION TYPE</div>
              <div style={{display:"flex",flexDirection:"column",gap:2,marginBottom:16}}>
                {Object.entries(ANIM_TYPES).map(([name,def])=>(
                  <button key={name} onClick={()=>setAnimType(name)} style={{
                    background:animType===name?"#1c1c1c":"transparent",
                    color:animType===name?"#ff3e3e":"#777",
                    border:animType===name?"1px solid #ff3e3e22":"1px solid transparent",
                    padding:"5px 10px",fontSize:10.5,fontFamily:F,
                    cursor:"pointer",textAlign:"left",borderRadius:3,
                    width:"100%",display:"block",marginBottom:0,
                    fontWeight:animType===name?600:400
                  }}>
                    <div>{name}</div>
                    {def&&<div style={{fontSize:8,color:"#444",marginTop:2,fontWeight:400}}>{def.desc}</div>}
                  </button>
                ))}
              </div>

              {animType!=="None"&&<>
                <div style={{height:1,background:"#1a1a1a",margin:"8px 0 12px"}}/>
                <div style={{fontSize:8,color:"#444",letterSpacing:2,marginBottom:12,fontWeight:700}}>PARAMETERS</div>
                <Slider label="Speed" value={animSpeed} onChange={setAnimSpeed} min={5} max={100}/>
                <Slider label="Intensity" value={animIntensity} onChange={setAnimIntensity} min={5} max={100}/>

                <div style={{height:1,background:"#1a1a1a",margin:"8px 0 12px"}}/>
                <div style={{fontSize:8,color:"#444",letterSpacing:2,marginBottom:12,fontWeight:700}}>PREVIEW</div>
                <button onClick={toggleAnimPreview} disabled={!image&&!videoSrc} style={{
                  width:"100%",background:animPlaying?"#ff3e3e":"#161616",
                  color:animPlaying?"#000":"#aaa",
                  border:animPlaying?"none":"1px solid #282828",
                  padding:"8px 0",fontSize:10,fontFamily:F,fontWeight:700,
                  cursor:"pointer",borderRadius:4,letterSpacing:2,
                  opacity:!image&&!videoSrc?0.3:1
                }}>{animPlaying?"⏹ STOP PREVIEW":"▶ PLAY PREVIEW"}</button>

                <div style={{height:1,background:"#1a1a1a",margin:"12px 0"}}/>
                <div style={{fontSize:8,color:"#444",letterSpacing:2,marginBottom:12,fontWeight:700}}>EXPORT ANIMATION</div>
                <Slider label="Duration" value={animDuration} onChange={setAnimDuration} min={1} max={15} unit="s"/>
                <div style={{display:"flex",gap:4,flexWrap:"wrap",marginBottom:10}}>
                  {[1,2,3,5,8,10].map(d=>(
                    <button key={d} onClick={()=>setAnimDuration(d)} style={{
                      background:animDuration===d?"#ff3e3e":"#161616",
                      color:animDuration===d?"#000":"#555",
                      border:animDuration===d?"none":"1px solid #222",
                      padding:"3px 8px",fontSize:9,fontFamily:F,
                      cursor:"pointer",borderRadius:3,fontWeight:600
                    }}>{d}s</button>
                  ))}
                </div>
                <button onClick={animExporting?stopAnimExport:startAnimExport}
                  disabled={!image&&!videoSrc} style={{
                  width:"100%",
                  background:animExporting?"#ff3e3e":"#222",
                  color:animExporting?"#000":"#aaa",
                  border:"none",padding:"8px 0",fontSize:10,fontFamily:F,fontWeight:700,
                  cursor:"pointer",borderRadius:4,letterSpacing:2,
                  opacity:!image&&!videoSrc?0.3:1,
                  animation:animExporting?"pulse 1s infinite":""
                }}>{animExporting?`⏺ RECORDING ${animExportProgress}%`:"EXPORT AS WEBM"}</button>
                {animExporting&&<div style={{marginTop:6,height:3,background:"#1a1a1a",borderRadius:2,overflow:"hidden"}}>
                  <div style={{width:`${animExportProgress}%`,height:"100%",background:"#ff3e3e",borderRadius:2,transition:"width 0.3s"}}/>
                </div>}
              </>}
            </>}
          </div>
        </div>

        {/* CANVAS */}
        <div
          ref={el=>{
            if(el&&!el.__wheelAttached){
              el.addEventListener("wheel",(e)=>{
                e.preventDefault();
                const factor=e.deltaY>0?0.9:1.1;
                setZoom(z=>Math.max(0.05,Math.min(30,z*factor)));
              },{passive:false});
              el.__wheelAttached=true;
            }
          }}
          onMouseDown={(e)=>{
            if(e.button!==0||!image&&!videoSrc)return;
            isPanningRef.current=true;
            panStartRef.current={x:e.clientX,y:e.clientY};
            panOffsetStartRef.current={...panOffset};
            e.currentTarget.style.cursor="grabbing";
          }}
          onMouseMove={(e)=>{
            if(!isPanningRef.current)return;
            const dx=e.clientX-panStartRef.current.x;
            const dy=e.clientY-panStartRef.current.y;
            setPanOffset({x:panOffsetStartRef.current.x+dx,y:panOffsetStartRef.current.y+dy});
          }}
          onMouseUp={(e)=>{isPanningRef.current=false;if(image||videoSrc)e.currentTarget.style.cursor="grab";}}
          onMouseLeave={(e)=>{isPanningRef.current=false;if(image||videoSrc)e.currentTarget.style.cursor="grab";}}
          style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",
          overflow:"hidden",position:"relative",cursor:image||videoSrc?"grab":"default",
          background:"repeating-conic-gradient(#0f0f0f 0% 25%,#0c0c0c 0% 50%) 0 0/20px 20px"}}>
          <canvas ref={origCanvasRef} style={{display:"none"}}/>
          {!image&&!videoSrc?(
            <div onClick={()=>fileInputRef.current?.click()} style={{
              cursor:"pointer",textAlign:"center",padding:48,
              border:"2px dashed #1a1a1a",borderRadius:10,maxWidth:420,transition:"border-color 0.3s"
            }}
              onMouseEnter={e=>e.currentTarget.style.borderColor="#ff3e3e33"}
              onMouseLeave={e=>e.currentTarget.style.borderColor="#1a1a1a"}>
              <div style={{fontSize:40,color:"#1a1a1a",marginBottom:16}}>&#9783;</div>
              <div style={{fontSize:12,color:"#555",marginBottom:8,fontWeight:500,letterSpacing:1}}>
                Upload an image or video
              </div>
              <div style={{fontSize:9,color:"#333",letterSpacing:0.5}}>PNG · JPG · WEBP · MP4 · WEBM</div>
              <div style={{marginTop:20,background:"#ff3e3e",color:"#000",display:"inline-block",
                padding:"6px 20px",borderRadius:4,fontSize:9,fontWeight:700,letterSpacing:2}}>BROWSE FILES</div>
            </div>
          ):(
            <div style={{
              transform:`translate(${panOffset.x}px,${panOffset.y}px) scale(${zoom})`,
              transformOrigin:"center center",
              willChange:"transform"
            }}>
              {videoSrc&&<video ref={videoRef} src={videoSrc} style={{display:"none"}} loop muted playsInline
                onLoadedData={()=>{
                  const v=videoRef.current;if(!v)return;
                  origCanvasRef.current.width=v.videoWidth;
                  origCanvasRef.current.height=v.videoHeight;
                  origCanvasRef.current.getContext("2d").drawImage(v,0,0);
                  processImage();
                }}/>}
              <canvas ref={canvasRef} style={{
                maxWidth:zoom<=1?`${Math.round(100/zoom)}%`:"none",
                maxHeight:zoom<=1?`calc((100vh - 70px) / ${zoom})`:"none",
                imageRendering:dpiScale<72?"pixelated":"auto",
                display:"block"
              }}/>
            </div>
          )}

          {/* Overlays (outside zoom transform) */}
          {(image||videoSrc)&&<>
            {processing&&<div style={{position:"absolute",top:10,right:10,zIndex:10,
              background:"#ff3e3e",color:"#000",fontSize:8,
              padding:"3px 10px",borderRadius:3,fontWeight:700,letterSpacing:1.5}}>PROCESSING</div>}
            {isRecording&&<div style={{position:"absolute",top:10,left:10,zIndex:10,
              display:"flex",alignItems:"center",gap:6,
              background:"#000c",backdropFilter:"blur(8px)",
              padding:"6px 12px",borderRadius:4,border:"1px solid #ff3e3e55"}}>
              <div style={{width:8,height:8,borderRadius:"50%",background:"#ff3e3e",animation:"pulse 0.8s infinite"}}/>
              <span style={{fontSize:9,fontWeight:700,letterSpacing:1.5,color:"#ff3e3e"}}>REC {recordProgress}%</span>
              <div style={{width:60,height:3,background:"#222",borderRadius:2,overflow:"hidden",marginLeft:4}}>
                <div style={{width:`${recordProgress}%`,height:"100%",background:"#ff3e3e",borderRadius:2,transition:"width 0.2s"}}/>
              </div>
            </div>}
            {(animPlaying&&!animExporting)&&<div style={{position:"absolute",top:10,left:10,zIndex:10,
              display:"flex",alignItems:"center",gap:6,
              background:"#000c",backdropFilter:"blur(8px)",
              padding:"6px 12px",borderRadius:4,border:"1px solid #3e8fff55"}}>
              <div style={{width:8,height:8,borderRadius:"50%",background:"#3e8fff",animation:"pulse 0.8s infinite"}}/>
              <span style={{fontSize:9,fontWeight:700,letterSpacing:1.5,color:"#3e8fff"}}>{animType.toUpperCase()}</span>
            </div>}
            {animExporting&&<div style={{position:"absolute",top:10,left:10,zIndex:10,
              display:"flex",alignItems:"center",gap:6,
              background:"#000c",backdropFilter:"blur(8px)",
              padding:"6px 12px",borderRadius:4,border:"1px solid #ff3e3e55"}}>
              <div style={{width:8,height:8,borderRadius:"50%",background:"#ff3e3e",animation:"pulse 0.8s infinite"}}/>
              <span style={{fontSize:9,fontWeight:700,letterSpacing:1.5,color:"#ff3e3e"}}>EXPORT {animExportProgress}%</span>
              <div style={{width:60,height:3,background:"#222",borderRadius:2,overflow:"hidden",marginLeft:4}}>
                <div style={{width:`${animExportProgress}%`,height:"100%",background:"#ff3e3e",borderRadius:2,transition:"width 0.2s"}}/>
              </div>
            </div>}
            {videoSrc&&<button onClick={isRecording?stopVideoExport:handleVideoPlay} style={{
              position:"absolute",bottom:16,left:"50%",transform:"translateX(-50%)",zIndex:10,
              background:"#ff3e3eDD",color:"#000",border:"none",
              padding:"8px 28px",fontSize:10,fontFamily:F,
              fontWeight:700,cursor:"pointer",borderRadius:4,letterSpacing:2
            }}>{isRecording?"⏹ STOP REC":isPlaying?"PAUSE":"PLAY"}</button>}

            {/* ZOOM CONTROLS */}
            <div style={{position:"absolute",bottom:videoSrc?58:16,right:16,zIndex:10,
              display:"flex",flexDirection:"column",gap:3,alignItems:"center"}}>
              <button onClick={()=>setZoom(z=>Math.min(30,z*1.5))} style={{
                width:28,height:28,background:"#111d",backdropFilter:"blur(8px)",
                border:"1px solid #282828",borderRadius:4,color:"#888",fontSize:15,
                cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",
                fontFamily:F,lineHeight:1
              }}>+</button>
              <div onClick={()=>{setZoom(1);setPanOffset({x:0,y:0});}} style={{
                fontSize:8,color:"#666",fontFamily:F,fontWeight:600,letterSpacing:0.5,
                background:"#111d",backdropFilter:"blur(8px)",padding:"3px 6px",borderRadius:3,
                border:"1px solid #282828",cursor:"pointer",whiteSpace:"nowrap",textAlign:"center",
                minWidth:38
              }}>{Math.round(zoom*100)}%</div>
              <button onClick={()=>setZoom(z=>Math.max(0.05,z/1.5))} style={{
                width:28,height:28,background:"#111d",backdropFilter:"blur(8px)",
                border:"1px solid #282828",borderRadius:4,color:"#888",fontSize:15,
                cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",
                fontFamily:F,lineHeight:1
              }}>−</button>
              <button onClick={()=>{setZoom(1);setPanOffset({x:0,y:0});}} title="Reset view" style={{
                width:28,height:28,background:"#111d",backdropFilter:"blur(8px)",
                border:"1px solid #282828",borderRadius:4,color:"#555",fontSize:8,
                cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",
                fontFamily:F,fontWeight:700,letterSpacing:0.5
              }}>FIT</button>
            </div>
          </>}
        </div>
      </div>

      {/* STATUS */}
      <div style={{padding:"4px 16px",borderTop:"1px solid #181818",
        display:"flex",justifyContent:"space-between",fontSize:8,
        color:"#2a2a2a",letterSpacing:1.5,flexShrink:0,background:"#090909",fontWeight:500}}>
        <span>
          <span style={{color:"#ff3e3e55"}}>ALG</span> {algorithm}
          <span style={{color:"#ff3e3e55"}}> · MODE</span> {colorMode}
          <span style={{color:"#ff3e3e55"}}> · PAL</span> {palette}
          {animType!=="None"&&<><span style={{color:"#3e8fff55"}}> · ANIM</span> {animType}</>}
        </span>
        <span>{dpiScale} DPI <span style={{color:"#ff3e3e55"}}>·</span> {Math.round(zoom*100)}% <span style={{color:"#ff3e3e55"}}>·</span> {ALL_ALGOS.length} algorithms</span>
      </div>
    </div>
  );
}

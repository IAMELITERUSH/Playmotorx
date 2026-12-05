/* ===========================================================
   MotorX — New Jersey (real OpenStreetMap data, streamed in tiles)
   Map data © OpenStreetMap contributors (ODbL).
   Loaded after the main script; uses its globals (THREE, scene, P, teleport, ...).
   =========================================================== */
(function(){
'use strict';
const M=window.MXENV;
const NJ=window.NJ={on:false,ready:false,idx:null,tiles:new Map(),loading:new Set(),group:null,hidden:null,mask:null,frame:0,lastTile:'',stats:{tiles:0,bld:0}};
const T=400,LOAD_R=760,KEEP_R=1250;
const KX0=111320,KY=110574;
let KX=KX0,LAT0=40.7,LON0=-74.09;
const toXZ=(lat,lon)=>[(lon-LON0)*KX,-(lat-LAT0)*KY];

/* ---------- materials ---------- */
let matShop,shopTex,matFlat,matBld,matWater,waterMesh,winTex,winEmi,matLamp,matGlow,matSky,skyline;
function makeWinTex(){
  const S=256,c=document.createElement('canvas');c.width=c.height=S;const x=c.getContext('2d');
  x.fillStyle='#ffffff';x.fillRect(0,0,S,S);
  const e=document.createElement('canvas');e.width=e.height=S;const y=e.getContext('2d');
  y.fillStyle='#000';y.fillRect(0,0,S,S);
  let seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
  for(let a=0;a<4;a++)for(let b=0;b<4;b++){
    const px=a*64,py=b*64;
    x.fillStyle=(rnd()<.5)?'#6f8aa6':'#5b7794';x.fillRect(px+13,py+12,38,38);
    x.fillStyle='#c9d6e3';x.fillRect(px+13,py+12,38,5);
    x.fillStyle='#3b4f66';x.fillRect(px+31,py+12,2,38);
    if(rnd()<.42){y.fillStyle=rnd()<.8?'#ffd98a':'#bfe0ff';y.fillRect(px+13,py+12,38,38);}
  }
  winTex=new THREE.CanvasTexture(c);winEmi=new THREE.CanvasTexture(e);
  for(const t of[winTex,winEmi]){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;}
}
function initMats(){
  if(matFlat)return;
  makeWinTex();
  {const c=document.createElement('canvas');c.width=1024;c.height=128;const x=c.getContext('2d');
   const W=['DELI','PIZZA','DINER','LIQUORS','PHARMACY','NAILS','BARBER','CAFE'],AW=['#c1121f','#1d6b3a','#1e4fa3','#e9a100','#6a1b9a','#00897b','#e4572e','#264653'],BK=['#8a4b3a','#9b8f7a','#6b6f78','#a0623e'];
   for(let i=0;i<8;i++){const ox=i*128;x.fillStyle=BK[i%4];x.fillRect(ox,0,128,128);
    x.fillStyle=AW[i];x.fillRect(ox,8,128,26);x.fillStyle='rgba(255,255,255,.5)';for(let k=0;k<8;k++)x.fillRect(ox+k*16,8,8,26);
    x.fillStyle='#1f2a33';x.fillRect(ox+6,40,116,78);x.fillStyle='#9fc6dc';x.fillRect(ox+10,44,50,70);x.fillRect(ox+68,44,50,36);x.fillStyle='#35424d';x.fillRect(ox+68,84,22,30);
    x.fillStyle='#fff7d6';x.fillRect(ox+10,2,108,6);x.font='bold 18px sans-serif';x.fillStyle='#111';x.textAlign='center';x.fillText(W[i],ox+64,6+14);}
   shopTex=new THREE.CanvasTexture(c);shopTex.anisotropy=4;
   matShop=new THREE.MeshLambertMaterial({vertexColors:true,map:shopTex,emissive:new THREE.Color(0,0,0),emissiveMap:shopTex});}
  matFlat=new THREE.MeshLambertMaterial({vertexColors:true});
  matBld=new THREE.MeshLambertMaterial({vertexColors:true,map:winTex,emissive:new THREE.Color(0,0,0),emissiveMap:winEmi});
  matWater=new THREE.MeshLambertMaterial({color:0x2f6b99});
  matLamp=new THREE.MeshBasicMaterial({vertexColors:true,color:0x555555});
  {const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');const g=x.createRadialGradient(32,32,1,32,32,31);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.4,'rgba(255,255,255,.35)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,64,64);
   matGlow=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,color:0xffc47a,opacity:0,fog:true});}
  matSky=new THREE.MeshLambertMaterial({vertexColors:true,map:winTex,emissive:new THREE.Color(0,0,0),emissiveMap:winEmi,fog:false});
  waterMesh=new THREE.Mesh(new THREE.PlaneGeometry(60000,60000).rotateX(-Math.PI/2),matWater);
  waterMesh.position.y=-.35;waterMesh.frustumCulled=false;waterMesh.receiveShadow=false;
}

/* ---------- geometry helpers ---------- */
function hash(a,b){let h=(a*374761393+b*668265263)|0;h=(h^(h>>>13))*1274126177|0;return((h^(h>>>16))>>>0)/4294967296;}
const ROAD_W_BASE={0:9,1:5,2:8.5,3:5,4:7.5,5:4.6,6:7,7:4.6,8:6.4,9:4.4,10:6,11:6,12:4.6,13:3.8},ROAD_W={};for(const k in ROAD_W_BASE)ROAD_W[k]=Math.min(24,Math.max(9,ROAD_W_BASE[k]*2.3));
const ROAD_COL={0:0x3b3e43,1:0x3f4247,2:0x3d4045,3:0x404348,4:0x43464b,5:0x45484d,6:0x474a4f,7:0x474a4f,8:0x4a4d52,9:0x4a4d52,10:0x4c4f54,11:0x4e5156,12:0x505358,13:0x55585d};
class Buf{constructor(){this.p=[];this.n=[];this.c=[];this.u=[];this.i=[];}
  v(x,y,z,nx,ny,nz,r,g,b,u,w){const k=this.p.length/3;this.p.push(x,y,z);this.n.push(nx,ny,nz);this.c.push(r,g,b);this.u.push(u||0,w||0);return k;}
  geo(uv){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3));g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3));
    if(uv)g.setAttribute('uv',new THREE.Float32BufferAttribute(this.u,2));g.setIndex(this.i);g.computeBoundingSphere();return g;}}
const _c=new THREE.Color();
function col(hex,j,rr){_c.setHex(hex);const f=1+(j||0)*(rr-.5);return[_c.r*f,_c.g*f,_c.b*f];}
// add a triangle, flipping so the face normal points along (nx,ny,nz)
function tri(B,a,b,c,nx,ny,nz){
  const p=B.p;const ax=p[a*3],ay=p[a*3+1],az=p[a*3+2],bx=p[b*3],by=p[b*3+1],bz=p[b*3+2],cx=p[c*3],cy=p[c*3+1],cz=p[c*3+2];
  const ux=bx-ax,uy=by-ay,uz=bz-az,vx=cx-ax,vy=cy-ay,vz=cz-az;
  const gx=uy*vz-uz*vy,gy=uz*vx-ux*vz,gz=ux*vy-uy*vx;
  if(gx*nx+gy*ny+gz*nz>=0)B.i.push(a,b,c);else B.i.push(a,c,b);
}
function ribbon(B,pts,w,y,rgb,ys){
  const n=pts.length/2;if(n<2)return;
  for(let i=0;i<n;i++){
    const i0=Math.max(0,i-1),i1=Math.min(n-1,i+1);
    let tx=pts[i1*2]-pts[i0*2],tz=pts[i1*2+1]-pts[i0*2+1];const L=Math.hypot(tx,tz)||1;tx/=L;tz/=L;
    const nx=-tz*w/2,nz=tx*w/2,yy=y+(ys?ys[i]:0);
    const a=B.v(pts[i*2]+nx,yy,pts[i*2+1]+nz,0,1,0,rgb[0],rgb[1],rgb[2]);
    const b=B.v(pts[i*2]-nx,yy,pts[i*2+1]-nz,0,1,0,rgb[0],rgb[1],rgb[2]);
    if(i>0){tri(B,a-2,b-2,a,0,1,0);tri(B,b-2,b,a,0,1,0);}
  }
}
// bridge deck sides + support columns
function deckExtras(B,pts,ys,w){
  const n=pts.length/2,sc=col(0x6a6c70,0,0),pc=col(0x55575b,0,0);let acc=0,next=12;
  for(let i=0;i<n-1;i++){
    const x0=pts[i*2],z0=pts[i*2+1],x1=pts[i*2+2],z1=pts[i*2+3],y0=ys[i],y1=ys[i+1],dx=x1-x0,dz=z1-z0,L=Math.hypot(dx,dz);if(L<.05)continue;
    const nx=-dz/L,nz=dx/L,hw=w/2;
    for(const sd of[1,-1]){
      const ax=x0+nx*hw*sd,az=z0+nz*hw*sd,bx=x1+nx*hw*sd,bz=z1+nz*hw*sd;
      const k=B.v(ax,y0+.04,az,nx*sd,0,nz*sd,sc[0],sc[1],sc[2]);B.v(bx,y1+.04,bz,nx*sd,0,nz*sd,sc[0],sc[1],sc[2]);B.v(bx,y1-1.1,bz,nx*sd,0,nz*sd,sc[0]*.8,sc[1]*.8,sc[2]*.8);B.v(ax,y0-1.1,az,nx*sd,0,nz*sd,sc[0]*.8,sc[1]*.8,sc[2]*.8);
      tri(B,k,k+1,k+2,nx*sd,0,nz*sd);tri(B,k,k+2,k+3,nx*sd,0,nz*sd);
      // low parapet
      const pk=B.v(ax,y0+.04,az,nx*sd,0,nz*sd,.62,.62,.64);B.v(bx,y1+.04,bz,nx*sd,0,nz*sd,.62,.62,.64);B.v(bx,y1+.95,bz,nx*sd,0,nz*sd,.7,.7,.72);B.v(ax,y0+.95,az,nx*sd,0,nz*sd,.7,.7,.72);
      tri(B,pk,pk+1,pk+2,nx*sd,0,nz*sd);tri(B,pk,pk+2,pk+3,nx*sd,0,nz*sd);
      tri(B,pk,pk+1,pk+2,-nx*sd,0,-nz*sd);tri(B,pk,pk+2,pk+3,-nx*sd,0,-nz*sd);
    }
    while(acc+L>=next){const f=(next-acc)/L,y=y0+(y1-y0)*f;if(y>2)boxB(B,x0+dx*f,0,z0+dz*f,1.6,y-1.0,1.6,pc);next+=34;}
    if(y0>16&&y1>16){const tc=[.42,.52,.5];
      for(const sd of[1,-1]){const ax=x0+nx*hw*sd,az=z0+nz*hw*sd,bx=x1+nx*hw*sd,bz=z1+nz*hw*sd;
        beam(B,ax,y0+6.2,az,bx,y1+6.2,bz,.5,tc);beam(B,ax,y0+.9,az,ax,y0+6.2,az,.4,tc);beam(B,ax,y0+.9,az,bx,y1+6.2,bz,.25,tc);}}
    acc+=L;
  }
}
function polyFlat(B,pts,y,rgb){
  const n=pts.length/2;if(n<3)return;
  const cont=[];for(let i=0;i<n;i++)cont.push(new THREE.Vector2(pts[i*2],pts[i*2+1]));
  let faces;try{faces=THREE.ShapeUtils.triangulateShape(cont,[]);}catch(e){return;}
  const k0=B.p.length/3;
  for(let i=0;i<n;i++)B.v(pts[i*2],y,pts[i*2+1],0,1,0,rgb[0],rgb[1],rgb[2]);
  for(const f of faces)tri(B,k0+f[0],k0+f[1],k0+f[2],0,1,0);
}
const BPAL=[0xb9623f,0xc8b79a,0x9aa1a8,0xd8d0c0,0xa6745a,0x8c8f94,0xcdbf9d,0x7e8794,0xe0d6c3,0xb08060];
function building(B,pts,hgt,kind,seedA,seedB){
  const n=pts.length/2;if(n<3)return false;
  // area sign
  let s=0;for(let i=0;i<n;i++){const j=(i+1)%n;s+=pts[i*2]*pts[j*2+1]-pts[j*2]*pts[i*2+1];}
  const r1=hash(seedA,seedB),r2=hash(seedB,seedA+7);
  let H=hgt;
  if(!H){
    switch(kind){case 0:H=5.5+r1*3.5;break;case 1:H=11+r1*18;break;case 2:H=7+r1*8;break;case 3:H=16+r1*40;break;case 4:H=8+r1*5;break;case 5:H=9+r1*8;break;case 6:H=9+r1*4;break;default:H=6+r1*9;}
    // bigger footprints tend to be taller
    const area=Math.abs(s)/2;if(kind>=2&&kind!==4&&area>1400)H+=r2*18;
  }
  H=Math.max(3,Math.min(H,260));
  let roofDone=false;
  const wallCol=BPAL[Math.floor(r2*BPAL.length)];
  const wc=col(wallCol,1,r1),rc=col(0x5a5d62,1,r2);
  const areaB=Math.abs(s)/2;
  if((kind===0||(kind===7&&H<9&&areaB<240))&&areaB<420&&n<=10){
    let cx=0,cz=0;for(let i=0;i<n;i++){cx+=pts[i*2];cz+=pts[i*2+1];}cx/=n;cz/=n;
    const rc2=col([0x7a4a3a,0x5d6065,0x8a5a45,0x4f5358,0x6b4a3d][Math.floor(r1*5)],1,r2);
    const ka=B.v(cx,H+1.4+r2*1.6,cz,0,1,0,rc2[0]*1.1,rc2[1]*1.1,rc2[2]*1.1,.012,.012);
    for(let i=0;i<n;i++){const j=(i+1)%n;
      const p0=B.v(pts[i*2],H,pts[i*2+1],0,1,0,rc2[0],rc2[1],rc2[2],.012,.012),p1=B.v(pts[j*2],H,pts[j*2+1],0,1,0,rc2[0],rc2[1],rc2[2],.012,.012);
      tri(B,p0,p1,ka,0,.6,0);}
    roofDone=true;
  }
  // roof
  const cont=[];for(let i=0;i<n;i++)cont.push(new THREE.Vector2(pts[i*2],pts[i*2+1]));
  let faces;try{faces=THREE.ShapeUtils.triangulateShape(cont,[]);}catch(e){faces=null;}
  if(!faces||!faces.length)return false;
  if(!roofDone){
    const k0=B.p.length/3;
    for(let i=0;i<n;i++)B.v(pts[i*2],H,pts[i*2+1],0,1,0,rc[0],rc[1],rc[2],.012,.012);
    for(const f of faces)tri(B,k0+f[0],k0+f[1],k0+f[2],0,1,0);
    // rooftop unit on bigger flat roofs
    if(areaB>180&&H>6){let cx=0,cz=0;for(let i=0;i<n;i++){cx+=pts[i*2];cz+=pts[i*2+1];}cx/=n;cz/=n;if(inPoly(cx,cz,pts))boxB(B,cx,H,cz,3+r1*3,1.6+r2*1.4,3+r2*3,[.42,.43,.45],false);}
  }
  // walls
  let acc=0;
  for(let i=0;i<n;i++){
    const j=(i+1)%n,x0=pts[i*2],z0=pts[i*2+1],x1=pts[j*2],z1=pts[j*2+1];
    const dx=x1-x0,dz=z1-z0,L=Math.hypot(dx,dz);if(L<.05)continue;
    let nx=dz/L,nz=-dx/L;if(s<0){nx=-nx;nz=-nz;}
    const u0=acc/16,u1=(acc+L)/16,v1=H/13.2;acc+=L;
    const a=B.v(x0,0,z0,nx,0,nz,wc[0],wc[1],wc[2],u0,0);
    const b=B.v(x1,0,z1,nx,0,nz,wc[0],wc[1],wc[2],u1,0);
    const c=B.v(x1,H,z1,nx,0,nz,wc[0],wc[1],wc[2],u1,v1);
    const d=B.v(x0,H,z0,nx,0,nz,wc[0],wc[1],wc[2],u0,v1);
    tri(B,a,b,c,nx,0,nz);tri(B,a,c,d,nx,0,nz);
  }
  return true;
}

function boxB(B,cx,y0,cz,w,h,d,rgb,uv){
  const x0=cx-w/2,x1=cx+w/2,z0=cz-d/2,z1=cz+d/2,y1=y0+h;
  const F=[[[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1],0,0,1],[[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0],0,0,-1],[[x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1],1,0,0],[[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0],-1,0,0],[[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0],0,1,0]];
  for(const f of F){const k=B.p.length/3;for(let q=0;q<4;q++)B.v(f[q][0],f[q][1],f[q][2],f[4],f[5],f[6],rgb[0],rgb[1],rgb[2],uv?(q===1||q===2?w/16:0):0,uv?(q>=2?h/13.2:0):0);tri(B,k,k+1,k+2,f[4],f[5],f[6]);tri(B,k,k+2,k+3,f[4],f[5],f[6]);}
}
function lamps(F,L,G,pts,w,ok){
  const n=pts.length/2;let acc=0,next=14,side=1;
  for(let i=0;i<n-1;i++){
    const x0=pts[i*2],z0=pts[i*2+1],x1=pts[i*2+2],z1=pts[i*2+3],dx=x1-x0,dz=z1-z0,len=Math.hypot(dx,dz);if(len<.1)continue;
    const tx=dx/len,tz=dz/len;
    while(acc+len>=next){
      const f=(next-acc)/len,px=x0+dx*f,pz=z0+dz*f,off=(w/2+1.3)*side,lx=px-tz*off,lz=pz+tx*off;
      if(ok&&!ok(lx,lz)){side=-side;next+=44;continue;}
      boxB(F,lx,0,lz,.16,7.2,.16,[.25,.26,.28]);
      boxB(L,lx-(-tz*side)*-.0+(-tz)*(-side)*.0,7.1,lz,.8,.18,.8,[1,.92,.7]);
      // glow pool on the road under the lamp
      const gx=lx+tz*side*2.2,gz=lz-tx*side*2.2,r=7;
      const k=G.v(gx-r,.075,gz-r,0,1,0,1,1,1,0,0);G.v(gx+r,.075,gz-r,0,1,0,1,1,1,1,0);G.v(gx+r,.075,gz+r,0,1,0,1,1,1,1,1);G.v(gx-r,.075,gz+r,0,1,0,1,1,1,0,1);
      tri(G,k,k+1,k+2,0,1,0);tri(G,k,k+2,k+3,0,1,0);
      side=-side;next+=44;
    }
    acc+=len;
  }
}
function prism(B,cx,y0,cz,r0,r1,h,sides,rgb,cap){
  const ring0=[],ring1=[];
  for(let i=0;i<sides;i++){const an=i/sides*Math.PI*2,c=Math.cos(an),sn=Math.sin(an);
    ring0.push(B.v(cx+c*r0,y0,cz+sn*r0,c,0,sn,rgb[0],rgb[1],rgb[2],.01,.01));
    ring1.push(B.v(cx+c*r1,y0+h,cz+sn*r1,c,0,sn,rgb[0],rgb[1],rgb[2],.01,.01));}
  for(let i=0;i<sides;i++){const j=(i+1)%sides;const n1=Math.cos((i+.5)/sides*Math.PI*2),n2=Math.sin((i+.5)/sides*Math.PI*2);
    tri(B,ring0[i],ring0[j],ring1[j],n1,0,n2);tri(B,ring0[i],ring1[j],ring1[i],n1,0,n2);}
  if(cap){const k=B.v(cx,y0+h,cz,0,1,0,rgb[0],rgb[1],rgb[2]);for(let i=0;i<sides;i++)tri(B,k,ring1[i],ring1[(i+1)%sides],0,1,0);}
}
function cone(B,cx,y0,cz,r,h,sides,rgb){
  const apex=B.v(cx,y0+h,cz,0,1,0,rgb[0],rgb[1],rgb[2]);const ring=[];
  for(let i=0;i<sides;i++){const an=i/sides*Math.PI*2;ring.push(B.v(cx+Math.cos(an)*r,y0,cz+Math.sin(an)*r,Math.cos(an),.3,Math.sin(an),rgb[0],rgb[1],rgb[2]));}
  for(let i=0;i<sides;i++)tri(B,ring[i],ring[(i+1)%sides],apex,Math.cos((i+.5)/sides*6.283),.3,Math.sin((i+.5)/sides*6.283));
}
// thin rectangular beam between two points (two crossed quads -> visible from any side)
function beam(B,x0,y0,z0,x1,y1,z1,w,rgb){
  const dx=x1-x0,dy=y1-y0,dz=z1-z0,L=Math.hypot(dx,dy,dz)||1;
  // horizontal offset perpendicular to the beam
  let px=-dz,pz=dx;const pl=Math.hypot(px,pz);if(pl<1e-4){px=1;pz=0;}else{px/=pl;pz/=pl;}
  const h=w/2;
  const k=B.v(x0+px*h,y0,z0+pz*h,0,1,0,rgb[0],rgb[1],rgb[2]);B.v(x0-px*h,y0,z0-pz*h,0,1,0,rgb[0],rgb[1],rgb[2]);B.v(x1-px*h,y1,z1-pz*h,0,1,0,rgb[0],rgb[1],rgb[2]);B.v(x1+px*h,y1,z1+pz*h,0,1,0,rgb[0],rgb[1],rgb[2]);
  tri(B,k,k+1,k+2,0,1,0);tri(B,k,k+2,k+3,0,1,0);tri(B,k,k+1,k+2,0,-1,0);tri(B,k,k+2,k+3,0,-1,0);
  const m=B.v(x0,y0+h,z0,px,0,pz,rgb[0],rgb[1],rgb[2]);B.v(x0,y0-h,z0,px,0,pz,rgb[0],rgb[1],rgb[2]);B.v(x1,y1-h,z1,px,0,pz,rgb[0],rgb[1],rgb[2]);B.v(x1,y1+h,z1,px,0,pz,rgb[0],rgb[1],rgb[2]);
  tri(B,m,m+1,m+2,px,0,pz);tri(B,m,m+2,m+3,px,0,pz);tri(B,m,m+1,m+2,-px,0,-pz);tri(B,m,m+2,m+3,-px,0,-pz);
}
/* ---------- parked cars (low-poly, baked into the tile mesh) ---------- */
const CAR_COL=[[.78,.8,.83],[.1,.11,.13],[.55,.1,.1],[.12,.28,.55],[.85,.85,.85],[.3,.32,.36],[.17,.42,.28],[.82,.68,.2],[.45,.47,.5],[.6,.35,.15]];
// box rotated about Y; local z is the car's length (forward), local x its width. No bottom face.
function obox(B,cx,cz,y0,w,h,d,yaw,rgb,top,lz0){
  const sn=Math.sin(yaw),cs=Math.cos(yaw),hx=w/2,hz=d/2,off=lz0||0;
  const P=(lx,lz)=>[cx+lx*cs+(lz+off)*sn,cz-lx*sn+(lz+off)*cs];
  const c=[P(-hx,-hz),P(hx,-hz),P(hx,hz),P(-hx,hz)],y1=y0+h,tp=top||rgb;
  const side=(a,b,nx,nz)=>{const A=c[a],Bq=c[b];const k=B.v(A[0],y0,A[1],nx,0,nz,rgb[0],rgb[1],rgb[2]);B.v(Bq[0],y0,Bq[1],nx,0,nz,rgb[0],rgb[1],rgb[2]);B.v(Bq[0],y1,Bq[1],nx,0,nz,rgb[0],rgb[1],rgb[2]);B.v(A[0],y1,A[1],nx,0,nz,rgb[0],rgb[1],rgb[2]);tri(B,k,k+1,k+2,nx,0,nz);tri(B,k,k+2,k+3,nx,0,nz);};
  side(0,1,-sn,-cs);side(1,2,cs,-sn);side(2,3,sn,cs);side(3,0,-cs,sn);
  const k=B.v(c[0][0],y1,c[0][1],0,1,0,tp[0],tp[1],tp[2]);for(let q=1;q<4;q++)B.v(c[q][0],y1,c[q][1],0,1,0,tp[0],tp[1],tp[2]);
  tri(B,k,k+1,k+2,0,1,0);tri(B,k,k+2,k+3,0,1,0);
}
function parkedCar(B,cx,cz,yaw,kind,rgb){
  const L=[4.5,4.8,3.9][kind],W=[1.8,1.95,1.7][kind],bh=[.62,.78,.62][kind],ch=[.55,.68,.6][kind],cd=[.5,.62,.58][kind]*L,co=[-.2,-.3,-.35][kind];
  const glass=[.13,.17,.22],tire=[.05,.05,.06];
  obox(B,cx,cz,.3,W,bh,L,yaw,rgb);
  obox(B,cx,cz,.3+bh,W*.88,ch,cd,yaw,glass,rgb,co);
  obox(B,cx,cz,0,W+.1,.62,.64,yaw,tire,null,L*.31);
  obox(B,cx,cz,0,W+.1,.62,.64,yaw,tire,null,-L*.31);
  obox(B,cx,cz,.62,W*.82,.14,.08,yaw,[1,.95,.72],null,L/2+.02);
  obox(B,cx,cz,.62,W*.82,.14,.08,yaw,[.75,.05,.05],null,-L/2-.02);
}
/* ---------- tile build ---------- */
function polyPts(a){const o=new Array(a.length);for(let i=0;i<a.length;i++)o[i]=a[i]/10;return o;}
function inPoly(x,z,P){let c=false;const n=P.length/2;for(let i=0,j=n-1;i<n;j=i++){const xi=P[i*2],zi=P[i*2+1],xj=P[j*2],zj=P[j*2+1];if(((zi>z)!==(zj>z))&&(x<(xj-xi)*(z-zi)/(zj-zi)+xi))c=!c;}return c;}
/* ---------- real 3D building models (Quaternius, CC0) placed on real footprints ---------- */
const ASSET_FILES={h2:'2Story_GableRoof_Mat',h1:'1Story_GableRoof_Mat',hs:'2Story_Sidehouse_Mat',a3:'3Story_Small_Mat',a3b:'3Story_Balcony_Mat',a4:'4Story_Mat',a3s:'3Story_Slim_Mat',s1:'1Story_Sign_Mat',s2:'2Story_Sign_Mat'};
const WALLS=[0xd8d2bd,0xd9c98b,0xa9bccb,0xa6b79f,0xb4b6b4,0xe6e4dc,0xbfa57f,0x9a4a3a,0x7d3d33,0xc9b79a,0x8f4e3b,0xcfc3a1];
const ROOFS=[0x4a4d52,0x5a4a42,0x3d3f44,0x56534f];
const A={ready:false,m:{}};NJ.assets=A;
let assetP=null;
function loadAssets(){
  if(assetP)return assetP;
  if(!THREE.GLTFLoader){assetP=Promise.resolve(false);return assetP;}
  assetP=(async()=>{
    const ld=new THREE.GLTFLoader();
    const keys=Object.keys(ASSET_FILES);
    await Promise.all(keys.map(k=>new Promise(res=>ld.load('models/nj/'+ASSET_FILES[k]+'.glb',g=>{try{A.m[k]=prepModel(g.scene);}catch(e){console.warn('nj model',k,e&&e.message);}res();},undefined,()=>res()))));
    A.ready=!!(A.m.h2&&A.m.a3);
    matDress=new THREE.MeshLambertMaterial({vertexColors:true});
    return A.ready;
  })();
  return assetP;
}
let matDress=null;
function prepModel(root){
  root.updateMatrixWorld(true);
  const prims=[];let x0=1e9,y0=1e9,z0=1e9,x1=-1e9,y1=-1e9,z1=-1e9;const v=new THREE.Vector3(),nm=new THREE.Matrix3();
  root.traverse(o=>{
    if(!o.isMesh)return;const g=o.geometry,pa=g.attributes.position,na=g.attributes.normal;if(!pa||!na)return;
    const mat=Array.isArray(o.material)?o.material[0]:o.material;
    const c=mat.color||new THREE.Color(.5,.5,.5);
    nm.getNormalMatrix(o.matrixWorld);
    const n=pa.count,P=new Float32Array(n*3),N=new Float32Array(n*3);
    for(let i=0;i<n;i++){
      v.fromBufferAttribute(pa,i).applyMatrix4(o.matrixWorld);P[i*3]=v.x;P[i*3+1]=v.y;P[i*3+2]=v.z;
      x0=Math.min(x0,v.x);x1=Math.max(x1,v.x);y0=Math.min(y0,v.y);y1=Math.max(y1,v.y);z0=Math.min(z0,v.z);z1=Math.max(z1,v.z);
      v.fromBufferAttribute(na,i).applyMatrix3(nm).normalize();N[i*3]=v.x;N[i*3+1]=v.y;N[i*3+2]=v.z;
    }
    let idx=g.index?Array.from(g.index.array):null;if(!idx){idx=[];for(let i=0;i<n;i++)idx.push(i);}
    const r=c.r,gg=c.g,b=c.b,lum=.3*r+.59*gg+.11*b;
    let cat='keep';
    if(gg>b*.95&&gg>r*1.1){cat=r>.2?'trim':(lum>.12?'wall':'dark');}
    prims.push({P,N,idx,c:[r,gg,b],lum,cat});
  });
  const cx=(x0+x1)/2,cz=(z0+z1)/2;
  for(const p of prims){for(let i=0;i<p.P.length;i+=3){p.P[i]-=cx;p.P[i+1]-=y0;p.P[i+2]-=cz;}}
  return{prims,w:x1-x0,h:y1-y0,d:z1-z0,tris:prims.reduce((s,p)=>s+p.idx.length/3,0)};
}
function obbOf(pts){
  const n=pts.length/2;let best=null;
  for(let i=0;i<n;i++){
    const j=(i+1)%n,dx=pts[j*2]-pts[i*2],dz=pts[j*2+1]-pts[i*2+1],L=Math.hypot(dx,dz);if(L<.5)continue;
    const ux=dx/L,uz=dz/L,vx=-uz,vz=ux;let a0=1e9,a1=-1e9,b0=1e9,b1=-1e9;
    for(let k=0;k<n;k++){const a=pts[k*2]*ux+pts[k*2+1]*uz,b=pts[k*2]*vx+pts[k*2+1]*vz;if(a<a0)a0=a;if(a>a1)a1=a;if(b<b0)b0=b;if(b>b1)b1=b;}
    const ar=(a1-a0)*(b1-b0);if(!best||ar<best.ar)best={ar,ux,uz,vx,vz,a0,a1,b0,b1};
  }
  return best;
}
function polyArea(pts){const n=pts.length/2;let s=0;for(let i=0;i<n;i++){const j=(i+1)%n;s+=pts[i*2]*pts[j*2+1]-pts[j*2]*pts[i*2+1];}return Math.abs(s)/2;}
// returns a placement for a real model on this footprint, or null to keep the procedural box
function modelPlan(b,pts,rd,ox,oz){
  if(!A.ready)return null;
  const kind=b[0],n=pts.length/2;if(n<4||n>12||kind===3||kind===4||kind===5||kind===6)return null;
  const area=polyArea(pts);if(area<70||area>420)return null;
  const o=obbOf(pts);if(!o)return null;
  const w=o.a1-o.a0,d=o.b1-o.b0;if(area/(w*d)<.7)return null;
  const mid_a=(o.a0+o.a1)/2,mid_b=(o.b0+o.b1)/2,cx=o.ux*mid_a+o.vx*mid_b,cz=o.uz*mid_a+o.vz*mid_b;
  // nearest local road -> which side is the front
  let bd=1e9,tx=0,tz=0,rt=13;
  for(const r of rd){const a=r.p;for(let i=0;i+3<a.length;i+=2){
    const x0=a[i],z0=a[i+1],dx=a[i+2]-x0,dz=a[i+3]-z0,L2=dx*dx+dz*dz;if(L2<.01)continue;
    let t=((cx-x0)*dx+(cz-z0)*dz)/L2;t=t<0?0:t>1?1:t;const px=x0+dx*t,pz=z0+dz*t,dd=Math.hypot(px-cx,pz-cz);
    if(dd<bd){bd=dd;tx=px-cx;tz=pz-cz;rt=r.t;}}}
  const axes=[[o.ux,o.uz],[-o.ux,-o.uz],[o.vx,o.vz],[-o.vx,-o.vz]];
  let fn=axes[0],bs=-9;
  if(bd<70){const L=Math.hypot(tx,tz)||1;for(const a of axes){const s=a[0]*tx/L+a[1]*tz/L;if(s>bs){bs=s;fn=a;}}}
  else fn=(d<w)?axes[2]:axes[0];
  const alongU=Math.abs(fn[0]*o.ux+fn[1]*o.uz)>.7;
  const depth=alongU?w:d,front=alongU?d:w;
  const h1=hash(Math.floor((cx+ox)*5),Math.floor((cz+oz)*5)),h2=hash(Math.floor((cz+oz)*3),Math.floor((cx+ox)*3));
  const shop=(kind===2)||(rt<=8&&area>90&&h1<.45);
  let key;
  if(shop)key=h2<.5?'s1':'s2';
  else if(area>230)key=h2<.5?'a4':'a3b';
  else if(front<7)key=h2<.5?'a3s':'a3';
  else key=h2<.45?'h2':h2<.6?'h1':h2<.8?'hs':(h2<.9?'a3':'a3b');
  const md=A.m[key];if(!md)return null;
  const sx=front/md.w,sz=depth/md.d;if(sx<.45||sx>9||sz<.45||sz>9)return null;
  let sy=sx*(.9+h1*.25);const known=b[1]/10;if(known>2)sy=known/md.h;sy=Math.min(sy,(shop?9:14)/md.h);sy=Math.max(sy,5.5/md.h);
  return{md,cx,cz,th:Math.atan2(fn[0],fn[1]),sx:sx*1.01,sy,sz:sz*1.01,wall:Math.floor(h1*WALLS.length),roof:Math.floor(h2*ROOFS.length),shop};
}
const _M4=new THREE.Matrix4(),_N3=new THREE.Matrix3(),_V=new THREE.Vector3(),_Q=new THREE.Quaternion(),_E=new THREE.Euler(),_S=new THREE.Vector3(),_Tt=new THREE.Vector3();
function addInst(B,pl){
  _E.set(0,pl.th,0);_Q.setFromEuler(_E);_S.set(pl.sx,pl.sy,pl.sz);_Tt.set(pl.cx,0,pl.cz);_M4.compose(_Tt,_Q,_S);_N3.getNormalMatrix(_M4);
  const wc=col(WALLS[pl.wall],0,.5),rc=col(ROOFS[pl.roof],0,.5),tc=col(0xe4e0d4,0,.5),
        shopCol=col([0xb5282e,0x1f5fa8,0x1c7a4a,0xd9a21b,0x6a2a8a,0x20808a][pl.wall%6],0,.5);
  for(const p of pl.md.prims){
    let r,g,b;
    if(p.cat==='wall'){const f=.78+p.lum*1.5;r=wc[0]*f;g=wc[1]*f;b=wc[2]*f;}
    else if(p.cat==='trim'){r=tc[0];g=tc[1];b=tc[2];}
    else if(p.cat==='dark'){r=rc[0];g=rc[1];b=rc[2];}
    else{ // doors, windows, stone: lift linear values to display range
      r=Math.pow(p.c[0],.5);g=Math.pow(p.c[1],.5);b=Math.pow(p.c[2],.5);
      if(pl.shop&&p.c[0]>.15&&p.c[1]<.09&&p.c[2]<.06){r=shopCol[0];g=shopCol[1];b=shopCol[2];}
    }
    const base=B.p.length/3,n=p.P.length/3;
    for(let i=0;i<n;i++){
      _V.set(p.P[i*3],p.P[i*3+1],p.P[i*3+2]).applyMatrix4(_M4);
      const nx=p.N[i*3],ny=p.N[i*3+1],nz=p.N[i*3+2];
      const px=_N3.elements,mx=px[0]*nx+px[3]*ny+px[6]*nz,my=px[1]*nx+px[4]*ny+px[7]*nz,mz=px[2]*nx+px[5]*ny+px[8]*nz,ml=Math.hypot(mx,my,mz)||1;
      B.p.push(_V.x,_V.y,_V.z);B.n.push(mx/ml,my/ml,mz/ml);B.c.push(r,g,b);B.u.push(0,0);
    }
    for(let i=0;i<p.idx.length;i++)B.i.push(base+p.idx[i]);
  }
}
const CELL=400/3;
function buildDress(cell){
  const B=new Buf();for(const pl of cell.items)addInst(B,pl);
  const m=new THREE.Mesh(B.geo(false),matDress);m.castShadow=true;m.receiveShadow=true;m.matrixAutoUpdate=false;m.updateMatrix();
  m.userData.tris=B.i.length/3;return m;
}
let dressBusy=0;
let doorCool=0,doorHint=0,dealCool=0;
const STORE_KEYS=['pizza','cafe','barber','pharm','burger','bake','groc','sushi','nail','laun','phone','pet','book','gym','hw','bank'];
const DMV_T={x:0,z:0,set:false};
const njDefs={};
function houseDef(d){
  const id='nj_'+Math.round(d.x)+'_'+Math.round(d.z);
  if(njDefs[id])return njDefs[id];
  const apt=d.md===A.m.a3||d.md===A.m.a3b||d.md===A.m.a3s||d.md===A.m.a4;
  const base=apt?'apt2':d.md===A.m.h1?'town':'fam';
  const rnd=hash(Math.round(d.x*3),Math.round(d.z*3));
  const price=Math.round((apt?950000:base==='town'?1100000:1450000)*(.85+rnd*.35)/1000)*1000;
  const no=100+Math.floor(rnd*880);
  const def={id,name:(apt?'Bayonne Apartment #':'Bayonne House #')+no,price,type:apt?'Apartment':'House',icon:apt?'🏢':'🏠',src:'nj',nj:true};
  M.HL[id]=M.HL[base];njDefs[id]=def;return def;
}
function doorSpecial(d){ // the DMV: the shop door nearest the Bayonne spawn
  if(!d.shop)return null;
  if(d.dmv===undefined){d.dmv=false;}
  return d.dmv?'dmv':null;
}
function pickDmv(){
  let best=null,bd=1e9;
  for(const[,t]of NJ.tiles)for(const d of t.doors||[]){if(!d.shop)continue;const q=Math.hypot(d.x-DMV_T.x,d.z-DMV_T.z);if(q<bd){bd=q;best={d,q};}}
  if(best&&best.q<260){for(const[,t]of NJ.tiles)for(const d of t.doors||[])d.dmv=false;best.d.dmv=true;DMV_T.door=best.d;}
}
let dmvPickT=0;
const shopLabels=[];
function shopLabelTick(){
  const near=[];const w=M.onFoot?M.walker:M.P;
  for(const[,t]of NJ.tiles)for(const d of t.doors||[]){if(!d.shop&&!d.dmv)continue;const q=Math.hypot(d.x-w.x,d.z-w.z);if(q<45)near.push([q,d]);}
  near.sort((a,b)=>a[0]-b[0]);const keep=new Set(near.slice(0,4).map(x=>x[1]));
  for(let i=shopLabels.length-1;i>=0;i--){const e=shopLabels[i];if(!keep.has(e.d)){NJ.group.remove(e.sp);shopLabels.splice(i,1);}else keep.delete(e.d);}
  for(const d of keep){
    const key=d.dmv?'dmv':STORE_KEYS[d.h%STORE_KEYS.length];const def=M.STDEFS[key];if(!def)continue;
    const sp=M.labelSprite((d.dmv?'🪪 ':'')+def.name,d.dmv?'#0b3d91':'#2a3a4a');sp.scale.set(8,2,1);sp.position.set(d.x+d.fx*.5,6.5,d.z+d.fz*.5);NJ.group.add(sp);shopLabels.push({d,sp});
  }
}
function doorTick(dt){
  const w=M.walker;
  if(M.inHome){doorCool=2.5;return;}
  dmvPickT-=dt;if(dmvPickT<=0){dmvPickT=3;if(!DMV_T.set&&NJ.spawn){DMV_T.x=NJ.spawn[0]+60;DMV_T.z=NJ.spawn[1];DMV_T.set=true;}if(DMV_T.set)pickDmv();}
  if(NJ.frame%30===0)shopLabelTick();
  // car dealerships: walk up to one on foot
  dealCool-=dt;
  if(M.onFoot&&M.modalCount===0&&dealCool<=0){
    for(const L of PO.list||[]){if(L.kind!=='dealership')continue;if(Math.hypot(L.px-w.x,L.pz-w.z)<9){dealCool=6;M.toast('🚗 Welcome to '+L.name,1800);M.openGarage();break;}}
  }
  if(doorCool>0){doorCool-=dt;return;}
  if(!M.onFoot||M.modalCount>0)return;
  let best=null,bd=1e9;
  for(const[,t]of NJ.tiles){if(!t.doors)continue;for(const d of t.doors){const dx=w.x-d.x,dz=w.z-d.z;if(Math.abs(dx)>5||Math.abs(dz)>5)continue;const dd=Math.hypot(dx,dz);if(dd<bd){bd=dd;best=d;}}}
  if(!best)return;
  if(bd<2.2){
    let def,preview=false;
    if(best.dmv)def=M.STDEFS.dmv;
    else if(best.shop)def=M.STDEFS[STORE_KEYS[best.h%STORE_KEYS.length]];
    else{def=houseDef(best);preview=!M.ownsH(def.id);}
    if(!def)return;
    M.enterHome(def,preview);
    if(M.inHome){M.inHome.door={x:best.x,z:best.z,fx:best.fx,fz:best.fz,open:0,plz:null};M.inHome.exitGrace=.8;doorCool=2.5;
      if(def.nj)M.toast(preview?'🏠 '+def.name+' is for sale — tap Buy to make it yours':'🏠 Welcome home — '+def.name,2800);}
  }else if(bd<6&&doorHint<=0){doorHint=25;M.toast('🚪 Walk up to the door to go inside',2000);}
}
function updateDress(px,pz){
  let built=0;
  for(const[,t]of NJ.tiles){if(!t.cells)continue;
    for(const c of t.cells){
      const d=Math.hypot(c.cx-px,c.cz-pz);
      if(!c.dress&&d<dressR()){if(built<1){c.dress=buildDress(c);t.group.add(c.dress);c.swap.visible=false;built++;}}
      else if(c.dress&&d>dressR()+70){t.group.remove(c.dress);c.dress.geometry.dispose();c.dress=null;c.swap.visible=true;}
    }}
}
const dressR=()=>M.gfxQ==='std'?95:150;
function buildTile(key,data){
  const [ti,tj]=key.split('_').map(Number),ox=ti*T,oz=tj*T;
  const g=new THREE.Group();g.position.set(ox,0,oz);
  const F=new Buf(),Bd=new Buf(),Lm=new Buf(),Gl=new Buf();
  // ground cells (land mask)
  const m=NJ.mask,cs=m.cell;
  const dens=new Map();
  for(const b of data.b||[]){const p=b[2];const ca=Math.floor(p[0]/10/cs),cb=Math.floor(p[1]/10/cs),kk=ca+','+cb;dens.set(kk,(dens.get(kk)||0)+1);}
  for(let a=0;a<T/cs;a++)for(let b=0;b<T/cs;b++){
    const cx=ox+a*cs,cz=oz+b*cs;
    if(landAt(cx+cs/2,cz+cs/2)){
      const dn=dens.get(a+','+b)||0;
      const gc=dn>0?col(0x6f726d,.18,hash(Math.floor(cx/cs),Math.floor(cz/cs))):col(0x4d7a3f,.45,hash(Math.floor(cx/cs),Math.floor(cz/cs)));
      const k=F.v(a*cs,0,b*cs,0,1,0,gc[0],gc[1],gc[2]);F.v((a+1)*cs,0,b*cs,0,1,0,gc[0],gc[1],gc[2]);F.v((a+1)*cs,0,(b+1)*cs,0,1,0,gc[0],gc[1],gc[2]);F.v(a*cs,0,(b+1)*cs,0,1,0,gc[0],gc[1],gc[2]);
      tri(F,k,k+1,k+2,0,1,0);tri(F,k,k+2,k+3,0,1,0);
    }
  }
  for(const p of data.p||[])polyFlat(F,polyPts(p),.015,col(0x3f7a38,.25,.5));
  for(const p of data.w||[])polyFlat(F,polyPts(p),.025,col(0x2f6b99,0,0));
  for(const l of data.l||[])ribbon(F,polyPts(l),1.6,.035,col(0x2a2a2d,0,0));
  // ---- road index: every drawn road with its real width, so props never land on asphalt ----
  const RI=new Map((data.r||[]).map((r,i)=>[r,i]));
  const RG=new Map(),JNS=[];
  const rgKey=(a,b)=>a+','+b;
  {const jm=new Map();
   (data.r||[]).forEach((r,ri)=>{const t=r[0],ln=r[1],fl=r[2];if((fl&4)||t>13)return;
    let w=ROAD_W[t]||5;if(ln)w=Math.max(w,ln*4.8);if(!(fl&1)&&t<=3)w=Math.max(w,12);
    const a=polyPts(r[3]);
    for(let q=0;q<a.length;q+=2){const k=Math.round(a[q]/3)+','+Math.round(a[q+1]/3);let e=jm.get(k);if(!e){e={x:a[q],z:a[q+1],ids:new Set(),w:0};jm.set(k,e);}e.ids.add(ri);e.w=Math.max(e.w,w);}
    if(fl&2)return; // bridges are overhead
    const pad=w/2+4;
    for(let q=0;q+3<a.length;q+=2){
      const sg={ri,w,x0:a[q],z0:a[q+1],x1:a[q+2],z1:a[q+3]};
      const bx0=Math.floor((Math.min(sg.x0,sg.x1)-pad)/16),bx1=Math.floor((Math.max(sg.x0,sg.x1)+pad)/16),bz0=Math.floor((Math.min(sg.z0,sg.z1)-pad)/16),bz1=Math.floor((Math.max(sg.z0,sg.z1)+pad)/16);
      for(let i=bx0;i<=bx1;i++)for(let j=bz0;j<=bz1;j++){const kk=rgKey(i,j);let l=RG.get(kk);if(!l){l=[];RG.set(kk,l);}l.push(sg);}
    }});
   for(const e of jm.values())if(e.ids.size>=2)JNS.push({x:e.x,z:e.z,r:e.w/2+9});}
  // true if (x,z) is within m metres of the edge of any drawn road except `excl`
  const onRoad=(x,z,excl,m)=>{const l=RG.get(rgKey(Math.floor(x/16),Math.floor(z/16)));if(!l)return false;
    for(let q=0;q<l.length;q++){const s=l[q];if(s.ri===excl)continue;
      const dx=s.x1-s.x0,dz=s.z1-s.z0,L2=dx*dx+dz*dz;let u=L2>0?((x-s.x0)*dx+(z-s.z0)*dz)/L2:0;u=u<0?0:u>1?1:u;
      const ex=x-(s.x0+dx*u),ez=z-(s.z0+dz*u);const R=s.w/2+m;if(ex*ex+ez*ez<R*R)return true;}
    return false;};
  const nearJn=(x,z,extra)=>{for(let q=0;q<JNS.length;q++){const j=JNS[q],R=j.r+extra;if((x-j.x)*(x-j.x)+(z-j.z)*(z-j.z)<R*R)return true;}return false;};
  const nearEdge=(x,z,m)=>x<m||z<m||x>T-m||z>T-m;
  // sidewalks first (under the asphalt)
  for(const r of data.r||[]){
    const t=r[0],fl=r[2];if(t<4||t>13||(fl&6))continue;
    let w=ROAD_W[t]||5;if(r[1])w=Math.max(w,r[1]*4.8);
    if(t===13)continue;
    ribbon(F,polyPts(r[3]),w+(t>=8?5.2:6),.022,col(0x9b9c97,.6,.5));
  }
  // roads, drawn big-to-small so majors win overlaps
  const br=[];
  const roads=(data.r||[]).slice().sort((a,b)=>b[0]-a[0]);
  for(const r of roads){
    const t=r[0],ln=r[1],fl=r[2];if(fl&4)continue;
    let w=ROAD_W[t]||5;if(ln)w=Math.max(w,ln*4.8);if(!(fl&1)&&t<=3)w=Math.max(w,12);
    const y=.04+(13-t)*.0035+((fl&2)?.05:0);
    const pts=polyPts(r[3]),ys=r[4]?polyPts(r[4]):null;
    ribbon(F,pts,w,y,col(ROAD_COL[t]||0x4a4d52,0,0),ys);
    if(ys){deckExtras(F,pts,ys,w);br.push({pts:pts.map((v,q)=>v+((q&1)?oz:ox)),ys,w});}
    if(t<=8&&!ys){const me=RI.get(r);lamps(F,Lm,Gl,pts,w,(x,z)=>!nearEdge(x,z,3)&&!onRoad(x,z,me,.9)&&!nearJn(x,z,-6));}
    if(!(fl&1)&&t<=12&&t>=2)ribbon(F,pts,.2,y+.01,col(0xd6b53a,0,0),ys);
    else if((fl&1)&&t<=3)ribbon(F,pts,.16,y+.01,col(0xe8e8e8,0,0),ys);
  }
  // crosswalks at junctions (vertices shared by 2+ roads)
  {const vm=new Map();const rs=data.r||[];
   rs.forEach((r,ri)=>{const t=r[0];if(t<4||t>11||(r[2]&6))return;const a=r[3];for(let q=0;q+1<a.length;q+=2){const k=Math.round(a[q]/80)+','+Math.round(a[q+1]/80);let e=vm.get(k);if(!e){e=[];vm.set(k,e);}e.push([ri,q]);}});
   let cnt=0;
   for(const[,e]of vm){const ids=new Set(e.map(x=>x[0]));if(ids.size<2||cnt>40)continue;
    for(const[ri,q]of e){const r=rs[ri],a=r[3];const q2=(q+2<a.length)?q+2:q-2;if(q2<0||q2>=a.length)continue;
      let dx=(a[q2]-a[q])/10,dz=(a[q2+1]-a[q+1])/10;const L=Math.hypot(dx,dz);if(L<9)continue;dx/=L;dz/=L;
      const px=a[q]/10,pz=a[q+1]/10,w=ROAD_W[r[0]]||6,nx=-dz,nz=dx;
      for(let sI=-Math.floor(w/1.2/2);sI<=Math.floor(w/1.2/2);sI++){
        const cx=px+dx*6.6+nx*sI*1.2,cz=pz+dz*6.6+nz*sI*1.2;
        const k=F.v(cx-nx*.3-dx*1.6,.062,cz-nz*.3-dz*1.6,0,1,0,.9,.9,.9);F.v(cx+nx*.3-dx*1.6,.062,cz+nz*.3-dz*1.6,0,1,0,.9,.9,.9);F.v(cx+nx*.3+dx*1.6,.062,cz+nz*.3+dz*1.6,0,1,0,.9,.9,.9);F.v(cx-nx*.3+dx*1.6,.062,cz-nz*.3+dz*1.6,0,1,0,.9,.9,.9);
        tri(F,k,k+1,k+2,0,1,0);tri(F,k,k+2,k+3,0,1,0);}
      cnt++;}
   }}
  // buildings (+ collision records). Footprints that fit a real model go to a per-cell "swap" mesh
  // that is hidden when the cell is dressed with 3D models; everything else is always procedural.
  const col2=[];
  const rdLocal=[];for(const r of data.r||[]){if(r[0]<3||r[0]>12||(r[2]&6))continue;rdLocal.push({t:r[0],p:polyPts(r[3])});}
  const cellMap=new Map(),planned=new Set();let bi=0;
  const cellOf=(cx,cz)=>{const a=Math.floor(cx/CELL),b=Math.floor(cz/CELL),k=a+','+b;let c=cellMap.get(k);if(!c){c={keep:new Buf(),swap:new Buf(),items:[],cx:ox+(a+.5)*CELL,cz:oz+(b+.5)*CELL};cellMap.set(k,c);}return c;};
  for(const b of data.b||[]){
    const bidx=bi++;const pts=polyPts(b[2]);
    let mx=0,mz=0;for(let i=0;i<pts.length;i+=2){mx+=pts[i];mz+=pts[i+1];}mx/=pts.length/2;mz/=pts.length/2;
    const cell=cellOf(mx,mz);
    const pl=modelPlan(b,pts,rdLocal,ox,oz);
    if(building(pl?cell.swap:cell.keep,pts,b[1]/10,b[0],Math.floor((ox+pts[0])*3.1),Math.floor((oz+pts[1])*3.1))){
      if(pl){cell.items.push(pl);planned.add(bidx);}
      let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9;for(let i=0;i<pts.length;i+=2){x0=Math.min(x0,pts[i]);x1=Math.max(x1,pts[i]);z0=Math.min(z0,pts[i+1]);z1=Math.max(z1,pts[i+1]);}
      col2.push({x0:x0+ox,x1:x1+ox,z0:z0+oz,z1:z1+oz,p:pts,ox,oz});
    }
  }
  const inBld=(x,z)=>{const wx=x+ox,wz=z+oz;for(let q=0;q<col2.length;q++){const b=col2[q];if(wx<b.x0-.5||wx>b.x1+.5||wz<b.z0-.5||wz>b.z1+.5)continue;if(inPoly(wx-b.ox,wz-b.oz,b.p))return true;}return false;};
  const cellsOut=[],doorsOut=[];
  for(const[,c]of cellMap)for(const pl of c.items){const fx=Math.sin(pl.th),fz=Math.cos(pl.th),k=pl.md.d*pl.sz/2+.7;doorsOut.push({x:ox+pl.cx+fx*k,z:oz+pl.cz+fz*k,fx,fz,shop:pl.shop,md:pl.md,h:pl.wall});}
  for(const[,c]of cellMap){
    if(c.keep.i.length){const mk=new THREE.Mesh(c.keep.geo(true),matBld);mk.castShadow=true;mk.receiveShadow=true;mk.matrixAutoUpdate=false;g.add(mk);}
    if(c.swap.i.length){const ms=new THREE.Mesh(c.swap.geo(true),matBld);ms.castShadow=true;ms.receiveShadow=true;ms.matrixAutoUpdate=false;g.add(ms);c.swapMesh=ms;cellsOut.push({swap:ms,items:c.items,cx:c.cx,cz:c.cz,dress:null});}
  }
  // shopfronts on commercial buildings
  const Sh=new Buf();let si=-1;
  for(const b of data.b||[]){
    si++;if(planned.has(si))continue;
    const kind=b[0],H=b[1]/10;if(!(kind===2||(kind===7&&H<=16)))continue;
    const p=b[2];const n=p.length/2;if(n<4||n>10)continue;
    const edges=[];for(let i=0;i<n;i++){const j=(i+1)%n,dx=(p[j*2]-p[i*2])/10,dz=(p[j*2+1]-p[i*2+1])/10,L=Math.hypot(dx,dz);if(L>=8)edges.push([L,i,j]);}
    edges.sort((a,b)=>b[0]-a[0]);
    let sg=0;for(let i=0;i<n;i++){const j=(i+1)%n;sg+=p[i*2]*p[j*2+1]-p[j*2]*p[i*2+1];}
    for(const[L,i,j]of edges.slice(0,2)){
      const x0=p[i*2]/10,z0=p[i*2+1]/10,x1=p[j*2]/10,z1=p[j*2+1]/10,dx=(x1-x0)/L,dz=(z1-z0)/L;let nx=dz,nz=-dx;if(sg<0){nx=-nx;nz=-nz;}
      const bays=Math.floor(L/6.5),bw=L/bays;
      for(let q=0;q<bays;q++){
        const v=Math.floor(hash(Math.floor((x0+ox)*3)+q*7,Math.floor((z0+oz)*3))*8)%8,u0=v/8,u1=(v+1)/8;
        const ax=x0+dx*bw*q+nx*.06,az=z0+dz*bw*q+nz*.06,bx=x0+dx*bw*(q+1)+nx*.06,bz=z0+dz*bw*(q+1)+nz*.06;
        const k=Sh.v(ax,.15,az,nx,0,nz,1,1,1,u0,0);Sh.v(bx,.15,bz,nx,0,nz,1,1,1,u1,0);Sh.v(bx,3.7,bz,nx,0,nz,1,1,1,u1,1);Sh.v(ax,3.7,az,nx,0,nz,1,1,1,u0,1);
        tri(Sh,k,k+1,k+2,nx,0,nz);tri(Sh,k,k+2,k+3,nx,0,nz);}
    }
  }
  // utility poles with wires (very Jersey)
  for(const r of data.r||[]){
    const t=r[0],fl=r[2];if(t<4||t>11||(fl&6))continue;
    const pts=polyPts(r[3]),w=ROAD_W[t]||6,side=(Math.abs(r[3][0]+r[3][1])%2)?1:-1;let acc=0,next=6;let last=null;
    for(let i=0;i<pts.length/2-1;i++){
      const x0=pts[i*2],z0=pts[i*2+1],dx=pts[i*2+2]-x0,dz=pts[i*2+3]-z0,len=Math.hypot(dx,dz);if(len<.1)continue;const tx=dx/len,tz=dz/len;
      while(acc+len>=next){
        const f=(next-acc)/len,off=(w/2+3.4)*side,x=x0+dx*f-tz*off,z=z0+dz*f+tx*off,wx=x+ox,wz=z+oz;
        let bad=!landAt(wx,wz)||nearEdge(x,z,3)||onRoad(x,z,-1,.8)||inBld(x,z);
        if(!bad){
          beam(F,x,0,z,x,9.2,z,.3,[.26,.19,.13]);
          beam(F,x-tz*1.1,8.7,z+tx*1.1,x+tz*1.1,8.7,z-tx*1.1,.14,[.22,.16,.1]);
          if(last&&Math.hypot(x-last.x,z-last.z)<48){
            for(const o of[-.9,.9]){
              const ax=last.x-last.tz*o,az=last.z+last.tx*o,bx=x-tz*o,bz=z+tx*o;
              beam(F,ax,8.7,az,bx,8.6,bz,.06,[.07,.07,.07]);}
          }
          last={x,z,tx:tz*0+(-tz)*0+(-0)+tx*0+tx,tz};
        }else last=null;
        next+=46+hash(Math.floor(wx),Math.floor(wz))*8;
      }
      acc+=len;
    }
  }
  // street trees: an even row on both sides of local streets, kept off every road, junction and building
  const treePts=[];
  for(const r of data.r||[]){
    const t=r[0],fl=r[2];if(t<8||t>12||(fl&6))continue;
    const me=RI.get(r),pts=polyPts(r[3]),w=ROAD_W[t]||6;let acc=0,next=14+hash(pts[0]|0,pts[1]|0)*8;
    for(let i=0;i<pts.length/2-1;i++){
      const x0=pts[i*2],z0=pts[i*2+1],dx=pts[i*2+2]-x0,dz=pts[i*2+3]-z0,len=Math.hypot(dx,dz);if(len<.1)continue;const tx=dx/len,tz=dz/len;
      while(acc+len>=next){
        const f=(next-acc)/len;
        for(const side of[1,-1]){
          const off=(w/2+2.5)*side,x=x0+dx*f-tz*off,z=z0+dz*f+tx*off,wx=x+ox,wz=z+oz;
          if(nearEdge(x,z,8)||!landAt(wx,wz)||onRoad(x,z,me,2.2)||nearJn(x,z,2)||inBld(x,z))continue;
          const h=hash(Math.floor(wx*7),Math.floor(wz*7)),r2=2+h*1.1,cc=col(0x2f6f2c,.7,h);
          treePts.push([x,z]);
          boxB(F,x,0,z,.35,2.6,.35,[.28,.2,.12]);
          const kk=F.v(x,2.4+r2*.9,z,0,1,0,cc[0]*1.15,cc[1]*1.15,cc[2]*1.15);
          const ring=[];for(let a2=0;a2<6;a2++){const an=a2*Math.PI/3;ring.push(F.v(x+Math.cos(an)*r2,2.4,z+Math.sin(an)*r2,0,.6,0,cc[0],cc[1],cc[2]));}
          for(let a2=0;a2<6;a2++){tri(F,kk,ring[a2],ring[(a2+1)%6],0,1,0);}
          const kb=F.v(x,1.6,z,0,-1,0,cc[0]*.6,cc[1]*.6,cc[2]*.6);for(let a2=0;a2<6;a2++){tri(F,kb,ring[a2],ring[(a2+1)%6],0,-1,0);}
        }
        next+=30;
      }
      acc+=len;
    }
  }
  // parked cars along the kerb of local streets (solid: you can hit them)
  {
    let nCars=0;
    for(const r of data.r||[]){
      const t=r[0],fl=r[2];if(!(t===8||t===10||t===11)||(fl&6)||nCars>=230)continue;
      const me=RI.get(r),pts=polyPts(r[3]),w=ROAD_W[t]||6,n=pts.length/2,one=!!(fl&1);
      const cum=[0];for(let i=1;i<n;i++)cum.push(cum[i-1]+Math.hypot(pts[i*2]-pts[i*2-2],pts[i*2+1]-pts[i*2-1]));
      const total=cum[n-1];if(total<18)continue;
      const at=s=>{s=Math.max(0,Math.min(total,s));let i=1;while(i<n-1&&cum[i]<s)i++;const l=(cum[i]-cum[i-1])||1,u=(s-cum[i-1])/l;return[pts[i*2-2]+(pts[i*2]-pts[i*2-2])*u,pts[i*2-1]+(pts[i*2+1]-pts[i*2-1])*u];};
      for(const side of[1,-1]){
        let k=0,run=0;const seed=Math.floor(pts[0]*13+pts[1]*7+ox*3+oz*5+side*101);
        const rnd=()=>hash(seed,k++);
        for(let s0=9;s0<total-9&&nCars<230;s0+=6.8){
          if(run>0)run--;else if(rnd()<.30)run=1+Math.floor(rnd()*3);
          if(run<=0)continue;
          const A=at(s0-2.3),B=at(s0+2.3),M0=at(s0);
          const tx=B[0]-A[0],tz=B[1]-A[1],L=Math.hypot(tx,tz);if(L<3)continue;
          const ux=tx/L,uz=tz/L,mx=(A[0]+B[0])/2,mz=(A[1]+B[1])/2;
          if(Math.hypot(M0[0]-mx,M0[1]-mz)>.3)continue; // only on straight stretches
          const nx=-uz,nz=ux,off=(w/2-.95)*side,cx=mx+nx*off,cz=mz+nz*off;
          if(nearEdge(cx,cz,10)||!landAt(cx+ox,cz+oz)||nearJn(cx,cz,0)||onRoad(cx,cz,me,2.6)||inBld(cx,cz)||inBld(cx+ux*2.4,cz+uz*2.4)||inBld(cx-ux*2.4,cz-uz*2.4))continue;
          let near=false;for(let q=0;q<treePts.length;q++){const p=treePts[q];if((p[0]-cx)**2+(p[1]-cz)**2<5){near=true;break;}}
          if(near)continue;
          // face the way traffic travels on this side of the road (drive on the right)
          const dirS=(one||side>0)?1:-1,yaw=Math.atan2(ux*dirS,uz*dirS);
          const h1=hash(Math.floor((cx+ox)*5),Math.floor((cz+oz)*5)),kind=h1<.55?0:h1<.82?1:2;
          parkedCar(F,cx,cz,yaw,kind,CAR_COL[Math.floor(hash(Math.floor((cx+ox)*3),Math.floor((cz+oz)*3)+9)*CAR_COL.length)%CAR_COL.length]);
          const fx=Math.sin(yaw),fz=Math.cos(yaw),rx=fz,rz=-fx,hl=2.35,hw=1.0,pp=[];
          for(const[a,b2]of[[-1,-1],[1,-1],[1,1],[-1,1]])pp.push(cx+fx*hl*b2+rx*hw*a,cz+fz*hl*b2+rz*hw*a);
          let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(let q=0;q<8;q+=2){x0=Math.min(x0,pp[q]);x1=Math.max(x1,pp[q]);z0=Math.min(z0,pp[q+1]);z1=Math.max(z1,pp[q+1]);}
          col2.push({x0:x0+ox,x1:x1+ox,z0:z0+oz,z1:z1+oz,p:pp,ox,oz,car:1});
          nCars++;
        }
      }
    }
    NJ.stats.pk=(NJ.stats.pk||0)+nCars;
  }
  const mf=new THREE.Mesh(F.geo(false),matFlat);mf.receiveShadow=true;mf.matrixAutoUpdate=false;g.add(mf);
  if(Sh.i.length){const ms=new THREE.Mesh(Sh.geo(true),matShop);ms.matrixAutoUpdate=false;ms.receiveShadow=true;g.add(ms);}
  if(Lm.i.length){const ml=new THREE.Mesh(Lm.geo(false),matLamp);ml.matrixAutoUpdate=false;g.add(ml);}
  if(Gl.i.length){const mg=new THREE.Mesh(Gl.geo(true),matGlow);mg.matrixAutoUpdate=false;mg.renderOrder=3;g.add(mg);}
  g.updateMatrixWorld(true);
  g.children.forEach(c=>{c.matrixAutoUpdate=false;});
  NJ.group.add(g);
  NJ.stats.bld+=col2.length;
  const ways=[];
  for(const r of data.r||[]){if(r[0]>11||(r[2]&6))continue;const pts=polyPts(r[3]);for(let q=0;q<pts.length;q+=2){pts[q]+=ox;pts[q+1]+=oz;}ways.push({pts,t:r[0],oneway:!!(r[2]&1)});}
  return{key,group:g,col:col2,ways,br,cells:cellsOut,doors:doorsOut};
}
function disposeTile(t){NJ.group.remove(t.group);t.group.traverse(o=>{if(o.geometry)o.geometry.dispose();});NJ.stats.bld-=t.col.length;}

/* ---------- land mask + collisions ---------- */
function landAt(x,z){
  const m=NJ.mask;if(!m)return true;
  const a=Math.floor(x/m.cell)-m.a0,b=Math.floor(z/m.cell)-m.b0;
  if(a<0||b<0||a>=m.W||b>=m.H)return false;
  const i=b*m.W+a;return(m.bits[i>>3]>>(i&7))&1;
}
NJ.landAt=landAt;
NJ.curY=0;
// heights of road decks at (x,z); returns array of candidate surface heights
function decksAt(x,z,out){
  const ti=Math.floor(x/T),tj=Math.floor(z/T);
  for(let di=-1;di<=1;di++)for(let dj=-1;dj<=1;dj++){
    const t=NJ.tiles.get((ti+di)+'_'+(tj+dj));if(!t||!t.br)continue;
    for(const b of t.br){
      const p=b.pts,ys=b.ys,n=p.length/2,hw=b.w/2+.2;
      for(let i=0;i<n-1;i++){
        const ax=p[i*2],az=p[i*2+1],bx=p[i*2+2],bz=p[i*2+3];
        if(x<Math.min(ax,bx)-hw||x>Math.max(ax,bx)+hw||z<Math.min(az,bz)-hw||z>Math.max(az,bz)+hw)continue;
        const dx=bx-ax,dz=bz-az,L2=dx*dx+dz*dz;if(L2<.01)continue;
        let u=((x-ax)*dx+(z-az)*dz)/L2;if(u<0||u>1)continue;
        const lx=ax+dx*u-x,lz=az+dz*u-z;if(lx*lx+lz*lz>hw*hw)continue;
        out.push(ys[i]+(ys[i+1]-ys[i])*u);
      }
    }
  }
  return out;
}
const _dk=[];
NJ.groundY=function(x,z,ref){
  _dk.length=0;decksAt(x,z,_dk);
  let best=0,bd=Math.abs(ref-0);
  for(const y of _dk){const d=Math.abs(y-ref);if(d<bd){bd=d;best=y;}}
  return best;
};
NJ.blocked=function(x,z){
  const cy=NJ.curY;
  _dk.length=0;decksAt(x,z,_dk);
  if(cy>2.2){ // on an elevated deck: railings keep you on it
    let ok=false;for(const y of _dk)if(Math.abs(y-cy)<3.2){ok=true;break;}
    return !ok;
  }
  if(!landAt(x,z)){ // water: bridges and decks near ground level are fine
    for(const y of _dk)if(Math.abs(y-cy)<3.2)return false;
    return true;
  }
  const t=NJ.tiles.get(Math.floor(x/T)+'_'+Math.floor(z/T));
  if(!t||t.loading)return false;
  const L=t.col;
  for(let q=0;q<L.length;q++){const b=L[q];if(x<b.x0||x>b.x1||z<b.z0||z>b.z1)continue;if(inPoly(x-b.ox,z-b.oz,b.p))return true;}
  return false;
};

/* ---------- streaming ---------- */
async function loadTile(key){
  if(NJ.tiles.has(key)||NJ.loading.has(key))return;
  if(!NJ.idxSet.has(key))return;
  NJ.loading.add(key);
  try{
    const r=await fetch('nj/t/'+key+'.json');const data=await r.json();
    if(NJ.on&&!NJ.tiles.has(key)){sampleRoads(key,data);NJ.tiles.set(key,buildTile(key,data));NJ.stats.tiles=NJ.tiles.size;}
  }catch(e){console.warn('nj tile',key,e&&e.message);}
  NJ.loading.delete(key);
}
function stream(px,pz){
  const need=[];
  const ri=Math.ceil(LOAD_R/T);
  const ci=Math.floor(px/T),cj=Math.floor(pz/T);
  for(let i=ci-ri;i<=ci+ri;i++)for(let j=cj-ri;j<=cj+ri;j++){
    const cx=i*T+T/2,cz=j*T+T/2;const d=Math.hypot(cx-px,cz-pz);
    if(d<LOAD_R+T*.5)need.push([d,i+'_'+j]);
  }
  need.sort((a,b)=>a[0]-b[0]);
  let started=0;for(const[,k]of need){if(NJ.loading.size>=3)break;if(!NJ.tiles.has(k)&&!NJ.loading.has(k)&&NJ.idxSet.has(k)){loadTile(k);started++;}}
  for(const[k,t]of NJ.tiles){const[i,j]=k.split('_').map(Number);if(Math.hypot(i*T+T/2-px,j*T+T/2-pz)>KEEP_R){disposeTile(t);NJ.tiles.delete(k);}}
  NJ.stats.tiles=NJ.tiles.size;
}

/* ---------- Manhattan skyline across the Hudson (procedural, fog-free) ---------- */
function buildSkyline(){
  const B=new Buf();let seed=99;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
  const pal=[0x8d96a3,0x9aa3ae,0x7c8794,0xa59f96,0x6f7b8a,0xb0b5ba];
  // spine of Manhattan: Battery -> Midtown -> Harlem (lat,lon)
  const spine=[[40.7033,-74.0170],[40.7127,-74.0134],[40.7300,-74.0040],[40.7484,-73.9857],[40.7680,-73.9780],[40.8000,-73.9560],[40.8300,-73.9400]].map(p=>toXZ(p[0],p[1]));
  // landmark towers (lat,lon,height,width)
  const tow=[[40.7127,-74.0134,420,40],[40.7484,-73.9857,380,50],[40.7558,-73.9866,250,42],[40.7527,-73.9772,210,40],[40.7614,-73.9776,260,38],[40.7060,-74.0088,180,45]];
  const addB=(x,z,w,d,h,c)=>{const cc=col(c,1,rnd());boxB(B,x,-.3,z,w,h+.3,d,cc,true);};
  for(let i=0;i<spine.length-1;i++){
    const a=spine[i],b=spine[i+1],len=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.floor(len/38);
    const tx=(b[0]-a[0])/len,tz=(b[1]-a[1])/len,nx=-tz,nz=tx;
    // downtown (i<2) and midtown (i 2-3) are the tallest
    const base=i<2?90:i<4?110:i<5?48:34;
    for(let k=0;k<n;k++){
      const f=k/n,cx=a[0]+tx*len*f,cz=a[1]+tz*len*f;
      for(let q=-2;q<=2;q++){
        const off=q*34+(rnd()-.5)*14,px=cx+nx*off,pz=cz+nz*off;
        const edge=Math.abs(q)===2;
        const h=(base*(edge?.55:1))*(.35+rnd()*1.15)*(rnd()<.06?2.2:1);
        addB(px,pz,22+rnd()*18,22+rnd()*18,Math.max(14,h),pal[Math.floor(rnd()*pal.length)]);
      }
    }
  }
  for(const t of tow){const p=toXZ(t[0],t[1]);addB(p[0],p[1],t[3],t[3],t[2],0xaab2bb);boxB(B,p[0],t[2]-.3,p[1],t[3]*.45,t[2]*.16,t[3]*.45,col(0xaab2bb,0,0),true);}
  // island slab
  const slab=[];for(const p of spine)slab.push(p);
  for(let i=0;i<spine.length-1;i++){const a=spine[i],b=spine[i+1],len=Math.hypot(b[0]-a[0],b[1]-a[1]),tx=(b[0]-a[0])/len,tz=(b[1]-a[1])/len;
    const w=i<5?1300:900;ribbon(B,[a[0]-tx*80,a[1]-tz*80,b[0]+tx*80,b[1]+tz*80],w,-.2,col(0x666a70,0,0));}
  const m=new THREE.Mesh(B.geo(true),matSky);m.frustumCulled=false;m.matrixAutoUpdate=false;return m;
}

/* ---------- recognisable New Jersey landmarks (procedural, fog-free) ---------- */
let landmarkMesh,flameMat,flameMesh;
function buildLandmarks(){
  const B=new Buf(),FL=new Buf(),mk=(h,j)=>col(h,j||0,.5);
  const at=(lat,lon)=>toXZ(lat,lon);
  // Statue of Liberty (Liberty Island)
  {const[x,z]=at(40.68925,-74.04455),cop=mk(0x5fa391),sand=mk(0xb9b3a0),gold=mk(0xe8c547);
   boxB(B,x,0,z,46,3,46,mk(0x8a8f86),false);boxB(B,x,3,z,34,10,34,sand,false);boxB(B,x,13,z,22,34,22,sand,false);boxB(B,x,47,z,18,4,18,sand,false);
   prism(B,x,51,z,7.5,4.4,26,10,cop,true);              // robe
   prism(B,x,77,z,2.3,1.9,3,8,cop,true);                // neck
   prism(B,x,80,z,3.1,2.6,6,10,cop,true);              // head
   for(let i=0;i<7;i++){const an=-1.2+i*.4;beam(B,x+Math.sin(an)*2.6,85,z+Math.cos(an)*1.2-1,x+Math.sin(an)*8.2,88.5+Math.abs(Math.sin(an))*1,z+Math.cos(an)*3-1,.5,cop);}
   beam(B,x+3.2,72,z,x+5,94,z+.5,2,cop);                // raised arm
   prism(B,x+5,94,z+.5,1.6,2.2,3,8,gold,true);cone(B,x+5,97,z+.5,1.8,6,8,gold); // torch
   boxB(B,x-5.5,66,z+1,1.6,8,5.5,cop,false);}           // tablet
  // Goldman Sachs Tower, Jersey City
  {const[x,z]=at(40.71505,-74.03385),g=mk(0x8196a0);boxB(B,x,0,z,48,200,48,g,true);boxB(B,x,200,z,38,22,38,g,true);prism(B,x,222,z,24,3,22,4,mk(0x9db1ba),true);}
  // Newark Liberty Airport tower
  {const[x,z]=at(40.6934,-74.1726),c=mk(0xc9c9c4);prism(B,x,0,z,4.2,3.2,62,10,c,true);prism(B,x,62,z,9,8,7,12,mk(0x8aa0b0),true);prism(B,x,69,z,10,6,2.4,12,c,true);}
  // Colgate clock, Jersey City waterfront
  {const[x,z]=at(40.71935,-74.0314);prism(B,x,0,z,.8,.8,12,6,mk(0x777777),false);prism(B,x,12,z,7.6,7.6,.9,24,mk(0xf3f3ee),true);boxB(B,x,12.5,z,.4,5.4,.4,mk(0x111111),false);boxB(B,x+1.5,12.5,z,3,.4,.4,mk(0x111111),false);}
  // Port Newark / Elizabeth container cranes
  {const nav=[[40.6858,-74.1588],[40.6894,-74.1556],[40.6931,-74.1522],[40.6968,-74.1490],[40.6996,-74.1465],[40.6820,-74.1620],[40.6786,-74.1650]];
   const blue=mk(0x2d6fb5),org=mk(0xd9822b);let n=0;
   for(const[la,lo]of nav){const[x,z]=at(la,lo),c=(n++%2)?blue:org;const ang=.62;const cs=Math.cos(ang),sn=Math.sin(ang);
     for(const[dx,dz]of[[-9,-6],[9,-6],[-9,6],[9,6]]){const rx=x+dx*cs-dz*sn,rz=z+dx*sn+dz*cs;beam(B,rx,0,rz,rx,44,rz,1.1,c);}
     beam(B,x-36*sn,44,z+36*cs,x+60*sn,44,z-60*cs,2.6,c);beam(B,x-36*sn,44,z+36*cs,x+60*sn,52,z-60*cs,1.1,mk(0x888888));
     for(let q=0;q<3;q++)boxB(B,x+q*7*sn-20*sn,.1,z-q*7*cs+20*cs,13,2.6,2.6,mk([0xc1121f,0x2a9d8f,0xf4a261][q]),false);}}
  // Bayway refinery: stacks + flares
  {const[x,z]=at(40.6228,-74.2128),st=mk(0xb8b8b2);
   for(let i=0;i<6;i++){const sx=x+i*38-80,sz=z+(i%2)*30,h=48+i*9;prism(B,sx,0,sz,3.2,2.2,h,8,st,true);boxB(B,sx,h*.45,sz,6,2,6,mk(0xc1121f),false);
     if(i%3===0)cone(FL,sx,h,sz,2.2,9,6,[1,.55,.1]);}
   for(let i=0;i<4;i++)prism(B,x-60+i*30,0,z+60,12,12,16,14,mk(0xdedede),true);}
  // NJ Transit / PATH style: Hoboken Terminal clock tower
  {const[x,z]=at(40.7357,-74.0291);boxB(B,x,0,z,14,40,14,mk(0xb36a4a),true);cone(B,x,40,z,11,18,4,mk(0x3f7a6a));boxB(B,x,32,z,16,2,16,mk(0xeeeeee),false);}
  // Prudential Center & Newark Gateway towers
  {const[x,z]=at(40.7334,-74.1712);prism(B,x,0,z,52,52,36,32,mk(0x8d99a6),true);}
  const m=new THREE.Mesh(B.geo(true),matSky);m.matrixAutoUpdate=false;m.frustumCulled=false;
  const grp=new THREE.Group();grp.add(m);
  flameMat=new THREE.MeshBasicMaterial({vertexColors:true,fog:false});
  if(FL.i.length){flameMesh=new THREE.Mesh(FL.geo(false),flameMat);flameMesh.frustumCulled=false;grp.add(flameMesh);}
  return grp;
}

/* ---------- ambient traffic on the real roads ---------- */
const TR={cars:[],max:14,adj:null};
function roadGraph(){
  // nodes keyed by rounded point, edges = polylines from loaded tiles
  const ways=[];
  for(const[key,t]of NJ.tiles){for(const w of t.ways||[])ways.push(w);}
  return ways;
}
function spawnTraffic(){
  if(!M.buildCar||!M.CARS)return;
  const ways=roadGraph();if(!ways.length)return;
  const specs=M.CARS.filter(c=>c.price<=60000&&['sedan','hatch','suv','coupe','pickup','wagon'].includes(c.body));
  const hexes=['#c9ced4','#1b1d21','#8d1c1c','#1f4d8f','#d9d9d9','#4a4f55','#2c6e49','#e8c547'];
  for(let tries=0;tries<12&&TR.cars.length<TR.max;tries++){
    const w=ways[Math.floor(Math.random()*ways.length)];
    const wp=w.pts;const mid=wp.length>>2;
    const sx=wp[mid*2],sz=wp[mid*2+1];
    const d=Math.hypot(sx-M.P.x,sz-M.P.z);if(d<90||d>520)continue;
    const spec=specs[Math.floor(Math.random()*specs.length)];
    const o=M.buildCar(spec.body,hexes[Math.floor(Math.random()*hexes.length)],false,false,spec);
    M.scene.add(o.root);NJ.group.add(o.root);
    const dir=w.oneway||Math.random()<.5?1:-1;
    TR.cars.push({o,w,i:Math.max(0,Math.min(mid,wp.length/2-2)),f:0,dir,v:0,top:(w.t<=4?15:w.t<=8?11:8)*(.8+Math.random()*.4)});
  }
}
function stepCar(c,dt){
  const w=c.w,wp=w.pts,n=wp.length/2;
  // segment endpoints along direction
  let i=c.i,j=i+c.dir;
  if(j<0||j>=n){ // end of way: hop to a connected way or turn around
    const ex=wp[(c.dir>0?n-1:0)*2],ez=wp[(c.dir>0?n-1:0)*2+1];
    let nxt=null;const cand=[];
    for(const[,t]of NJ.tiles)for(const w2 of t.ways||[]){if(w2===w||w2.t>11)continue;
      const a0=Math.hypot(w2.pts[0]-ex,w2.pts[1]-ez),a1=Math.hypot(w2.pts[w2.pts.length-2]-ex,w2.pts[w2.pts.length-1]-ez);
      if(a0<2.5)cand.push([w2,0,1]);else if(a1<2.5&&!w2.oneway)cand.push([w2,w2.pts.length/2-1,-1]);}
    if(cand.length){const r=cand[Math.floor(Math.random()*cand.length)];c.w=r[0];c.i=r[1];c.dir=r[2];c.f=0;}else{c.dir=-c.dir;c.i=c.dir>0?0:n-1;if(w.oneway){c.dead=true;}}
    return;
  }
  const ax=wp[i*2],az=wp[i*2+1],bx=wp[j*2],bz=wp[j*2+1],L=Math.hypot(bx-ax,bz-az)||1;
  // slow for the player ahead
  const px=M.P.x-(ax+(bx-ax)*c.f/L),pz=M.P.z-(az+(bz-az)*c.f/L);
  const tx=(bx-ax)/L,tz=(bz-az)/L,ahead=px*tx+pz*tz,side=Math.abs(-px*tz+pz*tx);
  let want=c.top;if(ahead>0&&ahead<16&&side<3.4)want=0;
  c.v+=(want-c.v)*Math.min(1,dt*(want<c.v?3:.8));
  c.f+=c.v*dt;
  if(c.f>=L){c.i=j;c.f-=L;}
  const k=Math.min(1,c.f/L),wdt=ROAD_W[c.w.t]||5,off=c.w.oneway?0:wdt*.22;
  const x=ax+(bx-ax)*k-tz*off,z=az+(bz-az)*k+tx*off;
  c.o.root.position.set(x,0,z);c.o.root.rotation.y=Math.atan2(tx,tz);
  c.x=x;c.z=z;
  // gentle bump with the player
  const dx=M.P.x-x,dz=M.P.z-z,dd=Math.hypot(dx,dz);
  if(dd<3.4&&dd>.01){M.P.vx*=.86;M.P.vz*=.86;M.P.x+=dx/dd*.12;M.P.z+=dz/dd*.12;}
}
NJ.traffic=TR;
function trafficUpdate(dt){
  if(NJ.frame%40===0&&TR.cars.length<TR.max)spawnTraffic();
  for(let q=TR.cars.length-1;q>=0;q--){
    const c=TR.cars[q];stepCar(c,dt);
    const d=Math.hypot((c.x||0)-M.P.x,(c.z||0)-M.P.z);
    if(c.dead||d>700){NJ.group.remove(c.o.root);try{c.o.root.traverse(o=>{if(o.geometry&&o.geometry.dispose)o.geometry.dispose();});}catch(e){}TR.cars.splice(q,1);}
  }
}

/* ---------- real places (gas stations, hospitals, malls, landmarks...) ---------- */
const ICON={gas:'⛽',dealer:'🚘',hospital:'🏥',mall:'🛍',stadium:'🏟',airport:'✈️',station:'🚉',hotel:'🏨',port:'🚢',fun:'⭐',school:'🎓',police:'🚓',fire:'🚒',food:'🍔',shop:'🛒',garage:'🔧',carwash:'🚿'};
const KCOL={gas:0xe63946,dealer:0x1e88e5,hospital:0xf5f5f5,mall:0xe07a5f,stadium:0x3d7ea6,airport:0xbfc7d1,station:0x9c6644,hotel:0xb5838d,port:0x607d8b,fun:0xffd84d,school:0x2e7d32,police:0x3b5bdb,fire:0xe8590c,food:0xf4a261,shop:0x2a9d8f,garage:0x8e24aa,carwash:0x38e8ff};
const PO={saved:null,list:[],sprites:[],grp:null};
async function applyPois(){
  let data;try{data=await(await fetch('nj/pois.json')).json();}catch(e){console.warn('pois',e&&e.message);return;}
  const names=new Map();for(const p of data)names.set(p.n,(names.get(p.n)||0)+1);
  PO.saved={L:M.LANDMARKS.slice(),G:M.GAS.slice(),P:M.LMPTS.slice()};
  M.LANDMARKS.length=0;M.GAS.length=0;M.LMPTS.length=0;
  PO.list=[];
  for(const p of data){
    let nm=p.n;if(names.get(p.n)>1&&p.r)nm=p.n+' ('+p.r+')';
    const L={name:nm,kind:p.k==='dealer'?'dealership':p.k,icon:ICON[p.k]||'📍',color:KCOL[p.k]||0xffffff,zone:{x:p.x,z:p.z},px:p.px,pz:p.pz,h:p.h,nj:true,def:null,i:0,j:0,o:0,k0:p.k};
    M.LANDMARKS.push(L);PO.list.push(L);
    M.LMPTS.push({x:p.x,z:p.z,name:nm,kind:L.kind});
    if(p.k==='gas'){L.pump={x:p.x,z:p.z};L.mult=.88+((Math.abs(Math.round(p.x*7+p.z*3))%25)/100);M.GAS.push(L);}
  }
  PO.grp=new THREE.Group();M.scene.add(PO.grp);
  M.regenBoard();
}
function restorePois(){
  if(!PO.saved)return;
  M.LANDMARKS.length=0;M.LANDMARKS.push(...PO.saved.L);M.GAS.length=0;M.GAS.push(...PO.saved.G);M.LMPTS.length=0;M.LMPTS.push(...PO.saved.P);
  PO.saved=null;PO.list=[];M.regenBoard();
  if(PO.grp){M.scene.remove(PO.grp);PO.grp=null;}PO.sprites=[];
}
const SHOW_K={gas:1,hospital:1,mall:1,stadium:1,airport:1,station:1,fun:1,dealer:1,port:1,hotel:1,police:0,fire:0,food:0,shop:0,school:0,garage:0,carwash:0};
function updatePoiMarkers(){
  if(!PO.grp)return;
  const near=PO.list.filter(L=>SHOW_K[L.k0]&&Math.hypot(L.px-M.P.x,L.pz-M.P.z)<520).slice(0,40);
  const keep=new Set(near);
  PO.sprites=PO.sprites.filter(e=>{if(keep.has(e.L)){keep.delete(e.L);return true;}PO.grp.remove(e.sp);return false;});
  for(const L of keep){
    const sp=M.labelSprite(L.icon+' '+L.name,'#'+L.color.toString(16).padStart(6,'0'));
    sp.scale.set(20,5,1);sp.position.set(L.px,26,L.pz);PO.grp.add(sp);PO.sprites.push({L,sp});
  }
}
/* ---------- hide / show the old city ---------- */
function keepVisible(o){
  if(o===NJ.group||o===waterMesh)return true;
  if(o.isLight||o.isCamera||o===M.showroom||o===M.walkG)return true;
  if((skyline&&o===skyline)||(landmarkMesh&&o===landmarkMesh))return true;
  return o===M.carRoot||o===M.skyDome||o===M.sunMesh||o===M.moonMesh||o===M.stars||o===M.clouds;
}
function hideOld(){
  if(!NJ.hidden)NJ.hidden=new Map();
  for(const o of M.scene.children){if(keepVisible(o))continue;if(o.visible&&!NJ.hidden.has(o))NJ.hidden.set(o,true);o.visible=false;}
}
function restoreOld(){
  if(NJ.hidden){for(const o of NJ.hidden.keys())o.visible=true;NJ.hidden=null;}
}

/* ---------- enter / exit ---------- */
NJ.enter=async function(){
  if(NJ.on||NJ.entering)return true;
  NJ.entering=true;
  M.toast('Loading MotorCities…',2500);
  initMats();
  if(!NJ.idx){
    try{
      const r=await fetch('nj/index.json');NJ.idx=await r.json();
    }catch(e){M.toast('Could not load the MotorCities map',3000);NJ.entering=false;return false;}
    LAT0=NJ.idx.origin[0];LON0=NJ.idx.origin[1];KX=KX0*Math.cos(LAT0*Math.PI/180);
    NJ.idxSet=new Set(NJ.idx.tiles);
    const m=NJ.idx.mask,bin=atob(m.bits),bits=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)bits[i]=bin.charCodeAt(i);
    NJ.mask={cell:m.cell,a0:m.a0,b0:m.b0,W:m.W,H:m.H,bits};
  }
  NJ.group=new THREE.Group();NJ.group.name='nj';M.scene.add(NJ.group);M.scene.add(waterMesh);
  if(!skyline)skyline=buildSkyline();M.scene.add(skyline);
  if(!landmarkMesh)landmarkMesh=buildLandmarks();M.scene.add(landmarkMesh);
  NJ.farOld=M.camera.far;M.camera.far=11000;M.camera.updateProjectionMatrix();
  NJ.on=true;{const mm=document.getElementById('mini');if(mm)mm.style.visibility='hidden';}
  NJ.saved={x:M.P.x,z:M.P.z,h:M.P.h};
  // Bayonne, Broadway
  const sp=toXZ(40.6693,-74.1143);
  NJ.spawn=sp;
  hideOld();
  await loadAssets();
  await applyPois();
  M.teleport(sp[0],sp[1],0);
  stream(sp[0],sp[1]);
  // wait for the first tiles
  const t0=performance.now();
  while((NJ.loading.size||NJ.tiles.size<3)&&performance.now()-t0<12000)await new Promise(r=>setTimeout(r,120));
  snapToRoad();
  NJ.ready=true;NJ.entering=false;
  M.toast('Welcome to MotorCities — Bayonne, NJ',3500);
  return true;
};
NJ.exit=function(){
  if(!NJ.on)return;
  NJ.on=false;NJ.ready=false;NJ.curY=0;NJ.pitch=0;M.carRoot.position.y=0;M.carRoot.rotation.x=0;M.carRoot.rotation.order='XYZ';{const mm=document.getElementById('mini');if(mm)mm.style.visibility='';}
  for(const[,t]of NJ.tiles)disposeTile(t);NJ.tiles.clear();
  M.scene.remove(NJ.group);M.scene.remove(waterMesh);if(skyline)M.scene.remove(skyline);if(landmarkMesh)M.scene.remove(landmarkMesh);if(NJ.farOld){M.camera.far=NJ.farOld;M.camera.updateProjectionMatrix();}for(const c of TR.cars)M.scene.remove(c.o.root);TR.cars.length=0;
  restoreOld();restorePois();
  M.teleport(-3.6,-60,0);
  M.toast('Back to the Classic City',2500);
};
function snapToRoad(){
  // find the nearest road vertex among loaded tiles and face along it
  let best=1e12,bx=M.P.x,bz=M.P.z,bh=0;
  const found=NJ.roadSample;
  if(found&&found.length){for(const s of found){const d=(s.x-M.P.x)**2+(s.z-M.P.z)**2;if(d<best&&!NJ.blocked(s.x,s.z)){best=d;bx=s.x;bz=s.z;bh=s.h;}}}
  M.teleport(bx,bz,bh);
}
NJ.roadSample=[];
function sampleRoads(key,data){
  const[ti,tj]=key.split('_').map(Number),ox=ti*T,oz=tj*T;
  for(const r of data.r||[]){
    if(r[0]>11||(r[2]&4))continue;const a=r[3];
    for(let i=0;i+3<a.length;i+=4){
      const x0=a[i]/10+ox,z0=a[i+1]/10+oz,x1=a[i+2]/10+ox,z1=a[i+3]/10+oz;
      if(Math.hypot(x0-NJ.spawn[0],z0-NJ.spawn[1])<260)NJ.roadSample.push({x:(x0+x1)/2,z:(z0+z1)/2,h:Math.atan2(x1-x0,z1-z0)});
    }
  }
}
/* ---------- per-frame ---------- */
NJ.update=function(dt){NJ.dt=dt;
  if(NJ.on&&NJ.ready){
    const h=M.P.h,fx=Math.sin(h),fz=Math.cos(h),k=Math.min(1,(dt||.033)*10);
    const yT=NJ.groundY(M.P.x,M.P.z,NJ.curY);
    NJ.curY+=(yT-NJ.curY)*Math.min(1,(dt||.033)*14);if(Math.abs(yT-NJ.curY)<.01)NJ.curY=yT;
    const yF=NJ.groundY(M.P.x+fx*2.2,M.P.z+fz*2.2,NJ.curY),yB=NJ.groundY(M.P.x-fx*2.2,M.P.z-fz*2.2,NJ.curY);
    NJ.pitch=(NJ.pitch||0)+((-Math.atan2(yF-yB,4.4))-(NJ.pitch||0))*k;
    M.carRoot.rotation.order='YXZ';M.carRoot.position.y=NJ.curY;M.carRoot.rotation.x=NJ.pitch;
    M.camera.position.y+=NJ.curY;
  }
  if(!NJ.on)return;
  NJ.frame++;
  if(M.scene.fog&&M.scene.fog.far>=400)M.scene.fog.far=1800;
  waterMesh.position.x=M.P.x;waterMesh.position.z=M.P.z;
  if(NJ.frame%20===0)stream(M.P.x,M.P.z);
  if(NJ.frame%5===0)updateDress(M.P.x,M.P.z);
  doorHint-=dt;doorTick(dt);
  trafficUpdate(Math.min(.1,NJ.dt||.033));
  if(NJ.frame%45===0)hideOld();
  if(NJ.frame%60===5)updatePoiMarkers();
  {const dayF=M.dayF;const n=1-dayF;matShop.emissive.setRGB(n*.55,n*.5,n*.4);matLamp.color.setRGB(.35+n*.65,.35+n*.6,.35+n*.35);matGlow.opacity=n*.85;matSky.emissive.setRGB(n*.9,n*.85,.65*n);const hz=.55+.45*dayF;matSky.color.setRGB(.6*hz+.25,.68*hz+.25,.8*hz+.2);matBld.emissive.setRGB(n*1.0,n*.92,n*.7);matWater.color.setHex(0x2f6b99).multiplyScalar(.25+.75*dayF);}
};
})();

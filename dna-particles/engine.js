/* DNA 双螺旋粒子引擎（共享模块）
   真值提取自 Spline 场景：正交相机、自动旋转 ≈0.2094 rad/s、20° 倾斜、
   发射器世界矩阵烘焙、线性空间颜色、面积加权表面采样、指针斥力/吸力场。
   透明背景（alpha），可嵌入任意容器。 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const BASE_ZOOM = 7.3305562, REF_PX = 800, ROT_RAD = 0.20944;

// 可编辑色位（槽位 → 中文标签），供控制台色值编辑
export const COLOR_SLOTS = [
  { slot:'base.0',  label:'骨架·主' }, { slot:'base.1',  label:'骨架·副' },
  { slot:'mini1.0', label:'中点·主' }, { slot:'mini1.1', label:'中点·副' },
  { slot:'mini2.0', label:'细斑·主' }, { slot:'mini2.1', label:'细斑·副' },
  { slot:'em1.0',   label:'光点·主' }, { slot:'em1.1',   label:'光点·副' },
  { slot:'em2.0',   label:'大光点·主' }, { slot:'em2.1', label:'大光点·副' },
  { slot:'amb.0',   label:'浮粒·主' }, { slot:'amb.1',   label:'浮粒·副' },
];

export const PALETTES = {
  // 原版：Spline 线性空间真值
  orig: { base:[[1,0.2,0.545],[0.003922,0.443137,0.87451]], mini1:[[0.917817,0.453043,0.662192],[0.189098,0.806712,0.989116]],
    mini2:[[0.133333,0.129412,0.149020],[0.003922,0.443137,0.87451]], em1:[[1,0.764184,0.887280],[0.003922,0.443137,0.87451]],
    em2:[[0.547558,0.869697,1],[0.003922,0.443137,0.87451]], amb:[[1,0.2,0.545],[0.184314,0.607843,0.945098]],
    amb2:[[0.982346,0.356346,0.627613],[0.003922,0.443137,0.87451]] },
  // 首屏浅色版：浅灰紫骨架 + 品红/藏青细斑 + 蓝/青光点（匹配 hero-illustration）
  hero: { base:['#C9CDD9','#D5D9E4'], mini1:['#0A84E8','#35C8F0'], mini2:['#E858A8','#333A55'],
    em1:['#35C8F0','#0A84E8'], em2:['#7FD8F8','#0A84E8'], amb:['#9FB6D8','#35C8F0'], amb2:['#C9CDD9','#0A84E8'] },
  aurora: { base:['#22E6A8','#7A5CFF'], mini1:['#7CF5D0','#B39DFF'], mini2:['#1E222B','#7A5CFF'],
    em1:['#D8FFEF','#7A5CFF'], em2:['#9FFBE0','#7A5CFF'], amb:['#22E6A8','#4FC3F7'], amb2:['#5BE0B8','#7A5CFF'] },
  amber: { base:['#FFB03A','#FF4D6D'], mini1:['#FFD08A','#FF7A93'], mini2:['#241D18','#FF4D6D'],
    em1:['#FFE7C2','#FF4D6D'], em2:['#FFC98F','#FF4D6D'], amb:['#FFB03A','#FF6B4A'], amb2:['#FFC069','#FF4D6D'] },
  ice: { base:['#E8F1FF','#2E6BFF'], mini1:['#FFFFFF','#7FB0FF'], mini2:['#1B202B','#2E6BFF'],
    em1:['#FFFFFF','#2E6BFF'], em2:['#BBD4FF','#2E6BFF'], amb:['#CFE0FF','#4FC3F7'], amb2:['#DCE9FF','#2E6BFF'] },
};

const SYSTEM_DEFS = [
  { key:'base',  count:95000, size:0.18, sizeVar:0.20, life:4, speed:0.70, noise:0.42, gravity:0.10, ease:0, sizeEase:1, tex:'blur',  pal:'base',  order:1, mesh:true, alpha:0.6 },
  { key:'mini1', count:420,   size:0.50, sizeVar:0.77, life:4, speed:0,    noise:0,    gravity:0,    ease:0, sizeEase:0, tex:'sharp', pal:'mini1', order:2, mesh:true },
  { key:'mini2', count:2200,  size:0.60, sizeVar:0.77, life:4, speed:0,    noise:0,    gravity:0,    ease:0, sizeEase:0, tex:'sharp', pal:'mini2', order:2, mesh:true },
  { key:'em1',   count:380,   size:1.40, sizeVar:0.77, life:4, speed:0,    noise:0,    gravity:0,    ease:0, sizeEase:1, tex:'blur',  pal:'em1',   order:3, mesh:true },
  { key:'em2',   count:130,   size:2.00, sizeVar:0.77, life:4, speed:0,    noise:0,    gravity:0,    ease:0, sizeEase:0, tex:'blur',  pal:'em2',   order:3, mesh:true },
  { key:'ambDots',  count:520, size:0.30, sizeVar:0.6, life:8, speed:0.15, noise:0.3, gravity:0.02, ease:2, sizeEase:3, tex:'sharp', pal:'amb2', order:0, sphere:60, alpha:0.55 },
  { key:'ambHelix', count:40,  size:1.00, sizeVar:0.48, life:2, speed:0,   noise:0,   gravity:0,    ease:1, sizeEase:2, tex:'dna',   pal:'amb',  order:4, sphere:50, alpha:0.9, rot:true, grad:true },
  { key:'ambSquig', count:70,  size:1.30, sizeVar:0.5,  life:6, speed:0.1, noise:0.2, gravity:0,    ease:2, sizeEase:3, tex:'dna',   pal:'amb2', order:4, sphere:70, alpha:0.4, rot:true },
];

const VERT = `
uniform float uTime,uLife,uSize,uSizeVar,uSpeed,uNoise,uGravity,uPx,uDensity,uOpacity,uMouseF,uMouseR,uRot,uGrad,uSizeEase,uEase,uSpin;
uniform mat3 uTilt;
uniform vec3 uMouse,uColA,uColB,uAxis,uPivot;
attribute vec3 aNrm; attribute vec4 aRand;
varying float vAlpha,vRot; varying vec3 vColor;
float easeA(float t){
  if(uEase<0.5){ float e = t<0.5 ? pow(2.0*t,1.7) : pow(2.0*(1.0-t),1.7); return clamp(e,0.0,1.0); }
  if(uEase<1.5){ return 1.0-t; }
  return clamp(min(t,1.0-t)*2.0,0.0,1.0);
}
float easeS(float t){
  if(uSizeEase<0.5) return 1.0;
  if(uSizeEase<1.5){ float e = t<0.5 ? pow(2.0*t,1.7) : pow(2.0*(1.0-t),1.7); return 0.45+0.55*clamp(e,0.0,1.0); }
  if(uSizeEase<2.5) return 1.0-0.8*t;
  return 0.3+0.7*clamp(min(t,1.0-t)*2.0,0.0,1.0);
}
void main(){
  float age = mod(uTime + aRand.x*uLife, uLife);
  float t = age/uLife;
  // 绕任意轴 uAxis、以 uPivot 为轴心自转（Rodrigues），再施加固定屏幕倾斜
  float cs = cos(uSpin), sn = sin(uSpin);
  vec3 q = position - uPivot;
  vec3 sp = uPivot + q*cs + cross(uAxis,q)*sn + uAxis*dot(uAxis,q)*(1.0-cs);
  vec3 p = uTilt * sp;
  vec3 nr = aNrm*cs + cross(uAxis,aNrm)*sn + uAxis*dot(uAxis,aNrm)*(1.0-cs);
  vec3 nrm = uTilt * nr;
  p += nrm * uSpeed * (1.0-exp(-age*1.4));
  p += uNoise * vec3(
    sin(uTime*0.7 + aRand.y*40.0 + p.y*0.35),
    sin(uTime*0.6 + aRand.z*40.0 + p.x*0.30),
    cos(uTime*0.8 + aRand.w*40.0 + p.z*0.30));
  p.y -= uGravity*age*age*0.5;
  vec3 dm = p - uMouse; float dl = max(length(dm),1e-4);
  p += dm/dl * (uMouseF*smoothstep(uMouseR,0.0,dl)) * uMouseR*0.55;
  float sz = uSize*mix(1.0-uSizeVar,1.0+uSizeVar,aRand.y)*easeS(t);
  vAlpha = easeA(t)*uOpacity*step(aRand.w,uDensity);
  float cm = uGrad>0.5 ? aRand.z : step(0.5,aRand.z);
  vColor = mix(uColA,uColB,cm);
  vRot = uRot*(aRand.y*6.2831 + uTime*0.2*(aRand.z-0.5));
  vec4 mv = modelViewMatrix*vec4(p,1.0);
  gl_Position = projectionMatrix*mv;
  gl_PointSize = max(sz*uPx, 0.75);
}`;
const FRAG = `
uniform sampler2D uMap; uniform float uGlow;
varying float vAlpha,vRot; varying vec3 vColor;
vec3 lin2srgb(vec3 c){
  return mix(c*12.92, 1.055*pow(max(c,vec3(0.0)),vec3(1.0/2.4))-0.055, step(vec3(0.0031308),c));
}
void main(){
  vec2 uv = gl_PointCoord-0.5;
  if(vRot!=0.0){ float c=cos(vRot),s=sin(vRot); uv=mat2(c,-s,s,c)*uv; }
  uv += 0.5;
  if(uv.x<0.0||uv.x>1.0||uv.y<0.0||uv.y>1.0) discard;
  vec4 tx = texture2D(uMap,uv);
  float a = pow(tx.a, mix(1.7,0.65,clamp(uGlow,0.0,2.0)*0.5));
  float al = a*vAlpha;
  if(al<0.004) discard;
  gl_FragColor = vec4(lin2srgb(vColor),al);
}`;

function mulberry32(a){ return function(){ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }

function makeSprite(kind){
  const S = kind==='blur'?128:64;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(S/2,S/2,0,S/2,S/2,S/2);
  if(kind==='sharp'){ gr.addColorStop(0,'rgba(255,255,255,1)'); gr.addColorStop(0.84,'rgba(255,255,255,1)'); gr.addColorStop(1,'rgba(255,255,255,0)'); }
  else { gr.addColorStop(0,'rgba(255,255,255,1)'); gr.addColorStop(0.30,'rgba(255,255,255,0.9)'); gr.addColorStop(0.50,'rgba(255,255,255,0.45)'); gr.addColorStop(0.75,'rgba(255,255,255,0.12)'); gr.addColorStop(1,'rgba(255,255,255,0)'); }
  g.fillStyle = gr; g.fillRect(0,0,S,S);
  const t = new THREE.CanvasTexture(cv); t.needsUpdate = true; return t;
}

export function createDNAHelix(container, opts={}){
  const o = Object.assign({
    assetBase:'assets/', palette:'orig', autoRotate:true, speed:ROT_RAD,
    orbit:false, zoomWheel:false, pointer:true, forceMode:'repel', force:1,
    density:1, size:1, glow:1, ambient:1, zoom:1, quality:1,
    fit:'ref800', fitHeight:0.92, worldHeight:100, pixelRatioCap:2,
    overrides:{}, staticFrame:false, pauseOffscreen:true, tilt:null, tiltAngle:0,
    canvasTransform:'', baseAlpha:0.9, colors:null,
  }, opts);

  const state = { rot:o.autoRotate, speed:o.speed, force:o.force, forceMode:o.forceMode,
    density:o.density, size:o.size, glow:o.glow, ambient:o.ambient, zoom:o.zoom, zoomTarget:o.zoom,
    palette:o.palette, seed:7, spin:0, baseAlpha:o.baseAlpha, colors:Object.assign({}, o.colors||{}),
    spinAxis:[0,1,0], spinSign:1, pivotMode:'centroid', pivotCustom:[0,0,0] };

  // 资产已把螺旋中轴对齐到 local Y 并居中；自转绕 Y = 绕 DNA 正中心中轴（模型自转，非相机公转）。
  // uTilt 默认 0 = 竖直垂直画面；相机锁定正面，不提供视角旋转。
  const TILT = new THREE.Matrix3();
  if(o.tilt) TILT.set(...o.tilt);
  else { const a=o.tiltAngle, c=Math.cos(a), s=Math.sin(a); TILT.set(c,-s,0, s,c,0, 0,0,1); }

  const defs = SYSTEM_DEFS.map(d=>{
    const c = Object.assign({}, d);
    c.count = Math.max(8, Math.round(d.count*o.quality));
    if(o.overrides[d.key]) Object.assign(c, o.overrides[d.key]);
    return c;
  });

  const renderer = new THREE.WebGLRenderer({ antialias:true, alpha:true, preserveDrawingBuffer:true, powerPreference:'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio||1, o.pixelRatioCap));
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;';
  if(o.canvasTransform){
    renderer.domElement.style.transformOrigin = 'center center';
    renderer.domElement.style.transform = o.canvasTransform;
  }
  if(o.orbit) renderer.domElement.style.touchAction = 'none';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1,1,1,-1,0.1,5000);
  camera.position.set(0,0,1000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.enableRotate = !!o.orbit; controls.enableZoom = false;
  controls.rotateSpeed = 0.6;
  controls.minPolarAngle = 0.35; controls.maxPolarAngle = Math.PI-0.35;
  controls.autoRotate = false; // 自转由物体绕中轴完成，相机不绕世界 Y 公转

  const TEX = { sharp:makeSprite('sharp'), blur:makeSprite('blur') };
  let worldPos=null, worldNrm=null;
  const systems = [];
  let pxPerUnit = BASE_ZOOM, lastW=0, lastH=0, lastZoom=-1;

  function resize(){
    const w = container.clientWidth, h = container.clientHeight;
    if(!w || !h) return;
    if(w===lastW && h===lastH && Math.abs(state.zoom-lastZoom)<1e-5) return;
    lastW=w; lastH=h; lastZoom=state.zoom;
    renderer.setSize(w,h,false);
    let z;
    if(o.fit==='height') z = (h*o.fitHeight)/o.worldHeight*state.zoom;
    else z = BASE_ZOOM*(Math.min(w,h)/REF_PX)*state.zoom;
    camera.left=-w/2/z; camera.right=w/2/z; camera.top=h/2/z; camera.bottom=-h/2/z;
    camera.updateProjectionMatrix();
    pxPerUnit = z*renderer.getPixelRatio();
    for(const s of systems) s.uni.uPx.value = pxPerUnit;
  }

  function applyPalette(){
    for(const s of systems){
      const key = s.def.pal;
      const srcKey = key==='amb2' ? 'amb' : key;   // 浮粒2 跟随浮粒自定义
      for(const [idx,uni] of [[0,'uColA'],[1,'uColB']]){
        const hex = state.colors[srcKey+'.'+idx] || presetHex(state.palette, key, idx);
        s.uni[uni].value.set(hex);
      }
    }
  }
  // 预设色 → sRGB hex（orig 为线性真值，需转换供色值编辑显示）
  function presetHex(pal, key, idx){
    const c = (PALETTES[pal] || PALETTES.orig)[key];
    const v = c[idx];
    if(Array.isArray(v)){
      const col = new THREE.Color();
      col.setRGB(v[0],v[1],v[2],THREE.LinearSRGBColorSpace);
      return '#'+col.getHexString();
    }
    return v;
  }
  function applyParams(){
    for(const s of systems){
      const d = s.def;
      s.uni.uSize.value = d.size*state.size;
      s.uni.uDensity.value = d.mesh ? state.density : Math.min(state.density,1)*state.ambient;
      const a = (d.key==='base') ? state.baseAlpha : (d.alpha??1);
      s.uni.uOpacity.value = a*(d.mesh?1:state.ambient);
      s.uni.uGlow.value = state.glow;
      s.uni.uPx.value = pxPerUnit;
    }
  }
  function buildSystems(){
    const rnd = mulberry32(state.seed*1013+77);
    for(const def of defs){
      let sys = systems.find(s=>s.def.key===def.key);
      const n = def.count;
      const emit = new Float32Array(n*3), nrm = new Float32Array(n*3), rand = new Float32Array(n*4);
      for(let i=0;i<n;i++){
        if(def.mesh){
          const k = (rnd()*worldPos.length/3)|0;
          emit[i*3]=worldPos[k*3]; emit[i*3+1]=worldPos[k*3+1]; emit[i*3+2]=worldPos[k*3+2];
          nrm[i*3]=worldNrm[k*3]; nrm[i*3+1]=worldNrm[k*3+1]; nrm[i*3+2]=worldNrm[k*3+2];
        } else {
          const r = def.sphere*Math.cbrt(rnd()), th = rnd()*Math.PI*2, ph = Math.acos(2*rnd()-1);
          const x=r*Math.sin(ph)*Math.cos(th), y=r*Math.cos(ph), z=r*Math.sin(ph)*Math.sin(th);
          emit[i*3]=x; emit[i*3+1]=y; emit[i*3+2]=z;
          const l=Math.max(Math.hypot(x,y,z),1e-4);
          nrm[i*3]=x/l; nrm[i*3+1]=y/l; nrm[i*3+2]=z/l;
        }
        rand[i*4]=rnd(); rand[i*4+1]=rnd(); rand[i*4+2]=rnd(); rand[i*4+3]=rnd();
      }
      if(!sys){
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(emit,3));
        geo.setAttribute('aNrm', new THREE.BufferAttribute(nrm,3));
        geo.setAttribute('aRand', new THREE.BufferAttribute(rand,4));
        const uni = {
          uTime:{value:0}, uLife:{value:def.life}, uSize:{value:def.size}, uSizeVar:{value:def.sizeVar},
          uSpeed:{value:def.speed}, uNoise:{value:def.noise}, uGravity:{value:def.gravity},
          uPx:{value:pxPerUnit}, uDensity:{value:1}, uOpacity:{value:def.alpha??1},
          uMouse:{value:new THREE.Vector3(9999,9999,9999)}, uMouseF:{value:0}, uMouseR:{value:14},
          uRot:{value:def.rot?1:0}, uGrad:{value:def.grad?1:0},
          uEase:{value:def.ease}, uSizeEase:{value:def.sizeEase},
          uSpin:{value:0}, uTilt:{value:TILT},
          uAxis:{value:new THREE.Vector3(0,1,0)}, uPivot:{value:new THREE.Vector3()},
          uColA:{value:new THREE.Color()}, uColB:{value:new THREE.Color()},
          uMap:{value:TEX[def.tex]||TEX.sharp}, uGlow:{value:1},
        };
        const mat = new THREE.ShaderMaterial({ vertexShader:VERT, fragmentShader:FRAG, uniforms:uni,
          transparent:true, depthWrite:false, depthTest:false, blending:THREE.NormalBlending });
        const pts = new THREE.Points(geo, mat);
        pts.renderOrder = def.order; pts.frustumCulled = false;
        scene.add(pts);
        sys = { def, geo, uni, pts };
        systems.push(sys);
      } else {
        sys.geo.attributes.position.array.set(emit); sys.geo.attributes.position.needsUpdate = true;
        sys.geo.attributes.aNrm.array.set(nrm); sys.geo.attributes.aNrm.needsUpdate = true;
        sys.geo.attributes.aRand.array.set(rand); sys.geo.attributes.aRand.needsUpdate = true;
      }
    }
    applyPalette(); applyParams(); applyMotion();
  }

  // 质心 / 包围盒中心（local 资产空间），供轴心选择
  const centroid = new THREE.Vector3(), bboxCenter = new THREE.Vector3();
  function computePivots(){
    const n = worldPos.length/3;
    let sx=0,sy=0,sz=0, mn=[1e9,1e9,1e9], mx=[-1e9,-1e9,-1e9];
    for(let i=0;i<n;i++){
      const x=worldPos[i*3], y=worldPos[i*3+1], z=worldPos[i*3+2];
      sx+=x; sy+=y; sz+=z;
      if(x<mn[0])mn[0]=x; if(x>mx[0])mx[0]=x;
      if(y<mn[1])mn[1]=y; if(y>mx[1])mx[1]=y;
      if(z<mn[2])mn[2]=z; if(z>mx[2])mx[2]=z;
    }
    centroid.set(sx/n, sy/n, sz/n);
    bboxCenter.set((mn[0]+mx[0])/2,(mn[1]+mx[1])/2,(mn[2]+mx[2])/2);
  }
  const TILT_INV = TILT.clone().invert();
  const _pv = new THREE.Vector3();
  function pivotVector(){
    switch(state.pivotMode){
      case 'centroid': return centroid;
      case 'bbox': return bboxCenter;
      case 'origin': return _pv.set(0,0,0);
      case 'custom': return _pv.set(state.pivotCustom[0],state.pivotCustom[1],state.pivotCustom[2]);
      case 'view': return _pv.copy(controls.target).applyMatrix3(TILT_INV);
    }
    return centroid;
  }
  function applyMotion(){
    const a = state.spinAxis;
    const l = Math.hypot(a[0],a[1],a[2]) || 1;
    const pv = pivotVector();
    for(const s of systems){
      s.uni.uAxis.value.set(a[0]/l, a[1]/l, a[2]/l);
      s.uni.uPivot.value.copy(pv);
    }
  }

  // 指针力场（容器坐标 → NDC，兼容外层 transform 缩放）
  const mouseTarget = new THREE.Vector3(9999,9999,9999);
  const mouseNow = new THREE.Vector3(0,0,0);
  let mouseOn=0, mouseOnNow=0;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(), hit = new THREE.Vector3();
  function onMove(e){
    if(!o.pointer) return;
    const r = container.getBoundingClientRect();
    if(!r.width || !r.height) return;
    // 指针不在 DNA 区域内 → 力场关闭（监听挂在 window，避免被上层透明元素拦截）
    if(e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom){ mouseOn = 0; return; }
    // 指针 → canvas 局部坐标：穿透 canvas 的 CSS transform（旋转/缩放/平移）逆矩阵
    const cw = renderer.domElement.offsetWidth || r.width;
    const ch = renderer.domElement.offsetHeight || r.height;
    let lx = e.clientX - r.left, ly = e.clientY - r.top;
    const tf = getComputedStyle(renderer.domElement).transform;
    if(tf && tf !== 'none'){
      const m = new DOMMatrix(tf).inverse();
      const v = m.transformPoint(new DOMPoint(e.clientX-(r.left+r.width/2), e.clientY-(r.top+r.height/2)));
      lx = v.x + cw/2; ly = v.y + ch/2;
    }
    ndc.set(lx/cw*2-1, -(ly/ch)*2+1);
    ray.setFromCamera(ndc, camera);
    camera.getWorldDirection(plane.normal); plane.constant = 0;
    if(ray.ray.intersectPlane(plane, hit)){
      if(!mouseOn) mouseNow.copy(hit); // 首次激活直接吸附到指针，避免从远处插值
      mouseTarget.copy(hit); mouseOn = 1;
    }
  }
  function onLeave(){ mouseOn = 0; }
  function onWheel(e){
    if(!o.zoomWheel) return;
    e.preventDefault();
    state.zoomTarget = THREE.MathUtils.clamp(state.zoomTarget*Math.exp(-e.deltaY*0.0012), 0.45, 1.85);
  }
  // 监听挂 window：DNA 层可能位于透明上层（如 hero-main）之下，容器自身收不到 pointermove
  window.addEventListener('pointermove', onMove, { passive:true });
  document.addEventListener('pointerleave', onLeave);
  window.addEventListener('blur', onLeave);
  if(o.zoomWheel) container.addEventListener('wheel', onWheel, { passive:false });

  // 主循环（单一 rAF）；离屏暂停；static 模式单帧
  const clock = new THREE.Clock();
  let raf=0, running=false, visible=true, frames=0, fpsT=0, fps=60;
  function frame(){
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    state.zoom += (state.zoomTarget-state.zoom)*(1-Math.exp(-8*dt));
    resize();
    if(state.rot) state.spin += state.speed*dt*state.spinSign; // 绕所选轴自转
    controls.update(dt);
    if(state.pivotMode==='view') applyMotion(); // 画面中心轴心随相机目标实时换算
    mouseNow.lerp(mouseTarget, 1-Math.exp(-2.5*dt));
    mouseOnNow += (mouseOn-mouseOnNow)*(1-Math.exp(-4*dt));
    const sign = state.forceMode==='attract' ? -1 : 1;
    for(const s of systems){
      s.uni.uTime.value = t;
      s.uni.uSpin.value = state.spin;
      s.uni.uMouse.value.copy(mouseNow);
      s.uni.uMouseF.value = sign*state.force*mouseOnNow*(s.def.mesh?1:0.5);
    }
    renderer.render(scene, camera);
    frames++; fpsT += dt;
    if(fpsT>=0.5){ fps = Math.round(frames/fpsT); frames=0; fpsT=0; }
  }
  function start(){ if(running||o.staticFrame) return; running=true; clock.getDelta(); frame(); }
  function stop(){ running=false; cancelAnimationFrame(raf); }
  function renderOnce(){ resize(); controls.update(); renderer.render(scene, camera); }

  let io=null, ro=null;
  if(o.pauseOffscreen && 'IntersectionObserver' in window && !o.staticFrame){
    io = new IntersectionObserver(en=>{ visible = en[0].isIntersecting; if(visible) start(); else stop(); }, { threshold:0.02 });
    io.observe(container);
  }
  if('ResizeObserver' in window){ ro = new ResizeObserver(()=>{ lastW=0; resize(); if(o.staticFrame) renderOnce(); }); ro.observe(container); }
  else addEventListener('resize', ()=>{ lastW=0; resize(); });

  const ready = (async ()=>{
    const V = '?v=20261222c'; // 资产版本号：几何重烘焙后递增，避免启发式缓存旧数据
    const [pb, nb, dna] = await Promise.all([
      fetch(o.assetBase+'dna_surface.bin'+V, {cache:'no-cache'}).then(r=>{ if(!r.ok) throw new Error('bin'); return r.arrayBuffer(); }),
      fetch(o.assetBase+'dna_surface_nrm.bin'+V, {cache:'no-cache'}).then(r=>{ if(!r.ok) throw new Error('nrm'); return r.arrayBuffer(); }),
      new Promise((res,rej)=>{ new THREE.TextureLoader().load(o.assetBase+'dna_sprite.png'+V, res, undefined, rej); }),
    ]);
    worldPos = new Float32Array(pb); worldNrm = new Float32Array(nb);
    dna.colorSpace = THREE.SRGBColorSpace; TEX.dna = dna;
    computePivots();
    resize(); buildSystems(); resize();
    if(o.staticFrame){ renderOnce(); }
    else if(visible){ start(); }
    return handle;
  })();

  const handle = {
    ready, state, systems, camera, renderer, controls,
    get fps(){ return fps; },
    get particleCount(){ return defs.reduce((a,d)=>a+d.count,0); },
    setPalette(p){ state.palette=p; state.colors={}; applyPalette(); if(o.staticFrame) renderOnce(); },
    setColor(slot,hex){ state.colors[slot]=hex; applyPalette(); if(o.staticFrame) renderOnce(); },
    getColors(){
      const out = {};
      for(const s of COLOR_SLOTS){
        const key = s.slot.split('.')[0];
        out[s.slot] = state.colors[s.slot] || presetHex(state.palette, key==='amb2'?'amb':key, +s.slot.split('.')[1]);
      }
      return out;
    },
    setDensity(v){ state.density=v; applyParams(); if(o.staticFrame) renderOnce(); },
    setSize(v){ state.size=v; applyParams(); if(o.staticFrame) renderOnce(); },
    setGlow(v){ state.glow=v; applyParams(); if(o.staticFrame) renderOnce(); },
    setAmbient(v){ state.ambient=v; applyParams(); if(o.staticFrame) renderOnce(); },
    setBaseAlpha(v){ state.baseAlpha=v; applyParams(); if(o.staticFrame) renderOnce(); },
    // 共享配置（预览台 ⇄ 前台联动）一次性应用
    applyConfig(c){
      if(!c) return;
      if(c.rot!==undefined) state.rot=!!c.rot;
      if(c.speed!==undefined) state.speed=+c.speed;
      if(c.axis!==undefined) this.setSpinAxis(c.axis==='custom' ? (c.axisVec||[0,1,0]) : c.axis);
      if(c.pivot!==undefined) this.setPivot(c.pivot, c.pivotVec);
      if(c.reverse!==undefined) state.spinSign = c.reverse?-1:1;
      if(c.force!==undefined) state.force=+c.force;
      if(c.attract!==undefined) state.forceMode = c.attract?'attract':'repel';
      if(c.density!==undefined) state.density=+c.density;
      if(c.size!==undefined) state.size=+c.size;
      if(c.glow!==undefined) state.glow=+c.glow;
      if(c.ambient!==undefined) state.ambient=+c.ambient;
      if(c.palette!==undefined) this.setPalette(c.palette);
      if(c.colors!==undefined){ state.colors=Object.assign({}, c.colors); applyPalette(); }
      if(c.baseAlpha!==undefined) state.baseAlpha=+c.baseAlpha;
      if(c.zoom!==undefined) state.zoomTarget=THREE.MathUtils.clamp(+c.zoom, 0.45, 1.85);
      applyParams();
      if(o.staticFrame) renderOnce();
    },
    setSpeed(v){ state.speed=v; },
    setAutoRotate(b){ state.rot=b; },
    setSpinAxis(a){ state.spinAxis = Array.isArray(a)? a.slice() : ({x:[1,0,0],y:[0,1,0],z:[0,0,1]})[a] || [0,1,0]; applyMotion(); if(o.staticFrame) renderOnce(); },
    setSpinSign(s){ state.spinSign = s<0?-1:1; },
    setPivot(mode, custom){ state.pivotMode=mode; if(custom) state.pivotCustom=custom.slice(); applyMotion(); if(o.staticFrame) renderOnce(); },
    get pivots(){ return { centroid: centroid.toArray(), bbox: bboxCenter.toArray() }; },
    setCameraAngles(azDeg, polarDeg){
      const r = camera.position.distanceTo(controls.target) || 1000;
      const sp = new THREE.Spherical(r, THREE.MathUtils.degToRad(THREE.MathUtils.clamp(polarDeg,1,179)), THREE.MathUtils.degToRad(azDeg));
      camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(sp));
      controls.update();
      if(o.staticFrame) renderOnce();
    },
    getCameraAngles(){ return { az: THREE.MathUtils.radToDeg(controls.getAzimuthalAngle()), polar: THREE.MathUtils.radToDeg(controls.getPolarAngle()) }; },
    setForce(v){ state.force=v; },
    setForceMode(m){ state.forceMode=m; },
    setZoom(v){ state.zoomTarget=THREE.MathUtils.clamp(+v, 0.45, 1.85); },
    reset(){ camera.position.set(0,0,1000); controls.target.set(0,0,0); state.zoomTarget=1; controls.update(); if(o.staticFrame) renderOnce(); },
    reseed(){ state.seed=(Math.random()*1e6)|0; buildSystems(); if(o.staticFrame) renderOnce(); },
    resize(){ lastW=0; resize(); },
    resume(){ start(); },
    pause(){ stop(); },
    pointerState(){ return { on:mouseOn, smoothed:+mouseOnNow.toFixed(2), target:mouseTarget.toArray().map(v=>+v.toFixed(1)), now:mouseNow.toArray().map(v=>+v.toFixed(1)) }; },
    exportPNG(bg){
      const prev = renderer.getClearAlpha();
      if(bg){ renderer.setClearColor(new THREE.Color(bg),1); }
      renderer.render(scene,camera);
      const url = renderer.domElement.toDataURL('image/png');
      renderer.setClearColor(0x000000, prev);
      return url;
    },
    dispose(){
      stop(); io&&io.disconnect(); ro&&ro.disconnect();
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('blur', onLeave);
      container.removeEventListener('wheel', onWheel);
      for(const s of systems){ s.geo.dispose(); s.pts.material.dispose(); scene.remove(s.pts); }
      TEX.sharp.dispose(); TEX.blur.dispose(); TEX.dna&&TEX.dna.dispose();
      controls.dispose(); renderer.dispose();
      renderer.domElement.remove();
    },
  };
  return handle;
}
/* DNA 粒子共享配置存储：预览台 ⇄ 前台 联动
   - localStorage 持久化（刷新/新开前台仍保持调好的效果）
   - BroadcastChannel 同源跨标签实时广播；storage 事件兜底
   预览台写入，前台只读订阅，避免回环。 */
const KEY = 'dna-helix-config-v1';
const CH = 'dna-helix-live';

export const DEFAULTS = {
  rot: true, speed: 0.21,
  axis: 'y', axisVec: [0, 1, 0],
  pivot: 'centroid', pivotVec: [0, 0, 0],
  reverse: false,
  force: 1, attract: false,
  // 默认即用户调定观感（2026-12-22 截屏参数）：密度140% 大小1.25 光晕1.65 浮粒2 骨架1 缩放1.4 首屏浅灰紫/蓝青
  density: 1.4, size: 1.25, glow: 1.65, ambient: 2,
  palette: 'hero', baseAlpha: 1,
  zoom: 1.4,
  bg: 'home',        // home=首页同色 | transparent=透明 | dark=深色
  sync: true,        // 预览台改动是否实时联动前台
  colors: {},
};

export function load(){
  try { return Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem(KEY) || '{}')); }
  catch(e){ return Object.assign({}, DEFAULTS); }
}

const bc = (typeof BroadcastChannel !== 'undefined') ? new BroadcastChannel(CH) : null;

export function save(patch){
  const next = Object.assign(load(), patch, { savedAt: Date.now() });
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch(e){}
  if(bc) bc.postMessage(next);
  return next;
}

// 恢复默认：清除本机保存并广播，前台随之回到默认观感
export function reset(){
  try { localStorage.removeItem(KEY); } catch(e){}
  const d = Object.assign({}, DEFAULTS);
  if(bc) bc.postMessage(d);
  return d;
}

export function savedAt(){
  try { const c = JSON.parse(localStorage.getItem(KEY) || '{}'); return c.savedAt || 0; } catch(e){ return 0; }
}

export function subscribe(cb){
  if(bc) bc.onmessage = e => cb(e.data);
  addEventListener('storage', e => {
    if(e.key === KEY && e.newValue){ try { cb(JSON.parse(e.newValue)); } catch(_){} }
  });
}
/* ===== 共享顶部导航（规格誊自 Figma 医疗器械首屏 12001:184397 头部 12001:183148） =====
   用法：页面先定义 window.NAV_CONFIG={base:'',mode:'home'} 或 {base:'../',mode:'page',nav:'zhuanye'}，再引入本脚本。
   职责：DOM 构建（浅色单态）、舞台同比例缩放、选中态、锚点落点变量。主菜单直跳二级页。 */
(function(){
  var cfg=window.NAV_CONFIG||{};
  var base=cfg.base||'';
  var mode=cfg.mode||'home';
  var A=base+'../切图/hero/';

  /* 八项主菜单（以 live Figma 首屏实例为准）；全部直跳二级页 */
  var NAV=[
    {id:'home',label:'首 页',href:'index.html'},
    {id:'zhuanye',label:'专业建设',href:'pages/zhuanye.html'},
    {id:'kecheng',label:'课程建设',href:'pages/kecheng.html'},
    {id:'ai',label:'AI能力中心',href:'pages/ai-agent.html',icon:true},
    {id:'shuzi',label:'数字教材',href:'pages/shuzi.html'},
    {id:'dangan',label:'教师档案袋',href:'pages/dangan.html'},
    {id:'xuni',label:'虚拟仿真',href:'pages/xuni.html'},
    {id:'chanjiao',label:'产教融合',href:'pages/xiaoqi.html'}
  ];

  /* ---------- DOM 构建 ---------- */
  var html='<header class="hdr">'
    +'<a class="logo" href="'+base+'index.html" aria-label="浙江药科职业大学医疗器械学院 首页">'
    +'<img src="'+A+'logo-color.png" alt="浙江药科职业大学医疗器械学院">'
    +'</a><nav class="nav" aria-label="主导航">';
  NAV.forEach(function(n){
    html+='<div class="nav-item'+(n.icon?' has-ai':'')+'" data-nav="'+n.id+'">'
      +'<a class="nav-li" href="'+base+n.href+'">'
      +(n.icon?'<img src="'+A+'icon-cube.svg" alt="">':'')+'<span>'+n.label+'</span></a>'
      +'</div>';
  });
  html+='</nav><div class="user"><span class="u-inner">'
    +'<img class="avatar" src="'+A+'avatar.png" alt="张文杰头像">'
    +'<span class="u-text"><span class="name">张文杰</span><img class="caret" src="'+A+'icon-caret.svg" alt=""></span>'
    +'</span></div></header>';
  var wrap=document.createElement('div');
  wrap.className='hdr-wrap';
  wrap.innerHTML=html;
  document.body.appendChild(wrap);

  var navItems=[].slice.call(wrap.querySelectorAll('.nav-item'));
  var staticMode=document.documentElement.classList.contains('static');
  var reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
  var smoothOk=!staticMode&&!reduceMotion;

  /* ---------- 舞台同比例缩放 + 锚点落点变量（头部高 顶态100 / 下滑态80） ---------- */
  var s=1;
  function scale(){
    s=Math.min(1,innerWidth/1920);
    wrap.style.transform='translateX(-50%) scale('+s+')';
    var h=wrap.classList.contains('scrolled')?80:100;
    document.documentElement.style.setProperty('--hdr-h',(h*s)+'px');
  }
  addEventListener('resize',scale);
  scale();

  /* ---------- 滚动双态（顶态浅色 / 下滑白玻璃，Figma nav-li 下滑=yes） ---------- */
  var ticking=false;
  function onScroll(){
    if(ticking){return;}
    ticking=true;
    requestAnimationFrame(function(){
      ticking=false;
      wrap.classList.toggle('scrolled',scrollY>40);
      scale();
    });
  }
  addEventListener('scroll',onScroll,{passive:true});
  onScroll();

  /* ---------- 选中态 ---------- */
  function setActive(navId){
    navItems.forEach(function(it){
      var on=it.getAttribute('data-nav')===navId;
      var li=it.querySelector('.nav-li');
      li.classList.toggle('active',on);
      if(on){li.setAttribute('aria-current','page');}else{li.removeAttribute('aria-current');}
    });
  }
  if(mode==='home'){setActive('home');}else{setActive(cfg.nav||'home');}
  window.__navSetActive=setActive;

  /* ---------- 锚点跳转（首页内平滑滚动，落点避开固定头部） ---------- */
  function goTo(id,smooth){
    var el=document.getElementById(id);
    if(!el){return false;}
    var y=Math.max(0,el.offsetTop*s-100*s);
    window.scrollTo({top:y,behavior:(smooth&&smoothOk)?'smooth':'auto'});
    return true;
  }
  window.__navGoTo=goTo;
  function land(smooth){
    var id=location.hash.slice(1);
    if(id&&document.getElementById(id)){goTo(id,smooth);}
  }
  land(false);
  addEventListener('load',function(){land(false);});
  addEventListener('hashchange',function(){land(true);});
})();
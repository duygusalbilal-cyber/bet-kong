(() => {
 const logo=new Image();
 logo.src='assets/icon.png';
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let active=false;
 async function play(auto=false){
   if(active || (auto && reduced.matches)) return;
   active=true;
   try { await logo.decode() } catch {active=false;return}
   if(auto && (performance.now()>3000 || window.scrollY>0)){active=false;return}
   const scene=document.createElement('dialog');
   scene.className='kong-intro';
   scene.setAttribute('aria-label','BET KONG açılışı');
   scene.innerHTML=`<div class="crest"><img src="assets/icon.png" alt="BET KONG · Geçmişe dayalı analiz">
   <svg viewBox="0 0 1254 1254" aria-hidden="true">
   <path class="chart" d="M938 546L994 505 1012 511 1058 469 1101 481 1168 417"/>
   <path class="clock-hand" d="M179 492V459"/>
   <circle cx="681" cy="334" r="25"/><circle cx="805" cy="357" r="15"/>
   <circle class="lamp" cx="170" cy="225" r="64"/><circle class="lamp" cx="1080" cy="225" r="64"/>
   <path class="spark" d="M662 0l7 45 43 7-43 7-7 45-7-45-44-7 44-7Z"/>
   </svg></div><button type="button">Atla &nbsp; ↗</button>`;
   document.body.append(scene);
   scene.showModal();
   const timer=setTimeout(()=>scene.close(),reduced.matches?1500:2900);
   scene.onclick=()=>scene.close();
   scene.onclose=()=>{clearTimeout(timer);scene.remove();active=false};
 }
 document.querySelector('.stadium').onclick=()=>play();
 const internal=document.referrer.startsWith(new URL('./',location.href).href);
 if(!internal || performance.getEntriesByType('navigation')[0]?.type==='reload')play(true);
})();

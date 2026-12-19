'use strict';
const htCodes=['2/1','1/2','2/0','1/0','0/1','0/2','0/0','1/1','2/2'];
// Kodların düz Türkçe karşılığı: [kısa ad, açıklama]
const htWords=[
 ['Ev sahibi geri döndü','İlk yarı deplasman önde, maçı ev sahibi kazandı'],
 ['Deplasman geri döndü','İlk yarı ev sahibi önde, maçı deplasman kazandı'],
 ['Deplasman üstünlüğü kaçtı','İlk yarı deplasman önde, maç berabere bitti'],
 ['Ev sahibi üstünlüğü kaçtı','İlk yarı ev sahibi önde, maç berabere bitti'],
 ['Beraberlikten ev galibiyeti','İlk yarı berabere, maçı ev sahibi kazandı'],
 ['Beraberlikten deplasman galibiyeti','İlk yarı berabere, maçı deplasman kazandı'],
 ['Hep berabere','İlk yarı da maç da berabere'],
 ['Ev sahibi baştan sona önde','İlk yarı da maç da ev sahibinin'],
 ['Deplasman baştan sona önde','İlk yarı da maç da deplasmanın']];
const trDay=ms=>new Date(ms+10800000).toISOString().slice(0,10);
const halfResult=(a,b)=>a>b?'1':a===b?'0':'2';
function validOdds(v){return v.every(x=>Number.isFinite(x)&&x>1)}
function oddsVector(v){
 const sum=1/v[0]+1/v[1]+1/v[2];
 return v.map(x=>1/x/sum);
}
function htPool(c,n,cut,closing='best'){
 const codes=[],indices=[],prices=[],raw=[],ou=[],counts=Array(9).fill(0);
 for(let i=0;i<n;i++){
  if(c.src[i]>3||c.rel[i]!==2||c.dt[i]>=cut||c.hh[i]<0||c.ha[i]<0||c.fh[i]<c.hh[i]||c.fa[i]<c.ha[i])continue;
  let v=[c.cH[i],c.cD[i],c.cA[i]],pre='c';
  if(closing===false||(closing==='best'&&!validOdds(v))){v=[c.oH[i],c.oD[i],c.oA[i]];pre='o'}
  if(!validOdds(v))continue;
  const g=c[pre+'O']&&c[pre+'U']?[c[pre+'O'][i],c[pre+'U'][i]]:[NaN,NaN];
  const k=htCodes.indexOf(halfResult(c.hh[i],c.ha[i])+'/'+halfResult(c.fh[i],c.fa[i]));
  counts[k]++;codes.push(k);indices.push(i);prices.push(...oddsVector(v));raw.push(...v.map(x=>Math.round(x*100)));
  ou.push(...(validOdds(g.concat(2))?[Math.round(g[0]*100),Math.round(g[1]*100),(1/g[0])/(1/g[0]+1/g[1])]:[0,0,NaN]));
 }
 return {counts,codes,indices,prices,raw,ou};
}
function htCompare(pool,odds,tol,keep=false,ou=null){
 const useOu=!!(ou&&pool.ou&&validOdds(ou)),oo=useOu?[Math.round(ou[0]*100),Math.round(ou[1]*100),(1/ou[0])/(1/ou[0]+1/ou[1])]:null;
 const [h,d,a]=tol===0?odds.map(x=>Math.round(x*100)):oddsVector(odds),counts=Array(9).fill(0),rows=[];
 let n=0;
 for(let i=0,j=0;i<pool.codes.length;i++,j+=3){
  const v=tol===0?pool.raw:pool.prices;
  if(Math.abs(v[j]-h)>tol||Math.abs(v[j+1]-d)>tol||Math.abs(v[j+2]-a)>tol)continue;
  if(useOu&&(tol===0?pool.ou[j]!==oo[0]||pool.ou[j+1]!==oo[1]:!(Math.abs(pool.ou[j+2]-oo[2])<=tol)))continue;
  counts[pool.codes[i]]++;n++;if(keep)rows.push(pool.indices[i]);
 }
 return {counts,n,rows};
}
function htFixtures(fx,now){
 const days=[trDay(now),trDay(now+86400000)],map=new Map();
 for(const r of [...fx.live.rows,...fx.rows]){
  const live=!!r.start;
  const tr=live?null:ukToTr(r.d,r.t);
  const start=Date.parse(live?r.start:tr.d+'T'+tr.t+':00+03:00');
  if(!Number.isFinite(start)||!days.includes(trDay(start)))continue;
  const truth=live&&start<=now?fx.truth?.[r.id]:null;
  const q=truth||r,opening=[q.oH,q.oD,q.oA],close=[q.cH,q.cD,q.cA],use=validOdds(close);
  const odds=use?close:opening;
  if(!validOdds(odds))continue;
  const name=x=>normTeam(x.replace(/\b(FC|CF|AFC|SC)\b/gi,''));
  const key=[trDay(start),name(r.h),name(r.a)].join('|');
  const ouOpen=[q.oO,q.oU],ouClose=use?[q.cO,q.cU]:[NaN,NaN],kgOpen=[q.kY,q.kN],kgClose=use?[q.ckY,q.ckN]:[NaN,NaN];
  const row={opening,close,ouOpen,ouClose,kgOpen,kgClose,confirmed:!!truth&&use,h:r.h,a:r.a,start,day:days.indexOf(trDay(start)),odds,source:live?'OddsPapi':'Football-Data',league:live?lgName(typeof liveLg==='function'?liveLg(r.cat,r.tour):r.tour)||r.tour:lgName(r.lg)||r.lg,stamp:live?(use?r.lastAt:r.openAt):fx.generated_at,early:!use};
  if(!map.has(key)||row.confirmed||(!map.get(key).confirmed&&(Number(use)>Number(!map.get(key).early)||(use===!map.get(key).early&&Date.parse(row.stamp)>Date.parse(map.get(key).stamp)))))map.set(key,row);
 }
 return [...map.values()];
}
const HT_CSS=`
#surprises .kx-steps{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:14px}
#surprises .kx-steps div{background:#0a2a20;border:1px solid #2b5c47;border-radius:14px;padding:12px 14px;font-size:14px;line-height:1.45}
#surprises .kx-steps b{display:inline-grid;place-items:center;width:26px;height:26px;border-radius:50%;background:#3ee6a1;color:#052016;margin-right:8px;font-size:14px}
#surprises .kx-hero p{font-size:15px;max-width:760px}
#surprises .kx-hero h2{display:block!important;margin:0 0 6px;font-size:22px}
#surprises .kx-label{display:block;font-weight:700;color:#d9f5e8;margin-bottom:6px;font-size:14px}
#surprises .kx-hint{display:block;color:#8fb5a4;font-size:12px;margin-top:5px;font-weight:400}
#surprises .kx-fields{display:grid;align-items:start;grid-template-columns:repeat(4,1fr);gap:14px;margin:16px 0 10px}
#surprises .kx-fields select{width:100%;padding:11px 12px;font-size:14px;background:#031711;color:#e6ebf2;border:1px solid #365e4d;border-radius:11px}
#surprises .kx-tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:12px 0}
#surprises .kx-tile{all:unset;cursor:pointer;background:#0a261d;border:1px solid #2b5c47;border-radius:14px;padding:12px 14px}
#surprises .kx-tile[aria-pressed=true]{border-color:#3ee6a1;box-shadow:0 0 0 1px #3ee6a1 inset}
#surprises .kx-tile .c{font:700 20px var(--mono);color:#3ee6a1}
#surprises .kx-tile .w{display:block;font-weight:700;margin:2px 0 6px;font-size:14px}
#surprises .kx-tile small{color:#9fc4b3;font-size:12.5px}
#surprises .kx-card{background:#08231b;border:1px solid #275843;border-radius:16px;margin:12px 0;overflow:hidden}
#surprises .kx-card>summary{display:block!important;text-align:left!important;list-style:none;cursor:pointer;padding:14px 16px}
#surprises .kx-row{text-align:left}
#surprises .kx-card>summary::-webkit-details-marker{display:none}
#surprises .kx-top{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:baseline}
#surprises .kx-top h3{margin:2px 0 0;font-size:18px;color:#fff;text-transform:none;letter-spacing:0}
#surprises .kx-top small{color:#8fb5a4}
#surprises .kx-more{color:#3ee6a1;font-weight:700;font-size:13px;white-space:nowrap}
#surprises .kx-card[open] .kx-more::after{content:' ▲'}#surprises .kx-card:not([open]) .kx-more::after{content:' ▼'}
#surprises .kx-rows{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px}
#surprises .kx-row{background:#0b2d22;border-radius:12px;padding:12px 14px;border:1px solid #23503d}
#surprises .kx-row .lbl{font-size:12px;color:#9fc4b3;text-transform:uppercase;letter-spacing:.06em}
#surprises .kx-odds{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 8px}
#surprises .kx-odds span.ou{background:#1b1638}#surprises .kx-odds span.kg{background:#2d1f10}
#surprises .kx-odds span{background:#04170f;border-radius:8px;padding:4px 8px;font:600 13px var(--mono)}
#surprises .kx-odds span i{font-style:normal;color:#8fb5a4;margin-right:4px}
#surprises .kx-big{font-size:26px;font-weight:800;color:#fff;font-family:var(--mono)}
#surprises .kx-sent{font-size:14px;line-height:1.45;margin:2px 0 8px}
#surprises .kx-bar{height:8px;background:#04170f;border-radius:6px;position:relative;margin:6px 0}
#surprises .kx-bar i{position:absolute;inset:0 auto 0 0;border-radius:6px;background:#3ee6a1}
#surprises .kx-bar u{position:absolute;top:-3px;bottom:-3px;width:2px;background:#fff9}
#surprises .kx-badge{display:inline-block;border-radius:999px;padding:3px 10px;font-size:12.5px;font-weight:700}
#surprises .kx-hot{background:#e8b04a;color:#2a1800}#surprises .kx-up{background:#1f6b4c;color:#d9ffe9}#surprises .kx-low{background:#2a3a34;color:#b7cfc4}
#surprises .kx-warn{display:inline-block;margin-left:6px;color:#ffcc80;font-size:12px}
#surprises .kx-body{padding:0 16px 16px}
#surprises .kx-body h4{margin:16px 0 8px;font-size:15px;color:#d9f5e8}
#surprises .kx-dist>div{display:grid;grid-template-columns:44px minmax(0,1fr) 90px;gap:8px;align-items:center;font-size:13px;margin:5px 0}
#surprises .kx-dist>div.on{color:#3ee6a1;font-weight:700}
#surprises .kx-dist .kx-bar{margin:0}
#surprises .kx-lg{margin:12px 0;border:1px solid #2b5c47;border-radius:16px;background:#06201a}
#surprises .kx-lg>summary{list-style:none;cursor:pointer;padding:14px 16px;display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap}
#surprises .kx-lg>summary::-webkit-details-marker{display:none}
#surprises .kx-lg>summary b{font-size:17px;color:#fff}
#surprises .kx-lg>summary small{color:#9fc4b3}
#surprises .kx-lg>summary .kx-more::after{content:' ▼'}#surprises .kx-lg[open]>summary .kx-more::after{content:' ▲'}
#surprises .kx-lg>.kx-in{padding:0 12px 4px}
#surprises .kx-lg .kx-card{margin:10px 0}
#surprises .kx-how{margin:10px 0;background:#061d15;border:1px solid #23503d;border-radius:12px;padding:10px 14px}
#surprises .kx-how summary{cursor:pointer;font-weight:700;color:#3ee6a1}
#surprises .kx-how li{margin:6px 0}

@media(max-width:820px){#surprises .kx-steps,#surprises .kx-rows{grid-template-columns:1fr}#surprises .kx-fields.r-fields,#surprises .kx-tiles{grid-template-columns:1fr 1fr}}
`;
async function surpriseView(root){
 if(BOOK!=='b365'){
  root.innerHTML='<div class="card">Bu ekran Bet365 ana arşivini kullanır. <a href="?b=b365#surprise">Bet365 arşiviyle aç →</a></div>';return;
 }
 if(!document.getElementById('kxcss')){const st=document.createElement('style');st.id='kxcss';st.textContent=HT_CSS;document.head.append(st)}
 root.innerHTML='<div id="surprises" class="royal"><div class="card">Bugünün maçları yükleniyor…</div></div>';
 const el=$('#surprises');
 const read=async url=>{const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw Error();return r.json()};
 const [live,files,truth]=await Promise.allSettled([read('data/live/fixtures.json'),read('data/fixtures.json'),read('data/live/true_odds.json')]);
 if(!el.isConnected)return;
 const fx={truth:truth.value?.rows,...(files.value||{rows:[]}),live:live.value||{rows:[]}};
 let fixtures=htFixtures(fx,Date.now());
 const now=Date.now(),days=[trDay(now),trDay(now+86400000)];
 const stamp=t=>t&&Number.isFinite(Date.parse(t))?new Date(t).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul',dateStyle:'short',timeStyle:'short'}):'—';
 const hour=t=>new Date(t).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul',weekday:'short',hour:'2-digit',minute:'2-digit'});
 const pct=(k,n)=>n?'%'+(100*k/n).toFixed(1).replace('.',','):'—';
 const top=(arr,len)=>arr.slice(0,len).reduce((best,v,k)=>v>arr[best]?k:best,0);
 const pools=new Map();
 el.innerHTML=`<div class="r-hero kx-hero"><div><h2>Sürpriz İY/MS nedir?</h2>
 <p>İlk yarıyı önde kapatan takımın maçı <b>kaybettiği</b> ya da <b>berabere bıraktığı</b> maçlara "sürpriz" diyoruz. Bu sayfa bugünkü maçların oranlarına bakıp, <b>aynı oranla oynanmış eski maçlarda</b> bu sürprizin ne sıklıkla olduğunu gösterir.</p>
 <div class="kx-steps"><div><b>1</b>Bugünkü maçın Bet365 oranı alınır (1 / X / 2).</div><div><b>2</b>Arşivde aynı oranla oynanmış eski maçlar bulunur.</div><div><b>3</b>O maçlarda sürprizin yüzde kaç olduğu ve normalden fazla mı az mı olduğu gösterilir.</div></div></div>
 <div><strong>${NF(DB.n)}</strong>arşivdeki maç</div></div>
 <div class="card"><div class="hubLinks" id="htDays">${days.map((d,i)=>`<button class="btn" data-day="${i}">${i?'Yarın':'Bugün'} · ${d.slice(8)}.${d.slice(5,7)} (${fixtures.filter(f=>f.day===i).length} maç)</button>`).join('')}<button class="btn" data-day="2">Bugün + yarın</button><button class="btn" id="htRefresh">↻ Yenile</button></div>
 <div class="kx-fields r-fields">
 <label><span class="kx-label">Hangi sürprizi arıyorsun?</span><select id="htPick"><option value="-1">Otomatik: en sık görülen</option>${htCodes.map((v,i)=>`<option value="${i}">${v} · ${htWords[i][0]}</option>`).join('')}</select><span class="kx-hint">Aşağıdaki kutulara tıklayarak da seçebilirsin.</span></label>
 <label><span class="kx-label">Oran ne kadar benzesin?</span><select id="htTol"><option value="0" selected>Birebir aynı oran</option><option value="1">Çok yakın</option><option value="2">Yakın</option><option value="3">Biraz yakın</option><option value="5">Geniş</option><option value="8">Çok geniş</option></select><span class="kx-hint">Genişlettikçe daha çok eski maç bulunur.</span></label>
 <label><span class="kx-label">2,5 Alt/Üst de aynı olsun mu?</span><select id="htOu"><option value="1" selected>Evet, 2,5 Alt/Üst de eşleşsin</option><option value="0">Hayır, sadece 1 / X / 2</option></select><span class="kx-hint">Evet: daha az ama daha benzer eski maç.</span></label>
 <label><span class="kx-label">Hangi maçlar görünsün?</span><select id="htState"><option value="next">Henüz başlamamış olanlar</option><option value="all">Hepsi (başlamış olanlar dahil)</option></select></label>
 <label><span class="kx-label">Lig</span><select id="htLeague"><option value="">Tüm ligler</option></select><span class="kx-hint">Tek bir lige bakmak için seç.</span></label>
 <label><span class="kx-label">Lig içinde sıralama</span><select id="htSort"><option value="time">Maç saatine göre</option><option value="score">Sürpriz ihtimaline göre</option></select></label>
 <label><span class="kx-label">Az veriyi gizle</span><select id="htMin"><option value="0">Hiçbirini gizleme</option><option value="50">En az 50 eski maç olsun</option><option value="100">En az 100 eski maç olsun</option><option value="500">En az 500 eski maç olsun</option></select><span class="kx-hint">Az eski maç = daha az güvenilir sonuç.</span></label></div>
 <p class="kx-hint">Oranlar son güncelleme: ${stamp(fx.live.generated_at)} (OddsPapi) · ${stamp(fx.generated_at)} (Football-Data) · Saatler Türkiye saati.<span id="htStamp" hidden>${stamp(fx.live.generated_at)}</span></p>
 ${live.status==='rejected'||files.status==='rejected'?'<p role="alert">Bazı maç listeleri yüklenemedi, liste eksik olabilir.</p>':''}
 <div id="htResults"></div></div>`;
 let day=2;
 function draw(){
  const cut=+days[0].replaceAll('-','');
  const pair=[false,true].map(closing=>{
   if(!pools.has(closing))pools.set(closing,htPool(DB.cols,DB.n,cut,closing));
   return pools.get(closing);
  });
  const base=pair.map(p=>p.counts.map(v=>p.codes.length?v/p.codes.length:0));
  const lgSel=$('#htLeague').value,sortBy=$('#htSort').value,useOu=$('#htOu').value==='1',chosen=+$('#htPick').value,tol=+$('#htTol').value/100,min=+$('#htMin').value;
  el.querySelectorAll('[data-day]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.day===day));
  const ranked=[];
  for(const f of fixtures){
   if((lgSel&&f.league!==lgSel)||(day!==2&&day!==f.day)||($('#htState').value==='next'&&f.start<=Date.now()))continue;
   const sides=[f.opening,f.close].map((odds,i)=>{
    const ou=[f.ouOpen,f.ouClose][i],hasOu=validOdds(ou||[]),kg=[f.kgOpen,f.kgClose][i];
    const label=i?(f.confirmed?'Kapanış oranı':'Son görülen oran'):'Açılış oranı';
    if(!validOdds(odds))return {label,n:0,share:-1,i};
    const ouUsed=useOu&&hasOu?ou:null;
    const {n,counts}=htCompare(pair[i],odds,tol,false,ouUsed);
    const k=chosen<0?top(counts,4):chosen;
    return {label,odds,kg:validOdds(kg||[])?kg:null,ou:hasOu?ou:null,ouUsed,n,counts,k,i,share:n?counts[k]/n:-1};
   });
   if(!sides.some(x=>x.n>=min))continue;
   // Az örnekli maçlar öne çıkmasın: oran, genel ortalamaya doğru çekilerek (50 maçlık ağırlık) sıralanır
   const score=Math.max(...sides.map(x=>{if(!x.n||x.n<min)return -1;const b=base[x.i][x.k]||1e-9;return (x.counts[x.k]+50*b)/(x.n+50)/b}));
   ranked.push({...f,sides,score});
  }
  ranked.sort((a,b)=>b.score-a.score||a.start-b.start);
  {const sel=$('#htLeague'),all=[...new Set(fixtures.filter(f=>day===2||day===f.day).map(f=>f.league))].sort((a,b)=>a.localeCompare(b,'tr'));
   sel.innerHTML='<option value="">Tüm ligler ('+all.length+')</option>'+all.map(l=>`<option ${l===lgSel?'selected':''}>${esc(l)}</option>`).join('');
   if(lgSel&&!all.includes(lgSel))sel.value='';}
  const isTr=n=>/türk|turk|süper lig|tff/i.test(n);
  const groups=new Map();
  for(const r of ranked){if(!groups.has(r.league))groups.set(r.league,[]);groups.get(r.league).push(r)}
  const lgList=[...groups.entries()].sort((a,b)=>(isTr(b[0])-isTr(a[0]))||b[1][0].score-a[1][0].score);
  for(const [,list] of lgList)if(sortBy==='time')list.sort((a,b)=>a.start-b.start);
  const order=lgList.flatMap(([,l])=>l);
  const badge=(share,b,n)=>{
   if(!(b>0)||share<0)return '';
   if(n<30)return '<span class="kx-badge kx-low">Az eski maç: karşılaştırma güvenilmez</span>';
   const x=share/b;
   return x>=1.5?`<span class="kx-badge kx-hot">🔥 Normalin ${x.toFixed(1).replace('.',',')} katı</span>`:x>=1.05?`<span class="kx-badge kx-up">Normalden biraz fazla (${x.toFixed(1).replace('.',',')}×)</span>`:`<span class="kx-badge kx-low">Normal ya da daha az</span>`;
  };
  function side(x){
   const {label,odds,n,k,counts,i,ou,ouUsed,kg}=x;
   if(!odds)return `<div class="kx-row"><div class="lbl">${label}</div><p>Bu maç için oran yok.</p></div>`;
   const o=`<div class="kx-odds">${odds.map((v,j)=>`<span><i>${['1','X','2'][j]}</i>${v.toFixed(2)}</span>`).join('')}${ou?`<span class="ou"><i>Ü 2,5</i>${ou[0].toFixed(2)}</span><span class="ou"><i>A 2,5</i>${ou[1].toFixed(2)}</span>`:''}${kg?`<span class="kg"><i>KG Var</i>${kg[0].toFixed(2)}</span><span class="kg"><i>KG Yok</i>${kg[1].toFixed(2)}</span>`:''}</div>${useOu&&!ouUsed?'<p class="kx-hint" style="margin:0 0 6px">Bu maçın 2,5 Alt/Üst oranı yok, sadece 1 / X / 2 ile eşleştirildi.</p>':''}`;
   if(!n)return `<div class="kx-row"><div class="lbl">${label}</div>${o}<p class="kx-sent">Arşivde bu oranla oynanmış maç bulunamadı. Yukarıdan "Oran ne kadar benzesin?" ayarını genişlet${ouUsed?' ya da 2,5 Alt/Üst eşleşmesini kapat':''}.</p></div>`;
   const sh=counts[k]/n,b=base[i][k],scale=Math.max(sh,b)*1.25||1;
   return `<div class="kx-row"><div class="lbl">${label}</div>${o}
    <div class="kx-big">${pct(counts[k],n)}</div>
    <p class="kx-sent">${ouUsed?'1 / X / 2 ve 2,5 Alt/Üst oranları aynı olan':'Bu oranla oynanan'} <b>${NF(n)}</b> eski maçın <b>${NF(counts[k])}</b> tanesinde <b>${htCodes[k]}</b> oldu: <i>${htWords[k][1]}</i>.${n<50?'<span class="kx-warn">⚠ Az eski maç var, dikkatli yorumla.</span>':''}</p>
    <div class="kx-bar" title="Beyaz çizgi: tüm arşivin ortalaması ${pct(b,1)}"><i style="width:${100*sh/scale}%"></i><u style="left:${100*b/scale}%"></u></div>
    <small class="kx-hint" style="margin:0 0 6px">Tüm maçların ortalaması ${pct(b,1)} (beyaz çizgi)</small>
    ${badge(sh,b,n)}</div>`;
  }
  function body(x){
   const {label,n,counts,k}=x;
   if(!n)return '';
   const [lo,hi]=wilson(counts[k],n);
   const mx=Math.max(...counts)/n||1;
   return `<h4>${label}: bu oranla oynanan ${NF(n)} eski maç nasıl bitti?</h4>
    <div class="kx-dist">${counts.map((v,j)=>`<div class="${j===k?'on':''}"><b>${htCodes[j]}</b><div title="${htWords[j][1]}"><div class="kx-bar"><i style="width:${100*v/n/mx}%"></i></div><small>${htWords[j][0]}</small></div><span class="mono">${pct(v,n)} <small>(${NF(v)})</small></span></div>`).join('')}</div>
    <p class="kx-hint">Örnek sayısına göre ${htCodes[k]} ihtimalinin gerçek değeri büyük olasılıkla <b>${pct(lo,1)} ile ${pct(hi,1)}</b> arasındadır.</p>
    <h4>${htCodes[k]} ile biten son eski maçlar</h4><div class="htExamples" data-side="${x.i}"></div>`;
  }
  function card(r){
   return `<details class="kx-card" data-idx="${order.indexOf(r)}"><summary><div class="kx-top"><div><small>${hour(r.start)} · ${esc(r.league)}</small><h3>${esc(r.h)} – ${esc(r.a)}</h3></div><span class="kx-more">Detay</span></div>
   <div class="kx-rows">${r.sides.map(side).join('')}</div></summary><div class="kx-body">${r.sides.map(body).join('')}</div></details>`;
  }
  const pick=chosen<0?-1:chosen;
  $('#htResults').innerHTML=`<h4 style="margin:18px 0 4px;font-size:16px">Genelde ne kadar olur?</h4>
  <p class="kx-hint" style="margin:0">Arşivdeki tüm maçlarda bu sürprizlerin görülme oranı. Bir kutuya tıklarsan maçlar o sürprize göre sıralanır.</p>
  <div class="kx-tiles">${htCodes.slice(0,4).map((v,i)=>`<button class="kx-tile" data-focus="${i}" aria-pressed="${pick===i}"><span class="c">${v}</span><span class="w">${htWords[i][0]}</span><small>${htWords[i][1]}.<br>Tüm maçların ${pct(pair[1].counts[i],pair[1].codes.length)}'inde oldu.</small></button>`).join('')}</div>
  <details class="kx-how"><summary>Bu hesap nasıl yapılıyor?</summary><ul>
  <li><b>1</b> ev sahibi, <b>0</b> beraberlik, <b>2</b> deplasman demek. "İY/MS" ilk yarı sonucu / maç sonucu: örneğin <b>2/1</b> = ilk yarı deplasman önde, maçı ev sahibi kazandı.</li>
  <li><b>Açılış oranı</b>: maç için ilk kaydedilen oran. <b>Kapanış oranı</b>: maç başlamadan önceki son oran. İkisi ayrı ayrı kendi arşiviyle karşılaştırılır.</li>
  <li>KG Var/Yok oranları kartlarda gösterilir ama eşleştirmede henüz kullanılmaz: arşivdeki eski maçlarda bu oran kayıtlı değil. 2026 maçları için toplanmaya başlandı.</li>
  <li>${useOu?'2,5 Alt/Üst eşleşmesi açık: eski maçın 2,5 Üst ve 2,5 Alt oranları da aynı (ya da benzerlik ayarı kadar yakın) olmalı. Bu oran 2019 öncesi maçların çoğunda kayıtlı olmadığı için eski maç sayısı azalır.':'Sadece 1, X, 2 oranları karşılaştırılır.'}</li>
  <li>${tol===0?'"Birebir aynı oran" seçiliyken 1, X ve 2 oranlarının üçü de aynı olmalı.':'Benzerlik ayarı açıkken oranlar olasılığa çevrilip yakın olanlar alınır.'}</li>
  <li>Maçlar, seçtiğin sürprizin en sık görüldüğü (ve yeterince eski maçı olan) maç en üstte olacak şekilde sıralanır.</li>
  <li>Bunlar geçmiş sıklıklardır, kesin tahmin değildir. Arşivdeki açılış kaydı: ${NF(pair[0].codes.length)} maç, kapanış kaydı: ${NF(pair[1].codes.length)} maç.</li></ul></details>
  <p style="font-weight:700;margin:16px 0 4px">${groups.size} ligde ${ranked.length} maç${pick>=0?` · sıralama: ${htCodes[pick]} (${htWords[pick][0]})`:' · sıralama: her maçın en sık sürprizi'}</p>
  ${lgList.length>1?'<div class="hubLinks"><button class="btn" id="lgOpen">Tüm ligleri aç</button><button class="btn" id="lgClose">Tüm ligleri kapat</button></div>':''}
  ${lgList.map(([name,list])=>{const b=list.reduce((x,y)=>y.score>x.score?y:x),sd=b.sides.filter(x=>x.n).sort((x,y)=>y.share-x.share)[0];
   return `<details class="kx-lg" ${lgList.length<=3||lgSel?'open':''}><summary><div><b>🏆 ${esc(name)}</b><br><small>${list.length} maç${sd?` · öne çıkan: ${esc(b.h)} – ${esc(b.a)} · ${htCodes[sd.k]} ${pct(sd.counts[sd.k],sd.n)}`:''}</small></div><span class="kx-more">Maçları göster</span></summary><div class="kx-in">${list.map(card).join('')}</div></details>`}).join('')||'<div class="empty">Bu seçimlerle gösterilecek maç yok. Gün ya da filtreleri değiştir.</div>'}`;
  $('#lgOpen')&&($('#lgOpen').onclick=()=>el.querySelectorAll('.kx-lg').forEach(d=>d.open=true));
  $('#lgClose')&&($('#lgClose').onclick=()=>el.querySelectorAll('.kx-lg').forEach(d=>d.open=false));
  el.querySelectorAll('[data-focus]').forEach(b=>b.onclick=()=>{$('#htPick').value=+b.dataset.focus===chosen?-1:b.dataset.focus;draw()});
  el.querySelectorAll('.kx-card').forEach(card=>card.ontoggle=()=>{const i=+card.dataset.idx;
   for(const box of card.querySelectorAll('.htExamples')){
   if(!card.open||box.childElementCount)return;
   const side=+box.dataset.side,r=order[i].sides[side],pool=pair[side],c=DB.cols;
   const hits=htCompare(pool,r.odds,tol,true,r.ouUsed).rows.filter(j=>halfResult(c.hh[j],c.ha[j])+'/'+halfResult(c.fh[j],c.fa[j])===htCodes[r.k]).sort((a,b)=>c.dt[b]-c.dt[a]).slice(0,10);
   box.innerHTML=hits.length?hits.map(j=>`<button class="fixtureLink" data-past="${j}">${dateStr(c.dt[j])} · ${esc(DB.teams[c.ht[j]])} – ${esc(DB.teams[c.at[j]])} · İlk yarı ${c.hh[j]}–${c.ha[j]} · Maç sonu ${c.fh[j]}–${c.fa[j]}</button>`).join(''):'<p class="kx-hint">Örnek yok.</p>';
   box.onclick=e=>{const b=e.target.closest('[data-past]');if(b)matchModal(+b.dataset.past)};
   }
  });
 }
 el.querySelectorAll('[data-day]').forEach(b=>b.onclick=()=>{day=+b.dataset.day;draw()});
 el.querySelectorAll('select').forEach(s=>s.onchange=draw);
 el.refreshLive=live=>{
  if(trDay(Date.now())!==days[0])return surpriseView(root);
  const open=new Set([...el.querySelectorAll('details[open] h3')].map(h=>h.textContent)),openLg=new Set([...el.querySelectorAll('.kx-lg[open] b')].map(b=>b.textContent));
  fx.live=live;el.feedRows=live.rows;
  fixtures=htFixtures(fx,Date.now());
  $('#htStamp').textContent=stamp(live.generated_at);
  el.querySelectorAll('[data-day]').forEach(b=>{
   const d=+b.dataset.day;
   if(d<2)b.textContent=b.textContent.split(' (')[0]+' ('+fixtures.filter(f=>f.day===d).length+' maç)';
  });
  draw();
  el.querySelectorAll('.kx-lg').forEach(d=>{if(openLg.has(d.querySelector('b').textContent))d.open=true});
  el.querySelectorAll('details h3').forEach(h=>{if(open.has(h.textContent))h.closest('details').open=true});
 };
 el.feedRows=fx.live.rows;el.version=fx.live.generated_at;
 scheduleFeed(fx.live);
 $('#htRefresh').onclick=()=>surpriseView(root);
 draw();
}

const $=id=>document.getElementById(id);
const tools=[
 ['desk','Oran masası','Maçları lig, tarih ve oran aralığına göre süz.','M3 4h18v16H3z M3 10h18M10 4v16'],
 ['multi','Çoklu analiz','Farklı oran gruplarını aynı dönemde karşılaştır.','M3 20V9h4v11zM10 20V4h4v16zM17 20V12h4v8z'],
 ['tracks','Zaman çizgisi','Maç öncesindeki fiyat değişimlerini izle.','M2 18l7-8 4 4 9-10M16 4h6v6'],
 ['form','Takım karşılaştır','Son maçları, gol dağılımını ve ikili geçmişi gör.','M3 5l7-2v8l-4 5-3-5zM14 9l7-2v8l-4 5-3-5z'],
 ['surprise','Sürpriz İY/MS','İlk yarı ve maç sonucu dönüşlerini araştır.','M3 6h4l10 12h5m-4-4 4 4-4 4M3 18h4l3-4m4-5 3-3h5m-4-4 4 4-4 4'],
 ['toto','15 maç hesabı','Seçtiğin sonuçların sistem dağılımını hesapla.','M4 3h16v18H4zM8 8h8M8 12h2m4 0h2M8 16h2m4 0h2']
];
$('tools').innerHTML=tools.map(([id,t,d,path])=>'<a href="analiz.html#'+id+'"><svg viewBox="0 0 24 24"><path d="'+path+'"/></svg><i>↗</i><h3>'+t+'</h3>'+d+'</a>').join('');
async function read(path){const res=await fetch('data/'+path+'.json');if(!res.ok)throw Error(path);return res.json()}
read('manifest').then(m=>{
 $('total').textContent=m.total_matches.toLocaleString('tr-TR');
 $('groups').textContent=Object.keys(m.leagues).length;
}).catch(()=>$('total').textContent=$('groups').textContent='—');
read('leagues/E0').then(data=>{
 const rows=data.rows.filter(r=>r[5]!=null&&r[6]!=null&&r.slice(9,15).every(n=>n>1)).reverse();
 let pos=0;
 function show(){
 const r=rows[pos];
 $('date').textContent=r[0].split('-').reverse().join('.');
 $('match').innerHTML='<div class="teams"><strong></strong><b>'+Number(r[5])+' : '+Number(r[6])+'</b><strong></strong></div><div class="odds"><span>Bet365</span><span>MS 1</span><span>MS X</span><span>MS 2</span>'+['Erken','Kapanış'].map((label,j)=>'<span>'+label+'</span>'+r.slice(9+3*j,12+3*j).map((v,k)=>{
 const delta=j?Math.sign(v-r[9+k]):0;
 return '<b class="d'+delta+'">'+Number(v).toFixed(2)+[' ↓','',' ↑'][1+delta]+'</b>'
 }).join('')).join('')+'</div>';
 document.querySelectorAll('strong').forEach((s,i)=>s.textContent=r[3+i])
 }
 show();document.querySelectorAll('article .row button').forEach((b,i)=>{b.disabled=false;b.onclick=()=>{pos=(pos+rows.length+(i?1:-1))%rows.length;show()}})
}).catch(()=>$('match').textContent='Maç önizlemesi yüklenemedi.');

/* BET KONG — yöntemin geçmişteki gerçek isabeti, harcama sınırı ve mola. app.js'ten önce yüklenir; yardımcıları oradan kullanır. */
/* ---------- GERÇEK İSABET ---------- */
/** Her deneme maçı için yalnızca o tarihten ÖNCEKİ maçlara bakar. Kural sitedeki eşleşme kuralıyla aynıdır:
    1, X ve 2 oranlarının üçü de tolerans içinde olan geçmiş maçlar; en çok gerçekleşen sonuç "yöntemin seçimi". */
async function backtest({ tol, adet, minN, pre, lig, ilerle }) {
  const C = DB.cols, H = C[pre + 'H'], D = C[pre + 'D'], A = C[pre + 'A'], hv = [];
  for (let i = 0; i < DB.n; i++) if (C.rel[i] >= 1 && C.fh[i] >= 0 && C.fa[i] >= 0 && H[i] > 1 && D[i] > 1 && A[i] > 1) hv.push(i);
  const byH = Int32Array.from(hv).sort((a, b) => H[a] - H[b]), hs = Float32Array.from(byH, i => H[i]);
  const alt = v => { let l = 0, r = hs.length; while (l < r) { const m = (l + r) >> 1; hs[m] < v ? l = m + 1 : r = m; } return l; };
  const test = hv.filter(i => !lig || DB.leagues[C.lg[i]].code === lig).sort((a, b) => C.dt[b] - C.dt[a]).slice(0, adet);
  const S = { yontem: { n: 0, w: 0, g: 0 }, favori: { n: 0, w: 0, g: 0 }, ev: { n: 0, w: 0, g: 0 }, az: 0, ayni: 0, farkli: { n: 0, w: 0, f: 0 }, kova: Array.from({ length: 6 }, () => ({ n: 0, w: 0, t: 0 })), ilk: 0, son: 0, toplam: test.length };
  const e = tol + 1e-4, O = { H, D, A }; let t = performance.now();
  for (let k = 0; k < test.length; k++) {
    const i = test[k], h = H[i], d = D[i], a = A[i], r = res(i), dt = C.dt[i]; let n = 0; const c = { H: 0, D: 0, A: 0 };
    for (let j = alt(h - e); j < byH.length && hs[j] <= h + e; j++) { const x = byH[j]; if (C.dt[x] >= dt || Math.abs(D[x] - d) > e || Math.abs(A[x] - a) > e) continue; n++; c[res(x)]++; }
    if (performance.now() - t > 40) { ilerle(k / test.length); await new Promise(z => setTimeout(z)); t = performance.now(); if (!document.getElementById('btSonuc')) return null; }
    if (n < minN) { S.az++; continue; }
    const sec = c.H >= c.D && c.H >= c.A ? 'H' : c.A >= c.D ? 'A' : 'D', fav = h <= a && h <= d ? 'H' : a <= d ? 'A' : 'D';
    const yaz = (s, y) => { s.n++; if (r === y) { s.w++; s.g += O[y][i] - 1; } else s.g--; };
    yaz(S.yontem, sec); yaz(S.favori, fav); yaz(S.ev, 'H');
    if (sec === fav) S.ayni++; else { S.farkli.n++; if (r === sec) S.farkli.w++; if (r === fav) S.farkli.f++; }
    const p = c[sec] / n, b = S.kova[Math.max(0, Math.min(5, Math.floor((p - .3) * 10)))]; b.n++; b.t += p; if (r === sec) b.w++;
    S.son = S.son || dt; S.ilk = dt;
  }
  return S;
}
function isabetView(root) {
  if (!DB.n) return emptyDB(root);
  const T = Object.assign({ tol: .05, adet: 3000, minN: 30, pre: 'o', lig: '' }, ls.get('isabet', {}));
  const op = (l, v) => l.map(([k, t]) => `<option value="${k}" ${String(k) === String(v) ? 'selected' : ''}>${t}</option>`).join('');
  root.insertAdjacentHTML('beforeend', `<div class="note info">Sitedeki benzer oran yöntemi son maçlarda gerçekten kaç kez tutmuş? Her maç için yalnızca o günden önceki maçlara bakılır, yani yöntem sonucu önceden görmez.</div>
    <div class="card is-ay" style="margin-top:14px">
      <label>Deneme<select class="sel" data-t="adet">${op([[1000, 'Son 1.000 maç'], [3000, 'Son 3.000 maç'], [10000, 'Son 10.000 maç']], T.adet)}</select></label>
      <label>Oran farkı<select class="sel" data-t="tol">${op([[0, 'Birebir aynı'], [.05, '±0,05'], [.1, '±0,10'], [.2, '±0,20']], T.tol)}</select></label>
      <label>En az benzer maç<select class="sel" data-t="minN">${op([[10, '10'], [30, '30'], [100, '100']], T.minN)}</select></label>
      <label>Oran<select class="sel" data-t="pre">${op([['o', 'Açılış*'], ['c', 'Kapanış']], T.pre)}</select></label>
      <label>Lig<select class="sel" data-t="lig">${op([['', 'Tüm ligler'], ...DB.leagues.filter(l => l.n > 300).map(l => [l.code, (l.country + ' ' + l.name).trim()]).sort((a, b) => a[1].localeCompare(b[1], 'tr'))], T.lig)}</select></label>
      <button class="btn pri" id="btGo">Testi başlat</button></div><div id="btSonuc" style="margin-top:14px"></div>`);
  const el = root.querySelector('#btSonuc'), go = root.querySelector('#btGo');
  root.querySelectorAll('[data-t]').forEach(s => s.onchange = () => { T[s.dataset.t] = ['pre', 'lig'].includes(s.dataset.t) ? s.value : +s.value; ls.set('isabet', T); });
  go.onclick = async () => {
    go.disabled = true; el.innerHTML = '<div class="empty">Maçlar tek tek deneniyor…<div class="progress"><i style="width:0"></i></div></div>'; const bar = el.querySelector('i');
    const R = await backtest({ ...T, ilerle: p => bar.style.width = p * 100 + '%' }); if (!R || !el.isConnected) return; go.disabled = false;
    if (!R.yontem.n) { el.innerHTML = '<div class="empty">Bu ayarda yeterli benzer maçı olan karşılaşma çıkmadı. Oran farkını artır ya da en az benzer maç sayısını düşür.</div>'; return; }
    const y = R.yontem, f = R.favori, v = R.ev, yz = s => 100 * s.w / s.n, gt = s => 100 * s.g / s.n, fark = yz(y) - yz(f), [a, b] = wilson(y.w, y.n), im = g => (g >= 0 ? '+' : '−') + '%' + Math.abs(g).toFixed(1);
    const karar = Math.abs(fark) < 1 ? 'Yöntem, yalnızca en düşük orana bakmaktan belirgin biçimde daha iyi değil.' : fark > 0 ? `Yöntem bu denemede favoriye bakmaktan ${fark.toFixed(1)} puan daha isabetli.` : `Yöntem bu denemede favoriye bakmaktan ${(-fark).toFixed(1)} puan daha az isabetli.`;
    el.innerHTML = `<div class="grid g4">${kpi('Yöntemin isabeti', '%' + yz(y).toFixed(1), `${NF(y.w)}/${NF(y.n)} maç · GA ${(a * 100).toFixed(1)}–${(b * 100).toFixed(1)}`)}${kpi('Yalnızca favori', '%' + yz(f).toFixed(1), 'en düşük oranı seçmek')}${kpi('Hep ev sahibi', '%' + yz(v).toFixed(1), 'karşılaştırma için')}${kpi('Yöntemin getirisi', im(gt(y)), `maç başına 1 birim · favori ${im(gt(f))}`)}</div>
      <div class="note" style="margin-top:14px"><b>${karar}</b> ${gt(y) < 0 ? `Her seçime 1 birim yatırılsaydı ${NF(y.n)} maç sonunda ${NF(Math.round(-y.g))} birim zarar edilmiş olurdu.` : `Bu dönemde getiri artıda, ancak geçmişteki artı gelecekte sürmeyebilir; başka dönem ve liglerle de dene.`}</div>
      <div class="card" style="margin-top:14px"><h3>Yüzdeler gerçekle tutuyor mu?</h3><div class="tw"><table><thead><tr><th>Yöntemin verdiği</th><th class="n">Maç</th><th class="n">Ortalama iddia</th><th class="n">Gerçekleşen</th></tr></thead><tbody>${R.kova.map((k, i) => k.n ? `<tr><td class="mono">${i === 0 ? '%40 altı' : i === 5 ? '%80 ve üstü' : `%${30 + i * 10}–${40 + i * 10}`}</td><td class="n">${NF(k.n)}</td><td class="n">%${(100 * k.t / k.n).toFixed(1)}</td><td class="n"><b>%${P(k.w, k.n)}</b></td></tr>` : '').join('')}</tbody></table></div></div>
      <div class="card" style="margin-top:14px"><h3>Yöntem favoriden ayrıldığında</h3><p style="margin:0">${R.farkli.n ? `${NF(R.farkli.n)} maçta favoriden başka bir sonuç seçti; ${NF(R.farkli.w)} kez tuttu (%${P(R.farkli.w, R.farkli.n)}). Aynı maçlarda favori %${P(R.farkli.f, R.farkli.n)} kazandı.` : 'Denenen maçların hepsinde yöntem de favoriyi seçti.'}</p></div>
      <p class="muted" style="font-size:12px">${dateStr(R.ilk)} – ${dateStr(R.son)} arası. ${NF(R.az)} maç yeterli benzer kayıt olmadığı için dışarıda kaldı.${T.pre === 'c' ? ' Kapanış oranı maç başlarken belli olur; erken karar verenler için sonuçlar farklı olabilir.' : ''}</p>`;
  };
  go.click();
}
/* ---------- SINIR VE MOLA ---------- */
const SN = { al: () => Object.assign({ aylik: 0, sure: 30, kayit: [] }, ls.get('sinir', {})), yaz: s => ls.set('sinir', s) };
const lira = n => '₺' + Math.round(n).toLocaleString('tr-TR'), buAy = () => todayStr().slice(0, 7);
const harcanan = s => s.kayit.filter(k => k.d.startsWith(buAy())).reduce((a, k) => a + k.t, 0);
function sinirView(root) {
  const s = SN.al(), h = harcanan(s), p = s.aylik ? 100 * h / s.aylik : 0;
  root.insertAdjacentHTML('beforeend', `<div class="grid g2">
    <div class="card"><h3>Aylık sınırım</h3><div class="sn-b ${p >= 100 ? 'no' : p >= 80 ? 'az' : ''}">${lira(h)} <small>${s.aylik ? '/ ' + lira(s.aylik) : 'bu ay'}</small></div>${s.aylik ? `<div class="progress"><i style="width:${Math.min(100, p)}%;background:${p >= 100 ? 'var(--up)' : p >= 80 ? 'var(--gold)' : 'var(--acc)'}"></i></div><p>${p >= 100 ? 'Sınırını doldurdun. Bu ay için burada dur.' : p >= 80 ? `Sınırına ${lira(s.aylik - h)} kaldı.` : `Kalan ${lira(s.aylik - h)}.`}</p>` : '<p>Kaybetmeyi göze aldığın en yüksek aylık tutarı yaz.</p>'}
      <div class="sn-f"><input class="sel" id="snA" type="number" inputmode="numeric" min="0" placeholder="Aylık sınır (₺)" value="${s.aylik || ''}"><button class="btn" id="snAk">Sınırı kaydet</button></div>
      <div class="sn-f"><input class="sel" id="snT" type="number" inputmode="decimal" min="1" placeholder="Bugün yatırdığım (₺)"><button class="btn" id="snTk">Harcamaya ekle</button></div>
      ${s.kayit.length ? `<div class="tw" style="max-height:220px"><table><tbody>${s.kayit.slice(-20).reverse().map(k => `<tr><td class="mono">${k.d}</td><td class="n">${lira(k.t)}</td><td class="n"><button class="btn sm" data-sil="${k.id}">Sil</button></td></tr>`).join('')}</tbody></table></div>` : ''}</div>
    <div class="card"><h3>Mola</h3><p>Mola süresince analiz sayfaları bu tarayıcıda kapanır. Süre dolmadan geri açılamaz.</p><div class="sn-m">${[[1, '1 gün'], [7, '1 hafta'], [30, '1 ay']].map(([d, t]) => `<button class="btn" data-mola="${d}">${t}</button>`).join('')}</div>
      <h3 style="margin-top:18px">Süre hatırlatıcısı</h3><div class="sn-m">${[[0, 'Kapalı'], [15, '15 dk'], [30, '30 dk'], [60, '1 saat']].map(([d, t]) => `<button class="btn ${s.sure === d ? 'pri' : ''}" data-sure="${d}">${t}</button>`).join('')}</div>
      <div class="note" style="margin-top:18px"><b>Kontrol zorlaşıyorsa yalnız değilsin.</b> Yeşilay'ın YEDAM hattı kumar bağımlılığı için ücretsiz ve gizli destek veriyor: <a href="tel:115"><b>115</b></a></div></div></div>
    <p class="muted" style="font-size:12px">Site bahis almaz ve hesabını göremez; tutarları kendin girersin, yalnızca bu cihazda saklanır.</p>`);
  const q = x => root.querySelector(x), yen = () => { root.innerHTML = ''; sinirView(root); };
  q('#snAk').onclick = () => { const v = Math.max(0, +q('#snA').value || 0); if (s.aylik && v > s.aylik && h > 0 && !confirm('Ay ortasında sınırı yükseltmek üzeresin. Emin misin?')) return; s.aylik = v; SN.yaz(s); yen(); };
  q('#snTk').onclick = () => { const v = +q('#snT').value; if (!(v > 0)) return q('#snT').focus(); s.kayit.push({ id: Date.now(), d: todayStr(), t: v }); s.kayit = s.kayit.slice(-500); SN.yaz(s); yen(); };
  root.querySelectorAll('[data-sil]').forEach(b => b.onclick = () => { s.kayit = s.kayit.filter(k => k.id !== +b.dataset.sil); SN.yaz(s); yen(); });
  root.querySelectorAll('[data-sure]').forEach(b => b.onclick = () => { s.sure = +b.dataset.sure; SN.yaz(s); yen(); });
  root.querySelectorAll('[data-mola]').forEach(b => b.onclick = () => { if (!confirm(`${b.textContent} mola başlasın mı? Süre dolmadan geri alınamaz.`)) return; ls.set('mola', Date.now() + b.dataset.mola * 864e5); molaKontrol(); });
}
function molaKontrol() {
  const t = ls.get('mola', 0), v = Date.now() < t; let el = document.getElementById('mola');
  if (!v) { if (el) { el.remove(); document.body.style.overflow = ''; } return; }
  if (!el) { el = document.createElement('div'); el.id = 'mola'; el.setAttribute('role', 'dialog'); document.body.append(el); document.body.style.overflow = 'hidden'; }
  el.innerHTML = `<div><h2>Moladasın</h2><p>${new Date(t).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} tarihinde yeniden açılacak.</p><p>Destek istersen Yeşilay YEDAM: <a href="tel:115">115</a>, ücretsiz.</p></div>`;
}
document.addEventListener('DOMContentLoaded', () => {
  molaKontrol(); let gor = 0;
  setInterval(() => {
    molaKontrol(); if (document.hidden) return; gor++; const s = SN.al();
    if (s.sure && gor >= s.sure) { gor = 0; const d = document.createElement('div'); d.className = 'sn-u'; d.innerHTML = `<span><b>${s.sure} dakikadır buradasın.</b> Kısa bir ara iyi gelebilir.${s.aylik ? ` Bu ay ${lira(harcanan(s))} / ${lira(s.aylik)}.` : ''}</span><a class="btn sm" href="#sinir">Mola ver</a><button class="btn sm">Devam</button>`; document.body.append(d); d.querySelectorAll('a,button').forEach(b => b.onclick = () => d.remove()); }
  }, 60000);
});

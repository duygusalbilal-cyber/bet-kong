# BET KONG

[Site](https://duygusalbilal-cyber.github.io/bet-kong/) · [Analiz](analiz.html) · [Kaynaklar](ARCHIVE.md)

Güncel bülten bu depodaki data/live dosyalarından okunur (OddsPapi, GitHub Actions ile yenilenir).

## Bet365 maç öncesi takibi

Bugünün Maçları ve Sürpriz İY/MS açık ve görünürken yaklaşık 30 saniyede bir kaynak ve yerel bülten karşılaştırılır. Kontrol saati fiyatın alınma zamanı değildir. GitHub Actions beş dakikalık zamanlamayla çalışır, gecikmeler olabilir.

Doğrudan OddsPapi sorguları için yalnızca bu işe ayrılmış bir anahtarı GitHub Actions secret olarak PREMATCH_ODDSPAPI_KEY adıyla ve ayrılan aylık istek sayısını Actions variable olarak PREMATCH_MONTHLY_LIMIT adıyla tanımlayın. İkisi de yoksa veya limit sıfırsa yalnızca data/live içindeki kayıtlı bülten kullanılır. Son altı saatteki kayıtlı maçlar beş turnuvalık gruplarla kontrol edilir. Tekrar denemeler için üç istekten az bütçe kaldığında durur. Sayaç UTC takvim ayına göredir. Diğer depolarla kota paylaşılmaz.

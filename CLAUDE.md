# ZirveAnaliz — Trendyol Dropship Analiz Aracı

## Proje Özeti
Chrome Extension + Node.js Backend + Next.js Dashboard üçlüsünden oluşan, Trendyol ürün sayfalarından gerçek zamanlı veri çekip Claude AI ile analiz eden dropship karar destek sistemi.

## Mimari

```
trendyol-dropship/
├── extension/          # Chrome Uzantısı (Manifest V3)
│   ├── manifest.json
│   ├── content.js      # Trendyol DOM scraper
│   ├── background.js   # Service worker
│   └── popup/          # React tabanlı popup UI
│
├── backend/            # Node.js + Express REST API
│   ├── routes/
│   │   ├── analyze.js  # POST /api/analyze-product
│   │   └── products.js # GET /api/products
│   ├── services/
│   │   ├── claude.js   # Anthropic Claude AI servisi
│   │   └── scraper.js  # Veri temizleme / normalizasyon
│   ├── db/
│   │   └── schema.sql  # PostgreSQL şeması
│   └── middleware/
│       └── auth.js     # JWT doğrulama
│
└── dashboard/          # Next.js 14 (App Router)
    ├── app/
    │   ├── (auth)/login/
    │   ├── dashboard/
    │   └── product/[id]/
    └── components/
        ├── ProductCard.tsx
        ├── ReviewChart.tsx
        └── SentimentBadge.tsx
```

## Veri Akışı

```
Kullanıcı Trendyol ürün sayfası açar
        ↓
Chrome Extension → Trendyol DOM'dan veri okur (gerçek zamanlı)
        ↓  [ürün adı, fiyat, rating, satıcı, yorumlar]
Backend API (POST /api/analyze-product)
        ↓
Claude AI → Gerçek yorumları analiz eder
        ↓  [sentiment, şikayetler, övgüler, risk skoru]
PostgreSQL → Sonuçlar kaydedilir
        ↓
Dashboard → Kullanıcı sonuçları görür
```

## Teknoloji Stack

| Katman | Teknoloji | Neden |
|--------|-----------|-------|
| Extension | Vanilla JS (MV3) | Chrome uyumluluğu, hafif |
| Backend | Node.js + Express | Hızlı geliştirme |
| AI | Claude Haiku (claude-haiku-4-5) | Ucuz, Türkçe, hızlı |
| Veritabanı | PostgreSQL | Yapısal veri, ilişkisel sorgular |
| Dashboard | Next.js 14 | SSR + App Router |
| Auth | JWT + bcrypt | Basit, güvenli |
| ORM | Prisma | Type-safe DB erişimi |

## Çekilen Veriler (Trendyol DOM)

| Veri | Kaynak | Açıklama |
|------|--------|----------|
| Ürün adı | `.prdct-desc-cntnr-ttl` | Başlık elementi |
| Fiyat | `.prc-box-dscntd` | İndirimli fiyat |
| Orijinal fiyat | `.prc-box-orgnl` | Varsa |
| Rating | `.pr-in-w span` | Yıldız puanı |
| Yorum sayısı | `.rv-count` | Toplam yorum |
| Satıcı | `.seller-name-text` | Mağaza adı |
| Yorumlar | `.comment-text` | Her yorum metni |
| Yorum tarihleri | `.comment-date` | Ürün yaşı tahmini için |
| Yorum puanları | `.comment-rating` | Per-yorum rating |

> **Önemli:** Trendyol DOM yapısı değişebilir. Selector'lar `extension/config/selectors.json` dosyasından yönetilir.

## Claude AI Analiz Çıktıları

```json
{
  "sentimentScore": 0.72,        // 0-1 arası genel memnuniyet
  "riskLevel": "low|medium|high",
  "topComplaints": ["kargo geç geldi", "beden büyük"],
  "topPraises": ["kaliteli kumaş", "hızlı kargo"],
  "returnRisk": 0.15,            // İade riski oranı
  "estimatedProductAge": "8 ay", // En eski yorum tarihinden
  "dropshipRecommendation": "buy|watch|avoid",
  "summary": "Ürün genel olarak olumlu..."
}
```

## Geliştirme Sırası

- [ ] **Aşama 1:** Backend API + PostgreSQL şeması
- [ ] **Aşama 2:** Chrome Extension (DOM scraper)
- [ ] **Aşama 3:** Claude AI entegrasyonu
- [ ] **Aşama 4:** Next.js Dashboard

## Ortam Değişkenleri

```env
# backend/.env
DATABASE_URL=postgresql://user:pass@localhost:5432/zirveanaliz
ANTHROPIC_API_KEY=sk-ant-...
JWT_SECRET=...
PORT=3001

# dashboard/.env.local
NEXT_PUBLIC_API_URL=http://localhost:3001
```

## Önemli Notlar

- Extension, kullanıcının zaten açtığı sayfanın DOM'unu okur — Trendyol'a bot isteği atmaz
- Her kullanıcı hesabı kendi analiz geçmişini görür (multi-tenant)
- Claude Haiku tercih edilir; karmaşık analizler için Sonnet'e fallback yapılabilir
- Selector değişikliklerini `selectors.json` üzerinden yönet, kod değişikliği gerektirme

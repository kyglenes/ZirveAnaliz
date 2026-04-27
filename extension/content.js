const TAX_NO_REGEX = /satıcının\s*vergi\s*kimlik\s*numarası\s*[:\s]*(\d{10,11})/gi;
const MERSIS_REGEX = /satıcının\s*mersis\s*numarası\s*[:\s]*(\d+)/gi;

function extractSellerPhone(text) {
  const match = text.match(/satıcının\s*telefonu\s*[:\s]*([\d\s\-\+]{7,15})/i);
  if (!match) return null;
  return match[1].replace(/[\s\-]/g, "").replace(/^\+90/, "0").trim();
}

function extractTaxNo(text) {
  const m = [...text.matchAll(TAX_NO_REGEX)];
  return m.length > 0 ? m[0][1] : null;
}

function extractMersisNo(text) {
  const m = [...text.matchAll(MERSIS_REGEX)];
  return m.length > 0 ? m[0][1] : null;
}

function scrapeProductPage() {
  const nameEl = document.querySelector("h1.pr-new-br span") || document.querySelector(".prdct-desc-cntnr-ttl h1");
  const priceEl = document.querySelector(".prc-box-dscntd") || document.querySelector(".prc-box-sllng");
  const ratingEl = document.querySelector(".pr-in-w .rnr-sm-cntr span") || document.querySelector("[class*='star-w'] span");
  const reviewCountEl = document.querySelector(".pr-in-w .rv-count") || document.querySelector("[class*='review-count']");
  const sellerEl = document.querySelector(".seller-name-text") || document.querySelector("a[class*='merchant-text']") || document.querySelector(".merchant-name");
  const reviewContainers = document.querySelectorAll(".comment-container, .pr-rnr-com, [class*='comment-item']");
  const reviews = Array.from(reviewContainers).map((c) => {
    const textEl = c.querySelector(".comment-text p") || c.querySelector("p");
    const fullStars = c.querySelectorAll("span.full, [class*='full']").length;
    const dateEl = c.querySelector(".comment-date, [class*='date']");
    return { text: textEl?.textContent?.trim() || "", rating: fullStars || 3, date: dateEl?.textContent?.trim() };
  }).filter((r) => r.text.length > 5);
  const parsePrice = (txt) => parseFloat((txt || "").replace(/[^\d,]/g, "").replace(",", ".")) || 0;
  return {
    name: nameEl?.textContent?.trim() || document.title,
    url: window.location.href,
    price: parsePrice(priceEl?.textContent),
    rating: parseFloat((ratingEl?.textContent || "0").replace(",", ".")) || 0,
    reviewCount: parseInt((reviewCountEl?.textContent || "0").replace(/\D/g, "")) || 0,
    seller: sellerEl?.textContent?.trim() || "Bilinmiyor",
    reviews,
  };
}

function scrapeSellerInfo() {
  const fullText = document.body.innerText || "";
  const phone = extractSellerPhone(fullText);
  const taxNo = extractTaxNo(fullText);
  const mersisNo = extractMersisNo(fullText);
  const titleMatch = fullText.match(/satıcının\s*ticaret\s*ünvan[ıi]\s*[\/\s]*ad[ıi]\s*ve\s*[:\s]+([^\n]{3,80})/i) || fullText.match(/satıcı\s*ünvan[ıi]\s*[:\s]+([^\n]{5,80})/i);
  const addressMatch = fullText.match(/satıcının\s*adresi?\s*[:\s]+([\s\S]{10,300}?)(?=satıcının\s*mersis|satıcının\s*vergi|\n\n)/i) || fullText.match(/satıcının\s*adresi?\s*[:\s]+([^\n]{10,300})/i);
  return { phone, taxNo, mersisNo, sellerTitle: titleMatch?.[1]?.trim() || null, address: addressMatch?.[1]?.trim() || null };
}

// ─── Floating Panel (Shadow DOM) ───────────────────────────────────────────

function scrapeQuickStats() {
  const fullText = document.body.innerText;

  // Değerlendirme sayısı
  let reviewCount = 0;
  const dm = fullText.match(/([\d\.]+)\s*Değerlendirme/i);
  if (dm) reviewCount = parseInt(dm[1].replace(/\./g,""));

  // Yorum sayısı (ayrı)
  let commentCount = 0;
  const ym = fullText.match(/([\d\.]+)\s*Yorum/i);
  if (ym) commentCount = parseInt(ym[1].replace(/\./g,""));

  // Puan: 1) Reviews bölümü, 2) Sayfa başı (ürün başlığı yanı), 3) Genel arama
  let rating = 0;
  const revIdx = fullText.indexOf("Ürün Değerlendirmeleri");
  if (revIdx >= 0) {
    const after = fullText.slice(revIdx, revIdx + 500);
    const rm = after.match(/([0-5][\.,]\d)\b/);
    if (rm) rating = parseFloat(rm[1].replace(",","."));
  }
  // Üstteki "4.5 ★ 53 Değerlendirme" pattern'i
  if (!rating) {
    const rm = fullText.match(/([0-5][\.,]\d)\s*[★⭐]?\s*\d+\s*(Değerlendirme|Yorum)/i);
    if (rm) rating = parseFloat(rm[1].replace(",","."));
  }
  // Sayfa içinde herhangi bir 4.X formatı (ilk 2000 karakter)
  if (!rating) {
    const rm = fullText.slice(0, 2000).match(/\b([0-5][\.,]\d)\b/);
    if (rm) {
      const v = parseFloat(rm[1].replace(",","."));
      if (v >= 1 && v <= 5) rating = v;
    }
  }

  let price = 0;
  const buyEls = document.querySelectorAll("a, button, span, div");
  for (const el of buyEls) {
    if (/Şimdi Al/i.test(el.textContent || "") && el.textContent.trim().length < 12) {
      let c = el.closest("div, section");
      for (let j = 0; j < 5 && c; j++) {
        const pm = (c.innerText || "").match(/([\d\.]+,\d{2})\s*TL/);
        if (pm) { price = parseFloat(pm[1].replace(/\./g,"").replace(",",".")); break; }
        c = c.parentElement;
      }
      break;
    }
  }

  let seller = "";
  const sm = fullText.match(/Bu ürün\s+([^\n]{2,40}?)\s+tarafından/i);
  if (sm) seller = sm[1].trim();

  return { rating, reviewCount, commentCount, price, seller };
}

function injectPanel() {
  if (document.getElementById("zirveanaliz-host")) return;

  const host = document.createElement("div");
  host.id = "zirveanaliz-host";
  host.style.cssText = "all: initial; position: fixed; bottom: 20px; left: 20px; z-index: 2147483647;";
  document.body.appendChild(host);

  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = `
    <style>
      :host { all: initial; }
      * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
      .fab {
        width: 52px; height: 52px; border-radius: 50%;
        background: #f97316; border: none; cursor: pointer;
        box-shadow: 0 4px 16px rgba(249,115,22,0.5);
        display: flex; align-items: center; justify-content: center;
        font-weight: 800; color: #fff; font-size: 20px;
        transition: transform 0.2s;
      }
      .fab:hover { transform: scale(1.1); }
      .panel {
        position: absolute; bottom: 64px; left: 0;
        width: 280px; background: #0f172a;
        border: 1px solid #334155; border-radius: 14px;
        box-shadow: 0 8px 32px rgba(0,0,0,0.5);
        color: #f8fafc; font-size: 13px;
        opacity: 0; transform: translateY(8px); pointer-events: none;
        transition: all 0.2s;
      }
      .panel.open { opacity: 1; transform: translateY(0); pointer-events: all; }
      .header { padding: 14px 16px; border-bottom: 1px solid #1e293b; display: flex; align-items: center; gap: 8px; }
      .logo { width: 26px; height: 26px; background: #f97316; border-radius: 7px; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 13px; color: #fff; }
      .title { font-weight: 700; font-size: 14px; }
      .close { margin-left: auto; background: none; border: none; color: #64748b; cursor: pointer; font-size: 20px; line-height: 1; }
      .body { padding: 14px 16px; }
      .btn { display: block; width: 100%; border: none; border-radius: 8px; padding: 10px; font-size: 13px; font-weight: 600; cursor: pointer; margin-bottom: 7px; color: #fff; }
      .blue { background: #1d4ed8; }
      .blue:hover { background: #1e40af; }
      .orange { background: #ea580c; }
      .orange:hover { background: #c2410c; }
      .gray { background: #1e293b; color: #94a3b8; border: 1px solid #334155; }
      .loading { color: #94a3b8; padding: 8px 0; text-align: center; font-size: 12px; }
      .stats { display: grid; grid-template-columns: repeat(2,1fr); gap: 6px; margin-bottom: 8px; }
      .stat { background: #1e293b; border: 1px solid #334155; border-radius: 8px; padding: 9px 4px; text-align: center; }
      .stat-big { font-size: 16px; font-weight: 700; }
      .sub { font-size: 10px; color: #64748b; margin-top: 3px; }
      .yellow { color: #fbbf24; font-size: 12px; }
      .field { background: #1e293b; border: 1px solid #334155; border-radius: 8px; padding: 9px 11px; margin-bottom: 6px; }
      .lbl { font-size: 10px; color: #64748b; text-transform: uppercase; margin-bottom: 3px; }
      .val { font-size: 12px; color: #e2e8f0; }
      .mono { font-family: monospace; }
      .phone-row { display: flex; align-items: center; justify-content: space-between; }
      .phone-num { font-family: monospace; font-size: 15px; font-weight: 700; color: #60a5fa; }
      .copy-btn { background: #1e40af; border: none; color: #bfdbfe; font-size: 11px; padding: 3px 9px; border-radius: 5px; cursor: pointer; }
      .warn { background: #422006; border: 1px solid #7c2d12; border-radius: 8px; padding: 9px; color: #fdba74; font-size: 11px; margin-bottom: 6px; }
      .hidden { display: none !important; }
    </style>

    <div class="panel" id="panel">
      <div class="header">
        <div class="logo">Z</div>
        <span class="title">ZirveAnaliz</span>
        <button class="close" id="close">×</button>
      </div>
      <div class="body">
        <div id="home">
          <button class="btn orange" id="btn-analyze">📊 Ürün Bilgileri</button>
          <button class="btn blue"   id="btn-seller">📋 Satıcı Bilgisi Al</button>
        </div>
        <div id="analyze" class="hidden">
          <div id="ana-loading" class="loading">⏳ Okunuyor...</div>
          <div id="ana-body" class="hidden">
            <div class="stats">
              <div class="stat"><div id="stars" class="yellow"></div><div id="rating" class="stat-big"></div><div class="sub">Puan</div></div>
              <div class="stat"><div id="price" class="stat-big" style="color:#34d399;font-size:13px"></div><div class="sub">Fiyat</div></div>
              <div class="stat"><div id="reviews" class="stat-big" style="color:#f97316"></div><div class="sub">Değerlendirme</div></div>
              <div class="stat"><div id="comments" class="stat-big" style="color:#60a5fa"></div><div class="sub">Yorum</div></div>
            </div>
            <div class="field"><div class="lbl">Satıcı</div><div id="seller" class="val" style="color:#f97316;font-weight:600"></div></div>
          </div>
          <button class="btn gray" data-back="analyze">← Geri</button>
        </div>
        <div id="seller-screen" class="hidden">
          <div id="sel-loading" class="loading">⏳ Bilgi alınıyor...</div>
          <div id="sel-body" class="hidden">
            <div id="f-phone" class="field hidden">
              <div class="lbl">📞 Telefon</div>
              <div class="phone-row">
                <span id="v-phone" class="phone-num"></span>
                <button class="copy-btn" id="cp-phone">Kopyala</button>
              </div>
            </div>
            <div id="f-title"   class="field hidden"><div class="lbl">Ünvan</div>  <div id="v-title"   class="val"></div></div>
            <div id="f-tax"     class="field hidden"><div class="lbl">Vergi No</div><div id="v-tax"     class="val mono"></div></div>
            <div id="f-mersis"  class="field hidden"><div class="lbl">MERSIS</div> <div id="v-mersis"  class="val mono"></div></div>
            <div id="f-address" class="field hidden"><div class="lbl">Adres</div>  <div id="v-address" class="val" style="font-size:11px"></div></div>
            <div id="f-warn"    class="warn hidden">Bilgi bulunamadı.</div>
          </div>
          <button class="btn gray" data-back="seller-screen">← Geri</button>
        </div>
      </div>
    </div>

    <button class="fab" id="fab" title="ZirveAnaliz">⚡</button>
  `;

  const $ = (id) => shadow.getElementById(id);
  const show = (id) => $(id).classList.remove("hidden");
  const hide = (id) => $(id).classList.add("hidden");

  $("fab").addEventListener("click", () => $("panel").classList.toggle("open"));
  $("close").addEventListener("click", () => $("panel").classList.remove("open"));

  shadow.querySelectorAll("[data-back]").forEach((btn) => {
    btn.addEventListener("click", () => {
      hide(btn.dataset.back);
      show("home");
    });
  });

  $("btn-analyze").addEventListener("click", async () => {
    hide("home"); show("analyze");
    hide("ana-body"); show("ana-loading");

    const originalScroll = window.scrollY;

    // 1. Yorumlar bölümüne otomatik scroll et (lazy-load tetikle)
    const reviewsSection = Array.from(document.querySelectorAll("h2, h3, div"))
      .find((el) => /Ürün Değerlendirmeleri/i.test(el.textContent || ""));
    if (reviewsSection) {
      reviewsSection.scrollIntoView({ behavior: "instant", block: "center" });
    } else {
      window.scrollTo({ top: document.body.scrollHeight * 0.6, behavior: "instant" });
    }

    // 2. Hem değerlendirme hem puan görünene kadar polling (max 8sn)
    const waitForData = () => new Promise((resolve) => {
      let tries = 0;
      const id = setInterval(() => {
        const txt = document.body.innerText;
        const hasReview = /(\d+)\s*(Yorum|Değerlendirme)/i.test(txt);
        const revIdx = txt.indexOf("Ürün Değerlendirmeleri");
        const hasRating = revIdx >= 0 && /([0-5][\.,]\d)/.test(txt.slice(revIdx, revIdx + 500));
        if ((hasReview && hasRating) || tries > 40) {
          clearInterval(id);
          resolve();
        }
        tries++;
      }, 200);
    });
    await waitForData();

    // 3. Scrape et
    const d = scrapeQuickStats();

    // 4. Yukarı dön
    window.scrollTo({ top: originalScroll, behavior: "instant" });

    hide("ana-loading"); show("ana-body");
    const fmt = (n) => n >= 1000 ? (n/1000).toFixed(1)+"K" : (n || "—");
    const r = d.rating || 0;
    $("stars").textContent = "★★★★★".slice(0, Math.floor(r)) + "☆☆☆☆☆".slice(0, 5-Math.floor(r));
    $("rating").textContent = r ? r.toFixed(1) : "—";
    $("reviews").textContent = fmt(d.reviewCount);
    $("comments").textContent = fmt(d.commentCount);
    $("price").textContent = d.price ? "₺"+d.price.toLocaleString("tr-TR") : "—";
    $("seller").textContent = d.seller || "Bilinmiyor";
  });

  $("btn-seller").addEventListener("click", () => {
    hide("home"); show("seller-screen");
    hide("sel-body"); show("sel-loading");
    ["f-phone","f-title","f-tax","f-mersis","f-address","f-warn"].forEach(hide);

    chrome.runtime.sendMessage({ type: "FETCH_SELLER_AUTO", productUrl: window.location.href }, (res) => {
      hide("sel-loading"); show("sel-body");
      const d = (res && res.data) || {};
      if (d.phone) {
        $("v-phone").textContent = d.phone; show("f-phone");
        $("cp-phone").onclick = () => {
          navigator.clipboard.writeText(d.phone);
          $("cp-phone").textContent = "✓";
          setTimeout(() => { $("cp-phone").textContent = "Kopyala"; }, 1400);
        };
      }
      if (d.sellerTitle) { $("v-title").textContent = d.sellerTitle;     show("f-title"); }
      if (d.taxNo)       { $("v-tax").textContent = d.taxNo;             show("f-tax"); }
      if (d.mersisNo)    { $("v-mersis").textContent = d.mersisNo;       show("f-mersis"); }
      if (d.address)     { $("v-address").textContent = d.address;       show("f-address"); }
      if (!d.phone && !d.sellerTitle) show("f-warn");
    });
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", injectPanel);
} else {
  injectPanel();
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === "SCRAPE_PRODUCT") {
    try { sendResponse({ success: true, data: scrapeProductPage() }); }
    catch (err) { sendResponse({ success: false, error: err.message }); }
  }
  if (message.type === "SCRAPE_SELLER") {
    try { sendResponse({ success: true, data: scrapeSellerInfo() }); }
    catch (err) { sendResponse({ success: false, error: err.message }); }
  }
  return true;
});

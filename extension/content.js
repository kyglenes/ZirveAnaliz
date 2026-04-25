const TAX_NO_REGEX = /satıcının\s*vergi\s*kimlik\s*numarası\s*[:\s]*(\d{10,11})/gi;
const MERSIS_REGEX = /satıcının\s*mersis\s*numarası\s*[:\s]*(\d+)/gi;

// Sadece "Satıcının Telefonu" etiketinin karşısındaki değeri çek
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

// Trendyol ürün sayfasındaki JS state'inden veri oku
function readTrendyolState() {
  try {
    // Trendyol'un React state'ini window üzerinden bul
    const stateKeys = Object.keys(window).filter(k =>
      k.includes("INITIAL_STATE") || k.includes("__STATE") || k.includes("APP_STATE")
    );

    for (const key of stateKeys) {
      const state = window[key];
      const json = JSON.stringify(state);
      if (json.includes("merchantId") || json.includes("sellerId")) {
        return state;
      }
    }

    // Script taglarından JSON çek
    const scripts = document.querySelectorAll("script[type='application/json'], script:not([src])");
    for (const script of scripts) {
      try {
        const txt = script.textContent || "";
        if (txt.includes("merchantId") || txt.includes("sellerId") || txt.includes("merchant")) {
          const data = JSON.parse(txt);
          return data;
        }
      } catch {}
    }
  } catch {}
  return null;
}

function scrapeProductPage() {
  // 1. Ürün adı
  const nameEl =
    document.querySelector("h1.pr-new-br span") ||
    document.querySelector(".prdct-desc-cntnr-ttl h1") ||
    document.querySelector("h1[class*='product-name']");

  // 2. Fiyat
  const priceEl =
    document.querySelector(".prc-box-dscntd") ||
    document.querySelector(".prc-box-sllng");

  // 3. Puan
  const ratingEl =
    document.querySelector(".pr-in-w .rnr-sm-cntr span") ||
    document.querySelector("[class*='star-w'] span");

  // 4. Yorum sayısı
  const reviewCountEl =
    document.querySelector(".pr-in-w .rv-count") ||
    document.querySelector("[class*='review-count']");

  // 5. Satıcı adı - birden fazla yerde olabilir
  const sellerEl =
    document.querySelector(".seller-name-text") ||
    document.querySelector("a[class*='merchant-text']") ||
    document.querySelector(".merchant-name") ||
    document.querySelector("[class*='seller'] a") ||
    document.querySelector(".shopist-badge + span");

  // 6. Satıcı sayfası URL'si
  const sellerLinkEl =
    document.querySelector("a.seller-name-text") ||
    document.querySelector("a[class*='merchant']") ||
    document.querySelector(".magaza-git a") ||
    document.querySelector("a[href*='/magaza/']");

  // 7. Yorumlar
  const reviewContainers = document.querySelectorAll(".comment-container, .pr-rnr-com, [class*='comment-item']");
  const reviews = Array.from(reviewContainers).map((container) => {
    const textEl = container.querySelector(".comment-text p") || container.querySelector("p");
    const fullStars = container.querySelectorAll("span.full, [class*='full']").length;
    const dateEl = container.querySelector(".comment-date, [class*='date']");
    return {
      text: textEl?.textContent?.trim() || "",
      rating: fullStars || 3,
      date: dateEl?.textContent?.trim() || undefined,
    };
  }).filter((r) => r.text.length > 5);

  const parsePrice = (txt) => {
    if (!txt) return 0;
    return parseFloat(txt.replace(/[^\d,]/g, "").replace(",", ".")) || 0;
  };

  return {
    name: nameEl?.textContent?.trim() || document.title,
    url: window.location.href,
    price: parsePrice(priceEl?.textContent),
    rating: parseFloat((ratingEl?.textContent || "0").replace(",", ".")) || 0,
    reviewCount: parseInt((reviewCountEl?.textContent || "0").replace(/\D/g, "")) || 0,
    seller: sellerEl?.textContent?.trim() || "Bilinmiyor",
    sellerUrl: sellerLinkEl?.href || null,
    reviews,
  };
}

// Sayfanın tamamından satıcı iletişim bilgisini çek
function scrapeSellerInfo() {
  const fullText = document.body.innerText || "";

  // Sözleşme / satıcı bilgisi bölümlerini bul
  const contractSections = [
    ...document.querySelectorAll([
      ".contract-content",
      ".agreement-content",
      "[class*='contract']",
      "[class*='agreement']",
      "[class*='sozlesme']",
      "[class*='seller-info']",
      ".preliminary-form",
    ].join(","))
  ];

  let contractText = contractSections.map((el) => el.innerText || "").join("\n");

  // Fallback: sayfada "telefon", "satıcı", "sözleşme" geçen tüm paragrafları topla
  if (!contractText.trim()) {
    document.querySelectorAll("p, li, span, div").forEach((el) => {
      const txt = el.innerText || "";
      if (
        /telefon|satıcı ünvan|vergi no|mersis|ön bilgi|sözleşme/i.test(txt) &&
        txt.length > 20 && txt.length < 2000 &&
        !contractText.includes(txt)
      ) {
        contractText += "\n" + txt;
      }
    });
  }

  // Son çare: tüm sayfa metni
  if (!contractText.trim()) contractText = fullText;

  const phone = extractSellerPhone(contractText);

  const taxMatch = [...contractText.matchAll(TAX_NO_REGEX)];
  const taxNo = taxMatch.length > 0 ? taxMatch[0][1] : null;

  const mersisMatch = [...contractText.matchAll(MERSIS_REGEX)];
  const mersisNo = mersisMatch.length > 0 ? mersisMatch[0][1] : null;

  const titleMatch = contractText.match(/satıcının\s*ticaret\s*ünvan[ıi]\s*\/\s*ad[ıi]\s*ve\s*[:\s]+([^\n]{3,80})/i)
    || contractText.match(/satıcı\s*ünvan[ıi]\s*[:\s]+([^\n]{5,80})/i);

  const addressMatch = contractText.match(/satıcının\s*adresi?\s*[:\s]+([\s\S]{10,300}?)(?=satıcının\s*mersis|satıcının\s*vergi|\n\n)/i)
    || contractText.match(/satıcının\s*adresi?\s*[:\s]+([^\n]{10,300})/i);

  return {
    phone,
    taxNo,
    mersisNo,
    sellerTitle: titleMatch ? titleMatch[1].trim() : null,
    address: addressMatch ? addressMatch[1].trim() : null,
  };
}

function getBuyUrl() {
  // 1. "Şimdi Al" anchor tag
  const allLinks = Array.from(document.querySelectorAll("a"));
  const buyLink = allLinks.find((a) =>
    /şimdi\s*al/i.test(a.textContent) && a.href
  );
  if (buyLink?.href) return buyLink.href;

  // 2. Buton'un yanındaki gizli link
  const allButtons = Array.from(document.querySelectorAll("button"));
  const buyBtn = allButtons.find((b) => /şimdi\s*al/i.test(b.textContent));
  if (buyBtn) {
    const parent = buyBtn.closest("a");
    if (parent?.href) return parent.href;
  }

  // 3. Trendyol window state'inden ürün ve merchant ID çek
  try {
    const scripts = Array.from(document.querySelectorAll("script:not([src])"));
    for (const script of scripts) {
      const txt = script.textContent || "";
      const merchantMatch = txt.match(/"merchantId"\s*:\s*(\d+)/);
      const productMatch  = txt.match(/"productId"\s*:\s*(\d+)/);
      const boutiqueMatch = txt.match(/"boutiqueId"\s*:\s*(\d+)/);
      if (merchantMatch && productMatch) {
        const merchantId = merchantMatch[1];
        const productId  = productMatch[1];
        const boutiqueId = boutiqueMatch ? boutiqueMatch[1] : "";
        return `https://www.trendyol.com/sepet/aracli-satin-al?contentId=${productId}&merchantId=${merchantId}&boutiqueId=${boutiqueId}`;
      }
    }
  } catch {}

  // 4. URL'den product ID çek, genel checkout URL oluştur
  const urlMatch = window.location.href.match(/-p-(\d+)/);
  if (urlMatch) {
    return `https://www.trendyol.com/sepet/aracli-satin-al?contentId=${urlMatch[1]}`;
  }

  return null;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === "SCRAPE_PRODUCT") {
    try {
      sendResponse({ success: true, data: scrapeProductPage() });
    } catch (err) {
      sendResponse({ success: false, error: err.message });
    }
  }

  if (message.type === "SCRAPE_SELLER") {
    try {
      const data = scrapeSellerInfo();
      sendResponse({ success: true, data });
    } catch (err) {
      sendResponse({ success: false, error: err.message });
    }
  }

  if (message.type === "GET_BUY_URL") {
    try {
      const url = getBuyUrl();
      sendResponse({ success: true, url });
    } catch (err) {
      sendResponse({ success: false, error: err.message });
    }
  }

  return true;
});

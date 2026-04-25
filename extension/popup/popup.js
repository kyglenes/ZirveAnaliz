const $ = (id) => document.getElementById(id);
function show(id) { $(id)?.classList.remove("hidden"); }
function hide(id) { $(id)?.classList.add("hidden"); }

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab?.url?.includes("trendyol.com")) {
    show("not-trendyol");
    hide("trendyol-ready");
    return;
  }

  hide("not-trendyol");
  show("trendyol-ready");

  chrome.tabs.sendMessage(tab.id, { type: "SCRAPE_PRODUCT" }, (response) => {
    if (!response?.success || !response.data) return;
    const d = response.data;
    $("product-name").textContent = d.name;
    $("product-price").textContent = d.price ? `₺${d.price.toLocaleString("tr-TR")}` : "";
    $("product-rating").textContent = d.rating ? `★ ${d.rating}` : "";
    $("product-reviews").textContent = d.reviewCount ? `${d.reviewCount} yorum` : "";
    $("product-seller").textContent = d.seller || "Bilinmiyor";

    if (!d.reviews || d.reviews.length === 0) {
      $("btn-analyze").disabled = true;
      $("btn-analyze").style.opacity = "0.5";
    }
  });
}

// Satıcı bilgisi al — arka planda otomatik
$("btn-seller").addEventListener("click", async () => {
  hide("main-error");
  hide("trendyol-ready");
  $("loading-text").textContent = "Satıcı bilgisi alınıyor...";
  show("screen-loading");

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  chrome.runtime.sendMessage({ type: "FETCH_SELLER_AUTO", productUrl: tab.url }, (result) => {
    hide("screen-loading");
    show("screen-seller");
    showSellerData(result?.data || {});
  });
});

function showSellerData(data) {
  const phone = data.phone;
  const phonesEl = $("seller-phones");
  phonesEl.innerHTML = "";

  if (phone) {
    const div = document.createElement("div");
    div.className = "phone-item";
    div.innerHTML = `
      <span class="phone-number">${phone}</span>
      <button class="phone-copy" data-phone="${phone}">Kopyala</button>
    `;
    phonesEl.appendChild(div);
    show("seller-phones-box");
    hide("no-seller-data");
  } else {
    hide("seller-phones-box");
    show("no-seller-data");
  }

  if (data.sellerTitle) { $("seller-title").textContent = data.sellerTitle; show("seller-title-box"); }
  else hide("seller-title-box");

  if (data.taxNo) { $("seller-tax").textContent = data.taxNo; show("seller-tax-box"); }
  else hide("seller-tax-box");

  if (data.mersisNo) { $("seller-mersis").textContent = data.mersisNo; show("seller-mersis-box"); }
  else hide("seller-mersis-box");

  if (data.address) { $("seller-address").textContent = data.address; show("seller-address-box"); }
  else hide("seller-address-box");

  document.querySelectorAll(".phone-copy").forEach((btn) => {
    btn.addEventListener("click", () => {
      navigator.clipboard.writeText(btn.dataset.phone);
      btn.textContent = "✓ Kopyalandı";
      setTimeout(() => { btn.textContent = "Kopyala"; }, 1500);
    });
  });
}

$("btn-copy-all").addEventListener("click", () => {
  const lines = [];
  const phoneEl = document.querySelector(".phone-number");
  if (phoneEl) lines.push("Telefon: " + phoneEl.textContent);
  const title   = $("seller-title")?.textContent;
  const tax     = $("seller-tax")?.textContent;
  const mersis  = $("seller-mersis")?.textContent;
  const address = $("seller-address")?.textContent;
  if (title)   lines.push("Ünvan: " + title);
  if (tax)     lines.push("Vergi No: " + tax);
  if (mersis)  lines.push("MERSIS: " + mersis);
  if (address) lines.push("Adres: " + address);
  navigator.clipboard.writeText(lines.join("\n"));
  $("btn-copy-all").textContent = "✓ Kopyalandı!";
  setTimeout(() => { $("btn-copy-all").textContent = "Tümünü Kopyala"; }, 1500);
});

$("btn-seller-back").addEventListener("click", () => {
  hide("screen-seller");
  ["seller-phones-box","seller-title-box","seller-tax-box","seller-mersis-box","seller-address-box","no-seller-data"].forEach(hide);
  show("trendyol-ready");
});

$("btn-analyze").addEventListener("click", () => {
  const err = $("main-error");
  err.textContent = "Analiz için API key gerekli.";
  err.classList.remove("hidden");
});

$("btn-new").addEventListener("click", () => {
  hide("screen-result");
  show("trendyol-ready");
});

init();

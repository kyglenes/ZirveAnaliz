const API_URL = "http://localhost:3001/api";

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === "ANALYZE_PRODUCT") {
    handleAnalyze(message.payload, message.token)
      .then((r) => sendResponse({ success: true, data: r }))
      .catch((e) => sendResponse({ success: false, error: e.message }));
    return true;
  }

  if (message.type === "FETCH_SELLER_AUTO") {
    fetchSellerAuto(message.productUrl)
      .then((data) => sendResponse({ success: true, data }))
      .catch((e) => sendResponse({ success: false, error: e.message }));
    return true;
  }
});

async function handleAnalyze(payload, token) {
  const res = await fetch(`${API_URL}/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.error || `HTTP ${res.status}`); }
  return res.json();
}

async function fetchSellerAuto(productUrl) {
  // 1. Ürün sayfasını arka planda aç
  const tab = await chrome.tabs.create({ url: productUrl, active: false });

  try {
    // 2. Ürün sayfası yüklenene kadar bekle
    await waitForTabLoad(tab.id);
    await sleep(800);

    // 3. "Şimdi Al" butonuna tıkla — bulunamazsa 3 kez dene
    let clicked = false;
    for (let i = 0; i < 3; i++) {
      const res = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: clickBuyNow,
      });
      if (res?.[0]?.result) { clicked = true; break; }
      await sleep(600);
    }
    if (!clicked) throw new Error("'Şimdi Al' butonu tıklanamadı");

    // 4. Checkout sayfasına yönlenmesini bekle
    await waitForUrlChange(tab.id, "sepetim/odeme");
    await waitForContractText(tab.id);

    // 5. Sözleşmeden satıcı bilgisini çek
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: scrapeContracts,
    });

    const data = results?.[0]?.result;
    if (!data) throw new Error("Sözleşme içeriği okunamadı");
    return data;
  } finally {
    chrome.tabs.remove(tab.id).catch(() => {});
  }
}

// Ürün sayfasında "Şimdi Al" butonuna tıkla
function clickBuyNow() {
  const allEls = Array.from(document.querySelectorAll("a, button"));
  for (const el of allEls) {
    if (/şimdi\s*al/i.test(el.textContent?.trim())) {
      el.click();
      return true;
    }
  }
  return false;
}

// Checkout sayfasında sözleşmeleri çek
function scrapeContracts() {
  const text = document.body.innerText || "";

  function match(regex) {
    return text.match(regex)?.[1]?.trim() || null;
  }

  const rawPhone = match(/satıcının\s*telefonu\s*[:\s]*([\d\s\-\+]{7,15})/i);
  const phone = rawPhone ? rawPhone.replace(/[\s\-]/g, "").replace(/^\+90/, "0") : null;

  const taxNo    = match(/satıcının\s*vergi\s*kimlik\s*numarası\s*[:\s]*(\d{10,11})/i);
  const mersisNo = match(/satıcının\s*mersis\s*numarası\s*[:\s]*(\d+)/i);

  const sellerTitle =
    match(/satıcının\s*ticaret\s*ünvan[ıi]\s*[\/\s]*ad[ıi]\s*ve\s*[:\s]+([^\n]{3,80})/i) ||
    match(/satıcı\s*ünvan[ıi]\s*[:\s]+([^\n]{5,80})/i);

  const address =
    match(/satıcının\s*adresi?\s*[:\s]+([\s\S]{10,300}?)(?=satıcının\s*mersis|satıcının\s*vergi|\n\n)/i) ||
    match(/satıcının\s*adresi?\s*[:\s]+([^\n]{10,300})/i);

  return { phone, taxNo, mersisNo, sellerTitle, address };
}

function waitForTabLoad(tabId) {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, 15000);
    function listener(id, info) {
      if (id === tabId && info.status === "complete") {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(listener);
        resolve();
      }
    }
    chrome.tabs.onUpdated.addListener(listener);
  });
}

function waitForUrlChange(tabId, urlPart) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      reject(new Error("Checkout sayfası zaman aşımına uğradı"));
    }, 15000);

    function listener(id, info, tab) {
      if (id === tabId && info.status === "complete" && tab.url?.includes(urlPart)) {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(listener);
        resolve();
      }
    }
    chrome.tabs.onUpdated.addListener(listener);
  });
}

// Sayfada "Satıcının Telefonu" metni görünene kadar bekle (max 8sn)
async function waitForContractText(tabId) {
  for (let i = 0; i < 16; i++) {
    await sleep(500);
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => document.body.innerText.includes("Satıcının Telefonu"),
    });
    if (results?.[0]?.result === true) return;
  }
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

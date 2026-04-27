var S = function(id){ return document.getElementById(id); };
var show = function(id){ S(id).classList.remove("hidden"); };
var hide = function(id){ S(id).classList.add("hidden"); };

S("btn-seller").addEventListener("click", function() {
  hide("s-home"); show("s-seller"); hide("sel-body"); show("sel-loading");
  ["f-phone","f-title","f-tax","f-mersis","f-address","f-warn"].forEach(hide);

  chrome.tabs.query({active:true,currentWindow:true}, function(tabs) {
    chrome.runtime.sendMessage({type:"FETCH_SELLER_AUTO", productUrl: tabs[0].url}, function(res) {
      hide("sel-loading"); show("sel-body");
      var d = (res && res.data) ? res.data : {};

      if (d.phone) {
        S("v-phone").textContent = d.phone; show("f-phone");
        S("cp-phone").onclick = function() {
          navigator.clipboard.writeText(d.phone);
          S("cp-phone").textContent = "✓";
          setTimeout(function(){ S("cp-phone").textContent = "Kopyala"; }, 1400);
        };
      }
      if (d.sellerTitle) { S("v-title").textContent = d.sellerTitle; show("f-title"); }
      if (d.taxNo)       { S("v-tax").textContent = d.taxNo;         show("f-tax"); }
      if (d.mersisNo)    { S("v-mersis").textContent = d.mersisNo;   show("f-mersis"); }
      if (d.address)     { S("v-address").textContent = d.address;   show("f-address"); }
      if (!d.phone && !d.sellerTitle) show("f-warn");
    });
  });
});

S("btn-analyze").addEventListener("click", function() {
  hide("s-home"); show("s-analyze"); hide("ana-body"); show("ana-loading");

  chrome.tabs.query({active:true,currentWindow:true}, function(tabs) {
    chrome.scripting.executeScript({
      target: {tabId: tabs[0].id},
      func: async function() {
        // 1. Yorumlar bölümüne scroll (lazy-load tetikle)
        var origY = window.scrollY;
        var revHeader = Array.from(document.querySelectorAll("h2, h3, div"))
          .find(function(el) { return /Ürün Değerlendirmeleri/i.test(el.textContent || ""); });
        if (revHeader) revHeader.scrollIntoView({ behavior: "instant", block: "center" });
        else window.scrollTo({ top: document.body.scrollHeight * 0.6, behavior: "instant" });

        // 2. Veri görünene kadar bekle
        await new Promise(function(resolve) {
          var t = 0;
          var id = setInterval(function() {
            if (/(\d+)\s*(Yorum|Değerlendirme)/i.test(document.body.innerText) || t > 20) {
              clearInterval(id); resolve();
            }
            t++;
          }, 200);
        });

        var fullText = document.body.innerText;

        // Değerlendirme sayısı: "X Değerlendirme" — Değerlendirme'yi önceliklendir
        var reviewCount = 0;
        var dm = fullText.match(/([\d\.]+)\s*Değerlendirme/i);
        if (dm) reviewCount = parseInt(dm[1].replace(/\./g,""));
        if (!reviewCount) {
          var ym = fullText.match(/([\d\.]+)\s*Yorum/i);
          if (ym) reviewCount = parseInt(ym[1].replace(/\./g,""));
        }

        // Rating: "Ürün Değerlendirmeleri" başlığının altındaki büyük puan (örn 4.1)
        var rating = 0;
        var revIdx = fullText.indexOf("Ürün Değerlendirmeleri");
        if (revIdx >= 0) {
          var afterRev = fullText.slice(revIdx, revIdx + 500);
          var rm = afterRev.match(/([0-5][\.,]\d)\s/);
          if (rm) rating = parseFloat(rm[1].replace(",","."));
        }
        // Fallback: en üstteki "4.7 ★" formatı
        if (!rating) {
          var rm2 = fullText.match(/^([0-5][\.,]\d)\s/m);
          if (rm2) rating = parseFloat(rm2[1].replace(",","."));
        }

        // Fiyat: "Şimdi Al" butonunun yakınındaki büyük fiyat
        var price = 0;
        // "Şimdi Al" butonunun parent'ından geriye doğru fiyat ara
        var allEls = document.querySelectorAll("a, button, span, div");
        for (var i = 0; i < allEls.length; i++) {
          if (/Şimdi Al/i.test(allEls[i].textContent || "") && allEls[i].textContent.trim().length < 12) {
            // Üst container'da fiyat ara
            var container = allEls[i].closest("div, section");
            for (var j = 0; j < 5 && container; j++) {
              var pm = (container.innerText || "").match(/([\d\.]+,\d{2})\s*TL/);
              if (pm) { price = parseFloat(pm[1].replace(/\./g,"").replace(",",".")); break; }
              container = container.parentElement;
            }
            break;
          }
        }
        // Fallback: ilk büyük fiyat
        if (!price) {
          var els = document.querySelectorAll("[class*='price'], [class*='Price']");
          for (var k = 0; k < els.length; k++) {
            var t = els[k].textContent || "";
            var pm = t.match(/([\d\.]+,\d{2})\s*TL/);
            if (pm) {
              var p = parseFloat(pm[1].replace(/\./g,"").replace(",","."));
              if (p > price) price = p;
            }
          }
        }

        // Satıcı: "Bu ürün X tarafından" pattern'i
        var seller = "";
        var sm = fullText.match(/Bu ürün\s+([^\n]{2,40}?)\s+tarafından/i);
        if (sm) seller = sm[1].trim();
        if (!seller) {
          var sels = [".seller-name-text", "a[class*='merchant']", ".merchant-name"];
          for (var s = 0; s < sels.length; s++) {
            var el = document.querySelector(sels[s]);
            if (el && el.textContent.trim()) { seller = el.textContent.trim(); break; }
          }
        }

        // 3. Yukarı dön
        window.scrollTo({ top: origY, behavior: "instant" });

        return { rating: rating, reviewCount: reviewCount, price: price, seller: seller || "Bilinmiyor" };
      }
    }, function(results) {
      hide("ana-loading"); show("ana-body");
      var d = (results && results[0] && results[0].result) ? results[0].result : {};
      var r = d.rating || 0;
      S("v-stars").textContent = "★★★★★".slice(0, Math.floor(r)) + "☆☆☆☆☆".slice(0, 5-Math.floor(r));
      S("v-rating").textContent = r ? r.toFixed(1) : "—";
      var rc = d.reviewCount || 0;
      S("v-reviews").textContent = rc >= 1000 ? (rc/1000).toFixed(1)+"K" : (rc || "—");
      S("v-price").textContent = d.price ? "₺"+d.price.toLocaleString("tr-TR") : "—";
      S("v-seller").textContent = d.seller || "—";
    });
  });
});

S("back-seller").addEventListener("click", function(){ hide("s-seller"); show("s-home"); });
S("back-analyze").addEventListener("click", function(){ hide("s-analyze"); show("s-home"); });

/* Clean flag & ISO sync enhancer (no SyntaxError, no duplicate WhatsApp tier panel) */
(function () {
  var NAME_ISO = {
    indonesia: "id", malaysia: "my", singapore: "sg", thailand: "th", vietnam: "vn",
    philippines: "ph", india: "in", china: "cn", japan: "jp", "south korea": "kr",
    usa: "us", "united states": "us", canada: "ca", brazil: "br", mexico: "mx",
    "united kingdom": "gb", england: "gb", germany: "de", france: "fr", netherlands: "nl",
    russia: "ru", turkey: "tr", ethiopia: "et", kenya: "ke", nigeria: "ng",
    "south africa": "za", egypt: "eg", australia: "au", bangladesh: "bd", pakistan: "pk",
    myanmar: "mm", cambodia: "kh", laos: "la", "hong kong": "hk", taiwan: "tw",
    benin: "bj", mongolia: "mn", israel: "il", kazakhstan: "kz", uzbekistan: "uz",
    kyrgyzstan: "kg"
  };

  function isoFromName(name) {
    var n = String(name || "")
      .toLowerCase()
      .replace(/\(virtual\)/g, "")
      .replace(/[^a-z\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (NAME_ISO[n]) return NAME_ISO[n];
    for (var k in NAME_ISO) {
      if (n.indexOf(k) >= 0) return NAME_ISO[k];
    }
    return "";
  }

  function enhanceFlags() {
    try {
      var out = document.getElementById("oList");
      var S = window.state;
      if (!out || !S || !Array.isArray(S.rows)) return;
      var cards = out.querySelectorAll(".off[data-cid]");
      cards.forEach(function (card) {
        var cid = card.getAttribute("data-cid");
        var row = S.rows.find(function (r) {
          return String(r.countryId) === String(cid);
        });
        if (!row) return;
        var iso = (row.iso || isoFromName(row.countryName || "")).toLowerCase();
        if (!iso) return;
        var fl = card.querySelector("img.fl");
        if (fl) {
          var want = "https://flagcdn.com/w80/" + iso + ".png";
          if (fl.getAttribute("src") !== want) fl.setAttribute("src", want);
        }
      });
    } catch (e) {}
  }

  function boot() {
    var out = document.getElementById("oList");
    if (out) {
      var busy = false;
      new MutationObserver(function () {
        if (busy) return;
        busy = true;
        try {
          enhanceFlags();
        } finally {
          busy = false;
        }
      }).observe(out, { childList: true });
    }
    enhanceFlags();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();

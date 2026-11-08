/* restore loader */
(function () {
  var parts = [];
  function go(i) {
    if (i >= 2) {
      var code = atob(parts.join(""));
      var s = document.createElement("script");
      s.text = code;
      document.head.appendChild(s);
      return;
    }
    fetch("/o" + i + ".b64?v=1")
      .then(function (r) { return r.text(); })
      .then(function (t) { parts.push(t.trim()); go(i + 1); })
      .catch(function (e) { console.error(e); });
  }
  go(0);
})();

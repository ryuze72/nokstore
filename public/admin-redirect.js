/* Redirect ke /admin jika login sebagai admin dari halaman utama */
(function () {
  var origFetch = window.fetch;
  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && input.url) || "";
    var p = origFetch.apply(this, arguments);
    if (url.indexOf("/api/auth") === -1) return p;
    return p.then(function (res) {
      return res.clone().json().then(function (j) {
        if (j && j.success && j.isAdmin && j.redirect) {
          setTimeout(function () { location.href = j.redirect; }, 300);
        }
        return res;
      }).catch(function () { return res; });
    });
  };
})();

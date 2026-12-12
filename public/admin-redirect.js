/* Redirect ke path admin tersembunyi */
(function () {
  var SECRET = "/nkr-x7f3k9m2";
  var origFetch = window.fetch;
  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && input.url) || "";
    var p = origFetch.apply(this, arguments);
    if (url.indexOf("/api/auth") === -1) return p;
    return p.then(function (res) {
      return res.clone().json().then(function (j) {
        if (j && j.success && (j.isAdmin || (j.user && j.user.role === "admin"))) {
          setTimeout(function () { location.href = SECRET; }, 200);
        }
        return res;
      }).catch(function () { return res; });
    });
  };
})();

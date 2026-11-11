/* Optional bootstrap — loads admin broadcast poller */
(function () {
  if (document.querySelector('script[src="/admin-notify.js"]')) return;
  var s = document.createElement("script");
  s.src = "/admin-notify.js";
  s.defer = true;
  document.head.appendChild(s);
})();

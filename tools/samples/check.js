/* Each .page is exactly one A4 sheet with overflow hidden, so content that
   does not fit is clipped silently instead of flowing to a third page. This
   stamps a red "LAYOUT OVERFLOW" bar on any page whose content is taller
   than the sheet; tools/build-pdfs.py looks for that text in the printed
   PDF and fails the build. */
(function () {
  function check() {
    document.querySelectorAll(".page").forEach(function (p, i) {
      if (p.querySelector(".overflow-flag")) return;
      if (p.scrollHeight > p.clientHeight + 1) {
        var b = document.createElement("div");
        b.className = "overflow-flag";
        b.textContent = "LAYOUT OVERFLOW on page " + (i + 1) + " by " + (p.scrollHeight - p.clientHeight) + "px";
        b.style.cssText = "position:absolute;top:0;left:0;right:0;background:#c00;color:#fff;font:bold 14pt sans-serif;padding:4mm;z-index:9";
        p.appendChild(b);
      }
    });
  }
  window.addEventListener("load", check);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(check);
})();

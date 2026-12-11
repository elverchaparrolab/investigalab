/* Botón para copiar la declaración modelo */
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-copiar]"); if (!b) return;
  var t = document.getElementById(b.dataset.copiar); if (!t || !navigator.clipboard) return;
  var txt = b.textContent;
  navigator.clipboard.writeText(t.textContent.trim()).then(function () {
    b.textContent = "Copiada"; setTimeout(function () { b.textContent = txt; }, 1800);
  }, function () { b.textContent = "Selecciona el texto y cópialo"; });
});

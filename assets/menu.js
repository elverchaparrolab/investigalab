/* Menú hamburguesa en pantallas angostas (celular y tableta en vertical).
   Sin JavaScript el menú sigue visible como lista. */
(function () {
  var bar = document.querySelector(".topbar");
  var inner = bar && bar.querySelector(".topbar-in");
  var nav = bar && bar.querySelector(".nav");
  if (!inner || !nav) return;
  if (!nav.id) nav.id = "menu-principal";

  var bt = document.createElement("button");
  bt.type = "button";
  bt.className = "nav-toggle";
  bt.setAttribute("aria-controls", nav.id);
  bt.setAttribute("aria-expanded", "false");
  bt.setAttribute("aria-label", "Abrir el menú");
  bt.innerHTML = '<span class="nav-toggle-ico" aria-hidden="true"></span><span class="nav-toggle-txt">Menú</span>';
  inner.insertBefore(bt, nav);
  bar.classList.add("con-menu");

  function abrir(si) {
    bar.classList.toggle("menu-abierto", si);
    bt.setAttribute("aria-expanded", si ? "true" : "false");
    bt.setAttribute("aria-label", si ? "Cerrar el menú" : "Abrir el menú");
  }
  bt.addEventListener("click", function () { abrir(!bar.classList.contains("menu-abierto")); });
  nav.addEventListener("click", function (e) { if (e.target.closest("a")) abrir(false); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && bar.classList.contains("menu-abierto")) { abrir(false); bt.focus(); }
  });
  document.addEventListener("click", function (e) {
    if (bar.classList.contains("menu-abierto") && !bar.contains(e.target)) abrir(false);
  });
  var mq = window.matchMedia("(min-width: 901px)");
  var alCambiar = function () { if (mq.matches) abrir(false); };
  if (mq.addEventListener) mq.addEventListener("change", alCambiar); else mq.addListener(alCambiar);
})();

/* La cabecera se esconde al bajar y reaparece al subir (solo en pantallas angostas). */
(function () {
  var bar = document.querySelector(".topbar");
  if (!bar) return;
  var mq = window.matchMedia("(max-width: 900px)");
  var ultimo = window.scrollY, pendiente = false;
  function revisar() {
    pendiente = false;
    var y = Math.max(0, window.scrollY), d = y - ultimo;
    if (!mq.matches || y < 80 || bar.classList.contains("menu-abierto") || bar.contains(document.activeElement)) {
      bar.classList.remove("oculta");
    } else if (d > 8) {
      bar.classList.add("oculta");
    } else if (d < -8) {
      bar.classList.remove("oculta");
    }
    if (Math.abs(d) > 8 || y < 80) ultimo = y;
  }
  window.addEventListener("scroll", function () {
    if (!pendiente) { pendiente = true; window.requestAnimationFrame(revisar); }
  }, { passive: true });
  bar.addEventListener("focusin", function () { bar.classList.remove("oculta"); });
})();

/* Carga la experiencia tipo app en celular (assets/app-movil.js). */
(function () {
  var yo = document.currentScript && document.currentScript.src;
  if (!yo) { var s = document.querySelector('script[src*="assets/menu.js"]'); yo = s && s.src; }
  if (!yo) return;
  var app = document.createElement("script");
  app.src = yo.replace(/menu\.js(\?.*)?$/, "app-movil.js?v=20261209d");
  document.body.appendChild(app);
})();

/* Contador discreto de visitas al final del footer */
(function () {
  var grid = document.querySelector(".footer .footer-grid");
  if (!grid || document.getElementById("footer-visits")) return;
  var p = document.createElement("p");
  p.id = "footer-visits";
  p.className = "footer-visits";
  p.textContent = "Visitas · …";
  grid.appendChild(p);

  var counted = sessionStorage.getItem("il_visit_counted");
  var endpoint = counted
    ? "https://api.counterapi.dev/v1/investigalab/visitas/"
    : "https://api.counterapi.dev/v1/investigalab/visitas/up";

  fetch(endpoint)
    .then(function (r) { return r.ok ? r.json() : Promise.reject(); })
    .then(function (d) {
      if (!counted) sessionStorage.setItem("il_visit_counted", "1");
      var n = Number(d && (d.count ?? d.value));
      if (n > 0) {
        localStorage.setItem("il_visits_cache", String(n));
        p.textContent = "Visitas · " + n.toLocaleString("es-CO");
      } else {
        return Promise.reject();
      }
    })
    .catch(function () {
      var local = Number(localStorage.getItem("il_visits_cache") || 0);
      if (!counted) { local += 1; localStorage.setItem("il_visits_cache", String(local)); sessionStorage.setItem("il_visit_counted", "1"); }
      p.textContent = "Visitas · " + Math.max(1, local).toLocaleString("es-CO");
    });
})();

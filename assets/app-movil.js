/* Experiencia tipo app en celular.
   1) Barra de navegación inferior con cinco destinos.
   2) Tarjetas en carrusel horizontal con indicador de posición.
   Solo actúa por debajo de 760 px; en computador no cambia nada. */
(function () {
  var yo = document.currentScript && document.currentScript.src;
  var raiz = yo ? yo.replace(/assets\/app-movil\.js.*$/, "") : "/";

  // Hoja de estilos del prototipo
  var css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = raiz + "assets/app-movil.css?v=" + (yo && /v=([^&]+)/.test(yo) ? RegExp.$1 : "1");
  document.head.appendChild(css);

  // 1) Barra inferior
  var ico = {
    inicio: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    cursos: '<path d="M2 8l10-5 10 5-10 5z"/><path d="M6 10v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5"/>',
    labs: '<path d="M9 3h6M10 3v6L4.5 19a1.5 1.5 0 0 0 1.3 2h12.4a1.5 1.5 0 0 0 1.3-2L14 9V3"/><path d="M7.5 14h9"/>',
    caja: '<rect x="3" y="7" width="18" height="13" rx="1.5"/><path d="M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7M3 12h18"/>',
    cotizar: '<path d="M4 4h16v12H8l-4 4z"/><path d="M8 9h8M8 12h5"/>'
  };
  var destinos = [
    ["", "Inicio", ico.inicio],
    ["cursos/", "Cursos", ico.cursos],
    ["laboratorios/", "Laboratorios", ico.labs],
    ["cajas-de-herramientas/", "Herramientas", ico.caja],
    ["cotizar/", "Cotizar", ico.cotizar]
  ];
  var ruta = location.pathname.replace(/index\.html$/, "");
  var base = new URL(raiz, location.href).pathname;
  var aqui = ruta.indexOf(base) === 0 ? ruta.slice(base.length) : ruta.replace(/^\//, "");
  var nav = document.createElement("nav");
  nav.className = "tabbar";
  nav.setAttribute("aria-label", "Accesos rápidos");
  nav.innerHTML = destinos.map(function (d) {
    var activo = d[0] === "" ? aqui === "" : aqui.indexOf(d[0]) === 0;
    return '<a href="' + raiz + d[0] + '"' + (activo ? ' aria-current="page"' : "") + '>' +
      '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + d[2] + "</svg>" +
      "<span>" + d[1] + "</span></a>";
  }).join("");
  document.body.appendChild(nav);
  document.documentElement.classList.add("con-tabbar");

  // 2) Carruseles
  var mq = window.matchMedia("(max-width: 760px)");
  [].forEach.call(document.querySelectorAll(".cards"), function (grupo) {
    var tarjetas = grupo.querySelectorAll(".card");
    if (tarjetas.length < 2) return;
    grupo.classList.add("carrusel");
    grupo.setAttribute("tabindex", "0");
    grupo.setAttribute("role", "region");
    grupo.setAttribute("aria-label", "Tarjetas, desliza para ver más (" + tarjetas.length + ")");
    var puntos = document.createElement("div");
    puntos.className = "carrusel-puntos";
    puntos.setAttribute("aria-hidden", "true");
    puntos.innerHTML = [].map.call(tarjetas, function (_, i) { return "<i" + (i === 0 ? ' class="on"' : "") + "></i>"; }).join("") +
      '<span class="carrusel-pista">Desliza</span>';
    grupo.parentNode.insertBefore(puntos, grupo.nextSibling);
    var pendiente = false;
    grupo.addEventListener("scroll", function () {
      if (pendiente) return; pendiente = true;
      requestAnimationFrame(function () {
        pendiente = false;
        if (!mq.matches) return;
        var ancho = tarjetas[0].getBoundingClientRect().width + 12;
        var i = Math.min(tarjetas.length - 1, Math.round(grupo.scrollLeft / ancho));
        [].forEach.call(puntos.querySelectorAll("i"), function (p, k) { p.classList.toggle("on", k === i); });
        if (grupo.scrollLeft > 10) puntos.classList.add("movido");
      });
    }, { passive: true });
  });
})();

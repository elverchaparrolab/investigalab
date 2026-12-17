// Mapa de referencias: red con física (se arrastra y se reacomoda) y vista por año y citas. Sin dependencias.
window.BuscadorMapa = (function () {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const apellido = w => { const a = w.authors[0] || "s. a."; return a.includes(",") ? a.split(",")[0] : a.split(" ").slice(-1)[0]; };
  const radio = w => 7 + Math.log10((w.citations || 0) + 1) * 4.2;
  const LETRA = "'Alegreya Sans', 'Segoe UI', Arial, sans-serif", HOY = new Date().getFullYear();
  const memoria = new Map(); // posición de cada texto: sobrevive al cambiar de pestaña
  let modo = "red", para = () => {};

  // Acoplamiento bibliográfico (referencias compartidas / raíz del producto) y citas directas entre los textos del mapa.
  function enlaces(ws) {
    const es = [], R = ws.map(w => new Set(w.refs.map(r => String(r).split("/").pop())));
    for (let i = 0; i < ws.length; i++) for (let j = i + 1; j < ws.length; j++) {
      let c = 0; R[i].forEach(r => { if (R[j].has(r)) c++; });
      const cita = R[i].has(ws[j].openalexId) || R[j].has(ws[i].openalexId);
      if (c || cita) es.push({ i, j, cita, s: c / Math.sqrt(R[i].size * R[j].size) });
    }
    return es;
  }

  function montar(caja, o) {
    para();
    const estrecho = matchMedia("(max-width: 860px)").matches, ws = o.textos.slice(0, estrecho ? 20 : 30), es = enlaces(ws);
    caja.innerHTML = `<div class="map-barra" role="toolbar" aria-label="Opciones del mapa">
      <span><button type="button" class="bus-b" data-m="red">Red</button><button type="button" class="bus-b" data-m="anio">Por año y citas</button></span>
      <span><button type="button" class="bus-b" data-a="mas" aria-label="Acercar">+</button><button type="button" class="bus-b" data-a="menos" aria-label="Alejar">−</button><button type="button" class="bus-b" data-a="todo">Ver todo</button><button type="button" class="bus-b" data-a="soltar">Reordenar</button></span>
      <span><button type="button" class="bus-b" data-a="imprimir">Imprimir</button><button type="button" class="bus-b" data-a="png">Descargar PNG</button><button type="button" class="bus-b" data-a="svg">Descargar SVG</button></span></div>
      <div class="bus-map"><svg role="group" aria-label="Mapa de referencias"></svg><div class="bus-ficha" aria-live="polite"></div></div>
      <p class="bus-nota map-ley"></p>`;
    const svg = caja.querySelector("svg"), ficha = caja.querySelector(".bus-ficha");
    let W = Math.max(300, svg.clientWidth), H = estrecho ? 480 : 620, cam = { x: 0, y: 0, k: 1 }, alfa = 1, meta = 0, cuadro = 0, sobre = -1, foco = Math.max(0, ws.findIndex(w => w.i === o.foco));
    const grado = ws.map(() => 0), vecino = ws.map(() => new Set()); es.forEach(e => { grado[e.i]++; grado[e.j]++; vecino[e.i].add(e.j); vecino[e.j].add(e.i); });
    let nuevos = 0;
    const N = ws.map((w, n) => {
      const m = memoria.get(w); if (m) { m.vx = m.vy = 0; return m; }
      nuevos++; const t = n * 2.4, r = 18 + 26 * Math.sqrt(n), p = { x: W / 2 + r * 1.5 * Math.cos(t), y: H / 2 + r * Math.sin(t), vx: 0, vy: 0, fijo: false }; memoria.set(w, p); return p;
    });
    if (!nuevos) alfa = .08;
    // Escalas de la vista por año y citas
    const anios = ws.map(w => w.year).filter(Boolean), a0 = Math.min(...anios, HOY), a1 = Math.max(...anios, a0 + 1), cm = Math.max(10, ...ws.map(w => w.citations || 0));
    const X = a => 64 + ((a || a0) - a0) / (a1 - a0) * (W - 124), Y = c => H - 78 - Math.log10((c || 0) + 1) / Math.log10(cm + 1) * (H - 124);
    const rotulo = (i, t) => `${apellido(ws[i])}, ${ws[i].year || "s. f."}`, ancho = ws.map((w, i) => estrecho ? 34 : Math.max(44, rotulo(i).length * 6.6 + 8));

    function paso() {
      alfa += (meta - alfa) * .025;
      for (let r = modo === "anio" ? 6 : 1; r--;) for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) {
        const a = N[i], b = N[j]; let dx = a.x - b.x || .5, dy = a.y - b.y || .5;
        if (modo === "red") { const f = W * H / 900 * alfa / Math.max(400, dx * dx + dy * dy); a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f; }
        // Los nombres no se montan: se separan por el lado en que menos se cruzan (en la vista por año, solo hacia arriba o abajo).
        const ox = (ancho[i] + ancho[j]) / 2 + 6 - Math.abs(dx), ra = radio(ws[i]), rb = radio(ws[j]);
        // Si solo se cruzan las puntas de los nombres, basta con separar esos renglones.
        const puntas = modo === "anio" && Math.abs(dx) > Math.max(ancho[i], ancho[j]) / 2 + Math.max(ra, rb), dt = dy + ra - rb || .5, sy = puntas ? dt : dy;
        const oy = puntas ? 17 - Math.abs(dt) : (modo === "anio" ? 20 : 26) + (ra + rb) * (estrecho ? .5 : 1) - Math.abs(dy);
        if (ox > 0 && oy > 0 && (modo === "red" || alfa < .4)) { // por año: primero llega a su altura, luego se separa
          const borde = a.y > H - 48 && b.y > H - 48 || a.y < 30 && b.y < 30, v = modo === "anio" || oy < ox && !borde, m = (v ? oy * Math.sign(sy) : ox * Math.sign(dx)) * .22, e = v ? "y" : "x";
          if (!a.fijo) a[e] += b.fijo ? 2 * m : m; if (!b.fijo) b[e] -= a.fijo ? 2 * m : m;
        }
      }
      if (modo === "red") es.forEach(e => {
        const a = N[e.i], b = N[e.j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, f = (d - Math.min(130, W / 4)) / d * alfa * (.25 + Math.min(.5, e.s * 2)) / Math.sqrt(Math.min(grado[e.i], grado[e.j]));
        a.vx += dx * f * .5; a.vy += dy * f * .5; b.vx -= dx * f * .5; b.vy -= dy * f * .5;
      });
      N.forEach((p, i) => {
        if (p.fijo) { p.vx = p.vy = 0; return; }
        if (modo === "red") { const g = grado[i] ? .05 : .07; p.vx += (W / 2 - p.x) * g * alfa; p.vy += (H / 2 - p.y) * g * (W / H) * alfa; }
        else { p.vx += (X(ws[i].year) - p.x) * .16; p.vy += (Y(ws[i].citations) - p.y) * .12 * alfa; }
        p.vx *= .6; p.vy *= .6; p.x += p.vx; p.y += p.vy;
        p.x = Math.min(W - ancho[i] / 2 - 4, Math.max(ancho[i] / 2 + 4, p.x)); p.y = Math.min(H - (modo === "anio" ? 70 : 44), Math.max(26, p.y));
      });
    }

    const trazo = e => { const a = N[e.i], b = N[e.j]; if (modo === "red") return `M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`; const dx = b.x - a.x, dy = b.y - a.y; return `M${a.x.toFixed(1)} ${a.y.toFixed(1)}Q${((a.x + b.x) / 2 + dy * .18).toFixed(1)} ${((a.y + b.y) / 2 - dx * .18).toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`; };
    function ejes() {
      if (modo !== "anio") return "";
      const salto = [1, 2, 5, 10, 20, 50].find(s => (a1 - a0) / s <= (W < 500 ? 4 : 9)) || 50, t = []; for (let a = Math.ceil(a0 / salto) * salto; a <= a1; a += salto) t.push(a);
      const f = `font-family="${LETRA}" font-size="13" fill="#55585F"`;
      return t.map(a => `<line x1="${X(a)}" x2="${X(a)}" y1="14" y2="${H - 34}" stroke="#E4E4E4"/><text x="${X(a)}" y="${H - 14}" text-anchor="middle" ${f}>${a}</text>`).join("")
        + [0, 1, 10, 100, 1000, 10000].filter(c => c <= cm && (c !== 1 || H > 500)).map(c => `<text x="4" y="${(Y(c) + 4).toFixed()}" ${f}>${c.toLocaleString("es-CO")}</text>`).join("") + `<text x="4" y="14" ${f}>Citas</text>`;
    }
    const lineas = () => es.map((e, n) => `<path data-e="${n}" d="${trazo(e)}" fill="none" stroke="${e.cita ? "#17181A" : "#8C9694"}" stroke-width="${e.cita ? 1.6 : (.8 + Math.min(1, e.s * 2) * 3.2).toFixed(1)}" stroke-opacity="${e.cita ? .75 : .5}"/>`).join("");
    const punto = (w, i, fuera) => `<circle r="${radio(w).toFixed(1)}" fill="${w.lat ? "#B0121B" : "#1F5FA8"}" stroke="${fuera && i === foco ? "#17181A" : "#FFF"}" stroke-width="2"/><text y="${(radio(w) + 16).toFixed(1)}" text-anchor="middle" font-family="${LETRA}" font-size="14" fill="#17181A" stroke="#FFF" stroke-width="3.5" stroke-linejoin="round" paint-order="stroke">${esc(rotulo(i))}</text>`;

    let gN = [], gE = [], camara;
    function dibujar() {
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.style.height = H + "px";
      svg.innerHTML = `<g class="cam"><g class="ejes">${ejes()}</g><g>${lineas()}</g>${ws.map((w, i) => `<g data-n="${i}" tabindex="0" role="button" aria-label="${esc(`${w.title}. ${rotulo(i)}`)}"><title>${esc(w.title)}</title><circle class="toque" r="22"/>${punto(w, i)}</g>`).join("")}</g>`;
      camara = svg.querySelector(".cam"); gN = [...svg.querySelectorAll("g[data-n]")]; gE = [...svg.querySelectorAll("path[data-e]")];
      caja.querySelectorAll("[data-m]").forEach(b => b.setAttribute("aria-pressed", b.dataset.m === modo));
      const nc = es.filter(e => e.cita).length;
      caja.querySelector(".map-ley").textContent = `${modo === "red" ? "Los textos que comparten más referencias quedan más cerca." : "De izquierda a derecha, del más antiguo al más reciente; arriba, los más citados. La altura es aproximada cuando varios coinciden."} Línea gris: comparten referencias; más gruesa, más comparten. ${nc ? "Línea negra: uno cita al otro. " : ""}Rojo: con al menos una institución o fuente latinoamericana; azul: las demás o sin dato. ${es.length ? "" : "Entre estos textos no hay referencias compartidas. "}Arrastra un círculo para moverlo y el fondo para desplazarte. También puedes elegir un círculo con Tab y moverlo con las flechas. Para acercar usa + y −, o Ctrl (⌘ en Mac) y la rueda. Se dibujan ${ws.length} de los ${o.textos.length} textos con referencias en OpenAlex.`;
      mover(); resaltar();
    }
    function mover() {
      N.forEach((p, i) => gN[i].setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`)); es.forEach((e, n) => gE[n].setAttribute("d", trazo(e)));
      camara.setAttribute("transform", `translate(${cam.x.toFixed(1)} ${cam.y.toFixed(1)}) scale(${cam.k.toFixed(3)})`);
      svg.classList.toggle("nombres", !estrecho || cam.k >= 1.5); svg.style.touchAction = cam.k > 1.01 ? "none" : "pan-y";
    }
    function resaltar() {
      svg.classList.toggle("atenuar", sobre >= 0);
      gN.forEach((g, i) => { g.classList.toggle("sel", i === foco); g.classList.toggle("cerca", sobre < 0 || i === sobre || vecino[sobre].has(i)); });
      gE.forEach((p, n) => p.classList.toggle("cerca", sobre < 0 || es[n].i === sobre || es[n].j === sobre));
    }
    const quieto = matchMedia("(prefers-reduced-motion: reduce)");
    function ciclo() { cuadro = 0; paso(); mover(); if (alfa > .004 || meta) cuadro = requestAnimationFrame(ciclo); }
    function animar(a) {
      alfa = Math.max(alfa, a);
      if (quieto.matches && !meta) { for (let n = 0; n < 300; n++) paso(); alfa = 0; mover(); return; }
      if (!cuadro) cuadro = requestAnimationFrame(ciclo);
    }
    function elegir(i) { foco = i; ficha.innerHTML = o.ficha(ws[i].i); resaltar(); }
    function acercar(f, x = W / 2, y = H / 2) { const k = Math.min(5, Math.max(1, cam.k * f)); cam.x = x - (x - cam.x) * k / cam.k; cam.y = y - (y - cam.y) * k / cam.k; cam.k = k; limites(); mover(); }
    const limites = () => { cam.x = Math.min(0, Math.max(W - W * cam.k, cam.x)); cam.y = Math.min(0, Math.max(H - H * cam.k, cam.y)); };

    // Puntero: mover un círculo, desplazar el fondo o elegir
    const donde = e => { const r = svg.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; };
    const mundo = p => ({ x: Math.min(W - 16, Math.max(16, (p.x - cam.x) / cam.k)), y: Math.min(H - 30, Math.max(16, (p.y - cam.y) / cam.k)) });
    let asa = null;
    svg.addEventListener("pointerdown", e => {
      if (e.button || asa) return;
      const g = e.target.closest("g[data-n]"), p = donde(e); asa = { id: e.pointerId, n: g ? +g.dataset.n : -1, p, cx: cam.x, cy: cam.y, movio: false };
      svg.setPointerCapture(e.pointerId);
    });
    svg.addEventListener("pointermove", e => {
      if (!asa) { const g = e.pointerType === "mouse" && e.target.closest("g[data-n]"), n = g ? +g.dataset.n : -1; if (n !== sobre) { sobre = n; resaltar(); } return; }
      if (e.pointerId !== asa.id) return;
      const p = donde(e); if (!asa.movio && Math.hypot(p.x - asa.p.x, p.y - asa.p.y) < 5) return;
      if (!asa.movio) { asa.movio = true; svg.classList.add("arrastra"); if (asa.n >= 0) { sobre = asa.n; resaltar(); meta = .3; animar(.3); } }
      if (asa.n >= 0) { Object.assign(N[asa.n], mundo(p), { fijo: true }); } else { cam.x = asa.cx + p.x - asa.p.x; cam.y = asa.cy + p.y - asa.p.y; limites(); mover(); }
    });
    const soltar = e => {
      if (!asa || e.pointerId !== asa.id) return;
      if (asa.n >= 0 && !asa.movio && e.type === "pointerup") { elegir(asa.n); gN[asa.n].focus({ preventScroll: true }); }
      meta = 0; asa = null; sobre = -1; svg.classList.remove("arrastra"); resaltar();
    };
    svg.addEventListener("pointerup", soltar); svg.addEventListener("pointercancel", soltar);
    svg.addEventListener("pointerleave", () => { if (!asa && sobre >= 0) { sobre = -1; resaltar(); } });
    // Sobre un círculo el dedo lo mueve; sobre el fondo, la página se desplaza.
    svg.addEventListener("touchstart", e => { if (e.target.closest("g[data-n]")) e.preventDefault(); }, { passive: false });
    svg.addEventListener("wheel", e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const p = donde(e); acercar(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * .01), p.x, p.y); }, { passive: false });
    svg.addEventListener("keydown", e => {
      const g = e.target.closest("g[data-n]"); if (!g) return; const i = +g.dataset.n, d = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[e.key];
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); elegir(i); }
      if (d) { e.preventDefault(); const p = N[i]; p.x = Math.min(W - 16, Math.max(16, p.x + d[0])); p.y = Math.min(H - 30, Math.max(16, p.y + d[1])); p.fijo = true; animar(.15); }
    });

    // Copia para imprimir o descargar: todo el mapa, con título, fecha, fuente y leyenda
    const pie = () => `Investiga Lab, buscador académico (investigalab.com/buscador). Datos de OpenAlex. ${new Date().toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" })}.`;
    function copia(conTitulo) {
      const A = conTitulo ? 62 : 0, B = 52, t = (x, y, s, n, c) => `<text x="${x}" y="${y}" font-family="${LETRA}" font-size="${n}" fill="${c}">${esc(s)}</text>`;
      const corta = (s, n) => s.length > n ? s.slice(0, n - 1) + "…" : s, hay = es.some(e => e.cita), y = A + H + 14;
      const cab = conTitulo ? t(16, 28, "Mapa de referencias", 22, "#17181A") + t(16, 50, corta(o.consulta, Math.floor(W / 8)), 15, "#55585F") : "";
      const ley = `<circle cx="22" cy="${y - 4}" r="6" fill="#B0121B"/>${t(34, y, "América Latina", 13, "#17181A")}<circle cx="142" cy="${y - 4}" r="6" fill="#1F5FA8"/>${t(154, y, "Otras regiones o sin dato", 13, "#17181A")}` + (W > 600 ? `<path d="M314 ${y - 4}h26" stroke="#8C9694" stroke-width="3"/>${t(348, y, "Comparten referencias", 13, "#17181A")}${hay ? `<path d="M486 ${y - 4}h26" stroke="#17181A" stroke-width="1.6"/>${t(520, y, "Uno cita al otro", 13, "#17181A")}` : ""}` : "");
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${A + H + B}" viewBox="0 0 ${W} ${A + H + B}"><rect width="100%" height="100%" fill="#FFF"/>${cab}<g transform="translate(0 ${A})">${ejes()}${lineas()}${ws.map((w, i) => `<g transform="translate(${N[i].x.toFixed(1)} ${N[i].y.toFixed(1)})">${punto(w, i, true)}</g>`).join("")}</g>${ley}${t(16, A + H + 40, pie(), W > 600 ? 12 : 8, "#55585F")}</svg>`;
    }
    function png() {
      const im = new Image(), u = URL.createObjectURL(new Blob([copia(true)], { type: "image/svg+xml" }));
      im.onload = () => { const c = document.createElement("canvas"), k = Math.max(2, 2400 / W); c.width = im.width * k; c.height = im.height * k; const x = c.getContext("2d"); x.scale(k, k); x.drawImage(im, 0, 0); URL.revokeObjectURL(u); c.toBlob(b => o.bajar("mapa-investigalab.png", b, "image/png"), "image/png"); };
      im.src = u;
    }
    function imprimir() {
      document.getElementById("map-papel")?.remove();
      const f = document.createElement("iframe"), l = [...ws].sort((a, b) => apellido(a).localeCompare(apellido(b), "es"));
      f.id = "map-papel"; f.title = "Mapa para imprimir"; f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
      f.srcdoc = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Mapa de referencias</title><style>@page{size:landscape;margin:12mm}body{margin:0;font:11pt/1.4 ${LETRA};color:#17181A}h1{font-size:17pt;margin:0}h2{font-size:13pt;margin:0 0 8px;break-before:page}p{margin:2px 0 6px}svg{display:block;width:100%;height:auto;max-height:152mm}li{margin-bottom:5px;break-inside:avoid;overflow-wrap:anywhere}</style></head><body><h1>Mapa de referencias</h1><p>${esc(o.consulta)}</p>${copia(false)}<h2>Textos del mapa</h2><ol>${l.map(w => `<li>${esc(w.authors.slice(0, 3).join(", ") || "Sin autor")}${w.authors.length > 3 ? " y otros" : ""} (${w.year || "s. f."}). ${esc(w.title)}. ${w.venue ? esc(w.venue) + ". " : ""}${esc(w.doi ? "https://doi.org/" + w.doi : w.url)}</li>`).join("")}</ol></body></html>`;
      f.onload = () => { f.contentWindow.focus(); f.contentWindow.print(); }; document.body.append(f);
    }
    caja.querySelector(".map-barra").addEventListener("click", e => {
      const { m, a } = e.target.dataset;
      if (m && m !== modo) { modo = m; N.forEach(p => { p.fijo = false; }); cam = { x: 0, y: 0, k: 1 }; dibujar(); animar(1); }
      if (a === "mas") acercar(1.4); if (a === "menos") acercar(1 / 1.4); if (a === "todo") { cam = { x: 0, y: 0, k: 1 }; mover(); }
      if (a === "soltar") { N.forEach(p => { p.fijo = false; }); animar(1); }
      if (a === "imprimir") imprimir(); if (a === "png") png(); if (a === "svg") o.bajar("mapa-investigalab.svg", copia(true), "image/svg+xml");
    });
    const ojo = new ResizeObserver(() => { const w = Math.max(300, svg.clientWidth); if (Math.abs(w - W) < 24) return; N.forEach(p => { p.x *= w / W; }); W = w; cam = { x: 0, y: 0, k: 1 }; dibujar(); animar(.3); });
    ojo.observe(svg);
    para = () => { cancelAnimationFrame(cuadro); ojo.disconnect(); para = () => {}; };
    dibujar(); elegir(foco); animar(alfa);
  }
  return { montar, parar: () => para(), olvidar: () => memoria.clear() };
})();

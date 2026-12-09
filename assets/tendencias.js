// Buscador de tendencias de un tema · Investiga Lab
// Consulta la API pública de OpenAlex desde el navegador del visitante. No guarda nada.
(function () {
  const form = document.getElementById("tend-form");
  if (!form) return;
  const out = document.getElementById("tend-out");
  const status = document.getElementById("tend-status");
  const API = "https://api.openalex.org/works";
  const NOW = new Date().getFullYear();
  const FROM = NOW - 15;

  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmt = n => n.toLocaleString("es-CO");

  async function get(params) {
    const r = await fetch(API + "?" + new URLSearchParams(params));
    if (r.status === 429) throw new Error("cupo");
    if (!r.ok) throw new Error("red");
    return r.json();
  }

  function chart(years) {
    const max = Math.max(1, ...years.map(y => y.n));
    const W = 640, H = 220, pad = 28, bw = (W - pad) / years.length;
    const bars = years.map((y, i) => {
      const h = Math.round((y.n / max) * (H - 50));
      const x = pad + i * bw, yy = H - 22 - h;
      const partial = y.year === NOW;
      return `<g><rect x="${x + 3}" y="${yy}" width="${bw - 6}" height="${h}" rx="3" class="${partial ? "bar partial" : "bar"}"><title>${y.year}: ${fmt(y.n)} publicaciones${partial ? " (año en curso)" : ""}</title></rect>` +
        (i % 2 === (years.length - 1) % 2 ? `<text x="${x + bw / 2}" y="${H - 6}" text-anchor="middle">${String(y.year).slice(2)}</text>` : "") + `</g>`;
    }).join("");
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Publicaciones por año"><text x="0" y="14" class="axis">${fmt(max)}</text><line x1="${pad}" x2="${W}" y1="${H - 22}" y2="${H - 22}" class="base"/>${bars}</svg>`;
  }

  function trend(years) {
    const done = years.filter(y => y.year < NOW);
    const last = done.slice(-5).reduce((a, y) => a + y.n, 0);
    const prev = done.slice(-10, -5).reduce((a, y) => a + y.n, 0);
    if (!prev) return last ? { label: "Tema emergente", cls: "up", txt: "Casi no hay publicaciones antes de los últimos cinco años." } : { label: "Sin datos suficientes", cls: "flat", txt: "" };
    const pct = Math.round(((last - prev) / prev) * 100);
    const txt = `Últimos cinco años completos: ${fmt(last)} publicaciones, frente a ${fmt(prev)} en los cinco anteriores (${pct > 0 ? "+" : ""}${pct} %).`;
    if (pct >= 20) return { label: "Tendencia creciente", cls: "up", txt };
    if (pct <= -20) return { label: "Tendencia decreciente", cls: "down", txt };
    return { label: "Tendencia estable", cls: "flat", txt };
  }

  const list = (title, rows) => `<div class="tend-list"><h4>${title}</h4><ol>${rows.length ? rows.map(r => `<li><span>${esc(r.key_display_name || "Sin nombre")}</span><b>${fmt(r.count)}</b></li>`).join("") : "<li>Sin datos</li>"}</ol></div>`;

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const q = form.q.value.trim();
    if (q.length < 3) { status.textContent = "Escribe un tema de al menos tres letras."; return; }
    const filter = [`publication_year:${FROM}-${NOW}`, "type:article|book-chapter|book|review|dissertation"];
    const NOMBRES = { es: "español", en: "inglés", pt: "portugués" };
    const langs = [...form.querySelectorAll('input[name="lang"]:checked')].map(c => c.value);
    if (langs.length) filter.push("language:" + langs.join("|"));
    const enLenguas = langs.length ? " en " + langs.map(l => NOMBRES[l]).join(langs.length > 2 ? ", " : " y ").replace(/, ([^,]*)$/, " y $1") : "";
    const base = { search: q, filter: filter.join(",") };
    status.textContent = "Consultando OpenAlex…";
    out.hidden = true;
    form.querySelector("button").disabled = true;
    try {
      const [y, a, i, s, w] = await Promise.all([
        get({ ...base, group_by: "publication_year" }),
        get({ ...base, group_by: "authorships.author.id" }),
        get({ ...base, group_by: "authorships.institutions.id" }),
        get({ ...base, group_by: "primary_location.source.id" }),
        get({ ...base, sort: "cited_by_count:desc", per_page: 5, select: "display_name,publication_year,cited_by_count,doi,id" })
      ]);
      const map = new Map(y.group_by.map(g => [Number(g.key), g.count]));
      const years = []; for (let k = FROM; k <= NOW; k++) years.push({ year: k, n: map.get(k) || 0 });
      const total = years.reduce((a, b) => a + b.n, 0);
      if (!total) { status.textContent = "No encontramos publicaciones con ese tema. Prueba con otras palabras o en inglés."; return; }
      const t = trend(years);
      const top = arr => arr.filter(g => g.key && g.key !== "unknown").slice(0, 5);
      out.innerHTML = `
        <div class="tend-summary"><span class="tend-badge ${t.cls}">${t.label}</span><p><b>${fmt(total)}</b> publicaciones sobre “${esc(q)}” entre ${FROM} y ${NOW}${enLenguas}. ${t.txt}</p></div>
        <div class="tend-chart">${chart(years)}<p class="tend-note">La última barra (${NOW}) es el año en curso y todavía está incompleta.</p></div>
        <div class="tend-grid">${list("Autores con más publicaciones", top(a.group_by))}${list("Instituciones", top(i.group_by))}${list("Revistas y fuentes", top(s.group_by))}</div>
        <div class="tend-list tend-works"><h4>Publicaciones más citadas</h4><ol>${w.results.map(r => `<li><a href="${esc(r.doi || r.id)}" target="_blank" rel="noopener">${esc(r.display_name)}</a> <span class="tend-meta">${r.publication_year} · ${fmt(r.cited_by_count)} citas</span></li>`).join("")}</ol></div>
        <p class="tend-note">Datos de <a href="https://openalex.org" target="_blank" rel="noopener">OpenAlex</a>, índice abierto de publicaciones científicas. La búsqueda incluye título, resumen y texto completo, así que conviene revisar los resultados antes de citarlos. Para un análisis bibliométrico completo, mira el <a href="cursos/bibliometrix/">curso de Bibliometrix</a>.</p>`;
      out.hidden = false;
      status.textContent = "";
    } catch (err) {
      status.textContent = err.message === "cupo"
        ? "Se agotó por hoy el cupo gratuito de consultas a OpenAlex desde tu conexión. Intenta de nuevo mañana."
        : "No pudimos conectar con OpenAlex. Revisa tu conexión e inténtalo de nuevo.";
    } finally {
      form.querySelector("button").disabled = false;
    }
  });

  document.getElementById("tend-ejemplo").addEventListener("click", () => {
    form.q.value = "fotoelicitación"; form.querySelectorAll('input[name="lang"]').forEach(c => c.checked = false); form.requestSubmit();
  });
})();

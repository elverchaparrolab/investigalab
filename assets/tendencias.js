// Buscador multi-fuente de tendencias y exportación · Investiga Lab
// Consulta APIs abiertas (OpenAlex, Crossref, DataCite, Europe PMC) desde el navegador. No guarda datos en servidor.
(function () {
  const form = document.getElementById("tend-form");
  if (!form) return;
  const out = document.getElementById("tend-out");
  const status = document.getElementById("tend-status");
  const NOW = new Date().getFullYear();
  const FROM = NOW - 15;
  const CONTACT = "investigium.lab@gmail.com";

  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const stripTags = s => String(s ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const fmt = n => Number(n || 0).toLocaleString("es-CO");
  const slug = s => String(s || "tema").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "tema";
  const normDoi = d => String(d || "").replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").trim().toLowerCase();
  const normTitle = t => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

  const STOPWORDS = new Set([
    "a","al","algo","algunas","algunos","ante","como","cómo","con","contra","cual","cuál","cuales","cuando","cuándo","de","del","desde","donde","dónde","el","ella","ellas","ellos","en","entre","era","es","esa","ese","eso","esos","esta","está","estan","están","este","esto","estos","fue","ha","han","hasta","hay","la","las","le","les","lo","los","mas","más","me","mi","mis","muy","no","nos","o","para","pero","por","porque","qué","que","quien","quién","se","ser","si","sí","sin","sobre","su","sus","también","te","tiene","todo","todos","tu","tus","un","una","unas","uno","unos","y","ya","yo",
    "about","an","and","are","as","at","be","by","can","do","does","for","from","how","in","into","is","it","its","of","on","or","that","the","their","this","to","was","what","when","where","which","who","why","with",
    "afecta","influye","impacta","relacion","relación","uso","usos","papel","rol","entre"
  ]);

  function prepareQueries(raw, mode) {
    const clean = raw.replace(/[¿?¡!]/g, " ").replace(/\s+/g, " ").trim();
    if (mode === "boolean") {
      const cr = clean
        .replace(/\bNOT\s+("[^"]+"|\S+)/gi, (_, term) => "-" + term)
        .replace(/\b(AND|OR)\b/gi, " ")
        .replace(/[()]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      return { display: clean, bool: clean, crossref: cr || clean, interpreted: false };
    }
    const words = clean.split(" ").filter(w => w.length > 2 && !STOPWORDS.has(w.toLowerCase()));
    const keywords = words.length >= 2 ? words.join(" ") : clean;
    return {
      display: clean,
      bool: keywords,
      crossref: keywords,
      interpreted: keywords.toLowerCase() !== clean.toLowerCase()
    };
  }

  async function fetchJson(url) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12000);
    try {
      const r = await fetch(url, { signal: ctrl.signal });
      if (r.status === 429) throw new Error("cupo");
      if (!r.ok) throw new Error("red");
      return await r.json();
    } finally {
      clearTimeout(timer);
    }
  }

  // --- Adaptadores por fuente abierta ---
  const SOURCES = {
    openalex: {
      name: "OpenAlex",
      url: "https://openalex.org",
      async query(qObj, langs) {
        const API = "https://api.openalex.org/works";
        const filter = [`publication_year:${FROM}-${NOW}`, "type:article|book-chapter|book|review|dissertation"];
        if (langs.length) filter.push("language:" + langs.join("|"));
        const base = { search: qObj.bool, filter: filter.join(","), mailto: CONTACT };
        const get = p => fetchJson(API + "?" + new URLSearchParams(p));
        const [y, a, i, s, w] = await Promise.all([
          get({ ...base, group_by: "publication_year" }),
          get({ ...base, group_by: "authorships.author.id" }),
          get({ ...base, group_by: "authorships.institutions.id" }),
          get({ ...base, group_by: "primary_location.source.id" }),
          get({ ...base, sort: "cited_by_count:desc", per_page: 15, select: "display_name,publication_year,cited_by_count,doi,id,authorships,primary_location" })
        ]);
        const yearCounts = {};
        (y.group_by || []).forEach(g => { const yr = Number(g.key); if (yr >= FROM && yr <= NOW) yearCounts[yr] = g.count; });
        const top = arr => (arr || []).filter(g => g.key && g.key !== "unknown").slice(0, 5).map(g => ({ name: g.key_display_name || "Sin nombre", count: g.count }));
        const works = (w.results || []).map(r => ({
          source: "OpenAlex",
          title: r.display_name || "Sin título",
          authors: (r.authorships || []).map(x => x.author?.display_name).filter(Boolean),
          year: r.publication_year || "",
          citations: r.cited_by_count || 0,
          venue: r.primary_location?.source?.display_name || "",
          doi: normDoi(r.doi),
          url: r.doi || r.id || ""
        }));
        return { id: "openalex", name: "OpenAlex", yearCounts, authors: top(a.group_by), institutions: top(i.group_by), venues: top(s.group_by), works };
      }
    },

    crossref: {
      name: "Crossref",
      url: "https://www.crossref.org",
      async query(qObj) {
        const params = new URLSearchParams({
          query: qObj.crossref,
          rows: "15",
          sort: "is-referenced-by-count",
          order: "desc",
          facet: "published:*,container-title:5",
          filter: `from-pub-date:${FROM}-01-01,until-pub-date:${NOW}-12-31,type:journal-article,type:book-chapter,type:book`,
          mailto: CONTACT
        });
        const data = await fetchJson("https://api.crossref.org/works?" + params);
        const msg = data.message || {};
        const yearCounts = {};
        const pubVals = msg.facets?.published?.values || {};
        Object.entries(pubVals).forEach(([k, v]) => { const yr = Number(k); if (yr >= FROM && yr <= NOW) yearCounts[yr] = v; });
        const venueVals = msg.facets?.["container-title"]?.values || {};
        const venues = Object.entries(venueVals).slice(0, 5).map(([name, count]) => ({ name, count }));
        const works = (msg.items || []).map(r => {
          const yr = r.published?.["date-parts"]?.[0]?.[0] || r["published-print"]?.["date-parts"]?.[0]?.[0] || r["published-online"]?.["date-parts"]?.[0]?.[0] || "";
          const authors = (r.author || []).map(a => [a.given, a.family].filter(Boolean).join(" ")).filter(Boolean);
          const doi = normDoi(r.DOI);
          return {
            source: "Crossref",
            title: stripTags(Array.isArray(r.title) ? r.title[0] : r.title) || "Sin título",
            authors,
            year: yr,
            citations: r["is-referenced-by-count"] || 0,
            venue: (Array.isArray(r["container-title"]) ? r["container-title"][0] : r["container-title"]) || "",
            doi,
            url: doi ? `https://doi.org/${doi}` : (r.URL || "")
          };
        });
        return { id: "crossref", name: "Crossref", yearCounts, authors: [], institutions: [], venues, works };
      }
    },

    datacite: {
      name: "DataCite",
      url: "https://datacite.org",
      async query(qObj) {
        const params = new URLSearchParams({
          query: `(${qObj.bool}) AND publicationYear:[${FROM} TO ${NOW}]`,
          "page[size]": "15",
          sort: "-citation-count"
        });
        const data = await fetchJson("https://api.datacite.org/dois?" + params);
        const yearCounts = {};
        (data.meta?.published || []).forEach(g => { const yr = Number(g.id); if (yr >= FROM && yr <= NOW) yearCounts[yr] = g.count; });
        const works = (data.data || []).map(item => {
          const a = item.attributes || {};
          const doi = normDoi(a.doi || item.id);
          const authors = (a.creators || []).map(c => c.name || [c.givenName, c.familyName].filter(Boolean).join(" ")).filter(Boolean);
          return {
            source: "DataCite",
            title: a.titles?.[0]?.title || "Sin título",
            authors,
            year: a.publicationYear || "",
            citations: a.citationCount || 0,
            venue: a.publisher || "",
            doi,
            url: doi ? `https://doi.org/${doi}` : (a.url || "")
          };
        });
        return { id: "datacite", name: "DataCite", yearCounts, authors: [], institutions: [], venues: [], works };
      }
    },

    europepmc: {
      name: "Europe PMC",
      url: "https://europepmc.org",
      async query(qObj, langs) {
        const LANG_MAP = { es: "spa", en: "eng", pt: "por" };
        let fullQ = `(${qObj.bool}) AND PUB_YEAR:[${FROM} TO ${NOW}]`;
        if (langs.length) fullQ += " AND (" + langs.map(l => `LANG:${LANG_MAP[l] || l}`).join(" OR ") + ")";
        const params = new URLSearchParams({
          query: fullQ,
          format: "json",
          resultType: "core",
          pageSize: "25",
          sort: "CITED desc"
        });
        const data = await fetchJson("https://www.ebi.ac.uk/europepmc/webservices/rest/search?" + params);
        const results = data.resultList?.result || [];
        const yearCounts = {};
        // Europe PMC no devuelve faceta anual en el endpoint básico; agregamos sobre la muestra o consultamos hitCount por bloque si es necesario
        results.forEach(r => { const yr = Number(r.pubYear); if (yr >= FROM && yr <= NOW) yearCounts[yr] = (yearCounts[yr] || 0) + 1; });
        const works = results.slice(0, 15).map(r => {
          const doi = normDoi(r.doi);
          const url = doi ? `https://doi.org/${doi}` : (r.pmcid ? `https://europepmc.org/article/PMC/${r.pmcid.replace(/^PMC/i, "")}` : (r.pmid ? `https://pubmed.ncbi.nlm.nih.gov/${r.pmid}/` : ""));
          return {
            source: "Europe PMC",
            title: stripTags(r.title) || "Sin título",
            authors: r.authorString ? r.authorString.split(/,\s*/) : [],
            year: Number(r.pubYear) || "",
            citations: r.citedByCount || 0,
            venue: r.journalTitle || r.bookOrReportDetails?.publisher || "",
            doi,
            url
          };
        });
        return { id: "europepmc", name: "Europe PMC", hitCount: data.hitCount || results.length, yearCounts, authors: [], institutions: [], venues: [], works, partialYears: true };
      }
    }
  };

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

  const list = (title, rows) => `<div class="tend-list"><h4>${title}</h4><ol>${rows.length ? rows.map(r => `<li><span>${esc(r.name)}</span><b>${fmt(r.count)}</b></li>`).join("") : "<li>Sin datos en esta fuente</li>"}</ol></div>`;

  // --- Deduplicación de trabajos por DOI o título normalizado ---
  function mergeWorks(results) {
    const map = new Map();
    results.forEach(res => {
      res.works.forEach(w => {
        const key = w.doi ? "doi:" + w.doi : "t:" + normTitle(w.title);
        if (!map.has(key)) {
          map.set(key, { ...w, sources: [w.source] });
        } else {
          const cur = map.get(key);
          if (!cur.sources.includes(w.source)) cur.sources.push(w.source);
          if ((w.citations || 0) > (cur.citations || 0)) cur.citations = w.citations;
          if (!cur.venue && w.venue) cur.venue = w.venue;
          if (!cur.authors.length && w.authors.length) cur.authors = w.authors;
        }
      });
    });
    return [...map.values()].sort((a, b) => (b.citations || 0) - (a.citations || 0));
  }

  // --- Exportadores ---
  function downloadBlob(content, filename, mime) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  function exportCSV(state) {
    const csvEsc = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const header = ["Fuentes", "Titulo", "Autores", "Anio", "Citas", "Revista_o_Repositorio", "DOI", "URL"];
    const rows = state.works.map(w => [
      w.sources.join(" + "), w.title, w.authors.join("; "), w.year, w.citations, w.venue, w.doi, w.url
    ].map(csvEsc).join(","));
    downloadBlob("\uFEFF" + [header.join(","), ...rows].join("\r\n"), `tendencia-${slug(state.q)}.csv`, "text/csv;charset=utf-8");
  }

  function loadScript(src) {
    return new Promise((res, rej) => {
      if (window.XLSX) return res(window.XLSX);
      const s = document.createElement("script");
      s.src = src;
      s.onload = () => res(window.XLSX);
      s.onerror = () => rej(new Error("xlsx"));
      document.head.appendChild(s);
    });
  }

  async function exportExcel(state, btn, msgEl) {
    btn.disabled = true;
    msgEl.textContent = "Generando archivo Excel (.xlsx)…";
    try {
      const XLSX = await loadScript("https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js");
      const wb = XLSX.utils.book_new();
      const pubRows = state.works.map(w => ({
        Fuentes: w.sources.join(" + "),
        Titulo: w.title,
        Autores: w.authors.join("; "),
        Anio: w.year,
        Citas: w.citations,
        Revista_o_Repositorio: w.venue,
        DOI: w.doi,
        URL: w.url
      }));
      const yearRows = state.years.map(y => ({ Anio: y.year, Publicaciones: y.n }));
      const sumRows = [
        { Campo: "Tema", Valor: state.q },
        { Campo: "Bases consultadas", Valor: state.sourceNames.join(", ") },
        { Campo: "Periodo", Valor: `${FROM}-${NOW}` },
        { Campo: "Total aproximado", Valor: state.total },
        { Campo: "Tendencia", Valor: `${state.trend.label}. ${state.trend.txt}` },
        { Campo: "Fecha de consulta", Valor: new Date().toISOString().slice(0, 10) }
      ];
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(pubRows), "Publicaciones");
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(yearRows), "Tendencia anual");
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sumRows), "Resumen");
      XLSX.writeFile(wb, `tendencia-${slug(state.q)}.xlsx`);
      msgEl.textContent = "Excel descargado.";
    } catch {
      msgEl.textContent = "No se pudo cargar el generador de Excel. Puedes usar Descargar CSV.";
    } finally {
      btn.disabled = false;
    }
  }

  function exportRIS(state) {
    const lines = [];
    state.works.forEach(w => {
      lines.push("TY  - JOUR");
      lines.push(`TI  - ${w.title}`);
      w.authors.forEach(a => lines.push(`AU  - ${a}`));
      if (w.year) lines.push(`PY  - ${w.year}`);
      if (w.venue) lines.push(`JO  - ${w.venue}`);
      if (w.doi) lines.push(`DO  - ${w.doi}`);
      if (w.url) lines.push(`UR  - ${w.url}`);
      lines.push("ER  - ");
    });
    downloadBlob(lines.join("\r\n"), `zotero-${slug(state.q)}.ris`, "application/x-research-info-systems;charset=utf-8");
  }

  function exportNotebookLM(state) {
    const md = [
      `# Tendencia de investigación: ${state.q}`,
      "",
      `- **Bases consultadas:** ${state.sourceNames.join(", ")}`,
      `- **Periodo:** ${FROM}–${NOW}`,
      `- **Publicaciones contabilizadas:** ${fmt(state.total)}`,
      `- **Diagnóstico de tendencia:** ${state.trend.label}. ${state.trend.txt}`,
      "",
      "## Serie anual",
      "",
      "| Año | Publicaciones |",
      "| --- | ---: |",
      ...state.years.map(y => `| ${y.year} | ${y.n} |`),
      "",
      "## Publicaciones más citadas (deduplicadas por DOI)",
      "",
      ...state.works.map((w, idx) => [
        `${idx + 1}. **${w.title}** (${w.year || "s. f."}) — ${fmt(w.citations)} citas`,
        `   - Autores: ${w.authors.slice(0, 6).join(", ") || "No especificado"}`,
        w.venue ? `   - Revista / Fuente: ${w.venue}` : "",
        `   - Bases: ${w.sources.join(", ")}`,
        w.url ? `   - Enlace: ${w.url}` : ""
      ].filter(Boolean).join("\n")),
      "",
      "---",
      "_Generado en Investiga Lab (investigalab.com) para importar como fuente en NotebookLM._"
    ].join("\n");
    downloadBlob(md, `notebooklm-${slug(state.q)}.md`, "text/markdown;charset=utf-8");
  }

  async function sendToZotero(state, userId, apiKey, msgEl, btn) {
    if (!userId || !apiKey) {
      msgEl.textContent = "Ingresa tu User ID y tu API Key de Zotero.";
      return;
    }
    btn.disabled = true;
    msgEl.textContent = "Enviando referencias a Zotero…";
    const items = state.works.slice(0, 50).map(w => ({
      itemType: "journalArticle",
      title: w.title,
      creators: w.authors.slice(0, 10).map(name => {
        const parts = name.trim().split(/\s+/);
        const lastName = parts.pop() || name;
        return { creatorType: "author", firstName: parts.join(" "), lastName };
      }),
      publicationTitle: w.venue || "",
      date: w.year ? String(w.year) : "",
      DOI: w.doi || "",
      url: w.url || "",
      extra: `Consultado vía Investiga Lab (${w.sources.join(", ")}) · Citas: ${w.citations}`
    }));
    try {
      const r = await fetch(`https://api.zotero.org/users/${encodeURIComponent(userId)}/items`, {
        method: "POST",
        headers: {
          "Zotero-API-Key": apiKey,
          "Zotero-API-Version": "3",
          "Content-Type": "application/json"
        },
        body: JSON.stringify(items)
      });
      if (!r.ok) throw new Error(String(r.status));
      const data = await r.json();
      const okCount = Object.keys(data.successful || {}).length;
      msgEl.textContent = `Listo: se guardaron ${okCount} referencias en tu biblioteca de Zotero.`;
    } catch (err) {
      msgEl.textContent = err.message === "403"
        ? "Zotero rechazó la llave (403). Verifica que tenga permisos de escritura."
        : "No se pudo guardar en Zotero. Revisa tu User ID, tu API Key o usa Descargar .ris.";
    } finally {
      btn.disabled = false;
    }
  }

  // Inicializar Librería local y selector de modo de búsqueda
  if (window.InvestigaLabTools) {
    window.InvestigaLabTools.Library.render();
  }
  const libPanel = document.getElementById("tend-lib-panel");
  const libToggle = document.getElementById("tend-lib-toggle");
  if (libToggle && libPanel) {
    libToggle.addEventListener("click", () => {
      const open = libPanel.hidden;
      libPanel.hidden = !open;
      libToggle.setAttribute("aria-expanded", String(open));
      if (open && window.InvestigaLabTools) window.InvestigaLabTools.Library.render();
    });
  }

  const modeHint = document.getElementById("tend-mode-hint");
  form.querySelectorAll('input[name="qmode"]').forEach(r => {
    r.addEventListener("change", () => {
      const isBool = r.value === "boolean";
      form.q.placeholder = isBool
        ? 'Ej. ("memoria histórica" OR "historical memory") AND fotografía NOT turismo'
        : "Por ejemplo: ¿cómo se usa la fotografía en la memoria histórica?";
      if (modeHint) {
        modeHint.textContent = isBool
          ? 'Usa AND, OR, NOT, paréntesis y "frases exactas"'
          : "Pregunta libre (ej. ¿cómo se usa la fotografía en memoria histórica?)";
      }
    });
  });

  // Botón "Todas" en selector de fuentes
  const allBtn = document.getElementById("tend-todas");
  if (allBtn) {
    allBtn.addEventListener("click", () => {
      const boxes = [...form.querySelectorAll('input[name="src"]')];
      const allChecked = boxes.every(b => b.checked);
      boxes.forEach((b, idx) => { b.checked = allChecked ? idx === 0 : true; });
    });
  }

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const qRaw = form.q.value.trim();
    if (qRaw.length < 3) { status.textContent = "Escribe un tema de al menos tres letras."; return; }
    const mode = form.querySelector('input[name="qmode"]:checked')?.value || "natural";
    const qObj = prepareQueries(qRaw, mode);
    const q = qObj.display;
    const selectedSrc = [...form.querySelectorAll('input[name="src"]:checked')].map(c => c.value);
    if (!selectedSrc.length) { status.textContent = "Elige al menos una base bibliográfica abierta."; return; }

    const NOMBRES = { es: "español", en: "inglés", pt: "portugués" };
    const langs = [...form.querySelectorAll('input[name="lang"]:checked')].map(c => c.value);
    const enLenguas = langs.length ? " en " + langs.map(l => NOMBRES[l]).join(langs.length > 2 ? ", " : " y ").replace(/, ([^,]*)$/, " y $1") : "";

    status.textContent = `Consultando ${selectedSrc.map(s => SOURCES[s].name).join(", ")}…`;
    out.hidden = true;
    form.querySelector('button[type="submit"]').disabled = true;

    try {
      const settled = await Promise.allSettled(selectedSrc.map(id => SOURCES[id].query(qObj, langs)));
      const ok = settled.filter(r => r.status === "fulfilled").map(r => r.value);
      const failed = selectedSrc.filter((_, idx) => settled[idx].status === "rejected").map(id => SOURCES[id].name);

      if (!ok.length) {
        const hasQuota = settled.some(r => r.reason?.message === "cupo");
        status.textContent = hasQuota
          ? "Se agotó temporalmente el cupo gratuito de consultas desde tu conexión. Intenta con otra base o más tarde."
          : "No pudimos conectar con las bases seleccionadas. Revisa tu conexión e inténtalo de nuevo.";
        return;
      }

      // Agregar años combinados
      const yearMap = new Map();
      ok.forEach(res => {
        Object.entries(res.yearCounts || {}).forEach(([yr, count]) => {
          const yNum = Number(yr);
          yearMap.set(yNum, (yearMap.get(yNum) || 0) + count);
        });
      });
      const years = [];
      for (let k = FROM; k <= NOW; k++) years.push({ year: k, n: yearMap.get(k) || 0 });
      const total = years.reduce((a, b) => a + b.n, 0);
      const works = mergeWorks(ok);

      if (!total && !works.length) {
        status.textContent = "No encontramos publicaciones con ese tema en las bases seleccionadas. Prueba con otras palabras o en inglés.";
        return;
      }

      const t = trend(years);
      const oa = ok.find(r => r.id === "openalex");
      const cr = ok.find(r => r.id === "crossref");
      const authors = oa?.authors || [];
      const institutions = oa?.institutions || [];
      const venues = oa?.venues?.length ? oa.venues : (cr?.venues || []);

      const state = {
        q,
        sourceNames: ok.map(r => r.name),
        years,
        total,
        trend: t,
        works
      };

      const topWorks = works.slice(0, 8);
      const mailBody = encodeURIComponent(
        `Tendencia sobre "${q}" (${FROM}-${NOW})\n` +
        `Bases: ${state.sourceNames.join(", ")}\n` +
        `Publicaciones: ${fmt(total)} · ${t.label}\n${t.txt}\n\n` +
        `Textos más citados:\n` +
        topWorks.map((w, i) => `${i + 1}. ${w.title} (${w.year}) - ${w.url}`).join("\n")
      );

      const savedUid = localStorage.getItem("il_zotero_uid") || "";
      const savedKey = localStorage.getItem("il_zotero_key") || "";
      const noteExtras = [];
      if (failed.length) noteExtras.push(`No respondieron: ${failed.join(", ")}.`);
      if (ok.some(r => r.partialYears)) noteExtras.push("En Europe PMC el conteo anual se calcula sobre los resultados principales recuperados.");
      if (langs.length && ok.some(r => r.id === "crossref" || r.id === "datacite")) noteExtras.push("El filtro de idioma aplica a OpenAlex y Europe PMC; Crossref y DataCite devuelven resultados multilingües.");

      out.innerHTML = `
        <div class="tend-summary"><span class="tend-badge ${t.cls}">${t.label}</span><p><b>${fmt(total)}</b> publicaciones sobre “${esc(q)}” entre ${FROM} y ${NOW}${enLenguas} en <b>${esc(state.sourceNames.join(" + "))}</b>. ${t.txt}${qObj.interpreted ? ` <span class="tend-meta">(Términos consultados: ${esc(qObj.bool)})</span>` : ""}</p></div>
        <div class="tend-actions" role="group" aria-label="Exportar e integrar resultados">
          <button type="button" class="tend-act-btn" id="act-graph">Grafo de citas</button>
          <button type="button" class="tend-act-btn" id="act-csv">Descargar CSV</button>
          <button type="button" class="tend-act-btn" id="act-xlsx">Descargar Excel (.xlsx)</button>
          <a class="tend-act-btn" id="act-mail" href="mailto:?subject=${encodeURIComponent("Tendencia: " + q)}&body=${mailBody}">Enviar resumen por correo</a>
          <button type="button" class="tend-act-btn" id="act-ris">Zotero (.ris)</button>
          <button type="button" class="tend-act-btn" id="act-zot-toggle" aria-expanded="false">Conectar API Zotero</button>
          <button type="button" class="tend-act-btn" id="act-nlm">Paquete NotebookLM (.md)</button>
          <button type="button" class="tend-act-btn" id="act-urls">Copiar URLs</button>
        </div>
        <p class="tend-act-status" id="tend-act-status" role="status" aria-live="polite"></p>
        <div class="tend-zotero" id="tend-zotero" hidden>
          <p class="tend-note" style="margin:0">Envía estas ${works.length} referencias directo a tu biblioteca de Zotero (vía Zotero Web API v3). Tu llave se guarda solo en este navegador si lo marcas.</p>
          <div class="tend-zotero-row">
            <label>User ID de Zotero<input type="text" id="zot-uid" placeholder="Ej. 1234567" value="${esc(savedUid)}"></label>
            <label>API Key (con escritura)<input type="password" id="zot-key" placeholder="Tu llave de zotero.org/settings/keys" value="${esc(savedKey)}"></label>
            <button type="button" class="btn btn-primary" id="zot-send">Guardar en Zotero</button>
          </div>
          <label class="tend-check" style="font-size:13px"><input type="checkbox" id="zot-save" ${savedKey ? "checked" : ""}> Recordar en este navegador (localStorage)</label>
        </div>
        <div class="tend-chart">${chart(years)}<p class="tend-note">La última barra (${NOW}) es el año en curso y todavía está incompleta.</p></div>
        <div class="tend-grid">${list("Autores con más publicaciones", authors)}${list("Instituciones", institutions)}${list("Revistas y fuentes", venues)}</div>
        <div class="tend-list tend-works"><h4>Publicaciones más citadas (${works.length} recuperadas, deduplicadas por DOI)</h4><ol>${topWorks.map((r, idx) => `<li><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.title)}</a> <span class="tend-meta">${r.year || "s. f."} · ${fmt(r.citations)} citas</span>${r.sources.map(s => `<span class="tend-source-tag">${esc(s)}</span>`).join("")}<span class="tend-work-acts"><button type="button" class="tend-mini-btn act-save-w" data-idx="${idx}">+ Guardar</button><button type="button" class="tend-mini-btn act-graph-w" data-idx="${idx}">Grafo</button></span></li>`).join("")}</ol></div>
        <p class="tend-note">Datos abiertos consultados en ${ok.map(r => `<a href="${SOURCES[r.id].url}" target="_blank" rel="noopener">${r.name}</a>`).join(", ")}. ${noteExtras.join(" ")} Para un análisis bibliométrico completo, mira el <a href="cursos/bibliometrix/">curso de Bibliometrix</a>.</p>`;

      out.hidden = false;
      status.textContent = "";

      const actStatus = document.getElementById("tend-act-status");
      document.getElementById("act-graph")?.addEventListener("click", () => {
        if (topWorks[0] && window.InvestigaLabTools) window.InvestigaLabTools.Graph.open(topWorks[0]);
      });
      out.querySelectorAll(".act-save-w").forEach(btn => {
        btn.addEventListener("click", () => {
          const w = topWorks[Number(btn.dataset.idx)];
          if (w && window.InvestigaLabTools) {
            const added = window.InvestigaLabTools.Library.addItem(w);
            actStatus.textContent = added ? `Guardado en Mi Librería: "${w.title.slice(0, 50)}…"` : "Ese texto ya está en tu colección activa.";
          }
        });
      });
      out.querySelectorAll(".act-graph-w").forEach(btn => {
        btn.addEventListener("click", () => {
          const w = topWorks[Number(btn.dataset.idx)];
          if (w && window.InvestigaLabTools) window.InvestigaLabTools.Graph.open(w);
        });
      });
      document.getElementById("act-csv").addEventListener("click", () => {
        exportCSV(state);
        actStatus.textContent = `CSV descargado (${works.length} referencias).`;
      });
      document.getElementById("act-xlsx").addEventListener("click", e => exportExcel(state, e.currentTarget, actStatus));
      document.getElementById("act-ris").addEventListener("click", () => {
        exportRIS(state);
        actStatus.textContent = `Archivo .ris descargado (${works.length} referencias) listo para abrir en Zotero.`;
      });
      document.getElementById("act-nlm").addEventListener("click", () => {
        exportNotebookLM(state);
        actStatus.textContent = "Archivo Markdown (.md) descargado: súbelo como fuente en tu cuaderno de NotebookLM.";
      });
      document.getElementById("act-urls").addEventListener("click", async () => {
        const urls = works.map(w => w.url).filter(Boolean).join("\n");
        try {
          await navigator.clipboard.writeText(urls);
          actStatus.textContent = `${works.length} URLs copiadas al portapapeles para pegar en NotebookLM.`;
        } catch {
          actStatus.textContent = "No se pudo copiar automáticamente; descarga el paquete .md para NotebookLM.";
        }
      });

      const zotPanel = document.getElementById("tend-zotero");
      const zotToggle = document.getElementById("act-zot-toggle");
      zotToggle.addEventListener("click", () => {
        const open = zotPanel.hidden;
        zotPanel.hidden = !open;
        zotToggle.setAttribute("aria-expanded", String(open));
      });
      document.getElementById("zot-send").addEventListener("click", e => {
        const uid = document.getElementById("zot-uid").value.trim();
        const key = document.getElementById("zot-key").value.trim();
        if (document.getElementById("zot-save").checked) {
          localStorage.setItem("il_zotero_uid", uid);
          localStorage.setItem("il_zotero_key", key);
        } else {
          localStorage.removeItem("il_zotero_uid");
          localStorage.removeItem("il_zotero_key");
        }
        sendToZotero(state, uid, key, actStatus, e.currentTarget);
      });
    } catch {
      status.textContent = "Ocurrió un error al consultar las bases abiertas. Intenta de nuevo.";
    } finally {
      form.querySelector('button[type="submit"]').disabled = false;
    }
  });

  document.getElementById("tend-ejemplo").addEventListener("click", () => {
    form.q.value = "fotoelicitación";
    form.querySelectorAll('input[name="lang"]').forEach(c => { c.checked = false; });
    form.requestSubmit();
  });
})();

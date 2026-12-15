// Mi Librería local por correo + Grafo de citas interactivo (OpenAlex) · Investiga Lab
(function () {
  const STORAGE_KEY = "il_library_v1";
  const CONTACT = "investigium.lab@gmail.com";
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmt = n => Number(n || 0).toLocaleString("es-CO");

  // Reconstruye abstract desde abstract_inverted_index de OpenAlex
  function decodeAbstract(inv) {
    if (!inv || typeof inv !== "object") return "";
    const words = [];
    Object.entries(inv).forEach(([word, positions]) => {
      (positions || []).forEach(pos => { words[pos] = word; });
    });
    return words.filter(Boolean).join(" ");
  }

  function shortAuthorYear(work) {
    const first = (work.authors && work.authors[0]) || "Autor s. d.";
    const shortName = first.length > 24 ? first.slice(0, 22) + "…" : first;
    return `${shortName}, ${work.year || "s. f."}`;
  }

  function mapOpenAlexWork(r) {
    const doi = String(r.doi || "").replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").trim().toLowerCase();
    return {
      openalexId: (r.id || "").replace("https://openalex.org/", ""),
      title: r.display_name || r.title || "Sin título",
      authors: (r.authorships || []).map(a => a.author?.display_name).filter(Boolean),
      year: r.publication_year || "",
      citations: r.cited_by_count || 0,
      venue: r.primary_location?.source?.display_name || "",
      doi,
      url: r.doi || r.id || "",
      abstract: decodeAbstract(r.abstract_inverted_index),
      referencedWorks: (r.referenced_works || []).map(u => u.replace("https://openalex.org/", ""))
    };
  }

  // =========================================================
  // 1. MI LIBRERÍA LOCAL (asociada a correo en localStorage)
  // =========================================================
  const Library = {
    load() {
      try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
        if (raw && raw.profiles) return raw;
      } catch {}
      return { activeEmail: "", profiles: {} };
    },
    save(data) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    },
    getProfile(email) {
      const data = this.load();
      const key = (email || data.activeEmail || "local@investigador").trim().toLowerCase();
      if (!data.profiles[key]) {
        data.profiles[key] = { collections: ["Favoritos", "Por revisar"], items: [] };
        this.save(data);
      }
      return { data, key, profile: data.profiles[key] };
    },
    setEmail(email) {
      const clean = String(email || "").trim().toLowerCase();
      if (!clean || !clean.includes("@")) return false;
      const data = this.load();
      data.activeEmail = clean;
      if (!data.profiles[clean]) {
        data.profiles[clean] = { collections: ["Favoritos", "Por revisar"], items: [] };
      }
      // Migrar elementos guardados en sesión local anónima si existen
      const anon = data.profiles["local@investigador"];
      if (anon && anon.items.length) {
        const target = data.profiles[clean];
        (anon.collections || []).forEach(c => { if (!target.collections.includes(c)) target.collections.push(c); });
        anon.items.forEach(it => {
          if (!target.items.some(x => x.id === it.id && x.collection === it.collection)) target.items.push(it);
        });
        anon.items = [];
      }
      this.save(data);
      this.render();
      return true;
    },
    addCollection(name) {
      const clean = String(name || "").trim();
      if (!clean) return;
      const { data, key, profile } = this.getProfile();
      if (!profile.collections.includes(clean)) {
        profile.collections.push(clean);
        this.save(data);
      }
      this.render(clean);
    },
    addItem(work, collection) {
      const { data, profile } = this.getProfile();
      const col = collection || profile.collections[0] || "Favoritos";
      if (!profile.collections.includes(col)) profile.collections.push(col);
      const id = work.doi ? "doi:" + work.doi : "t:" + (work.title || "").toLowerCase().slice(0, 60);
      const exists = profile.items.find(i => i.id === id && i.collection === col);
      if (!exists) {
        profile.items.unshift({
          id,
          title: work.title || "Sin título",
          authors: work.authors || [],
          year: work.year || "",
          citations: work.citations || 0,
          venue: work.venue || "",
          doi: work.doi || "",
          url: work.url || "",
          abstract: work.abstract || "",
          openalexId: work.openalexId || "",
          collection: col,
          savedAt: new Date().toISOString().slice(0, 10)
        });
        this.save(data);
      }
      this.render(col);
      return !exists;
    },
    removeItem(id, collection) {
      const { data, profile } = this.getProfile();
      profile.items = profile.items.filter(i => !(i.id === id && i.collection === collection));
      this.save(data);
      this.render(collection);
    },
    exportJSON() {
      const { key, profile } = this.getProfile();
      const blob = new Blob([JSON.stringify({ email: key, ...profile }, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `libreria-${key.split("@")[0]}.json`;
      a.click();
    },
    exportRIS(items) {
      const lines = [];
      items.forEach(w => {
        lines.push("TY  - JOUR", `TI  - ${w.title}`);
        (w.authors || []).forEach(a => lines.push(`AU  - ${a}`));
        if (w.year) lines.push(`PY  - ${w.year}`);
        if (w.venue) lines.push(`JO  - ${w.venue}`);
        if (w.doi) lines.push(`DO  - ${w.doi}`);
        if (w.url) lines.push(`UR  - ${w.url}`);
        lines.push("ER  - ");
      });
      const blob = new Blob([lines.join("\r\n")], { type: "application/x-research-info-systems;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "mi-libreria-investigalab.ris";
      a.click();
    },
    render(activeCol) {
      const panel = document.getElementById("tend-lib-panel");
      const countBadge = document.getElementById("tend-lib-count");
      const { data, key, profile } = this.getProfile();
      if (countBadge) countBadge.textContent = String(profile.items.length);
      if (!panel) return;

      const selectedCol = activeCol || panel.dataset.col || "Todas";
      panel.dataset.col = selectedCol;
      const visibleItems = selectedCol === "Todas"
        ? profile.items
        : profile.items.filter(i => i.collection === selectedCol);

      panel.innerHTML = `
        <div class="lib-head">
          <div>
            <h4>Mi Librería local</h4>
            <p class="tend-note" style="margin:2px 0 0">Guardada en este navegador${data.activeEmail ? ` para <b>${esc(data.activeEmail)}</b>` : " (asocia tu correo para organizar y respaldar tus colecciones)"}.</p>
          </div>
          <form class="lib-email-form" id="lib-email-form">
            <label class="sr-only" for="lib-email-in">Tu correo</label>
            <input type="email" id="lib-email-in" placeholder="tu@correo.edu" value="${esc(data.activeEmail)}" required>
            <button type="submit" class="tend-act-btn">Usar correo</button>
          </form>
        </div>
        <div class="lib-cols">
          <button type="button" class="lib-col-btn ${selectedCol === "Todas" ? "on" : ""}" data-col="Todas">Todas (${profile.items.length})</button>
          ${profile.collections.map(c => {
            const n = profile.items.filter(i => i.collection === c).length;
            return `<button type="button" class="lib-col-btn ${selectedCol === c ? "on" : ""}" data-col="${esc(c)}">${esc(c)} (${n})</button>`;
          }).join("")}
          <button type="button" class="tend-link" id="lib-new-col">+ Nueva colección</button>
        </div>
        <div class="lib-list">
          ${visibleItems.length ? visibleItems.map(it => `
            <div class="lib-item">
              <div>
                <a href="${esc(it.url)}" target="_blank" rel="noopener">${esc(it.title)}</a>
                <div class="tend-meta">${esc((it.authors || []).slice(0, 2).join(", "))} · ${it.year || "s. f."} · ${fmt(it.citations)} citas · <em>${esc(it.collection)}</em></div>
              </div>
              <div class="lib-item-acts">
                <button type="button" class="tend-act-btn lib-graph-btn" data-id="${esc(it.id)}">Grafo</button>
                <button type="button" class="tend-link lib-del-btn" data-id="${esc(it.id)}" data-col="${esc(it.collection)}">Quitar</button>
              </div>
            </div>
          `).join("") : `<p class="tend-note">Aún no hay publicaciones guardadas en "${esc(selectedCol)}". Usa el botón <b>+ Guardar</b> en cualquier resultado o nodo del grafo.</p>`}
        </div>
        <div class="lib-foot">
          <button type="button" class="tend-act-btn" id="lib-exp-json">Respaldar (.json)</button>
          <button type="button" class="tend-act-btn" id="lib-exp-ris">Exportar Zotero (.ris)</button>
          <label class="tend-act-btn" style="cursor:pointer">Importar (.json)<input type="file" id="lib-imp-json" accept="application/json" hidden></label>
        </div>
      `;

      panel.querySelector("#lib-email-form").addEventListener("submit", e => {
        e.preventDefault();
        const val = panel.querySelector("#lib-email-in").value;
        this.setEmail(val);
      });
      panel.querySelectorAll(".lib-col-btn").forEach(b => b.addEventListener("click", () => this.render(b.dataset.col)));
      panel.querySelector("#lib-new-col").addEventListener("click", () => {
        const name = prompt("Nombre de la nueva colección (ej. Marco teórico, Metodología):");
        if (name) this.addCollection(name);
      });
      panel.querySelectorAll(".lib-del-btn").forEach(b => b.addEventListener("click", () => this.removeItem(b.dataset.id, b.dataset.col)));
      panel.querySelectorAll(".lib-graph-btn").forEach(b => b.addEventListener("click", () => {
        const item = profile.items.find(i => i.id === b.dataset.id);
        if (item) Graph.open(item);
      }));
      panel.querySelector("#lib-exp-json").addEventListener("click", () => this.exportJSON());
      panel.querySelector("#lib-exp-ris").addEventListener("click", () => this.exportRIS(visibleItems));
      panel.querySelector("#lib-imp-json").addEventListener("change", async e => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const imported = JSON.parse(await file.text());
          const { data: d, profile: p } = this.getProfile(imported.email);
          (imported.collections || []).forEach(c => { if (!p.collections.includes(c)) p.collections.push(c); });
          (imported.items || []).forEach(it => {
            if (!p.items.some(x => x.id === it.id && x.collection === it.collection)) p.items.push(it);
          });
          this.save(d);
          this.render();
        } catch {
          alert("El archivo JSON no tiene el formato de librería de Investiga Lab.");
        }
      });
    }
  };

  // =========================================================
  // 2. GRAFO DE CITAS INTERACTIVO (OpenAlex + Panel de detalle)
  // =========================================================
  const Graph = {
    density: 6, // 5 (Baja), 8 (Media), 12 (Alta)
    seed: null,
    nodes: [],
    edges: [],
    selectedId: null,

    async fetchJson(url) {
      const r = await fetch(url);
      if (!r.ok) throw new Error("red");
      return r.json();
    },

    async resolveSeed(work) {
      if (work.openalexId && work.referencedWorks) return work;
      const fields = "id,doi,display_name,publication_year,cited_by_count,authorships,primary_location,abstract_inverted_index,referenced_works";
      if (work.openalexId) {
        const d = await this.fetchJson(`https://api.openalex.org/works/${work.openalexId}?select=${fields}&mailto=${CONTACT}`);
        return mapOpenAlexWork(d);
      }
      if (work.doi) {
        const d = await this.fetchJson(`https://api.openalex.org/works/https://doi.org/${encodeURIComponent(work.doi)}?select=${fields}&mailto=${CONTACT}`);
        return mapOpenAlexWork(d);
      }
      const d = await this.fetchJson(`https://api.openalex.org/works?${new URLSearchParams({ search: work.title, per_page: 1, select: fields, mailto: CONTACT })}`);
      if (!d.results?.length) throw new Error("notfound");
      return mapOpenAlexWork(d.results[0]);
    },

    async open(work) {
      const host = document.getElementById("tend-graph-wrap");
      if (!host) return;
      host.hidden = false;
      host.scrollIntoView({ behavior: "smooth", block: "nearest" });
      host.innerHTML = `<div class="graph-loading">Construyendo grafo de citas para “${esc(work.title)}”…</div>`;

      try {
        const seed = await this.resolveSeed(work);
        const fields = "id,doi,display_name,publication_year,cited_by_count,authorships,primary_location,abstract_inverted_index";
        const limit = this.density;
        const refIds = (seed.referencedWorks || []).slice(0, limit);

        const [citingData, refsData] = await Promise.all([
          this.fetchJson(`https://api.openalex.org/works?${new URLSearchParams({ filter: `cites:${seed.openalexId}`, sort: "cited_by_count:desc", per_page: limit, select: fields, mailto: CONTACT })}`),
          refIds.length
            ? this.fetchJson(`https://api.openalex.org/works?${new URLSearchParams({ filter: `ids.openalex:${refIds.join("|")}`, per_page: limit, select: fields, mailto: CONTACT })}`)
            : Promise.resolve({ results: [] })
        ]);

        const citing = (citingData.results || []).map(r => ({ ...mapOpenAlexWork(r), role: "citing" }));
        const refs = (refsData.results || []).map(r => ({ ...mapOpenAlexWork(r), role: "cited" }));

        this.seed = { ...seed, role: "seed" };
        const nodeMap = new Map();
        nodeMap.set(this.seed.openalexId, this.seed);
        refs.forEach(n => { if (!nodeMap.has(n.openalexId)) nodeMap.set(n.openalexId, n); });
        citing.forEach(n => { if (!nodeMap.has(n.openalexId)) nodeMap.set(n.openalexId, n); });

        this.nodes = [...nodeMap.values()];
        this.edges = [
          ...refs.map(r => ({ from: this.seed.openalexId, to: r.openalexId })),
          ...citing.map(c => ({ from: c.openalexId, to: this.seed.openalexId }))
        ];
        this.selectedId = this.seed.openalexId;
        this.render();
      } catch {
        host.innerHTML = `<div class="graph-loading">No encontramos suficientes relaciones de cita en OpenAlex para este documento. <button type="button" class="tend-link" id="graph-close-err">Cerrar</button></div>`;
        host.querySelector("#graph-close-err")?.addEventListener("click", () => { host.hidden = true; });
      }
    },

    layoutNodes() {
      const W = 760, H = 440, cx = W / 2, cy = H / 2;
      const refs = this.nodes.filter(n => n.role === "cited");
      const citing = this.nodes.filter(n => n.role === "citing");
      const placed = [];

      const seed = this.nodes.find(n => n.role === "seed");
      if (seed) placed.push({ ...seed, x: cx, y: cy, r: 16 });

      // Referencias citadas (arco izquierdo / superior)
      refs.forEach((n, i) => {
        const span = Math.PI * 1.15;
        const angle = Math.PI - span / 2 + (refs.length > 1 ? (i / (refs.length - 1)) * span : span / 2);
        const rad = 145 + (i % 2) * 42;
        placed.push({ ...n, x: cx + Math.cos(angle) * rad * 1.3, y: cy + Math.sin(angle) * rad * 0.95, r: Math.min(14, Math.max(7, 6 + Math.log10((n.citations || 1) + 1) * 2.5)) });
      });

      // Artículos que citan a la semilla (arco derecho)
      citing.forEach((n, i) => {
        const span = Math.PI * 1.15;
        const angle = -span / 2 + (citing.length > 1 ? (i / (citing.length - 1)) * span : span / 2);
        const rad = 145 + (i % 2) * 42;
        placed.push({ ...n, x: cx + Math.cos(angle) * rad * 1.3, y: cy + Math.sin(angle) * rad * 0.95, r: Math.min(14, Math.max(7, 6 + Math.log10((n.citations || 1) + 1) * 2.5)) });
      });

      return { W, H, placed };
    },

    render() {
      const host = document.getElementById("tend-graph-wrap");
      if (!host) return;
      const { W, H, placed } = this.layoutNodes();
      const posMap = new Map(placed.map(n => [n.openalexId, n]));
      const active = this.nodes.find(n => n.openalexId === this.selectedId) || this.seed;
      const { profile } = Library.getProfile();

      const COLORS = { seed: "#0B5D56", citing: "#5B47B8", cited: "#6D8B89" };
      const edgesSvg = this.edges.map(e => {
        const a = posMap.get(e.from), b = posMap.get(e.to);
        if (!a || !b) return "";
        const dx = b.x - a.x, dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        const x1 = a.x + (dx / dist) * (a.r + 2);
        const y1 = a.y + (dy / dist) * (a.r + 2);
        const x2 = b.x - (dx / dist) * (b.r + 6);
        const y2 = b.y - (dy / dist) * (b.r + 6);
        const mx = (x1 + x2) / 2 - dy * 0.12;
        const my = (y1 + y2) / 2 + dx * 0.12;
        return `<path d="M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" class="g-edge" marker-end="url(#g-arrow)"/>`;
      }).join("");

      const nodesSvg = placed.map(n => {
        const isSel = n.openalexId === active?.openalexId;
        const label = shortAuthorYear(n);
        return `<g class="g-node ${isSel ? "sel" : ""}" data-oid="${esc(n.openalexId)}" tabindex="0" role="button" aria-label="${esc(n.title)}">
          <circle cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="${n.r.toFixed(1)}" fill="${COLORS[n.role] || COLORS.cited}" />
          <text x="${n.x.toFixed(1)}" y="${(n.y + n.r + 13).toFixed(1)}" text-anchor="middle">${esc(label)}</text>
        </g>`;
      }).join("");

      host.innerHTML = `
        <div class="graph-shell">
          <div class="graph-toolbar">
            <div class="graph-title"><strong>Grafo de citas</strong> · ${this.nodes.length} nodos</div>
            <div class="graph-controls">
              <label>Densidad:
                <select id="graph-density">
                  <option value="5" ${this.density === 5 ? "selected" : ""}>Baja</option>
                  <option value="8" ${this.density === 8 ? "selected" : ""}>Media</option>
                  <option value="12" ${this.density === 12 ? "selected" : ""}>Alta</option>
                </select>
              </label>
              <button type="button" class="tend-act-btn" id="graph-clear">Cerrar grafo</button>
            </div>
          </div>
          <div class="graph-body">
            <div class="graph-canvas">
              <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafo interactivo de citas">
                <defs>
                  <marker id="g-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#8C9694"/>
                  </marker>
                </defs>
                ${edgesSvg}
                ${nodesSvg}
              </svg>
              <div class="graph-legend">
                <span><i style="background:${COLORS.seed}"></i> Semilla</span>
                <span><i style="background:${COLORS.cited}"></i> Referencias citadas</span>
                <span><i style="background:${COLORS.citing}"></i> Artículos que citan</span>
              </div>
            </div>
            <aside class="graph-detail" aria-live="polite">
              <span class="tend-source-tag" style="margin:0 0 6px;display:inline-block">${active.role === "seed" ? "Semilla" : active.role === "citing" ? "Cita a la semilla" : "Referencia citada"}</span>
              <h5>${esc(active.title)}</h5>
              <p class="tend-meta" style="white-space:normal;margin:6px 0">${esc((active.authors || []).slice(0, 5).join(", "))}${active.authors?.length > 5 ? " et al." : ""}</p>
              <p class="tend-meta" style="white-space:normal;margin:4px 0">${active.venue ? esc(active.venue) + " · " : ""}${active.year || "s. f."} · <b>${fmt(active.citations)} citas</b></p>
              ${active.doi ? `<p class="tend-meta" style="margin:4px 0">DOI: <a href="https://doi.org/${esc(active.doi)}" target="_blank" rel="noopener">${esc(active.doi)}</a></p>` : ""}
              <p class="graph-abs">${active.abstract ? esc(active.abstract.slice(0, 520)) + (active.abstract.length > 520 ? "…" : "") : "Resumen no disponible en abierto para este registro."}</p>
              <div class="graph-detail-acts">
                <select id="graph-col-sel">${profile.collections.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}</select>
                <button type="button" class="tend-act-btn" id="graph-save-lib">+ Guardar en Librería</button>
                ${active.openalexId !== this.seed?.openalexId ? `<button type="button" class="tend-act-btn" id="graph-expand">Expandir desde aquí</button>` : ""}
                <a class="tend-act-btn" href="${esc(active.url)}" target="_blank" rel="noopener">Abrir texto ↗</a>
              </div>
              <p class="tend-act-status" id="graph-det-msg"></p>
            </aside>
          </div>
        </div>
      `;

      host.querySelector("#graph-clear").addEventListener("click", () => { host.hidden = true; });
      host.querySelector("#graph-density").addEventListener("change", e => {
        this.density = Number(e.target.value);
        if (this.seed) this.open(this.seed);
      });
      host.querySelectorAll(".g-node").forEach(g => {
        const pick = () => { this.selectedId = g.dataset.oid; this.render(); };
        g.addEventListener("click", pick);
        g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
      });
      host.querySelector("#graph-save-lib")?.addEventListener("click", () => {
        const col = host.querySelector("#graph-col-sel").value;
        const added = Library.addItem(active, col);
        host.querySelector("#graph-det-msg").textContent = added ? `Guardado en "${col}".` : `Ya estaba guardado en "${col}".`;
      });
      host.querySelector("#graph-expand")?.addEventListener("click", () => this.open(active));
    }
  };

  window.InvestigaLabTools = { Library, Graph };
})();

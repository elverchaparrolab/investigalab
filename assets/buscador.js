// Buscador de literatura académica · Investiga Lab. Consulta fuentes abiertas desde el navegador, sin servidor propio.
(function () {
  const $ = id => document.getElementById(id), form = $("bus-form");
  if (!form) return;
  // Servicio que guarda la clave de OpenAlex, ordena y resume. Vacío en producción hasta que se publique: sin él, el buscador sigue funcionando.
  const SERVICIO = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? "http://127.0.0.1:7860" : "";
  const limite = ms => { if (AbortSignal.timeout) return AbortSignal.timeout(ms); const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
  let vivo = false;
  async function pedir(nombre, datos, ms = 180000) {
    const señal = limite(ms), base = `${SERVICIO}/gradio_api/call/${nombre}`;
    const r = await fetch(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data: datos }), signal: señal });
    if (!r.ok) throw new Error("no respondió");
    const t = await (await fetch(`${base}/${(await r.json()).event_id}`, { signal: señal })).text();
    const ok = t.match(/event: complete\ndata: (.*)/);
    if (ok) return JSON.parse(ok[1])[0];
    let m = ""; try { m = JSON.parse(t.match(/event: error\ndata: (.*)/)[1])?.error || ""; } catch { /* sin detalle */ }
    throw new Error(m || "no respondió");
  }
  const despierto = SERVICIO ? fetch(SERVICIO + "/gradio_api/info", { signal: limite(6000) }).then(r => { vivo = r.ok; }).catch(() => {}) : Promise.resolve();
  const MAIL = "investigium.lab@gmail.com", N = 50, K = 60;
  const LAT = "AR BO BR CL CO CR CU DO EC SV GT HN MX NI PA PY PE PR UY VE".split(" ");
  const LATN = /argentina|bolivia|bra[sz]il|chile|colombia|costa rica|cuba|dominicana|ecuador|salvador|guatemala|honduras|m[eé]xico|nicaragua|panam[aá]|paraguay|per[uú]|uruguay|venezuela/i;
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const txt = s => { const d = new DOMParser().parseFromString(String(s ?? ""), "text/html"); return d.body.textContent.replace(/\s+/g, " ").trim(); };
  const url = u => /^https?:\/\//i.test(u || "") ? u : "";
  const doi = d => String(d || "").replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:)/i, "").trim().toLowerCase();
  const llano = t => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const get = async (u, otra = true) => { const r = await fetch(u, { signal: limite(35000) }); if (r.status >= 500 && otra) { await new Promise(s => setTimeout(s, 1200)); return get(u, false); } if (!r.ok) throw new Error(r.status === 429 ? "límite de uso alcanzado; intenta más tarde" : "no respondió"); return r.json(); };
  const VACIAS = new Set("el la los las un una de del en y o a con por para que como se su sobre entre the of in and or to for on with what how does cómo qué cuál es son qué usa usan utiliza papel cumple influye existe hay tiene puede hace entre sobre desde hasta ser".split(" "));
  const BOOL = /\b(AND|OR|NOT)\b/;
  const claves = q => BOOL.test(q) ? q : q.replace(/[¿?¡!,;:]/g, " ").split(/\s+/).filter(w => w && !VACIAS.has(w.toLowerCase())).join(" ") || q;

  // ---- Categorías: cada fuente usa sus propios códigos; aquí se unifican. "otros" es todo lo que no está en la lista. ----
  const HOY = new Date().getFullYear();
  const IDIOMAS = { es: "Español", en: "Inglés", pt: "Portugués", de: "Alemán", fr: "Francés", otros: "Otros idiomas" };
  const LR_LANG = { es: ["spa", "esp"], en: ["eng"], pt: ["por"], de: ["deu", "ger"], fr: ["fra", "fre"] };
  const TIPOS = {
    articulo: { n: "Artículo", oa: ["article"], lr: ["article"], cr: ["journal-article"] },
    revision: { n: "Artículo de revisión", oa: ["review"] },
    preprint: { n: "Preprint", oa: ["preprint"], cr: ["posted-content"] },
    libro: { n: "Libro", oa: ["book"], lr: ["book"], cr: ["book", "monograph", "edited-book", "reference-book"] },
    capitulo: { n: "Capítulo de libro", oa: ["book-chapter"], lr: ["bookPart"], cr: ["book-chapter", "book-section", "book-part"] },
    tesis: { n: "Tesis", oa: ["dissertation"], lr: ["masterThesis", "doctoralThesis", "bachelorThesis"], cr: ["dissertation"] },
    ponencia: { n: "Ponencia", oa: ["conference-paper", "conference-abstract"], cr: ["proceedings-article"] },
    informe: { n: "Informe", oa: ["report"], lr: ["report"], cr: ["report"] },
    resena: { n: "Reseña de libro", oa: ["book-review"] },
    datos: { n: "Conjunto de datos", oa: ["dataset"], lr: ["dataset"], cr: ["dataset"] },
    otros: { n: "Otros" }
  };
  // Áreas de OpenAlex (código) y su equivalente en la clasificación de revistas de DOAJ.
  const AREAS = {
    "Ciencias sociales, artes y humanidades": { 12: ["Artes y humanidades", "Philosophy. Psychology. Religion|Auxiliary sciences of history|History (General) and history of Europe|History America|Music and books on Music|Fine Arts|Arts in general|Language and Literature"], 33: ["Ciencias sociales y educación", "Social Sciences|Political science|Law|Education|Geography. Anthropology. Recreation|Bibliography. Library science. Information resources"], 32: ["Psicología", "Psychology"], 20: ["Economía y finanzas", "Economics as a science|Economic theory. Demography|Finance"], 14: ["Administración y negocios", "Business|Commerce"], 18: ["Ciencias de la decisión"] },
    "Ciencias de la salud": { 27: ["Medicina", "Medicine"], 29: ["Enfermería", "Nursing"], 36: ["Profesiones de la salud", "Public aspects of medicine"], 35: ["Odontología", "Dentistry"], 34: ["Veterinaria", "Veterinary medicine"] },
    "Ciencias de la vida": { 11: ["Agricultura y biología", "Agriculture|Biology (General)"], 13: ["Bioquímica y genética", "Biochemistry"], 24: ["Inmunología y microbiología", "Microbiology|Immunologic diseases. Allergy"], 28: ["Neurociencia", "Neurosciences. Biological psychiatry. Neuropsychiatry"], 30: ["Farmacología", "Pharmacy and materia medica"] },
    "Ciencias exactas, ingeniería y ambiente": { 17: ["Computación", "Electronic computers. Computer science"], 22: ["Ingeniería", "Engineering (General). Civil engineering (General)"], 23: ["Ciencias ambientales", "Environmental sciences"], 26: ["Matemáticas", "Mathematics"], 31: ["Física y astronomía", "Physics|Astronomy"], 16: ["Química", "Chemistry"], 15: ["Ingeniería química", "Chemical technology"], 25: ["Ciencia de materiales", "Materials of engineering and construction. Mechanics of materials"], 19: ["Ciencias de la Tierra", "Geology"], 21: ["Energía", "Energy industries. Energy policy. Fuel trade"] }
  };
  const AREA = Object.assign({}, ...Object.values(AREAS));
  const tipoDe = (campo, v) => Object.keys(TIPOS).find(k => TIPOS[k][campo]?.includes(v)) || "otros";
  const cod = c => { c = String(c || "").toLowerCase(); return Object.keys(LR_LANG).find(k => k === c || LR_LANG[k].includes(c)) || c; };
  const idioma = c => c in IDIOMAS ? c : "otros";
  const nombres = window.Intl?.DisplayNames ? new Intl.DisplayNames(["es"], { type: "language", fallback: "none" }) : { of: () => "" };
  const lengua = c => { try { return c && c !== "und" ? nombres.of(c) || "" : ""; } catch { return ""; } };
  // Lista elegida → valores de la fuente. Con "otros" se pide lo contrario: todo menos lo que quedó sin marcar.
  const valores = (elegidos, mapa) => {
    if (!elegidos.length) return null;
    const no = elegidos.includes("otros"), v = Object.keys(mapa).filter(k => k !== "otros" && (no ? !elegidos.includes(k) : elegidos.includes(k))).flatMap(k => mapa[k] || []);
    return no && !v.length ? null : { no, v };
  };
  const mapaTipos = c => Object.fromEntries(Object.entries(TIPOS).map(([k, t]) => [k, t[c]]));
  const DOS = Object.fromEntries(Object.keys(LR_LANG).map(k => [k, [k]]));
  const filtroOA = (o, sem) => {
    const f = [], l = valores(o.id, DOS), t = valores(o.tip, mapaTipos("oa")), uno = (c, x) => x && f.push(`${c}:${x.no ? "!" : ""}${x.v.join("|")}`);
    if (o.d || o.h) f.push(`publication_year:${o.d || 1000}-${o.h || HOY + 1}`);
    uno("language", l); uno("type", t); if (o.oa) f.push("is_oa:true");
    // La búsqueda por sentido no admite país ni área: se filtran al recibir los resultados.
    if (!sem) { if (o.lat) f.push("authorships.institutions.country_code:" + LAT.join("|")); if (o.area.length) f.push("primary_topic.field.id:" + o.area.join("|")); }
    return f.join(",");
  };
  // Motivo por el que una fuente no puede cumplir el filtro; en ese caso no se consulta.
  const omite = (k, o) => {
    if (o.area.length && (k === "lareferencia" || k === "crossref")) return "no clasifica por área";
    if (k === "doaj" && o.tip.length && !o.tip.includes("articulo")) return "solo tiene artículos";
    if (k === "doaj" && o.area.length && !o.area.some(a => AREA[a][1])) return "no tiene esa área";
    if (k === "lareferencia" && o.tip.length && !o.tip.some(t => TIPOS[t].lr)) return "no distingue ese tipo";
    if (k === "crossref" && o.tip.length && !o.tip.includes("otros") && !o.tip.some(t => TIPOS[t].cr)) return "no distingue ese tipo";
    if (k === "crossref" && (o.id.length || o.lat || o.oa)) return "no informa idioma, región ni acceso";
    return "";
  };
  const pasa = (w, o) => (!o.d || w.year >= o.d) && (!o.h || (w.year && w.year <= o.h)) && (!o.id.length || (w.langs?.length ? w.langs.some(l => o.id.includes(l)) : o.id.includes("otros"))) && (!o.tip.length || o.tip.includes(w.tipo)) && (!o.area.length || w.areaOk || o.area.includes(w.area));

  // Las fuentes que exigen todas las palabras dan cero con preguntas largas: se reintenta con los términos más largos, en su orden.
  const reintentar = (f, usados = new Map()) => async (q, o) => {
    if (BOOL.test(q)) return f(q, o);
    if (o.p > 1) return f(usados.get(q) || claves(q), o);
    let l = claves(q).split(" "), buena = l.join(" "), r = await f(l.join(" "), o);
    for (const n of [4, 3, 2]) { if (r.length >= 3 || l.length <= n) continue; const k = [...l].sort((a, b) => b.length - a.length).slice(0, n); l = l.filter(w => k.includes(w)); const m = await f(l.join(" "), o); if (m.length > r.length) { r = m; buena = l.join(" "); } }
    usados.set(q, buena); return r;
  };
  function abstracto(inv) { const w = []; Object.entries(inv || {}).forEach(([k, ps]) => ps.forEach(p => { w[p] = k; })); return w.filter(Boolean).join(" "); }
  function oa(semantica) {
    return async (q, o) => {
      if (semantica && o.p > 1) return []; // la búsqueda por sentido entrega un solo bloque
      const f = filtroOA(o, semantica);
      const p = { [semantica ? "search.semantic" : "search"]: semantica ? q : claves(q), per_page: N, page: o.p || 1, mailto: MAIL, select: "id,doi,display_name,publication_year,cited_by_count,authorships,primary_location,open_access,abstract_inverted_index,referenced_works,is_retracted,type,language,primary_topic" };
      if (f) p.filter = f;
      // Primero directo: cada visitante usa su propio cupo gratuito. La clave del servicio queda para cuando ese cupo se agota.
      let crudo;
      try { crudo = (await get("https://api.openalex.org/works?" + new URLSearchParams(p))).results || []; }
      catch (e) { if (!vivo || o.p > 1) throw e; crudo = await pedir("openalex", [semantica ? q : claves(q), semantica, f], 30000); }
      return crudo.map(r => {
        const pais = [...new Set((r.authorships || []).flatMap(a => a.countries || []))];
        return { title: txt(r.display_name), authors: (r.authorships || []).map(a => a.author?.display_name).filter(Boolean), year: r.publication_year, citations: r.cited_by_count, venue: r.primary_location?.source?.display_name || "", editorial: r.primary_location?.source?.host_organization_name || "", doi: doi(r.doi), url: url(r.doi) || url(r.id), pdf: url(r.open_access?.oa_url), oa: !!r.open_access?.is_oa, abstract: txt(abstracto(r.abstract_inverted_index)), refs: r.referenced_works || [], openalexId: String(r.id).split("/").pop(), lat: pais.some(c => LAT.includes(c)), tipo: tipoDe("oa", r.type), lang: r.language || "", langs: r.language ? [idioma(r.language)] : [], area: String(r.primary_topic?.field?.id || "").split("/").pop(), retracted: !!r.is_retracted };
      });
    };
  }
  const FUENTES = {
    tema: { n: "OpenAlex (por palabras)", on: 1, q: oa(false) },
    sentido: { n: "OpenAlex (por significado)", on: 1, q: oa(true) },
    lareferencia: { n: "LA Referencia", on: 1, q: reintentar(async (q, o) => {
      const p = new URLSearchParams({ lookfor: claves(q), limit: N, page: o.p || 1 });
      const fl = (c, x) => x && x.v.forEach(v => p.append("filter[]", `${x.no ? "-" : "~"}${c}:"${v}"`));
      if (o.d || o.h) p.append("filter[]", `publishDate:[${o.d || 1000} TO ${o.h || HOY + 1}]`);
      fl("language", valores(o.id, LR_LANG)); fl("format", valores(o.tip, mapaTipos("lr")));
      ["id", "title", "authors", "publicationDates", "urls", "summary", "formats", "languages", "rawData"].forEach(f => p.append("field[]", f));
      return ((await get("https://buscador.lareferencia.info/api/v1/search?" + p)).records || []).map(r => {
        const pais = r.rawData?.network_name_str || "", links = (r.urls || []).map(u => url(u.url)).filter(Boolean), d = links.find(u => /doi\.org/.test(u));
        return { title: txt(r.title), authors: Object.keys(r.authors?.primary || {}), year: parseInt(r.publicationDates?.[0], 10) || "", venue: pais ? "Repositorio · " + pais : "Repositorio", doi: doi(d), url: links[0] || "https://buscador.lareferencia.info/Record/" + encodeURIComponent(r.id), oa: true, abstract: txt(r.summary?.[0]), lat: LATN.test(pais), tipo: tipoDe("lr", r.formats?.[0]), lang: cod(r.languages?.[0]), langs: (r.languages || []).map(l => idioma(cod(l))) };
      });
    }) },
    doaj: { n: "DOAJ", on: 1, q: reintentar(async (q, o) => {
      const l = valores(o.id, DOS), c = [...new Set(o.area.flatMap(a => (AREA[a][1] || "").split("|")).filter(Boolean))], y = [`(${claves(q).replace(/[\\/^~*[\]{}]/g, " ")})`];
      if (o.d || o.h) y.push(`bibjson.year:[${o.d || 1000} TO ${o.h || HOY + 1}]`);
      if (l && !l.no) y.push(`bibjson.journal.language:(${l.v.map(v => v.toUpperCase()).join(" OR ")})`);
      if (c.length) y.push(`index.classification:(${c.map(t => `"${t}"`).join(" OR ")})`);
      return ((await get(`https://doaj.org/api/search/articles/${encodeURIComponent(y.join(" AND "))}?pageSize=${N}&page=${o.p || 1}`)).results || []).map(r => {
        const b = r.bibjson || {}, d = doi((b.identifier || []).find(i => i.type === "doi")?.id), u = url((b.link || [])[0]?.url), ls = (b.journal?.language || []).map(cod);
        // DOAJ informa los idiomas de la revista, no los del artículo: solo se muestra cuando la revista publica en uno.
        return { title: txt(b.title), authors: (b.author || []).map(a => a.name).filter(Boolean), year: Number(b.year) || "", venue: b.journal?.title || "", doi: d, url: d ? "https://doi.org/" + d : u, pdf: u, oa: true, abstract: txt(b.abstract), lat: LAT.includes(b.journal?.country), tipo: "articulo", lang: ls.length === 1 ? ls[0] : "", langs: ls.map(idioma), areaOk: true };
      });
    }) },
    crossref: { n: "Crossref", on: 0, q: async (q, o) => {
      const f = [], t = valores(o.tip, mapaTipos("cr")), p = { query: claves(q), rows: N, offset: N * ((o.p || 1) - 1), mailto: MAIL };
      if (o.d) f.push("from-pub-date:" + o.d); if (o.h) f.push("until-pub-date:" + o.h); if (t && !t.no) t.v.forEach(v => f.push("type:" + v));
      if (f.length) p.filter = f.join(",");
      return ((await get("https://api.crossref.org/works?" + new URLSearchParams(p))).message?.items || []).filter(r => r.title?.[0]).map(r => ({ title: txt(r.title[0]), authors: (r.author || []).map(a => [a.given, a.family].filter(Boolean).join(" ")), year: r.issued?.["date-parts"]?.[0]?.[0] || "", citations: r["is-referenced-by-count"], venue: txt(r["container-title"]?.[0]), doi: doi(r.DOI), url: "https://doi.org/" + doi(r.DOI), abstract: txt(r.abstract), tipo: r.type === "posted-content" && r.subtype !== "preprint" ? "otros" : tipoDe("cr", r.type), lang: cod(r.language), langs: r.language ? [idioma(cod(r.language))] : [] }));
    } }
  };
  const casillas = (n, l) => l.map(([k, t]) => `<label><input type="checkbox" name="${n}" value="${k}"> ${t}</label>`).join("");
  $("bus-id").innerHTML = casillas("id", Object.entries(IDIOMAS));
  $("bus-tip").innerHTML = casillas("tip", Object.entries(TIPOS).map(([k, t]) => [k, t.n]));
  $("bus-area").innerHTML = Object.entries(AREAS).map(([g, l]) => `<div role="group" aria-label="${g}"><p>${g}</p>${casillas("area", Object.entries(l).map(([k, v]) => [k, v[0]]).sort((a, b) => a[1].localeCompare(b[1], "es")))}</div>`).join("");
  // El año más reciente sale del reloj del visitante: la lista se actualiza sola cada enero.
  const anos = Array.from({ length: HOY - 1949 }, (_, i) => `<option>${HOY - i}</option>`).join("");
  $("bus-d").innerHTML = $("bus-h").innerHTML = `<option value="">Cualquier año</option>${anos}`;
  $("bus-src").innerHTML = Object.entries(FUENTES).map(([k, f]) => `<label><input type="checkbox" value="${k}" ${f.on ? "checked" : ""}> ${f.n}</label>`).join("");

  // Fusión por rango recíproco: suma 1/(60 + posición) por cada fuente que trae el texto.
  function unir(listas) {
    const out = [], porDoi = new Map(), porTit = new Map();
    listas.forEach(({ k, items }) => items.forEach((it, i) => {
      if (!it.title) return;
      const t = llano(it.title); let w = it.doi && porDoi.get(it.doi);
      if (!w && t.length > 25) { const c = porTit.get(t); if (c && (!c.doi || !it.doi) && (!c.year || !it.year || Math.abs(c.year - it.year) <= 1)) w = c; }
      if (!w) { w = { refs: [], ...it, src: {}, score: 0 }; out.push(w); }
      else for (const c of ["doi", "year", "venue", "pdf", "openalexId", "abstract", "tipo", "lang", "area", "editorial"]) if (!w[c] && it[c]) w[c] = it[c];
      if (it.refs?.length && !w.refs.length) w.refs = it.refs;
      if (it.citations != null) w.citations = Math.max(w.citations || 0, it.citations);
      w.oa = w.oa || it.oa; w.lat = w.lat || it.lat; w.retracted = w.retracted || it.retracted;
      if (!(k in w.src)) { w.src[k] = i + 1; w.score += 1 / (K + i + 1); }
      if (w.doi) porDoi.set(w.doi, w); if (!porTit.has(t)) porTit.set(t, w);
    }));
    return out;
  }

  let todo = [], vista = "lista", sel = new Set(), foco = 0, turno = 0, consulta = "", celdas = new Map(), ocupado = false;
  const paquete = l => l.map(w => ({ titulo: w.title, resumen: w.abstract || "" }));
  const conResumen = () => elegidos().filter(w => (w.abstract || "").length > 80 && !w.retracted).slice(0, 8);
  const orden = () => { const o = $("bus-ord").value, v = w => o === "score" ? (w.rel ?? -1) : (w[o] || 0); return [...todo].sort((a, b) => v(b) - v(a) || b.score - a.score); };
  const elegidos = () => { const l = orden(), s = l.filter(w => sel.has(w.i)); return s.length ? s : l; };
  const item = w => `<article class="bus-it"><label class="bus-sel"><input type="checkbox" data-i="${w.i}" ${sel.has(w.i) ? "checked" : ""} aria-label="Elegir: ${esc(w.title)}"></label><div class="bus-txt">
    <h2><a href="${esc(w.url)}" target="_blank" rel="noopener noreferrer">${esc(w.title)}</a></h2>
    <p class="bus-meta">${w.tipo ? TIPOS[w.tipo].n + " · " : ""}${esc(w.authors.slice(0, 4).join(", "))}${w.authors.length > 4 ? " y otros" : ""}${w.authors.length ? " · " : ""}${w.year || "s. f."}${w.venue ? " · " + esc(w.venue) : ""}${lengua(w.lang) ? " · " + lengua(w.lang) : ""}${w.citations != null ? " · " + w.citations.toLocaleString("es-CO") + " citas" : ""}${w.retracted ? " · RETRACTADO" : ""}</p>
    ${w.abstract ? `<details><summary>Resumen</summary>${esc(w.abstract)}</details>` : `<p class="bus-why">Sin resumen disponible en estas fuentes.</p>`}</div>
    <div class="bus-lado">${acceso(w)}<p class="bus-why">Aparece en ${Object.entries(w.src).map(([k, p]) => `${FUENTES[k].n}, puesto ${p}`).join("; ")}</p></div></article>`;

  // ---- Acceso institucional ----
  // El buscador muestra el registro; el texto de suscripción se abre en el sitio de la editorial con la sesión de la biblioteca de cada persona.
  const BIB = "investigalab-biblioteca";
  let prefijo = ""; try { prefijo = localStorage.getItem(BIB) || ""; } catch { /* navegación privada */ }
  function leerPrefijo(t) {
    t = t.trim(); if (!t) return "";
    let u; try { u = new URL(/^https?:\/\//i.test(t) ? t : "https://" + t); } catch { return null; }
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes(".") || u.username) return null;
    const m = t.match(/^(.*[?&]q?url=)/i); // si pegan un enlace completo de su biblioteca, se conserva solo el comienzo
    return m ? (/^https?:/i.test(m[1]) ? m[1] : "https://" + m[1]) : u.origin + "/login?url=";
  }
  const conBiblioteca = u => prefijo ? prefijo + (/qurl=$/i.test(prefijo) ? encodeURIComponent(u) : u) : u;
  const scholar = q => "https://scholar.google.com/scholar?hl=es&q=" + encodeURIComponent(q);
  const acceso = w => {
    const x = (u, t) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${t}</a>`;
    if (w.pdf) return `<p class="bus-acc1">${x(w.pdf, "Leer texto completo")}</p>`;
    if (w.oa) return `<p class="bus-acc1">${x(w.url, "Abrir en la fuente")}</p>`;
    return `<p class="bus-why">Puede requerir suscripción${w.editorial ? ` (${esc(w.editorial)})` : ""}</p><p class="bus-acc1">${prefijo ? x(conBiblioteca(w.doi ? "https://doi.org/" + w.doi : w.url), "Abrir con mi biblioteca") : `<button type="button" class="bus-l" data-bib>Abrir con mi biblioteca</button>`}<br>${x(scholar(`"${w.title}"`), "Buscar en Google Académico")}</p>`;
  };
  // La misma búsqueda escrita con la sintaxis de cada base, para pegarla allá.
  function ecuaciones(o) {
    const base = o.pal || claves(o.preg), k = BOOL.test(base) ? base : (/,/.test(base) ? base.split(",") : claves(base).split(" ")).map(t => t.trim().replace(/"/g, "")).filter(Boolean).map(t => / /.test(t) ? `"${t}"` : t).join(" AND ");
    const ING = { es: "Spanish", en: "English", pt: "Portuguese", de: "German", fr: "French" }, id = o.id.includes("otros") ? [] : o.id.map(c => ING[c]);
    const SC = { articulo: ["ar"], revision: ["re"], libro: ["bk"], capitulo: ["ch"], ponencia: ["cp"] }, WS = { articulo: ["Article"], revision: ["Review"], libro: ["Book"], capitulo: ["Book Chapter"], ponencia: ["Proceedings Paper"] };
    const tipos = m => o.tip.length && o.tip.every(t => m[t]) ? o.tip.flatMap(t => m[t]) : [];
    const sc = tipos(SC), ws = tipos(WS);
    return [
      ["Scopus", "https://www.scopus.com/", [`TITLE-ABS-KEY(${k})`, o.d && `PUBYEAR > ${o.d - 1}`, o.h && `PUBYEAR < ${o.h + 1}`, id.length && `(${id.map(l => `LANGUAGE(${l.toLowerCase()})`).join(" OR ")})`, sc.length && `(${sc.map(t => `DOCTYPE(${t})`).join(" OR ")})`].filter(Boolean).join(" AND ")],
      ["Web of Science", "https://www.webofscience.com/", [`TS=(${k})`, (o.d || o.h) && `PY=(${o.d || 1900}-${o.h || HOY})`, id.length && `LA=(${id.join(" OR ")})`, ws.length && `DT=(${ws.map(t => / /.test(t) ? `"${t}"` : t).join(" OR ")})`].filter(Boolean).join(" AND ")],
      ["EBSCO, ProQuest, JSTOR y otras", "", k],
      ["Google Académico", scholar(k.replace(/ AND /g, " ")) + (o.d ? "&as_ylo=" + o.d : "") + (o.h ? "&as_yhi=" + o.h : ""), ""]
    ];
  }
  const bases = o => `<p>Scopus, Web of Science y las demás bases de suscripción se consultan con tu acceso institucional. Copia la búsqueda y pégala en la búsqueda avanzada de cada base.</p>${ecuaciones(o).map(([n, u, e], i) => `<div class="bus-base"><h3>${n}</h3>${e ? `<code id="bus-e${i}">${esc(e)}</code>` : ""}<p>${e ? `<button type="button" class="bus-l" data-copia="bus-e${i}">Copiar búsqueda</button> ` : ""}${u ? `<a href="${esc(e ? conBiblioteca(u) : u)}" target="_blank" rel="noopener noreferrer">Abrir ${n}</a>` : ""}</p></div>`).join("")}<p>${prefijo ? `Tu biblioteca: ${esc(new URL(prefijo).hostname)}. ` : ""}<button type="button" class="bus-l" data-bib>${prefijo ? "Cambiar mi biblioteca" : "Configurar mi biblioteca"}</button></p>`;

  // Copia literal la primera frase del resumen que contiene la señal; no interpreta ni completa.
  const SENAL = {
    Propósito: /objetivo|prop[oó]sito|busca |pretende|analiza|examina|explora|\baims?\b|purpose|objective|examines|explores|investigates|this (paper|article|study)/i,
    Método: /metodolog|m[eé]todo|entrevista|etnograf|cualitativ|cuantitativ|encuesta|estudio de caso|revisi[oó]n (sistem|bibl|docum)|corpus|muestra|method|interview|qualitative|quantitative|survey|case study|sample|ethnograph/i,
    Resultado: /resultado|hallazgo|conclu|evidenci|se encontr|muestra que|revela|results?\b|findings|conclude|we (find|found|show)|reveals|suggests? that/i
  };
  const frase = (a, re) => (a.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) || []).map(s => s.trim()).find(s => s.length > 30 && re.test(s)) || "";

  function tabla() {
    return `<p class="bus-nota">Las celdas copian fragmentos literales del resumen. Si dice “No aparece”, no se encontró un fragmento; revisa el texto completo.</p>${vivo ? `<p><button type="button" class="bus-b" data-ia="tabla" ${ocupado ? "disabled" : ""}>Completar con IA (máximo 8 textos)</button></p>` : ""}<div class="bus-tw" tabindex="0" role="region" aria-label="Tabla comparativa, se desplaza a los lados"><table><thead><tr><th scope="col">Texto</th>${Object.keys(SENAL).map(k => `<th scope="col">${k}</th>`).join("")}</tr></thead><tbody>${elegidos().slice(0, 30).map(w => `<tr><th scope="row"><a href="${esc(w.url)}" target="_blank" rel="noopener noreferrer">${esc(w.title)}</a><br>${esc(w.authors[0] || "")}${w.authors.length > 1 ? " y otros" : ""}, ${w.year || "s. f."}</th>${Object.entries(SENAL).map(([k, re]) => `<td>${esc(celdas.get(w.i)?.[k] || frase(w.abstract || "", re)) || "No aparece"}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }

  function sintesis(r, ws) {
    if (!r.afirmaciones.length) return `<h2>Resumen con citas</h2><p>Ninguno de esos resúmenes responde de forma clara a tu pregunta. Elige otros textos o cambia la pregunta.</p>`;
    return `<h2>Resumen con citas</h2><ol>${r.afirmaciones.map(a => { const w = ws[a.n - 1], au = w.authors[0] || "Sin autor"; return `<li>${a.texto ? esc(a.texto) : `“${esc(a.cita)}”`} <a href="${esc(w.url)}" target="_blank" rel="noopener noreferrer">(${esc(au.includes(",") ? au.split(",")[0] : au)}${w.authors.length > 1 ? " y otros" : ""}, ${w.year || "s. f."})</a>${a.texto ? `<details><summary>Ver la frase original</summary>“${esc(a.cita)}”</details>` : ""}</li>`; }).join("")}</ol><p class="bus-nota">Se leyeron ${r.leidos} resúmenes, no los textos completos. La frase original es literal; la redacción en español es de una IA (${esc(r.modelo)}) y puede perder matices. Lee la fuente antes de citar.</p>`;
  }
  async function ia(que) {
    if (ocupado) return;
    const ws = conResumen(), mio = turno, caja = $("bus-ia");
    if (ws.length < (que === "tabla" ? 1 : 2)) { caja.hidden = false; caja.innerHTML = "<p>Elige al menos dos textos que tengan resumen.</p>"; return; }
    ocupado = true; caja.hidden = false; caja.innerHTML = `<p>Leyendo ${ws.length} resúmenes. Puede tardar cerca de un minuto…</p>`; pintar();
    try {
      const t = CU?.activa ? await CU.token() : "", r = await pedir(que === "tabla" ? "tabla" : "sintetizar", que === "tabla" ? [paquete(ws), t] : [consulta, paquete(ws), t]);
      if (mio !== turno) return;
      if (que === "tabla") { r.forEach((f, i) => celdas.set(ws[i].i, f)); caja.hidden = true; } else caja.innerHTML = sintesis(r, ws);
    } catch (e) { if (mio === turno) caja.innerHTML = `<p>No se pudo completar: ${esc(e.message)}</p>`; }
    finally { ocupado = false; if (todo.length) pintar(); }
  }

  // Acoplamiento bibliográfico: referencias compartidas / raíz del producto de referencias.
  function mapa() {
    const ns = elegidos().filter(w => w.refs.length).slice(0, 24), es = [];
    ns.forEach((a, i) => { const A = new Set(a.refs); for (let j = i + 1; j < ns.length; j++) { const c = ns[j].refs.filter(r => A.has(r)).length; if (c) es.push({ i, j, c, s: c / Math.sqrt(a.refs.length * ns[j].refs.length) }); } });
    if (ns.length < 2) return `<p>No hay suficientes textos con referencias disponibles para dibujar el mapa.</p>`;
    // Los textos que comparten referencias se agrupan en el centro; los demás van abajo, ordenados por año.
    const W = 1000, deg = ns.map(() => 0); es.forEach(e => { deg[e.i]++; deg[e.j]++; });
    const con = ns.map((_, i) => i).filter(i => deg[i]), iso = ns.map((_, i) => i).filter(i => !deg[i]).sort((a, b) => (ns[a].year || 0) - (ns[b].year || 0));
    const COL = matchMedia("(max-width: 860px)").matches ? 4 : 7, PASO = (W - 140) / (COL - 1), Hc = con.length ? Math.min(520, 160 + con.length * 30) : 0, H = Hc + (iso.length ? 60 + Math.ceil(iso.length / COL) * 64 : 0);
    const P = ns.map(() => ({ x: W / 2, y: Hc / 2 }));
    con.forEach((i, k) => { const t = k * 2.4, r = 30 + 38 * Math.sqrt(k); P[i] = { x: W / 2 + r * 1.6 * Math.cos(t), y: Hc / 2 + r * Math.sin(t) }; });
    iso.forEach((i, k) => { P[i] = { x: 70 + (k % COL) * PASO, y: Hc + 66 + Math.floor(k / COL) * 64 }; });
    const dentro = p => { p.x = Math.min(W - 80, Math.max(80, p.x)); p.y = Math.min(Hc - 44, Math.max(30, p.y)); };
    for (let t = 0; t < 400; t++) {
      const calor = 14 * (1 - t / 400), d = P.map(() => ({ x: 0, y: 0 }));
      for (let a = 0; a < con.length; a++) for (let b = a + 1; b < con.length; b++) { const i = con[a], j = con[b], x = P[i].x - P[j].x, y = P[i].y - P[j].y, f = .14 / Math.max(.2, (x / 120) ** 2 + (y / 46) ** 2); d[i].x += x * f; d[i].y += y * f; d[j].x -= x * f; d[j].y -= y * f; }
      es.forEach(e => { const x = P[e.j].x - P[e.i].x, y = P[e.j].y - P[e.i].y, f = .02 + e.s * .2; d[e.i].x += x * f; d[e.i].y += y * f; d[e.j].x -= x * f; d[e.j].y -= y * f; });
      con.forEach(i => { const p = P[i], m = Math.hypot(d[i].x, d[i].y) || 1, k = Math.min(calor, m) / m; p.x += d[i].x * k + (W / 2 - p.x) * .03; p.y += d[i].y * k + (Hc / 2 - p.y) * .03; dentro(p); });
    }
    // Se extiende el grupo a todo el cuadro antes de separar los nombres que se tocan.
    if (con.length > 2) for (const [c, lo, hi] of [["x", 100, W - 100], ["y", 36, Hc - 50]]) { const v = con.map(i => P[i][c]), m = Math.min(...v), l = Math.max(...v) - m; if (l > 1) con.forEach(i => { P[i][c] = lo + (P[i][c] - m) / l * (hi - lo); }); }
    for (let r = 0; r < 80; r++) for (let a = 0; a < con.length; a++) for (let b = a + 1; b < con.length; b++) {
      const p = P[con[a]], q = P[con[b]], ox = 124 - Math.abs(p.x - q.x), oy = 50 - Math.abs(p.y - q.y);
      if (ox > 0 && oy > 0) { if (oy < ox) { const m = (p.y <= q.y ? -1 : 1) * oy / 2; p.y += m; q.y -= m; } else { const m = (p.x <= q.x ? -1 : 1) * ox / 2; p.x += m; q.x -= m; } dentro(p); dentro(q); }
    }
    if (!ns.some(w => w.i === foco)) foco = ns[0].i;
    return `<p class="bus-nota">Cada círculo es un texto. Una línea indica que comparten referencias; cuanto más gruesa, más comparten. ${ns.length} de ${elegidos().length} textos tienen referencias en OpenAlex; se dibujan hasta 24.${es.length ? "" : " Entre estos no hay referencias compartidas."}</p><div class="bus-map"><svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Mapa de referencias compartidas">${es.map(e => `<line x1="${P[e.i].x.toFixed()}" y1="${P[e.i].y.toFixed()}" x2="${P[e.j].x.toFixed()}" y2="${P[e.j].y.toFixed()}" stroke-width="${(1 + e.s * 14).toFixed(1)}" opacity=".45"/>`).join("")}${iso.length && con.length ? `<line class="eje" x1="20" x2="${W - 20}" y1="${Hc + 4}" y2="${Hc + 4}"/><text class="bus-eje" x="20" y="${Hc + 28}">Sin referencias compartidas</text>` : ""}${ns.map((w, i) => `<g data-n="${w.i}" class="${w.i === foco ? "sel" : ""}" tabindex="0" role="button" aria-label="${esc(w.title)}"><circle class="toque" cx="${P[i].x.toFixed()}" cy="${P[i].y.toFixed()}" r="30"/><circle cx="${P[i].x.toFixed()}" cy="${P[i].y.toFixed()}" r="${(8 + Math.log10((w.citations || 0) + 1) * 4).toFixed(1)}" fill="${w.lat ? "#B0121B" : "#1F5FA8"}"/><text x="${P[i].x.toFixed()}" y="${(P[i].y + 30).toFixed()}" text-anchor="middle">${esc((w.authors[0] || "s. a.").split(" ").slice(-1)[0])}, ${w.year || "s. f."}</text></g>`).join("")}</svg><div class="bus-ficha" aria-live="polite">${item(todo[foco])}</div></div><p class="bus-nota">Rojo: con al menos una institución o fuente latinoamericana. Azul: las demás o sin dato.</p>`;
  }
  function pintar() {
    $("bus-res").hidden = !vivo; $("bus-res").disabled = ocupado;
    $("bus-vistas").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === vista));
    $("bus-out").innerHTML = vista === "lista" ? orden().map(item).join("") : vista === "tabla" ? tabla() : mapa();
  }

  const CU = window.BuscadorCuentas, LIBRE = 100, CON_CUENTA = 1000;
  let listas = [], pagina = 1, filtros = {}, agotadas = new Set();
  const llave = w => w.doi || llano(w.title);
  const marcados = n => [...form.querySelectorAll(`input[name="${n}"]:checked`)].map(c => c.value);
  const leer = () => ({ pal: $("bus-q").value.trim(), preg: $("bus-p").value.trim(), d: +$("bus-d").value || 0, h: +$("bus-h").value || 0, id: marcados("id"), tip: marcados("tip"), area: marcados("area"), lat: $("bus-lat").checked, oa: $("bus-oa").checked, src: [...$("bus-src").querySelectorAll(":checked")].map(c => c.value) });
  // Datos que pide una revisión sistemática para informar la búsqueda.
  const como = (o, ks) => `<dl>${[["Fecha", new Date().toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" })], ["Palabras clave", o.pal || `${claves(o.preg)} (tomadas de la pregunta)`], ["Pregunta", o.preg], ["Fuentes", ks.map(k => FUENTES[k].n).join(", ")], ["Periodo", o.d || o.h ? `${o.d || "sin inicio"} a ${o.h || HOY}` : "Cualquier año"], ["Idiomas", o.id.map(k => IDIOMAS[k]).join(", ") || "Todos"], ["Tipos", o.tip.map(k => TIPOS[k].n).join(", ") || "Todos"], ["Áreas", o.area.map(k => AREA[k][0]).join(", ") || "Todas"], ["Otros filtros", [o.lat && "América Latina", o.oa && "acceso abierto"].filter(Boolean).join(", ")]].filter(x => x[1]).map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join("")}</dl><p>Se piden hasta ${N} textos por fuente en cada consulta. Si una fuente exige todas las palabras y trae menos de tres resultados, se repite con los términos más largos. DOAJ filtra por los idiomas de la revista, no de cada artículo.</p>`;
  function contar() {
    const n = ["id", "tip", "area"].reduce((s, k) => s + marcados(k).length, 0) + !!($("bus-d").value || $("bus-h").value) + $("bus-lat").checked + $("bus-oa").checked, a = marcados("area");
    $("bus-fn").textContent = n ? `Filtros (${n})` : "Filtros"; $("bus-limpiar").hidden = !n;
    $("bus-an").textContent = a.length ? a.map(k => AREA[k][0]).join(", ") : "Todas las áreas";
  }
  form.addEventListener("change", contar);
  form.addEventListener("click", e => {
    const n = e.target.dataset.ult; if (n) { $("bus-d").value = HOY - n + 1; $("bus-h").value = HOY; contar(); }
    if (e.target.id === "bus-limpiar") { form.querySelectorAll("#bus-filtros input:not(#bus-src input)").forEach(c => { c.checked = false; }); $("bus-d").value = $("bus-h").value = ""; contar(); }
  });
  $("bus-p").addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
  if (matchMedia("(max-width: 860px)").matches) $("bus-filtros").open = false;
  contar();
  async function buscar(mas) {
    const f = mas ? filtros : leer(), pedidas = mas ? listas.map(l => l.k).filter(k => !agotadas.has(k)) : f.src, fuera = pedidas.filter(k => omite(k, f)), ks = pedidas.filter(k => !fuera.includes(k));
    const q = f.preg || f.pal, dice = (t, c) => { $("bus-st").textContent = t; $("bus-st").classList.toggle("err", !!c); if (c) { $(c).setAttribute("aria-invalid", "true"); $(c).focus(); } };
    for (const c of ["bus-q", "bus-d"]) $(c).removeAttribute("aria-invalid"); $("bus-st").classList.remove("err");
    if (!q) { dice("Escribe palabras clave o tu pregunta de investigación.", "bus-q"); return; }
    if (f.d && f.h && f.d > f.h) { dice("El año inicial es posterior al año final.", "bus-d"); return; }
    if (!ks.length) { dice(mas ? "Las fuentes ya no tienen más resultados para esta búsqueda." : fuera.length ? `Ninguna fuente elegida admite esos filtros: ${fuera.map(k => `${FUENTES[k].n} ${omite(k, f)}`).join("; ")}.` : "Elige al menos una fuente."); return; }
    const mio = ++turno;
    if (!mas) { pagina = 1; agotadas = new Set(); filtros = f; $("bus-panel").hidden = true; } else pagina++;
    const o = { ...filtros, p: pagina };
    $("bus-st").textContent = mas ? "Trayendo más resultados…" : "Consultando las fuentes. Puede tardar hasta medio minuto…"; $("bus-mas").disabled = true;
    await despierto;
    const rs = await Promise.allSettled(ks.map(k => FUENTES[k].q(k === "sentido" ? o.preg || o.pal : o.pal || o.preg, o)));
    if (mio !== turno) return;
    const nuevas = ks.map((k, i) => ({ k, items: (rs[i].value || []).filter(w => pasa(w, o)) }));
    nuevas.forEach((l, i) => { if (rs[i].status === "fulfilled" && rs[i].value.length < 10) agotadas.add(l.k); });
    const antes = mas ? new Map(todo.map(w => [llave(w), w])) : new Map();
    if (mas) nuevas.forEach(n => listas.find(l => l.k === n.k).items.push(...n.items)); else listas = nuevas;
    const viejos = { sel: new Set(todo.filter(w => sel.has(w.i)).map(llave)), celdas: new Map(todo.filter(w => celdas.has(w.i)).map(w => [llave(w), celdas.get(w.i)])) };
    todo = unir(listas).filter(w => (!o.lat || w.lat) && (!o.oa || w.oa)).sort((x, y) => y.score - x.score).slice(0, CON_CUENTA);
    sel = new Set(); celdas = new Map(); foco = 0; consulta = q;
    todo.forEach((w, i) => { const k = llave(w); w.i = i; w.rel = antes.get(k)?.rel; if (mas && viejos.sel.has(k)) sel.add(i); if (mas && viejos.celdas.has(k)) celdas.set(i, viejos.celdas.get(k)); });
    if (!mas) $("bus-ia").hidden = true;
    let ordenIA = false;
    const faltan = todo.filter(w => w.rel == null).slice(0, 80);
    if (vivo && faltan.length) {
      $("bus-st").textContent = `${todo.length} textos reunidos. Ordenando por relevancia para tu pregunta…`;
      try { const p = await pedir("ordenar", [q, paquete(faltan)], 60000); if (mio !== turno) return; faltan.forEach((w, i) => { w.rel = p[i]; }); ordenIA = true; } catch { if (mio !== turno) return; }
    }
    const mal = ks.filter((_, i) => rs[i].status === "rejected").map(k => { const m = rs[ks.indexOf(k)].reason?.message || ""; return `${FUENTES[k].n} (${/cupo|límite/i.test(m) ? "límite de uso alcanzado; intenta más tarde" : "no respondió"})`; });
    $("bus-st").textContent = `${todo.length} textos distintos. ` + listas.map(l => `${FUENTES[l.k].n}: ${l.items.length}`).join(" · ") + (mal.length ? `. Con fallas: ${mal.join(", ")}.` : ".") + (fuera.length && !mas ? ` No se consultó ${fuera.map(k => `${FUENTES[k].n}: ${omite(k, o)}`).join("; ")}.` : "") + (ordenIA ? " Ordenados por relevancia para tu pregunta." : "");
    if (!mas) { $("bus-como").innerHTML = como(o, ks); $("bus-bases").innerHTML = bases(o); }
    $("bus-panel").hidden = !todo.length; if (todo.length) pintar(); cuenta();
    if (!mas) $("bus-st").scrollIntoView({ block: "start" });
  }
  form.addEventListener("submit", e => { e.preventDefault(); $("bus-aviso").textContent = ""; buscar(false); });

  // Cuentas: solo se muestran si hay un proyecto configurado.
  function cuenta() {
    const on = CU?.activa, d = on && CU.dentro();
    $("bus-cta").hidden = !on; $("bus-cta").textContent = d ? "Mi cuenta" : "Crear cuenta gratuita";
    $("bus-mas").hidden = $("bus-guardar").hidden = !on || !todo.length; $("bus-mas").disabled = todo.length >= CON_CUENTA || (listas.length > 0 && listas.every(l => agotadas.has(l.k)));
  }
  const pideCuenta = f => () => CU.dentro() ? f() : CU.abrir();
  $("bus-cta").addEventListener("click", () => CU.abrir());
  $("bus-mas").addEventListener("click", pideCuenta(() => buscar(true)));
  $("bus-guardar").addEventListener("click", pideCuenta(async () => { try { await CU.guardarBusqueda([filtros.pal, filtros.preg].filter(Boolean).join(" · ").slice(0, 400), filtros); avisar("Búsqueda guardada en tu cuenta."); } catch (e) { avisar(e.message); } }));
  document.addEventListener("busqueda-guardada", e => {
    const f = e.detail.filtros; $("bus-q").value = f.pal || ""; $("bus-p").value = f.preg || ""; $("bus-d").value = f.d || ""; $("bus-h").value = f.h || ""; $("bus-lat").checked = !!f.lat; $("bus-oa").checked = !!f.oa;
    for (const n of ["id", "tip", "area"]) form.querySelectorAll(`input[name="${n}"]`).forEach(c => { c.checked = (f[n] || []).includes(c.value); });
    if (f.src) $("bus-src").querySelectorAll("input").forEach(c => { c.checked = f.src.includes(c.value); });
    contar();
    buscar(false);
  });
  CU?.alCambiar(cuenta); cuenta();
  $("bus-vistas").addEventListener("click", e => { if (e.target.dataset.v) { vista = e.target.dataset.v; pintar(); } });
  $("bus-ord").addEventListener("change", pintar);
  $("bus-res").addEventListener("click", () => ia("resumen"));
  $("bus-out").addEventListener("click", e => { if (e.target.dataset.ia) ia("tabla"); });
  $("bus-out").addEventListener("change", e => { const i = e.target.dataset.i; if (i != null) e.target.checked ? sel.add(+i) : sel.delete(+i); });
  const nodo = e => { const g = e.target.closest?.("g[data-n]"); if (g) { foco = +g.dataset.n; pintar(); $("bus-out").querySelector("g.sel")?.focus(); return true; } };
  $("bus-out").addEventListener("click", nodo);
  $("bus-out").addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && nodo(e)) e.preventDefault(); });
  // Descargas y Zotero. El tope se aplica en el navegador: es una regla de uso, no una barrera.
  const EX = window.BuscadorExportar, tope = () => CU?.activa && CU.dentro() ? CON_CUENTA : LIBRE;
  const salida = () => elegidos().slice(0, tope()).map(w => ({ ...w, fuentes: Object.keys(w.src).map(k => FUENTES[k].n), tipoN: w.tipo ? TIPOS[w.tipo].n : "", idiomaN: lengua(w.lang) }));
  const avisar = t => { $("bus-aviso").textContent = t; };
  $("bus-baja").addEventListener("click", () => {
    const f = $("bus-bajar").value, ws = salida(), n = elegidos().length; EX.descargar(f, ws);
    avisar(`Descargaste ${ws.length} textos${n > ws.length ? ` de ${n}. ${CU?.activa && !CU.dentro() ? `Con una cuenta gratuita descargas hasta ${CON_CUENTA.toLocaleString("es-CO")}` : `El máximo por descarga es ${ws.length}`}` : ""}.`);
  });
  // Biblioteca: se guarda solo en este navegador.
  const dlg = $("bus-bib");
  $("bus-panel").addEventListener("click", async e => {
    const t = e.target;
    if ("bib" in t.dataset) { $("bus-pre").value = prefijo; $("bus-bm").textContent = ""; dlg.showModal(); }
    if (t.dataset.copia) { const c = $(t.dataset.copia); try { await navigator.clipboard.writeText(c.textContent); t.textContent = "Copiada"; setTimeout(() => { t.textContent = "Copiar búsqueda"; }, 2000); } catch { getSelection().selectAllChildren(c); } }
  });
  dlg.querySelector("form").addEventListener("submit", e => {
    if (e.submitter?.value === "cerrar") return;
    const p = leerPrefijo($("bus-pre").value);
    if (p === null) { e.preventDefault(); $("bus-bm").textContent = "Esa dirección no es válida. Cópiala de la página de tu biblioteca."; return; }
    prefijo = p; try { p ? localStorage.setItem(BIB, p) : localStorage.removeItem(BIB); } catch { /* solo dura esta visita */ }
    pintar(); $("bus-bases").innerHTML = bases(filtros);
  });
  $("bus-zot").addEventListener("click", () => { const d = $("bus-zotero"); d.hidden = !d.hidden; $("bus-zot").setAttribute("aria-expanded", !d.hidden); if (!d.hidden) $("bus-zk").focus(); });
  $("bus-zotero").addEventListener("submit", async e => {
    e.preventDefault(); const k = $("bus-zk").value.trim(), ws = salida(), b = e.target.querySelector("button"); if (!k) return;
    b.disabled = true; avisar("Conectando con Zotero…");
    try { const u = await EX.zoteroEntrar(k), r = await EX.zoteroEnviar(k, u.id, ws, "Investiga Lab · " + consulta); avisar(`${r.bien} textos guardados en tu Zotero, en la colección “Investiga Lab · ${consulta}”.${r.mal ? ` ${r.mal} no se pudieron guardar.` : ""}`); e.target.hidden = true; $("bus-zot").setAttribute("aria-expanded", "false"); }
    catch (x) { avisar(x instanceof TypeError ? "No hubo conexión con Zotero." : x.message); }
    finally { b.disabled = false; }
  });
})();

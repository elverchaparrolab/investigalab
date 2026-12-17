// Buscador de literatura académica · Investiga Lab. Consulta fuentes abiertas desde el navegador, sin servidor propio.
(function () {
  const $ = id => document.getElementById(id), form = $("bus-form");
  if (!form) return;
  // Servicio que guarda la clave de OpenAlex, ordena y resume. Vacío en producción hasta que se publique: sin él, el buscador sigue funcionando.
  const SERVICIO = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? "http://127.0.0.1:7860" : "";
  let vivo = false;
  async function pedir(nombre, datos, ms = 180000) {
    const señal = AbortSignal.timeout(ms), base = `${SERVICIO}/gradio_api/call/${nombre}`;
    const r = await fetch(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data: datos }), signal: señal });
    if (!r.ok) throw new Error("no respondió");
    const t = await (await fetch(`${base}/${(await r.json()).event_id}`, { signal: señal })).text();
    const ok = t.match(/event: complete\ndata: (.*)/);
    if (ok) return JSON.parse(ok[1])[0];
    let m = ""; try { m = JSON.parse(t.match(/event: error\ndata: (.*)/)[1])?.error || ""; } catch { /* sin detalle */ }
    throw new Error(m || "no respondió");
  }
  const despierto = SERVICIO ? fetch(SERVICIO + "/gradio_api/info", { signal: AbortSignal.timeout(6000) }).then(r => { vivo = r.ok; }).catch(() => {}) : Promise.resolve();
  const MAIL = "investigium.lab@gmail.com", N = 50, K = 60;
  const LAT = "AR BO BR CL CO CR CU DO EC SV GT HN MX NI PA PY PE PR UY VE".split(" ");
  const LATN = /argentina|bolivia|bra[sz]il|chile|colombia|costa rica|cuba|dominicana|ecuador|salvador|guatemala|honduras|m[eé]xico|nicaragua|panam[aá]|paraguay|per[uú]|uruguay|venezuela/i;
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const txt = s => { const d = new DOMParser().parseFromString(String(s ?? ""), "text/html"); return d.body.textContent.replace(/\s+/g, " ").trim(); };
  const url = u => /^https?:\/\//i.test(u || "") ? u : "";
  const doi = d => String(d || "").replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:)/i, "").trim().toLowerCase();
  const llano = t => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const get = async u => { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(r.status === 429 ? "cupo agotado por ahora" : "no respondió"); return r.json(); };
  const VACIAS = new Set("el la los las un una de del en y o a con por para que como se su sobre entre the of in and or to for on with what how does cómo qué cuál es son qué usa usan utiliza papel cumple influye existe hay tiene puede hace entre sobre desde hasta ser".split(" "));
  const claves = q => q.replace(/[¿?¡!]/g, " ").split(/\s+/).filter(w => w && !VACIAS.has(w.toLowerCase())).join(" ") || q;

  // Las fuentes que exigen todas las palabras dan cero con preguntas largas: se reintenta con los términos más largos, en su orden.
  const reintentar = (f, usados = new Map()) => async (q, o) => {
    if (o.p > 1) return f(usados.get(q) || claves(q), o);
    let l = claves(q).split(" "), buena = l.join(" "), r = await f(l.join(" "), o);
    for (const n of [4, 3, 2]) { if (r.length >= 3 || l.length <= n) continue; const k = [...l].sort((a, b) => b.length - a.length).slice(0, n); l = l.filter(w => k.includes(w)); const m = await f(l.join(" "), o); if (m.length > r.length) { r = m; buena = l.join(" "); } }
    usados.set(q, buena); return r;
  };
  function abstracto(inv) { const w = []; Object.entries(inv || {}).forEach(([k, ps]) => ps.forEach(p => { w[p] = k; })); return w.filter(Boolean).join(" "); }
  function oa(semantica) {
    return async (q, o) => {
      if (semantica && o.p > 1) return []; // la búsqueda por sentido entrega un solo bloque
      const f = []; if (o.y) f.push(`publication_year:>${o.y - 1}`); if (o.oa) f.push("is_oa:true"); if (o.lat && !semantica) f.push("authorships.institutions.country_code:" + LAT.join("|"));
      const p = { [semantica ? "search.semantic" : "search"]: semantica ? q : claves(q), per_page: N, page: o.p || 1, mailto: MAIL, select: "id,doi,display_name,publication_year,cited_by_count,authorships,primary_location,open_access,abstract_inverted_index,referenced_works,is_retracted" };
      if (f.length) p.filter = f.join(",");
      // Primero directo: cada visitante usa su propio cupo gratuito. La clave del servicio queda para cuando ese cupo se agota.
      let crudo;
      try { crudo = (await get("https://api.openalex.org/works?" + new URLSearchParams(p))).results || []; }
      catch (e) { if (!vivo || o.p > 1) throw e; crudo = await pedir("openalex", [semantica ? q : claves(q), semantica, o.y || 0, o.oa, o.lat], 30000); }
      return crudo.map(r => {
        const pais = [...new Set((r.authorships || []).flatMap(a => a.countries || []))];
        return { title: txt(r.display_name), authors: (r.authorships || []).map(a => a.author?.display_name).filter(Boolean), year: r.publication_year, citations: r.cited_by_count, venue: r.primary_location?.source?.display_name || "", doi: doi(r.doi), url: url(r.doi) || url(r.id), pdf: url(r.open_access?.oa_url), oa: !!r.open_access?.is_oa, abstract: txt(abstracto(r.abstract_inverted_index)), refs: r.referenced_works || [], openalexId: String(r.id).split("/").pop(), lat: pais.some(c => LAT.includes(c)), retracted: !!r.is_retracted };
      });
    };
  }
  const FUENTES = {
    tema: { n: "OpenAlex (palabras)", on: 1, q: oa(false) },
    sentido: { n: "OpenAlex (sentido)", on: 1, q: oa(true) },
    lareferencia: { n: "LA Referencia", on: 1, q: reintentar(async (q, o) => {
      const p = new URLSearchParams({ lookfor: claves(q), limit: N, page: o.p || 1 });
      ["id", "title", "authors", "publicationDates", "urls", "summary", "rawData"].forEach(f => p.append("field[]", f));
      return ((await get("https://buscador.lareferencia.info/api/v1/search?" + p)).records || []).map(r => {
        const pais = r.rawData?.network_name_str || "", links = (r.urls || []).map(u => url(u.url)).filter(Boolean), d = links.find(u => /doi\.org/.test(u));
        return { title: txt(r.title), authors: Object.keys(r.authors?.primary || {}), year: parseInt(r.publicationDates?.[0], 10) || "", venue: pais ? "Repositorio · " + pais : "Repositorio", doi: doi(d), url: links[0] || "https://buscador.lareferencia.info/Record/" + encodeURIComponent(r.id), oa: true, abstract: txt(r.summary?.[0]), lat: LATN.test(pais) };
      });
    }) },
    doaj: { n: "DOAJ", on: 1, q: reintentar(async (q, o) => ((await get(`https://doaj.org/api/search/articles/${encodeURIComponent(claves(q))}?pageSize=${N}&page=${o.p || 1}`)).results || []).map(r => {
      const b = r.bibjson || {}, d = doi((b.identifier || []).find(i => i.type === "doi")?.id), l = url((b.link || [])[0]?.url);
      return { title: txt(b.title), authors: (b.author || []).map(a => a.name).filter(Boolean), year: Number(b.year) || "", venue: b.journal?.title || "", doi: d, url: d ? "https://doi.org/" + d : l, pdf: l, oa: true, abstract: txt(b.abstract), lat: LAT.includes(b.journal?.country) };
    })) },
    crossref: { n: "Crossref", on: 0, q: async (q, o) => ((await get("https://api.crossref.org/works?" + new URLSearchParams({ query: claves(q), rows: N, offset: N * ((o.p || 1) - 1), mailto: MAIL }))).message?.items || []).filter(r => r.title?.[0]).map(r => ({ title: txt(r.title[0]), authors: (r.author || []).map(a => [a.given, a.family].filter(Boolean).join(" ")), year: r.issued?.["date-parts"]?.[0]?.[0] || "", citations: r["is-referenced-by-count"], venue: txt(r["container-title"]?.[0]), doi: doi(r.DOI), url: "https://doi.org/" + doi(r.DOI), abstract: txt(r.abstract) })) }
  };
  $("bus-src").innerHTML = Object.entries(FUENTES).map(([k, f]) => `<label><input type="checkbox" value="${k}" ${f.on ? "checked" : ""}> ${f.n}</label>`).join("");

  // Fusión por rango recíproco: suma 1/(60 + posición) por cada fuente que trae el texto.
  function unir(listas) {
    const out = [], porDoi = new Map(), porTit = new Map();
    listas.forEach(({ k, items }) => items.forEach((it, i) => {
      if (!it.title) return;
      const t = llano(it.title); let w = it.doi && porDoi.get(it.doi);
      if (!w && t.length > 25) { const c = porTit.get(t); if (c && (!c.doi || !it.doi) && (!c.year || !it.year || Math.abs(c.year - it.year) <= 1)) w = c; }
      if (!w) { w = { refs: [], ...it, src: {}, score: 0 }; out.push(w); }
      else for (const c of ["doi", "year", "venue", "pdf", "openalexId", "abstract"]) if (!w[c] && it[c]) w[c] = it[c];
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
  const item = w => `<article class="bus-it"><input type="checkbox" data-i="${w.i}" ${sel.has(w.i) ? "checked" : ""} aria-label="Elegir: ${esc(w.title)}"><div>
    <h2><a href="${esc(w.url)}" target="_blank" rel="noopener noreferrer">${esc(w.title)}</a></h2>
    <p class="bus-meta">${esc(w.authors.slice(0, 4).join(", "))}${w.authors.length > 4 ? " y otros" : ""}${w.authors.length ? " · " : ""}${w.year || "s. f."}${w.venue ? " · " + esc(w.venue) : ""}${w.citations != null ? " · " + w.citations.toLocaleString("es-CO") + " citas" : ""}${w.retracted ? " · RETRACTADO" : ""}</p>
    <p class="bus-why">Aparece en ${Object.entries(w.src).map(([k, p]) => `${FUENTES[k].n}, puesto ${p}`).join("; ")}${w.pdf ? ` · <a href="${esc(w.pdf)}" target="_blank" rel="noopener noreferrer">Texto abierto</a>` : ""}</p>
    ${w.abstract ? `<details><summary>Resumen</summary>${esc(w.abstract)}</details>` : `<p class="bus-why">Sin resumen disponible en estas fuentes.</p>`}</div></article>`;

  // Copia literal la primera frase del resumen que contiene la señal; no interpreta ni completa.
  const SENAL = {
    Propósito: /objetivo|prop[oó]sito|busca |pretende|analiza|examina|explora|\baims?\b|purpose|objective|examines|explores|investigates|this (paper|article|study)/i,
    Método: /metodolog|m[eé]todo|entrevista|etnograf|cualitativ|cuantitativ|encuesta|estudio de caso|revisi[oó]n (sistem|bibl|docum)|corpus|muestra|method|interview|qualitative|quantitative|survey|case study|sample|ethnograph/i,
    Resultado: /resultado|hallazgo|conclu|evidenci|se encontr|muestra que|revela|results?\b|findings|conclude|we (find|found|show)|reveals|suggests? that/i
  };
  const frase = (a, re) => (a.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) || []).map(s => s.trim()).find(s => s.length > 30 && re.test(s)) || "";

  function tabla() {
    return `<p class="bus-nota">Las celdas copian fragmentos literales del resumen. Si dice “No aparece”, no se encontró un fragmento; revisa el texto completo.</p>${vivo ? `<p><button type="button" class="bus-b" data-ia="tabla" ${ocupado ? "disabled" : ""}>Completar ${sel.size ? "los elegidos" : "los primeros"} con IA (hasta 8)</button></p>` : ""}<div class="bus-tw"><table><thead><tr><th scope="col">Texto</th>${Object.keys(SENAL).map(k => `<th scope="col">${k}</th>`).join("")}</tr></thead><tbody>${elegidos().slice(0, 30).map(w => `<tr><th scope="row"><a href="${esc(w.url)}" target="_blank" rel="noopener noreferrer">${esc(w.title)}</a><br>${esc(w.authors[0] || "")}${w.authors.length > 1 ? " y otros" : ""}, ${w.year || "s. f."}</th>${Object.entries(SENAL).map(([k, re]) => `<td>${esc(celdas.get(w.i)?.[k] || frase(w.abstract || "", re)) || "No aparece"}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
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
    const W = 1000, H = 600, P = ns.map((_, i) => { const t = i * 2.4, r = 60 + 44 * Math.sqrt(i); return { x: W / 2 + r * 1.5 * Math.cos(t), y: H / 2 + r * Math.sin(t) }; });
    for (let t = 0; t < 400; t++) {
      const d = P.map(() => ({ x: 0, y: 0 })), calor = 14 * (1 - t / 400);
      for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const x = P[i].x - P[j].x, y = (P[i].y - P[j].y) * 1.5, q = Math.max(60, x * x + y * y), f = 9000 / q; d[i].x += x * f / 40; d[i].y += y * f / 40; d[j].x -= x * f / 40; d[j].y -= y * f / 40; }
      es.forEach(e => { const x = P[e.j].x - P[e.i].x, y = P[e.j].y - P[e.i].y, f = .02 + e.s * .2; d[e.i].x += x * f; d[e.i].y += y * f; d[e.j].x -= x * f; d[e.j].y -= y * f; });
      P.forEach((p, i) => { const m = Math.hypot(d[i].x, d[i].y) || 1, k = Math.min(calor, m) / m; p.x = Math.min(W - 90, Math.max(90, p.x + d[i].x * k + (W / 2 - p.x) * .004)); p.y = Math.min(H - 40, Math.max(26, p.y + d[i].y * k + (H / 2 - p.y) * .004)); });
    }
    if (!ns.some(w => w.i === foco)) foco = ns[0].i;
    return `<p class="bus-nota">Cada círculo es un texto. Una línea indica que comparten referencias; cuanto más gruesa, más comparten. ${ns.length} de ${elegidos().length} textos tienen referencias en OpenAlex; se dibujan hasta 24.${es.length ? "" : " Entre estos no hay referencias compartidas."}</p><div class="bus-map"><svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Mapa de afinidad bibliográfica">${es.map(e => `<line x1="${P[e.i].x.toFixed()}" y1="${P[e.i].y.toFixed()}" x2="${P[e.j].x.toFixed()}" y2="${P[e.j].y.toFixed()}" stroke-width="${(1 + e.s * 14).toFixed(1)}" opacity=".45"/>`).join("")}${ns.map((w, i) => `<g data-n="${w.i}" class="${w.i === foco ? "sel" : ""}" tabindex="0" role="button" aria-label="${esc(w.title)}"><circle cx="${P[i].x.toFixed()}" cy="${P[i].y.toFixed()}" r="${(8 + Math.log10((w.citations || 0) + 1) * 4).toFixed(1)}" fill="${w.lat ? "#B0121B" : "#1F5FA8"}"/><text x="${P[i].x.toFixed()}" y="${(P[i].y + 30).toFixed()}" text-anchor="middle">${esc((w.authors[0] || "s. a.").split(" ").slice(-1)[0])}, ${w.year || "s. f."}</text></g>`).join("")}</svg><div class="bus-ficha" aria-live="polite">${item(todo[foco])}</div></div><p class="bus-nota">Rojo: con al menos una institución o fuente latinoamericana. Azul: las demás o sin dato.</p>`;
  }
  function pintar() {
    $("bus-res").hidden = !vivo; $("bus-res").disabled = ocupado;
    $("bus-vistas").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === vista));
    $("bus-out").innerHTML = vista === "lista" ? orden().map(item).join("") : vista === "tabla" ? tabla() : mapa();
  }

  const CU = window.BuscadorCuentas, LIBRE = 100, CON_CUENTA = 1000;
  let listas = [], pagina = 1, filtros = {}, agotadas = new Set();
  const llave = w => w.doi || llano(w.title);
  async function buscar(mas) {
    const ks = mas ? listas.map(l => l.k).filter(k => !agotadas.has(k)) : [...$("bus-src").querySelectorAll(":checked")].map(c => c.value), q = mas ? consulta : $("bus-q").value.trim();
    if (!q) return; if (!ks.length) { $("bus-st").textContent = mas ? "Las fuentes ya no tienen más resultados para esta búsqueda." : "Elige al menos una fuente."; return; }
    const mio = ++turno;
    if (!mas) { pagina = 1; agotadas = new Set(); filtros = { y: Number($("bus-y").value) || 0, lat: $("bus-lat").checked, oa: $("bus-oa").checked, src: ks }; $("bus-panel").hidden = true; } else pagina++;
    const o = { ...filtros, p: pagina };
    $("bus-st").textContent = mas ? "Trayendo más resultados…" : "Consultando las fuentes…"; $("bus-mas").disabled = true;
    await despierto;
    const rs = await Promise.allSettled(ks.map(k => FUENTES[k].q(q, o)));
    if (mio !== turno) return;
    const nuevas = ks.map((k, i) => ({ k, items: rs[i].value || [] }));
    nuevas.forEach((l, i) => { if (rs[i].status === "fulfilled" && l.items.length < 10) agotadas.add(l.k); });
    const antes = mas ? new Map(todo.map(w => [llave(w), w])) : new Map();
    if (mas) nuevas.forEach(n => listas.find(l => l.k === n.k).items.push(...n.items)); else listas = nuevas;
    const viejos = { sel: new Set(todo.filter(w => sel.has(w.i)).map(llave)), celdas: new Map(todo.filter(w => celdas.has(w.i)).map(w => [llave(w), celdas.get(w.i)])) };
    todo = unir(listas).filter(w => (!o.y || w.year >= o.y) && (!o.lat || w.lat) && (!o.oa || w.oa)).sort((x, y) => y.score - x.score).slice(0, CON_CUENTA);
    sel = new Set(); celdas = new Map(); foco = 0; consulta = q;
    todo.forEach((w, i) => { const k = llave(w); w.i = i; w.rel = antes.get(k)?.rel; if (mas && viejos.sel.has(k)) sel.add(i); if (mas && viejos.celdas.has(k)) celdas.set(i, viejos.celdas.get(k)); });
    if (!mas) $("bus-ia").hidden = true;
    let ordenIA = false;
    const faltan = todo.filter(w => w.rel == null).slice(0, 80);
    if (vivo && faltan.length) {
      $("bus-st").textContent = `${todo.length} textos reunidos. Ordenando por relación con tu pregunta…`;
      try { const p = await pedir("ordenar", [q, paquete(faltan)], 60000); if (mio !== turno) return; faltan.forEach((w, i) => { w.rel = p[i]; }); ordenIA = true; } catch { if (mio !== turno) return; }
    }
    const mal = ks.filter((_, i) => rs[i].status === "rejected").map(k => { const m = rs[ks.indexOf(k)].reason?.message || ""; return `${FUENTES[k].n} (${/cupo/i.test(m) ? "cupo agotado por hoy" : "no respondió"})`; });
    $("bus-st").textContent = `${todo.length} textos distintos. ` + listas.map(l => `${FUENTES[l.k].n}: ${l.items.length}`).join(" · ") + (mal.length ? `. Con fallas: ${mal.join(", ")}.` : ".") + (ordenIA ? " Ordenados por relación con tu pregunta." : "");
    $("bus-panel").hidden = !todo.length; if (todo.length) pintar(); cuenta();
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
  $("bus-guardar").addEventListener("click", pideCuenta(async () => { try { await CU.guardarBusqueda(consulta, filtros); avisar("Búsqueda guardada en tu cuenta."); } catch (e) { avisar(e.message); } }));
  document.addEventListener("busqueda-guardada", e => {
    const { pregunta, filtros: f } = e.detail; $("bus-q").value = pregunta; $("bus-y").value = f.y || ""; $("bus-lat").checked = !!f.lat; $("bus-oa").checked = !!f.oa;
    if (f.src) $("bus-src").querySelectorAll("input").forEach(c => { c.checked = f.src.includes(c.value); });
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
  const salida = () => elegidos().slice(0, tope()).map(w => ({ ...w, fuentes: Object.keys(w.src).map(k => FUENTES[k].n) }));
  const avisar = t => { $("bus-aviso").textContent = t; };
  $("bus-bajar").addEventListener("change", e => {
    const f = e.target.value; e.target.value = ""; if (!f) return;
    const ws = salida(), n = elegidos().length; EX.descargar(f, ws);
    avisar(`Descargaste ${ws.length} textos${n > ws.length ? ` de ${n}. ${CU?.activa && !CU.dentro() ? `Con una cuenta gratuita descargas hasta ${CON_CUENTA.toLocaleString("es-CO")}` : `El máximo por descarga es ${ws.length}`}` : ""}.`);
  });
  $("bus-zot").addEventListener("click", () => { const d = $("bus-zotero"); d.hidden = !d.hidden; if (!d.hidden) $("bus-zk").focus(); });
  $("bus-zotero").addEventListener("submit", async e => {
    e.preventDefault(); const k = $("bus-zk").value.trim(), ws = salida(), b = e.target.querySelector("button"); if (!k) return;
    b.disabled = true; avisar("Conectando con Zotero…");
    try { const u = await EX.zoteroEntrar(k), r = await EX.zoteroEnviar(k, u.id, ws, "Investiga Lab · " + consulta); avisar(`${r.bien} textos guardados en tu Zotero, en la colección “Investiga Lab · ${consulta}”.${r.mal ? ` ${r.mal} no se pudieron guardar.` : ""}`); e.target.hidden = true; }
    catch (x) { avisar(x instanceof TypeError ? "No hubo conexión con Zotero." : x.message); }
    finally { b.disabled = false; }
  });
})();

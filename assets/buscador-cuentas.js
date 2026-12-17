// Cuentas gratuitas del buscador (Supabase Auth por correo con código). Sin PROYECTO configurado, nada de esto aparece.
window.BuscadorCuentas = (function () {
  const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const URL_ = LOCAL ? "http://127.0.0.1:7870" : "";   // al publicar: https://<proyecto>.supabase.co
  const CLAVE = LOCAL ? "prueba" : "";                  // al publicar: clave pública (anon), nunca la de servicio
  const POLITICA = "2026-12-17", LLAVE = "investigalab-buscador-sesion";
  const activa = !!(URL_ && CLAVE), oyentes = [];
  let s = null, perfil = null, alta = null;
  try { s = activa ? JSON.parse(localStorage.getItem(LLAVE)) : null; } catch { /* sin sesión */ }
  const esc = t => String(t ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const guardar = n => { s = n; try { n ? localStorage.setItem(LLAVE, JSON.stringify(n)) : localStorage.removeItem(LLAVE); } catch { /* navegación privada */ } };
  const avisar = () => oyentes.forEach(f => f());

  async function llamar(ruta, { metodo = "POST", cuerpo, token } = {}) {
    let r;
    try { r = await fetch(URL_ + ruta, { method: metodo, headers: { apikey: CLAVE, "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined, signal: AbortSignal.timeout(15000) }); }
    catch { throw new Error("No hubo conexión con el servicio de cuentas."); }
    const t = await r.text(); let d = null; try { d = t ? JSON.parse(t) : null; } catch { /* sin cuerpo */ }
    if (!r.ok) { const e = new Error(d?.code === "P0001" ? d.message : r.status === 429 ? "Hiciste varios intentos seguidos. Espera un minuto." : /otp|expired/.test(d?.error_code || "") ? "El código no es correcto o ya venció." : "No se pudo completar. Intenta de nuevo."); e.estado = r.status; throw e; }
    return d;
  }
  const anotar = d => guardar({ a: d.access_token, r: d.refresh_token, vence: Date.now() + d.expires_in * 1000, correo: d.user.email });
  let renovando = null;
  async function token() {
    if (!s) return "";
    if (Date.now() < s.vence - 60000) return s.a;
    renovando ||= llamar("/auth/v1/token?grant_type=refresh_token", { cuerpo: { refresh_token: s.r } }).then(anotar)
      .catch(e => { if (e.estado >= 400 && e.estado < 500) { guardar(null); perfil = null; avisar(); } throw new Error("Tu sesión venció. Vuelve a entrar."); }).finally(() => { renovando = null; });
    await renovando; return s.a;
  }
  const rpc = async (f, cuerpo = {}) => llamar("/rest/v1/rpc/" + f, { cuerpo, token: await token() });
  const leer = async t => llamar("/rest/v1/" + t, { metodo: "GET", token: await token() });
  async function cargar() { perfil = s ? (await leer("perfiles?select=boletin,politica"))[0] || null : null; avisar(); }

  // ---- Ventana ----
  const d = document.createElement("dialog"); d.className = "bus-cuenta"; d.setAttribute("aria-labelledby", "cta-t");
  const pinta = h => { d.innerHTML = `<form method="dialog"><button class="cta-x" aria-label="Cerrar">Cerrar</button></form>${h}<p class="cta-m" role="status"></p>`; d.querySelector("h2").id = "cta-t"; };
  const dice = t => { const m = d.querySelector(".cta-m"); if (m) m.textContent = t; };
  const casillas = `<label class="cta-c"><input type="checkbox" name="datos" required> <span>Tengo 18 años o más y autorizo el uso de mi correo para manejar mi cuenta, según la <a href="../privacidad/" target="_blank">política de privacidad</a>.</span></label>
    <label class="cta-c"><input type="checkbox" name="boletin"> <span>También quiero recibir el boletín de Investiga Lab. Es opcional y puedo retirarme cuando quiera.</span></label>`;
  const PASOS = {
    crear: () => pinta(`<h2>Crea tu cuenta gratuita</h2><p>Descarga hasta 1.000 textos, usa la IA 10 veces al día y guarda tus búsquedas.</p>
      <form data-f="crear"><label>Correo <input type="email" name="correo" required autocomplete="email" maxlength="200"></label>${casillas}<button class="btn btn-primary">Enviarme un código</button></form><p><button type="button" class="cta-l" data-ir="entrar">Ya tengo cuenta</button></p>`),
    entrar: () => pinta(`<h2>Entra a tu cuenta</h2><form data-f="entrar"><label>Correo <input type="email" name="correo" required autocomplete="email" maxlength="200"></label><button class="btn btn-primary">Enviarme un código</button></form><p><button type="button" class="cta-l" data-ir="crear">Crear una cuenta</button></p>`),
    codigo: () => pinta(`<h2>Escribe el código</h2><p>Lo enviamos a ${esc(alta.correo)}. Si no aparece, mira en correo no deseado.</p><form data-f="codigo"><label>Código <input name="codigo" required inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,12}" maxlength="12"></label><button class="btn btn-primary">Entrar</button></form><p><button type="button" class="cta-l" data-ir="entrar">Usar otro correo</button></p>`),
    autorizar: () => pinta(`<h2>Falta un paso</h2><p>Para activar tu cuenta necesitamos tu autorización.</p><form data-f="autorizar">${casillas}<button class="btn btn-primary">Activar mi cuenta</button></form><p><button type="button" class="cta-l" data-ir="borrar">Borrar mi cuenta</button></p>`),
    cuenta: async () => {
      pinta(`<h2>Tu cuenta</h2><p>${esc(s.correo)}</p><form><label class="cta-c"><input type="checkbox" data-bol ${perfil.boletin ? "checked" : ""}> <span>Recibir el boletín de Investiga Lab</span></label></form><h3>Búsquedas guardadas</h3><div data-lista>Cargando…</div><p class="cta-b"><button type="button" class="bus-b" data-ir="salir">Salir</button> <button type="button" class="cta-l" data-ir="borrar">Borrar mi cuenta</button></p>`);
      const l = await leer("busquedas?select=id,pregunta,filtros&order=creada.desc"), c = d.querySelector("[data-lista]"); if (!c) return;
      c.innerHTML = l.length ? `<ul>${l.map((b, i) => `<li><button type="button" class="cta-l" data-abrir="${i}">${esc(b.pregunta)}</button> <button type="button" class="cta-l" data-quitar="${b.id}" aria-label="Quitar: ${esc(b.pregunta)}">Quitar</button></li>`).join("")}</ul>` : "<p>Todavía no has guardado búsquedas.</p>";
      d._lista = l;
    },
    borrar: () => pinta(`<h2>¿Borrar tu cuenta?</h2><p>Se borran tu correo, tus búsquedas guardadas y tu suscripción al boletín. No se puede deshacer.</p><p class="cta-b"><button type="button" class="bus-b" data-ir="borrar-si">Borrar definitivamente</button> <button type="button" class="cta-l" data-ir="${perfil ? "cuenta" : "autorizar"}">Cancelar</button></p>`)
  };
  async function ir(p) {
    if (p === "salir") { try { await llamar("/auth/v1/logout?scope=local", { token: await token() }); } catch { /* se cierra aquí igual */ } guardar(null); perfil = null; avisar(); d.close(); return; }
    if (p === "borrar-si") { await rpc("borrar_mi_cuenta"); guardar(null); perfil = null; avisar(); pinta("<h2>Cuenta borrada</h2><p>Ya no guardamos tu correo ni tus búsquedas.</p>"); return; }
    await PASOS[p]();
  }
  const enviar = async correo => { await llamar("/auth/v1/otp", { cuerpo: { email: correo, create_user: alta.nueva } }); PASOS.codigo(); };
  const FORMAS = {
    crear: async f => { alta = { nueva: true, correo: f.correo.value.trim().toLowerCase(), boletin: f.boletin.checked }; await enviar(alta.correo); },
    entrar: async f => {
      alta = { nueva: false, correo: f.correo.value.trim().toLowerCase() };
      try { await enviar(alta.correo); } catch (e) { if (e.estado === 422 || e.estado === 400) throw new Error("No encontramos una cuenta con ese correo. Puedes crearla gratis."); throw e; }
    },
    codigo: async f => {
      anotar(await llamar("/auth/v1/verify", { cuerpo: { type: "email", email: alta.correo, token: f.codigo.value.replace(/\s/g, "") } }));
      await cargar();
      if (alta.nueva && (!perfil || alta.boletin)) { await rpc("autorizar", { p_politica: POLITICA, p_boletin: alta.boletin || !!perfil?.boletin }); await cargar(); }
      await abrir();
    },
    autorizar: async f => { await rpc("autorizar", { p_politica: POLITICA, p_boletin: f.boletin.checked }); await cargar(); await abrir(); }
  };
  const seguro = async f => { const b = [...d.querySelectorAll("button")]; b.forEach(x => { x.disabled = true; }); try { await f(); } catch (e) { dice(e.message); } finally { b.forEach(x => { x.disabled = false; }); } };
  d.addEventListener("submit", e => { const f = e.target.dataset.f; if (f) { e.preventDefault(); seguro(() => FORMAS[f](e.target.elements)); } });
  d.addEventListener("change", e => { if ("bol" in e.target.dataset) seguro(async () => { await rpc("autorizar", { p_politica: perfil.politica, p_boletin: e.target.checked }); perfil.boletin = e.target.checked; dice(perfil.boletin ? "Boletín activado." : "Boletín desactivado."); }); });
  d.addEventListener("click", e => {
    const x = e.target.dataset; if (x.ir) seguro(() => ir(x.ir));
    if (x.quitar) seguro(async () => { await llamar("/rest/v1/busquedas?id=eq." + x.quitar, { metodo: "DELETE", token: await token() }); await PASOS.cuenta(); });
    if (x.abrir) { d.close(); document.dispatchEvent(new CustomEvent("busqueda-guardada", { detail: d._lista[x.abrir] })); }
  });
  async function abrir(paso) { if (!d.isConnected) document.body.append(d); if (!d.open) d.showModal(); if (s && !perfil) { try { await cargar(); } catch (e) { pinta("<h2>Tu cuenta</h2>"); dice(e.message); return; } } await PASOS[paso || (!s ? "crear" : perfil ? "cuenta" : "autorizar")](); d.querySelector("input:not([type=checkbox])")?.focus(); }
  if (s) cargar().catch(() => {});
  return { activa, dentro: () => !!(s && perfil), abrir, token: async () => { try { return await token(); } catch { return ""; } }, alCambiar: f => oyentes.push(f), guardarBusqueda: (p, f) => rpc("guardar_busqueda", { p_pregunta: p, p_filtros: f }) };
})();

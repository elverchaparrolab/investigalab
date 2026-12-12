// Cotiza tu proyecto · arma un mensaje en el navegador; el sitio no guarda ni envía datos. Requiere autorización de tratamiento antes de mostrar los botones de envío.
(function () {
  const f = document.getElementById("cot");
  if (!f) return;
  const steps = [...f.querySelectorAll(".cot-step")];
  const dots = [...f.querySelectorAll(".cot-steps li")];
  const err = f.querySelector(".cot-error");
  const prev = f.querySelector("[data-prev]"), next = f.querySelector("[data-next]");
  const wa = f.querySelector("[data-wa]"), mail = f.querySelector("[data-mail]");
  const pre = document.getElementById("cot-text");
  let i = 0, touched = false;

  // ?servicio=... preselecciona una opción
  // ?oferta=asesoria|tesis|curso (desde servicios/) preselecciona la oferta
  const OFERTAS = { asesoria: "Asesoría metodológica por sesión", tesis: "Acompañamiento de tesis cualitativa de posgrado", curso: "Curso: declaración y trazabilidad del uso de la IA" };
  const oferta = OFERTAS[new URLSearchParams(location.search).get("oferta")];
  if (oferta) { const r = [...f.servicio].find(x => x.value === oferta); if (r) r.checked = true; }
  const pre_s = new URLSearchParams(location.search).get("servicio");
  if (pre_s && !oferta) { const r = [...f.servicio].find(x => x.value.toLowerCase().includes(pre_s.toLowerCase())); if (r) r.checked = true; }

  f.classList.add("js");
  function show() {
    steps.forEach((s, k) => s.hidden = k !== i);
    dots.forEach((d, k) => d.classList.toggle("on", k <= i));
    prev.hidden = i === 0;
    const last = i === steps.length - 1;
    next.hidden = last;
    err.textContent = "";
    touched = false;
    if (last) build(); else { wa.hidden = mail.hidden = true; f.querySelector(".cot-preview").hidden = true; }
  }
  function valid() {
    if (i === 0 && !f.servicio.value) { err.textContent = "Elige el servicio que quieres cotizar."; return false; }
    return true;
  }
  function build() {
    const v = n => (f[n].value || "").trim();
    const datos = [...f.querySelectorAll('input[name="datos"]:checked')].map(x => x.value).join(", ");
    const lines = [
      "Hola, quiero cotizar un proyecto con Investiga Lab.",
      "§",
      "Servicio: " + v("servicio"),
      v("tema") && "Tema: " + v("tema"),
      v("area") && "Disciplina o programa: " + v("area"),
      v("etapa") && "Etapa: " + v("etapa"),
      datos && "Datos: " + datos,
      v("detalle") && "Lo que necesito: " + v("detalle"),
      v("modalidad") && "Modalidad: " + v("modalidad"),
      v("formato") && "Formato: " + v("formato"),
      v("plazo") && "Plazo: " + v("plazo"),
      "§",
      v("nombre") && "Nombre: " + v("nombre"),
      v("institucion") && "Institución: " + v("institucion"),
      v("lugar") && "Ciudad y país: " + v("lugar"),
      "§",
      f.autorizo.checked && "Autorizo el tratamiento de mis datos según la política de investigalab.com/privacidad (versión 2)."
    ].filter(Boolean).map(x => x === "§" ? "" : x);
    const text = lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
    pre.textContent = text;
    f.querySelector(".cot-preview").hidden = false;
    wa.href = "https://wa.me/573115376326?text=" + encodeURIComponent(text);
    mail.href = "mailto:investigium.lab@gmail.com?subject=" + encodeURIComponent("Cotización · " + v("servicio")) + "&body=" + encodeURIComponent(text);
    const hasName = !!v("nombre"), auth = f.autorizo.checked;
    const ok = hasName && auth;
    wa.hidden = mail.hidden = !ok;
    err.textContent = ok || !touched ? "" : !hasName ? "Escribe tu nombre para armar el mensaje." : "Marca la autorización de tratamiento de datos para enviar el mensaje.";
  }
  next.onclick = () => { if (!valid()) return; i++; show(); steps[i].querySelector("input,select,textarea")?.focus(); };
  prev.onclick = () => { i--; show(); };
  f.addEventListener("change", () => { if (i === steps.length - 1) { touched = true; build(); } });
  f.addEventListener("input", () => { if (i === steps.length - 1) { touched = true; build(); } });
  f.addEventListener("submit", e => e.preventDefault());
  show();
})();

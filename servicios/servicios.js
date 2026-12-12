// Servicios · los enlaces y formularios con data-pendiente aún no tienen cuenta (D4 agenda, D6 boletín): no envían datos a ningún lado.
(function () {
  const aviso = (el, txt) => {
    let n = el.closest("section")?.querySelector(".sv-estado");
    if (!n) { n = document.createElement("p"); n.className = "sv-nota sv-estado"; n.setAttribute("role", "status"); el.parentNode.after(n); }
    n.textContent = txt;
  };
  document.querySelectorAll("a[data-pendiente]").forEach(a => a.addEventListener("click", e => {
    e.preventDefault();
    aviso(a, "La agenda de reservas aún no está abierta. Mientras tanto, escríbenos por WhatsApp o cotiza.");
  }));
  document.querySelectorAll("form[data-pendiente]").forEach(f => f.addEventListener("submit", e => {
    e.preventDefault();
    const s = f.querySelector(".sv-estado");
    const c = f.correo;
    if (!c.value.trim() || !c.checkValidity() || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.value.trim())) { s.textContent = "Escribe un correo válido, por ejemplo nombre@dominio.com."; c.focus(); return; }
    if (!f.autorizo.checked) { s.textContent = "Marca la autorización para suscribirte."; return; }
    s.textContent = "El boletín aún no está activo: no guardamos tu correo. Vuelve pronto.";
  }));
})();

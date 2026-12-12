// Servicios · la agenda (D4) abre Google Calendar directamente. Los formularios con data-pendiente (D6 boletín, hoy oculto) aún no tienen cuenta: no envían datos a ningún lado.
(function () {
  document.querySelectorAll("form[data-pendiente]").forEach(f => f.addEventListener("submit", e => {
    e.preventDefault();
    const s = f.querySelector(".sv-estado");
    const c = f.correo;
    if (!c.value.trim() || !c.checkValidity() || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.value.trim())) { s.textContent = "Escribe un correo válido, por ejemplo nombre@dominio.com."; c.focus(); return; }
    if (!f.autorizo.checked) { s.textContent = "Marca la autorización para suscribirte."; return; }
    s.textContent = "El boletín aún no está activo: no guardamos tu correo. Vuelve pronto.";
  }));
})();

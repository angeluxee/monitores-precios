/* A tiro — comportamiento común: horas relativas, novedades desde la última visita, filtros y tema. */
(function () {
  "use strict";
  var doc = document, raiz = doc.documentElement;
  function todos(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }
  function guarda(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function lee(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

  /* --- horas relativas */
  var MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  function dos(n) { return (n < 10 ? "0" : "") + n; }
  function relativa(d, ahora) {
    var min = Math.round((ahora - d) / 60000);
    if (min < 1) return "ahora mismo";
    if (min < 60) return "hace " + min + " min";
    var h = Math.floor(min / 60);
    if (h < 12) return "hace " + h + " h";
    var hoy = new Date(ahora); hoy.setHours(0, 0, 0, 0);
    var hora = dos(d.getHours()) + ":" + dos(d.getMinutes());
    if (d >= hoy) return "hoy " + hora;
    if (d >= hoy - 86400000) return "ayer " + hora;
    return d.getDate() + " " + MESES[d.getMonth()] + " " + hora;
  }
  function pintaHoras() {
    var ahora = Date.now();
    todos("time[data-rel]").forEach(function (t) {
      var d = new Date(t.getAttribute("datetime"));
      if (isNaN(d)) return;
      if (!t.title) t.title = t.textContent;
      t.textContent = relativa(d, ahora);
    });
  }
  pintaHoras();
  setInterval(pintaHoras, 60000);

  /* --- novedades desde la última visita (se recuerda en este navegador) */
  var ref = null;
  try {
    ref = sessionStorage.getItem("atiro:ref");
    if (ref === null) {
      ref = lee("atiro:visita") || "";
      sessionStorage.setItem("atiro:ref", ref);
    }
  } catch (e) { ref = lee("atiro:visita") || ""; }
  guarda("atiro:visita", new Date().toISOString());
  var refMs = ref ? Date.parse(ref) : NaN;
  var nuevos = 0;
  if (!isNaN(refMs)) {
    todos("[data-ts]").forEach(function (el) {
      var t = Date.parse(el.getAttribute("data-ts"));
      if (!isNaN(t) && t > refMs) { el.classList.add("es-nuevo"); if (el.hasAttribute("data-nov")) nuevos++; }
    });
  }
  todos("[data-cuenta-nuevos]").forEach(function (el) {
    if (isNaN(refMs)) { el.textContent = "Es tu primera visita desde este navegador: a partir de ahora verás marcado lo nuevo."; return; }
    var cuando = relativa(new Date(refMs), Date.now());
    el.textContent = nuevos === 0 ? "Nada nuevo desde tu última visita (" + cuando + ")."
      : (nuevos === 1 ? "1 novedad" : nuevos + " novedades") + " desde tu última visita (" + cuando + ").";
  });

  /* --- filtros de las novedades */
  todos("[data-filtros-nov]").forEach(function (caja) {
    var lista = doc.getElementById(caja.getAttribute("data-filtros-nov"));
    var mas = doc.querySelector("[data-ver-mas]");
    var tope = 12, abierto = false;
    function aplica() {
      var activo = caja.querySelector('button[aria-pressed="true"]').getAttribute("data-valor");
      var visibles = 0, ocultos = 0;
      todos("li", lista).forEach(function (li) {
        var pasa = activo === "todo" || (" " + li.getAttribute("data-grupo") + " ").indexOf(" " + activo + " ") >= 0;
        if (pasa && (abierto || visibles < tope)) { li.hidden = false; visibles++; } else { li.hidden = true; if (pasa) ocultos++; }
      });
      if (mas) { mas.hidden = ocultos === 0; mas.textContent = "Ver " + ocultos + " más"; }
      var vacio = doc.querySelector("[data-nov-vacio]");
      if (vacio) vacio.hidden = visibles > 0;
    }
    todos("button", caja).forEach(function (b) {
      b.addEventListener("click", function () {
        todos("button", caja).forEach(function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
        aplica();
      });
    });
    if (mas) mas.addEventListener("click", function () { abierto = true; aplica(); });
    aplica();
  });

  /* --- filtros de fichas (gráficas, móviles) y de anuncios (coches) */
  todos("[data-filtros]").forEach(function (caja) {
    function aplica(valor) {
      todos("[data-estado]").forEach(function (el) {
        var pasa = valor === "todos" || (" " + el.getAttribute("data-estado") + " ").indexOf(" " + valor + " ") >= 0 ||
          (valor === "nuevos" && el.classList.contains("es-reciente"));
        el.classList.toggle("oculto-filtro", !pasa);
      });
      todos("[data-contenedor]").forEach(function (c) {
        var quedan = c.querySelectorAll("[data-estado]:not(.oculto-filtro)").length;
        c.classList.toggle("oculto-filtro", valor !== "todos" && quedan === 0);
        if (valor !== "todos") todos("details", c).forEach(function (d) { d.open = quedan > 0; });
      });
      var vacio = doc.querySelector("[data-filtro-vacio]");
      if (vacio) vacio.hidden = valor === "todos" || doc.querySelectorAll("[data-estado]:not(.oculto-filtro)").length > 0;
    }
    todos("button[data-valor]", caja).forEach(function (b) {
      b.addEventListener("click", function () {
        todos("button[data-valor]", caja).forEach(function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
        aplica(b.getAttribute("data-valor"));
      });
    });
  });

  /* --- los anuncios vistos por primera vez en las últimas 24 h cuentan como recientes */
  var hace24 = Date.now() - 86400000;
  todos("[data-primera]").forEach(function (el) {
    var t = Date.parse(el.getAttribute("data-primera"));
    if (!isNaN(t) && (t > hace24 || (!isNaN(refMs) && t > refMs))) el.classList.add("es-reciente", "es-nuevo");
  });
  todos("[data-cuenta-recientes]").forEach(function (el) { el.textContent = doc.querySelectorAll(".es-reciente").length; });

  /* --- calendario de vuelos: el primer toque en un día enseña sus fechas; el enlace queda al lado */
  todos("[data-calor]").forEach(function (cal) {
    var detalle = cal.parentNode.querySelector("[data-dia-detalle]");
    cal.addEventListener("click", function (ev) {
      var a = ev.target.closest ? ev.target.closest("a.dia") : null;
      if (!a || !detalle) return;
      ev.preventDefault();
      todos("a.dia.elegido", cal).forEach(function (x) { x.classList.remove("elegido"); });
      a.classList.add("elegido");
      detalle.textContent = a.getAttribute("data-texto") + " · ";
      var enlace = doc.createElement("a");
      enlace.href = a.href; enlace.target = "_blank"; enlace.rel = "noopener noreferrer"; enlace.textContent = "Buscar en Iberia →";
      detalle.appendChild(enlace);
    });
  });

  /* --- tema claro u oscuro */
  todos(".tema").forEach(function (b) {
    b.addEventListener("click", function () {
      var oscuro = raiz.dataset.tema ? raiz.dataset.tema === "oscuro" : matchMedia("(prefers-color-scheme: dark)").matches;
      raiz.dataset.tema = oscuro ? "claro" : "oscuro";
      guarda("atiro:tema", raiz.dataset.tema);
    });
  });

  /* --- una foto que no carga deja su hueco, no un icono roto */
  todos(".foto img").forEach(function (img) {
    function fallo() { var c = img.parentNode; if (c) { c.classList.add("vacia"); c.removeChild(img); } }
    if (img.complete && img.naturalWidth === 0 && img.getAttribute("src")) fallo();
    img.addEventListener("error", fallo);
  });
})();

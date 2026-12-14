/* Danzastral — interacciones del sitio (sin dependencias) */
(function () {
  "use strict";

  var header = document.querySelector(".site-header");
  var toggle = document.querySelector(".menu-toggle");
  var menu = document.getElementById("menu-movil");
  var sticky = document.querySelector(".sticky-cta");

  /* Menú móvil ----------------------------------------------------------- */
  function setMenu(open) {
    if (!toggle || !menu) return;
    toggle.setAttribute("aria-expanded", String(open));
    toggle.querySelector(".menu-toggle__label").textContent = open ? "Cerrar" : "Menú";
    menu.hidden = !open;
    document.body.style.overflow = open ? "hidden" : "";
  }
  if (toggle && menu) {
    toggle.addEventListener("click", function () {
      setMenu(toggle.getAttribute("aria-expanded") !== "true");
    });
    menu.addEventListener("click", function (e) {
      if (e.target.closest("a")) setMenu(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") {
        setMenu(false);
        toggle.focus();
      }
    });
  }

  /* Header con borde al hacer scroll + barra fija de agendar ------------- */
  var heroCta = document.querySelector("[data-hero-cta]");
  var finalCta = document.querySelector(".cta-final");
  var heroOut = !heroCta;
  var finalIn = false;

  function updateSticky() {
    if (sticky) sticky.classList.toggle("is-visible", heroOut && !finalIn);
  }

  if ("IntersectionObserver" in window) {
    if (heroCta) {
      new IntersectionObserver(function (entries) {
        heroOut = !entries[0].isIntersecting && entries[0].boundingClientRect.top < 0;
        updateSticky();
      }).observe(heroCta);
    }
    if (finalCta) {
      new IntersectionObserver(function (entries) {
        finalIn = entries[0].isIntersecting;
        updateSticky();
      }, { rootMargin: "0px 0px -20% 0px" }).observe(finalCta);
    }
  } else {
    heroOut = true;
  }
  updateSticky();

  var ticking = false;
  window.addEventListener("scroll", function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      if (header) header.classList.toggle("is-scrolled", window.scrollY > 8);
      ticking = false;
    });
  }, { passive: true });

  /* Carrusel de testimonios (botones anterior / siguiente) --------------- */
  document.querySelectorAll("[data-carousel]").forEach(function (wrap) {
    var track = wrap.querySelector(".t-track");
    var prev = wrap.querySelector("[data-prev]");
    var next = wrap.querySelector("[data-next]");
    if (!track || !prev || !next) return;
    function step(dir) {
      var card = track.querySelector(".t-card");
      var amount = card ? card.getBoundingClientRect().width + 16 : track.clientWidth * 0.8;
      track.scrollBy({ left: dir * amount, behavior: "smooth" });
    }
    prev.addEventListener("click", function () { step(-1); });
    next.addEventListener("click", function () { step(1); });
  });

  /* Filtro de testimonios por sesión (página de testimonios) ------------- */
  var filtros = document.querySelector("[data-filtros]");
  if (filtros) {
    var tarjetas = document.querySelectorAll(".t-wall .t-card");
    var contador = document.querySelector("[data-contador]");
    filtros.addEventListener("click", function (e) {
      var btn = e.target.closest("button[data-filtro]");
      if (!btn) return;
      var f = btn.getAttribute("data-filtro");
      filtros.querySelectorAll("button").forEach(function (b) {
        b.setAttribute("aria-pressed", String(b === btn));
      });
      var visibles = 0;
      tarjetas.forEach(function (t) {
        var ok = f === "todos" || t.getAttribute("data-servicio") === f;
        t.hidden = !ok;
        if (ok) visibles++;
      });
      if (contador) contador.textContent = visibles + (visibles === 1 ? " testimonio" : " testimonios");
    });
  }

  /* Visor de certificados ------------------------------------------------ */
  var visor = document.querySelector(".lightbox");
  if (visor && typeof visor.showModal === "function") {
    var visorImg = visor.querySelector("img");
    document.addEventListener("click", function (e) {
      var a = e.target.closest("a[data-lightbox]");
      if (!a) return;
      e.preventDefault();
      var img = a.querySelector("img");
      visorImg.src = a.getAttribute("href");
      visorImg.alt = img ? img.alt : "";
      visor.showModal();
    });
    visor.addEventListener("click", function (e) { if (e.target === visor) visor.close(); });
  }

  /* Video de YouTube: carga el reproductor solo al hacer clic -------------
     YouTube exige saber desde qué sitio se reproduce el video (encabezado
     Referer). Sin él muestra "Error 153". Por eso el iframe declara
     referrerpolicy, y si la página se abre como archivo local (file://),
     donde no existe ese dato, el video se abre directo en YouTube.          */
  var puedeIncrustar = /^https?:$/.test(location.protocol);
  document.querySelectorAll("a[data-video]").forEach(function (a) {
    a.addEventListener("click", function (e) {
      var id = a.getAttribute("data-video");
      window.dataLayer = window.dataLayer || [];
      if (!puedeIncrustar) {
        window.dataLayer.push({ event: "video_play", video_id: id, modo: "youtube", pagina: location.pathname });
        return; // sigue el enlace normal: abre el video en YouTube en otra pestaña
      }
      e.preventDefault();
      var f = document.createElement("iframe");
      f.src = "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&rel=0&playsinline=1";
      f.title = a.getAttribute("aria-label") || "Video de YouTube";
      f.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
      f.referrerPolicy = "strict-origin-when-cross-origin";
      f.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
      f.allowFullscreen = true;
      a.replaceWith(f);
      window.dataLayer.push({ event: "video_play", video_id: id, modo: "incrustado", pagina: location.pathname });
    });
  });

  /* Medición de clics para Google Tag Manager (GTM-WCV49T2M) ---------------
     Cada enlace con data-track envía un evento al dataLayer. GA4, Meta Pixel
     u otras etiquetas se configuran en GTM con activadores de "Evento
     personalizado" (agendar_click, whatsapp_click, talleres_click, calculadora_click,
     giftcard_click, video_play), para no contar dos veces.                  */
  document.addEventListener("click", function (e) {
    var link = e.target.closest("a[data-track]");
    if (!link) return;
    var evento = link.getAttribute("data-track");          // "agendar", "whatsapp", "giftcard" o "talleres"
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      event: evento + "_click",
      ubicacion: link.getAttribute("data-ubicacion") || "sin_ubicacion",
      destino: link.href,
      pagina: location.pathname
    });
  });

  /* Precios con fecha (preventa → valor final) ----------------------------
     data-hasta="FECHA": se oculta desde esa fecha. data-desde="FECHA": se
     muestra desde esa fecha (en el HTML viene con hidden). Así la landing
     cambia sola de precio sin tener que editarla.                          */
  var ahora = Date.now();
  document.querySelectorAll("[data-hasta]").forEach(function (el) {
    if (ahora >= Date.parse(el.getAttribute("data-hasta"))) el.hidden = true;
  });
  document.querySelectorAll("[data-desde]").forEach(function (el) {
    if (ahora >= Date.parse(el.getAttribute("data-desde"))) el.hidden = false;
  });

  /* Año actual en el footer ---------------------------------------------- */
  var year = document.querySelector("[data-year]");
  if (year) year.textContent = new Date().getFullYear();
})();

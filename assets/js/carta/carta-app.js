/* Danzastral — calculadora de carta astral (página carta-astral-gratis.html)
   Formulario → cálculo (carta-calculo.js) → rueda (AstroChart) + posiciones,
   aspectos y llamado a agendar. Nada de lo que la persona escribe sale de su
   navegador: ni el formulario, ni la medición de GTM llevan datos de nacimiento. */
(function () {
  "use strict";

  var C = window.CartaCalculo;
  var form = document.getElementById("cg-form");
  if (!form || !C || !window.astrochart) return;

  var $ = function (id) { return document.getElementById(id); };
  var MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  var PLANETAS = {
    Sun: { nombre: "Sol", glifo: "☉" }, Moon: { nombre: "Luna", glifo: "☽" },
    Mercury: { nombre: "Mercurio", glifo: "☿" }, Venus: { nombre: "Venus", glifo: "♀" },
    Mars: { nombre: "Marte", glifo: "♂" }, Jupiter: { nombre: "Júpiter", glifo: "♃" },
    Saturn: { nombre: "Saturno", glifo: "♄" }, Uranus: { nombre: "Urano", glifo: "♅" },
    Neptune: { nombre: "Neptuno", glifo: "♆" }, Pluto: { nombre: "Plutón", glifo: "♇" },
    NNode: { nombre: "Nodo Norte", glifo: "☊" }, Asc: { nombre: "Ascendente", glifo: "As" },
    MC: { nombre: "Medio Cielo", glifo: "MC" }
  };
  var GLIFOS_SIGNO = ["♈", "♉", "♊", "♋", "♌", "♍", "♎", "♏", "♐", "♑", "♒", "♓"];
  var VS = "︎"; // fuerza el glifo como texto (no emoji) en iOS / Android

  /* ---- Selects de fecha -------------------------------------------------- */
  var selDia = $("cg-dia"), selMes = $("cg-mes"), inAnio = $("cg-anio");
  for (var d = 1; d <= 31; d++) selDia.add(new Option(String(d), String(d)));
  MESES.forEach(function (m, i) { selMes.add(new Option(m.charAt(0).toUpperCase() + m.slice(1), String(i + 1))); });
  inAnio.max = String(new Date().getFullYear());

  /* ---- Hora desconocida -------------------------------------------------- */
  var inHora = $("cg-hora"), chkSinHora = $("cg-sin-hora");
  chkSinHora.addEventListener("change", function () {
    inHora.disabled = chkSinHora.checked;
    $("cg-ayuda-hora").hidden = !chkSinHora.checked;
  });

  /* ---- Buscador de ciudades (se carga la lista al primer uso) ------------ */
  var inLugar = $("cg-lugar"), lista = $("cg-lugares");
  var ciudades = null, zonas = null, cargando = null, elegida = null, resultados = [], activo = -1;
  var nombrePais = (function () {
    var dn = null;
    try { dn = new Intl.DisplayNames(["es"], { type: "region" }); } catch (e) { /* navegador antiguo */ }
    return function (cc) { try { return dn ? dn.of(cc) : cc; } catch (e) { return cc; } };
  })();
  function sinTildes(s) { return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim(); }

  function cargarCiudades() {
    if (cargando) return cargando;
    cargando = fetch("assets/js/carta/ciudades.json").then(function (r) { return r.json(); }).then(function (j) {
      zonas = j.zonas;
      ciudades = j.ciudades.map(function (c) {
        var pais = nombrePais(c[2]);
        return {
          nombre: c[0], region: c[1], cc: c[2], lat: c[3], lon: c[4], zona: zonas[c[5]], pais: pais,
          clave: sinTildes(c[0]), clave2: c[6] ? sinTildes(c[6]) : "", clavePais: sinTildes(pais)
        };
      });
      return ciudades;
    });
    return cargando;
  }
  function etiqueta(c) { return c.nombre + (c.region ? ", " + c.region : "") + ", " + c.pais; }

  function buscar(texto) {
    var partes = sinTildes(texto).split(",");
    var q = partes[0].trim(), qPais = (partes[partes.length - 1] || "").trim();
    if (partes.length < 2) qPais = "";
    if (q.length < 2) return [];
    var exactos = [], prefijo = [], contiene = [];
    for (var i = 0; i < ciudades.length; i++) {
      var c = ciudades[i];
      if (qPais && c.clavePais.indexOf(qPais) !== 0 && sinTildes(c.region).indexOf(qPais) !== 0) continue;
      var k = c.clave, k2 = c.clave2;
      if (k === q || k2 === q) exactos.push(c);
      else if (k.indexOf(q) === 0 || (k2 && k2.indexOf(q) === 0)) prefijo.push(c);
      else if (q.length >= 3 && k.indexOf(q) > 0) contiene.push(c);
      if (exactos.length + prefijo.length >= 40) break;
    }
    /* a igual coincidencia, primero Chile; después el orden de la lista (población) */
    function chileAntes(a, b) { return (b.cc === "CL") - (a.cc === "CL"); }
    return exactos.sort(chileAntes).concat(prefijo.sort(chileAntes), contiene).slice(0, 8);
  }

  function pintarLista() {
    lista.innerHTML = "";
    resultados.forEach(function (c, i) {
      var li = document.createElement("li");
      li.id = "cg-op-" + i;
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", String(i === activo));
      li.innerHTML = "<strong></strong><span></span>";
      li.firstChild.textContent = c.nombre;
      li.lastChild.textContent = (c.region ? c.region + ", " : "") + c.pais;
      li.addEventListener("mousedown", function (e) { e.preventDefault(); elegir(c); });
      lista.appendChild(li);
    });
    var abierta = resultados.length > 0;
    lista.hidden = !abierta;
    inLugar.setAttribute("aria-expanded", String(abierta));
    if (activo >= 0) inLugar.setAttribute("aria-activedescendant", "cg-op-" + activo);
    else inLugar.removeAttribute("aria-activedescendant");
  }
  function cerrarLista() { resultados = []; activo = -1; pintarLista(); }
  function elegir(c) {
    elegida = c;
    inLugar.value = etiqueta(c);
    cerrarLista();
    limpiarError();
  }

  inLugar.addEventListener("focus", cargarCiudades);
  inLugar.addEventListener("input", function () {
    elegida = null;
    var texto = inLugar.value;
    cargarCiudades().then(function () {
      if (inLugar.value !== texto) return;
      resultados = buscar(texto);
      activo = resultados.length ? 0 : -1;
      pintarLista();
    });
  });
  inLugar.addEventListener("keydown", function (e) {
    if (lista.hidden) return;
    if (e.key === "ArrowDown") { e.preventDefault(); activo = (activo + 1) % resultados.length; pintarLista(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); activo = (activo - 1 + resultados.length) % resultados.length; pintarLista(); }
    else if (e.key === "Enter") { if (activo >= 0) { e.preventDefault(); elegir(resultados[activo]); } }
    else if (e.key === "Escape") { cerrarLista(); }
  });
  inLugar.addEventListener("blur", function () { setTimeout(cerrarLista, 120); });

  /* ---- Validación -------------------------------------------------------- */
  var cajaError = $("cg-error");
  function mostrarError(msg, campo) {
    cajaError.textContent = msg;
    cajaError.hidden = false;
    if (campo) { campo.setAttribute("aria-invalid", "true"); campo.focus(); }
  }
  function limpiarError() {
    cajaError.hidden = true;
    form.querySelectorAll("[aria-invalid]").forEach(function (el) { el.removeAttribute("aria-invalid"); });
  }

  function leerDatos() {
    var dia = +selDia.value, mes = +selMes.value, anio = +inAnio.value;
    if (!dia) return mostrarError("Elige el día en que naciste.", selDia);
    if (!mes) return mostrarError("Elige el mes en que naciste.", selMes);
    if (!anio || anio < 1900 || anio > new Date().getFullYear()) return mostrarError("Escribe el año con cuatro cifras (desde 1900).", inAnio);
    var f = new Date(Date.UTC(anio, mes - 1, dia));
    if (f.getUTCDate() !== dia) return mostrarError("Esa fecha no existe. Revisa el día y el mes.", selDia);
    var horaConocida = !chkSinHora.checked, hora = 12, minuto = 0;
    if (horaConocida) {
      var m = /^(\d{1,2}):(\d{2})/.exec(inHora.value || "");
      if (!m) return mostrarError("Escribe tu hora de nacimiento o marca “No sé mi hora exacta”.", inHora);
      hora = +m[1]; minuto = +m[2];
    }
    if (!elegida && ciudades && inLugar.value.trim()) {
      var r = buscar(inLugar.value);
      if (r.length === 1 || (r.length && sinTildes(inLugar.value) === r[0].clave)) elegir(r[0]);
    }
    if (!elegida) return mostrarError("Elige tu ciudad de nacimiento de la lista.", inLugar);
    return {
      nombre: $("cg-nombre").value.trim(), anio: anio, mes: mes, dia: dia, hora: hora, minuto: minuto,
      horaConocida: horaConocida, lat: elegida.lat, lon: elegida.lon, zona: elegida.zona, lugar: elegida
    };
  }

  /* ---- Rueda ------------------------------------------------------------- */
  var COLORES = {
    tinta: "#463d36", suave: "#6b6058", oro: "#c6a36a", lino: "#d9cbb8",
    armonia: "#56684d", tension: "#a65f3d",
    fuego: "#f7e3d6", tierra: "#e3eadb", aire: "#f5eee2", agua: "#e8f0f4"
  };
  var ORDEN_ELEMENTOS = ["fuego", "tierra", "aire", "agua"];

  function dibujarRueda(carta) {
    var cont = $("cg-rueda");
    cont.innerHTML = "";
    var tam = 600;
    var cusps = carta.horaConocida ? carta.casas.cuspides.slice() : [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];
    var planetas = {};
    carta.planetas.forEach(function (p) { planetas[p.id] = [p.lon, p.vel]; });
    planetas.NNode = [carta.nodo.lon, -0.05];

    var settings = {
      COLOR_BACKGROUND: "transparent",
      POINTS_COLOR: COLORES.tinta, POINTS_TEXT_SIZE: 9, POINTS_STROKE: 1.6,
      SIGNS_COLOR: COLORES.tinta, SIGNS_STROKE: 1.4,
      CIRCLE_COLOR: COLORES.oro, CIRCLE_STRONG: 1.4, LINE_COLOR: COLORES.oro,
      CUSPS_FONT_COLOR: COLORES.suave, CUSPS_STROKE: 1,
      SYMBOL_AXIS_FONT_COLOR: COLORES.tension, SYMBOL_AXIS_STROKE: 1.6,
      SYMBOL_SCALE: 1, MARGIN: 40, PADDING: 18,
      COLORS_SIGNS: GLIFOS_SIGNO.map(function (_, i) { return COLORES[ORDEN_ELEMENTOS[i % 4]]; }),
      SHOW_DIGNITIES_TEXT: false,
      ASPECTS: {
        conjunction: { degree: 0, orbit: 10, color: "transparent" },
        opposition: { degree: 180, orbit: 10, color: COLORES.tension },
        square: { degree: 90, orbit: 8, color: COLORES.tension },
        trine: { degree: 120, orbit: 8, color: COLORES.armonia },
        sextile: { degree: 60, orbit: 6, color: COLORES.armonia }
      }
    };
    var chart = new window.astrochart.Chart("cg-rueda", tam, tam, settings);
    var radix = chart.radix({ planets: planetas, cusps: cusps });

    /* aspectos de la rueda = los mismos que calcula la página (sin As/MC ni nodo) */
    var NOMBRE_LIB = { conjuncion: "conjunction", oposicion: "opposition", cuadratura: "square", trigono: "trine", sextil: "sextile" };
    var formados = carta.aspectos.filter(function (a) { return planetas[a.a] && planetas[a.b] && a.a !== "NNode" && a.b !== "NNode"; })
      .map(function (a) {
        var def = settings.ASPECTS[NOMBRE_LIB[a.aspecto]];
        return {
          point: { name: a.a, position: planetas[a.a][0] },
          toPoint: { name: a.b, position: planetas[a.b][0] },
          aspect: { name: NOMBRE_LIB[a.aspecto], degree: def.degree, color: def.color, orbit: def.orbit },
          precision: a.orbe.toFixed(4)
        };
      });
    radix.aspects(formados);

    var svg = cont.querySelector("svg");
    if (svg) {
      svg.setAttribute("viewBox", "0 0 " + tam + " " + tam);
      svg.removeAttribute("width"); svg.removeAttribute("height");
      svg.setAttribute("aria-hidden", "true");
    }
    cont.classList.toggle("cg-rueda--sin-hora", !carta.horaConocida);
  }

  /* ---- Textos del resultado ---------------------------------------------- */
  function gradoTxt(lon) { var s = C.signo(lon); return s.grados + "°" + (s.minutos < 10 ? "0" : "") + s.minutos + "′"; }
  function signoTxt(lon) { var s = C.signo(lon); return GLIFOS_SIGNO[s.indice] + VS + " " + s.nombre; }
  function orbeTxt(o) { var g = Math.floor(o), m = Math.round((o - g) * 60); if (m === 60) { g++; m = 0; } return g + "°" + (m < 10 ? "0" : "") + m + "′"; }
  function dosCifras(n) { return (n < 10 ? "0" : "") + n; }

  function pintarResultado(datos, carta) {
    var titulo = datos.nombre ? "La carta astral de " + datos.nombre : "Tu carta astral";
    $("resultado-titulo").textContent = titulo;
    var lugar = etiqueta(datos.lugar);
    var fechaTxt = datos.dia + " de " + MESES[datos.mes - 1] + " de " + datos.anio;
    var horaTxt = datos.horaConocida ? dosCifras(datos.hora) + ":" + dosCifras(datos.minuto) + " h" : "hora desconocida";
    var off = carta.utc.desfaseMin, offTxt = "UTC" + (off >= 0 ? "+" : "−") + Math.floor(Math.abs(off) / 60) + (Math.abs(off) % 60 ? ":" + dosCifras(Math.abs(off) % 60) : "");
    $("cg-datos").textContent = fechaTxt + " · " + horaTxt + (datos.horaConocida ? " (" + offTxt + ")" : "") + " · " + lugar;

    /* Sol, Luna y Ascendente */
    var sol = carta.planetas[0], luna = carta.planetas[1];
    var tres = [
      { t: "Sol", g: "☉", lon: sol.lon, casa: sol.casa, sub: "Esencia" },
      { t: "Luna", g: "☽", lon: luna.lon, casa: luna.casa, sub: "Emociones" }
    ];
    if (carta.horaConocida) tres.push({ t: "Ascendente", g: "As", lon: carta.casas.asc, sub: "Cómo te muestras" });
    var cajaTres = $("cg-tres");
    cajaTres.innerHTML = "";
    tres.forEach(function (x) {
      var el = document.createElement("div");
      el.className = "cg-astro";
      el.innerHTML = '<span class="cg-astro__glifo" aria-hidden="true"></span><p class="cg-astro__t"></p><p class="cg-astro__signo"></p><p class="cg-astro__info"></p>';
      el.children[0].textContent = x.g + (x.g.length === 1 ? VS : "");
      el.children[1].textContent = x.t;
      el.title = x.sub;
      el.children[2].textContent = C.signo(x.lon).nombre;
      el.children[3].textContent = gradoTxt(x.lon) + (x.casa ? "\ncasa " + x.casa : "");
      cajaTres.appendChild(el);
    });
    if (!carta.horaConocida) {
      var aviso = document.createElement("p");
      aviso.className = "cg-nota cg-astro-aviso";
      aviso.textContent = "Sin tu hora de nacimiento no se puede calcular el ascendente ni las casas. La luna se calculó para el mediodía: si estaba cerca del cambio de signo, podría estar en el signo vecino. Si naciste en Chile, Mari puede obtener tu acta de nacimiento con tu hora en el Registro Civil (tiene un costo): ";
      var waHora = document.querySelector("#cg-ayuda-hora a");
      if (waHora) {
        var enlace = waHora.cloneNode(true);
        enlace.setAttribute("data-ubicacion", "carta_gratis_resultado_sin_hora");
        aviso.appendChild(enlace);
        aviso.appendChild(document.createTextNode("."));
      }
      cajaTres.appendChild(aviso);
    }

    /* Tabla de posiciones */
    var filas = carta.planetas.slice(2).concat([carta.nodo]);
    if (carta.horaConocida) filas.push({ id: "MC", lon: carta.casas.mc, casa: 10 });
    var tbody = $("cg-posiciones").querySelector("tbody");
    tbody.innerHTML = "";
    var hayRetro = false;
    filas.forEach(function (p) {
      var tr = document.createElement("tr");
      var retro = p.retrogrado && p.id !== "NNode";
      if (retro) hayRetro = true;
      var info = PLANETAS[p.id];
      tr.innerHTML = '<th scope="row"><span class="cg-glifo" aria-hidden="true"></span></th><td></td><td></td><td class="cg-col-casa"></td>';
      tr.firstChild.firstChild.textContent = info.glifo + (info.glifo.length === 1 ? VS : "");
      tr.firstChild.appendChild(document.createTextNode(" " + info.nombre + (retro ? " ℞" : "")));
      tr.children[1].textContent = signoTxt(p.lon);
      tr.children[2].textContent = gradoTxt(p.lon);
      tr.children[3].textContent = p.casa || "";
      tbody.appendChild(tr);
    });
    $("cg-posiciones").classList.toggle("cg-tabla--sin-casas", !carta.horaConocida);
    $("cg-nota-retro").hidden = !hayRetro;

    /* Aspectos destacados: los 6 más exactos (sin el nodo) */
    var ul = $("cg-aspectos");
    ul.innerHTML = "";
    carta.aspectos.filter(function (a) { return a.a !== "NNode" && a.b !== "NNode"; }).slice(0, 6).forEach(function (a) {
      var li = document.createElement("li");
      var tipo = (a.aspecto === "trigono" || a.aspecto === "sextil") ? "armonia" : (a.aspecto === "conjuncion" ? "union" : "tension");
      li.className = "cg-aspecto cg-aspecto--" + tipo;
      li.innerHTML = "<span></span><small></small>";
      li.firstChild.textContent = PLANETAS[a.a].nombre + " " + a.nombre.toLowerCase() + " " + PLANETAS[a.b].nombre;
      li.lastChild.textContent = "orbe " + orbeTxt(a.orbe);
      ul.appendChild(li);
    });

    /* WhatsApp con los datos (solo si la persona decide enviarlo) */
    var msg = "Hola Mari! Calculé mi carta astral en danzastral.cl y me gustaría agendar una lectura. Nací el " + fechaTxt +
      (datos.horaConocida ? " a las " + dosCifras(datos.hora) + ":" + dosCifras(datos.minuto) : " (no sé mi hora exacta)") + " en " + lugar + ".";
    $("cg-whatsapp").href = "https://wa.me/56994583418?text=" + encodeURIComponent(msg);
  }

  /* ---- Medición (sin datos personales) ----------------------------------- */
  function medir(evento, extra) {
    window.dataLayer = window.dataLayer || [];
    var o = { event: evento, pagina: location.pathname };
    for (var k in extra) o[k] = extra[k];
    window.dataLayer.push(o);
  }
  $("cg-whatsapp").addEventListener("click", function () {
    medir("whatsapp_click", { ubicacion: "carta_gratis_resultado", destino: "https://wa.me/56994583418" });
  });

  /* ---- Envío ------------------------------------------------------------- */
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    limpiarError();
    var listo = ciudades ? Promise.resolve() : cargarCiudades();
    listo.then(function () {
      var datos = leerDatos();
      if (!datos) return;
      var carta;
      try { carta = C.calcular(datos); } catch (err) {
        mostrarError("No pudimos calcular la carta con esos datos. Revisa la fecha y la hora.");
        return;
      }
      var seccion = $("resultado");
      seccion.hidden = false;
      dibujarRueda(carta);
      pintarResultado(datos, carta);
      medir("carta_calculada", { hora_conocida: datos.horaConocida ? "si" : "no", pais_nacimiento: datos.lugar.cc });
      var t = $("resultado-titulo");
      t.scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(function () { t.focus({ preventScroll: true }); }, 400);
    }).catch(function () {
      mostrarError("No se pudo cargar la lista de ciudades. Revisa tu conexión e intenta de nuevo.");
    });
  });

  $("cg-otra").addEventListener("click", function (e) {
    e.preventDefault();
    form.scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(function () { $("cg-nombre").focus({ preventScroll: true }); }, 400);
  });
})();

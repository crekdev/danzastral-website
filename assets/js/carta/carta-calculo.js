/* Danzastral — cálculo de la carta natal (zodiaco tropical, casas Placidus)
   ---------------------------------------------------------------------------
   Todo se calcula en el navegador de la persona: no se envía ningún dato.
   Posiciones: Astronomy Engine (MIT, precisión ±1 minuto de arco).
   Ascendente, Medio Cielo, casas Placidus, Nodo Norte (verdadero) y aspectos:
   fórmulas propias de este archivo, validadas contra Swiss Ephemeris.
   Funciona en el navegador (window.CartaCalculo) y en Node (para las pruebas). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("astronomy-engine"));
  } else {
    root.CartaCalculo = factory(root.Astronomy);
  }
})(typeof self !== "undefined" ? self : this, function (A) {
  "use strict";

  var D2R = Math.PI / 180, R2D = 180 / Math.PI;

  function norm(x) { x %= 360; return x < 0 ? x + 360 : x; }
  function sind(x) { return Math.sin(x * D2R); }
  function cosd(x) { return Math.cos(x * D2R); }
  function tand(x) { return Math.tan(x * D2R); }
  function atan2d(y, x) { return Math.atan2(y, x) * R2D; }
  function asind(x) { return Math.asin(x) * R2D; }
  function acosd(x) { return Math.acos(x) * R2D; }
  /* diferencia angular con signo, en (-180, 180] */
  function dif(a, b) { var d = norm(a - b); return d > 180 ? d - 360 : d; }

  /* ---- Hora local histórica → instante UTC --------------------------------
     Usa la base de zonas horarias del propio navegador (IANA), que incluye los
     cambios históricos de horario de verano de Chile y del resto del mundo.  */
  var fmtCache = {};
  function formatter(tz) {
    if (!fmtCache[tz]) {
      fmtCache[tz] = new Intl.DateTimeFormat("en-US", {
        timeZone: tz, hourCycle: "h23",
        year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit"
      });
    }
    return fmtCache[tz];
  }
  /* minutos que la zona está adelantada respecto de UTC en el instante ms */
  function offsetMin(ms, tz) {
    var p = {};
    formatter(tz).formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; });
    var asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
    return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60000);
  }
  /* Zonas nuevas que algún navegador antiguo podría no conocer: se usa la zona
     de la que nacieron (idéntica para fechas anteriores a su creación). */
  var ZONA_RESPALDO = { "America/Coyhaique": "America/Santiago", "America/Punta_Arenas": "America/Santiago" };
  function zonaValida(tz) {
    try { formatter(tz); return tz; } catch (e) { return ZONA_RESPALDO[tz] || "UTC"; }
  }
  function localAUtc(y, mo, d, h, mi, tz) {
    tz = zonaValida(tz);
    var ingenuo = Date.UTC(y, mo - 1, d, h, mi);
    var o1 = offsetMin(ingenuo - 0, tz);
    var t = ingenuo - o1 * 60000;
    var o2 = offsetMin(t, tz);
    if (o2 !== o1) {
      /* cerca de un cambio de hora: se prueba con el segundo desfase */
      var t2 = ingenuo - o2 * 60000;
      if (offsetMin(t2, tz) === o2) t = t2;
    }
    return { fecha: new Date(t), desfaseMin: offsetMin(t, tz), zona: tz };
  }

  /* ---- Posiciones de los planetas (eclíptica verdadera de la fecha) ------- */
  var CUERPOS = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"];

  function longitud(cuerpo, time) {
    if (cuerpo === "Sun") return A.SunPosition(time).elon;
    if (cuerpo === "Moon") return A.EclipticGeoMoon(time).lon;
    return A.Ecliptic(A.GeoVector(A.Body[cuerpo], time, true)).elon;
  }

  /* Nodo Norte verdadero (osculador): dirección del nodo ascendente de la
     órbita instantánea de la Luna, en la eclíptica de la fecha. */
  function nodoVerdadero(time) {
    var dt = 1 / 1440; // 1 minuto
    var t0 = time.AddDays(-dt), t1 = time.AddDays(dt);
    var r = A.Ecliptic(A.GeoMoon(time)).vec;
    var r0 = A.Ecliptic(A.GeoMoon(t0)).vec, r1 = A.Ecliptic(A.GeoMoon(t1)).vec;
    var v = { x: (r1.x - r0.x) / (2 * dt), y: (r1.y - r0.y) / (2 * dt), z: (r1.z - r0.z) / (2 * dt) };
    var hx = r.y * v.z - r.z * v.y, hy = r.z * v.x - r.x * v.z;
    return norm(atan2d(hx, -hy));
  }

  /* ---- Ángulos y casas ---------------------------------------------------- */
  function ascendente(ramc, eps, lat) {
    return norm(atan2d(cosd(ramc), -(sind(ramc) * cosd(eps) + tand(lat) * sind(eps))));
  }
  function medioCielo(ramc, eps) {
    return norm(atan2d(sind(ramc), cosd(ramc) * cosd(eps)));
  }
  /* longitud del punto de la eclíptica con ascensión recta ra */
  function lonDesdeRA(ra, eps) { return norm(atan2d(sind(ra), cosd(ra) * cosd(eps))); }
  function declDesdeLon(lon, eps) { return asind(sind(eps) * sind(lon)); }

  /* Placidus: cada cúspide intermedia divide en tercios el semiarco
     (diurno para 11 y 12, nocturno para 2 y 3) del propio punto de la cúspide. */
  function cuspidePlacidus(ramc, eps, lat, fraccion, diurna) {
    var ra = ramc + (diurna ? 90 * fraccion : 180 - 90 * fraccion), lon, i;
    for (i = 0; i < 60; i++) {
      lon = lonDesdeRA(ra, eps);
      var x = -tand(lat) * tand(declDesdeLon(lon, eps));
      if (x < -1 || x > 1) return null; // latitud polar: el punto no sale ni se pone
      var dsa = acosd(x), nsa = 180 - dsa;
      var nueva = diurna ? ramc + fraccion * dsa : ramc + 180 - fraccion * nsa;
      if (Math.abs(dif(nueva, ra)) < 1e-7) { ra = nueva; break; }
      ra = nueva;
    }
    return lonDesdeRA(ra, eps);
  }

  function casas(ramc, eps, lat) {
    var asc = ascendente(ramc, eps, lat), mc = medioCielo(ramc, eps);
    var c11 = cuspidePlacidus(ramc, eps, lat, 1 / 3, true);
    var c12 = cuspidePlacidus(ramc, eps, lat, 2 / 3, true);
    var c2 = cuspidePlacidus(ramc, eps, lat, 2 / 3, false);
    var c3 = cuspidePlacidus(ramc, eps, lat, 1 / 3, false);
    var sistema = "Placidus";
    if (c11 === null || c12 === null || c2 === null || c3 === null) {
      /* Sobre los círculos polares Placidus no existe: se usa Porfirio */
      sistema = "Porfirio";
      var arcoAscIc = norm((mc + 180) - asc);
      var arcoMcAsc = norm(asc - mc);
      c11 = norm(mc + arcoMcAsc / 3); c12 = norm(mc + 2 * arcoMcAsc / 3);
      c2 = norm(asc + arcoAscIc / 3); c3 = norm(asc + 2 * arcoAscIc / 3);
    }
    var c = [asc, c2, c3, norm(mc + 180), norm(c11 + 180), norm(c12 + 180),
             norm(asc + 180), norm(c2 + 180), norm(c3 + 180), mc, c11, c12];
    return { cuspides: c, asc: asc, mc: mc, sistema: sistema };
  }

  /* casa (1-12) en que cae una longitud dadas las cúspides */
  function casaDe(lon, cuspides) {
    for (var i = 0; i < 12; i++) {
      var a = cuspides[i], b = cuspides[(i + 1) % 12];
      if (norm(lon - a) < norm(b - a)) return i + 1;
    }
    return 12;
  }

  /* ---- Aspectos mayores --------------------------------------------------- */
  var ASPECTOS = [
    { id: "conjuncion", nombre: "Conjunción", angulo: 0, orbe: 8 },
    { id: "oposicion", nombre: "Oposición", angulo: 180, orbe: 8 },
    { id: "trigono", nombre: "Trígono", angulo: 120, orbe: 7 },
    { id: "cuadratura", nombre: "Cuadratura", angulo: 90, orbe: 7 },
    { id: "sextil", nombre: "Sextil", angulo: 60, orbe: 5 }
  ];
  var LUMINARES = { Sun: 1, Moon: 1 };

  function aspectos(puntos) {
    var lista = [];
    for (var i = 0; i < puntos.length; i++) {
      for (var j = i + 1; j < puntos.length; j++) {
        var a = puntos[i], b = puntos[j];
        var sep = Math.abs(dif(a.lon, b.lon));
        ASPECTOS.forEach(function (asp) {
          var extra = (LUMINARES[a.id] || LUMINARES[b.id]) ? 2 : 0;
          if (a.id === "Asc" || b.id === "Asc" || a.id === "MC" || b.id === "MC") extra = -2;
          var orbe = Math.abs(sep - asp.angulo);
          if (orbe <= asp.orbe + extra) {
            lista.push({ a: a.id, b: b.id, aspecto: asp.id, nombre: asp.nombre, orbe: orbe });
          }
        });
      }
    }
    return lista.sort(function (x, y) { return x.orbe - y.orbe; });
  }

  /* ---- Carta completa ----------------------------------------------------- */
  /* datos: { anio, mes, dia, hora, minuto, horaConocida, lat, lon, zona } */
  function calcular(datos) {
    var horaConocida = datos.horaConocida !== false;
    var h = horaConocida ? datos.hora : 12, mi = horaConocida ? datos.minuto : 0;
    var utc = localAUtc(datos.anio, datos.mes, datos.dia, h, mi, datos.zona);
    var time = A.MakeTime(utc.fecha);
    var eps = A.e_tilt(time).tobl;

    var planetas = CUERPOS.map(function (id) {
      var lon = longitud(id, time);
      var antes = longitud(id, time.AddDays(-0.5)), despues = longitud(id, time.AddDays(0.5));
      var vel = dif(despues, antes); // grados por día
      return { id: id, lon: lon, vel: vel, retrogrado: vel < 0 };
    });
    var nn = nodoVerdadero(time);
    var nodo = { id: "NNode", lon: nn, vel: -0.05, retrogrado: true };

    var resultado = { utc: utc, horaConocida: horaConocida, planetas: planetas, nodo: nodo, oblicuidad: eps };

    if (horaConocida) {
      var gast = A.SiderealTime(time); // horas
      var ramc = norm(gast * 15 + datos.lon);
      var cs = casas(ramc, eps, datos.lat);
      resultado.casas = cs;
      planetas.concat([nodo]).forEach(function (p) { p.casa = casaDe(p.lon, cs.cuspides); });
      resultado.aspectos = aspectos(planetas.concat([{ id: "Asc", lon: cs.asc }, { id: "MC", lon: cs.mc }]));
    } else {
      resultado.aspectos = aspectos(planetas);
    }
    return resultado;
  }

  /* ---- Utilidades de presentación ---------------------------------------- */
  var SIGNOS = ["Aries", "Tauro", "Géminis", "Cáncer", "Leo", "Virgo", "Libra", "Escorpio", "Sagitario", "Capricornio", "Acuario", "Piscis"];
  function signo(lon) {
    lon = norm(lon);
    var s = Math.floor(lon / 30), g = lon - s * 30;
    var grados = Math.floor(g), minutos = Math.floor((g - grados) * 60);
    return { indice: s, nombre: SIGNOS[s], grados: grados, minutos: minutos,
             texto: grados + "°" + (minutos < 10 ? "0" : "") + minutos + "′ " + SIGNOS[s] };
  }

  return {
    calcular: calcular, signo: signo, localAUtc: localAUtc, casas: casas,
    nodoVerdadero: nodoVerdadero, SIGNOS: SIGNOS, ASPECTOS: ASPECTOS, norm: norm
  };
});

/*
 * Laboratorio Jefferson · versión web (Investiga Lab)
 * Todo ocurre en el navegador: el texto no se envía a ningún servidor.
 *
 * Port a JavaScript de los módulos Python del repositorio laboratorio-jefferson
 * (jefferson/pausas.py, validador.py, turnos.py, simbolos.py y exportar.py).
 * No incluye la transcripción automática (transcribir.py) ni el .eaf con tiempos:
 * sin audio no hay tiempos. Licencia MIT, igual que el repositorio.
 *
 * El núcleo (sin DOM) queda en globalThis.Jefferson para poder probarlo con Node.
 */
(function (global) {
  'use strict';

  var VERSION = 'v1.0 web';
  var HERRAMIENTA = 'Laboratorio Jefferson · Investiga Lab';

  // Espacios que reconocen str.strip() y \s en Python.
  var WS = '\\t\\n\\x0b\\x0c\\r\\x1c-\\x1f \\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000';
  var RE_LSTRIP = new RegExp('^[' + WS + ']+');
  var RE_RSTRIP = new RegExp('[' + WS + ']+$');
  function lstrip(s) { return s.replace(RE_LSTRIP, ''); }
  function rstrip(s) { return s.replace(RE_RSTRIP, ''); }
  function strip(s) { return rstrip(lstrip(s)); }
  function cp(s) { return Array.from(s); }           // código a código, como str de Python
  function cpLen(s) { return cp(s).length; }
  function contar(texto, sub) { return texto.split(sub).length - 1; }  // como str.count
  function splitlines(texto) {
    var partes = texto.split(/\r\n|[\n\r\x0b\x0c\x1c-\x1e\x85\u2028\u2029]/);
    if (partes.length && partes[partes.length - 1] === '') partes.pop();
    return partes;
  }

  // ---------------------------------------------------------------------------
  // pausas.py
  // ---------------------------------------------------------------------------
  var MICROPAUSA = 0.2;
  var UMBRAL_MINIMO = 0.1;
  var PAUSA_VALIDA = /^\((?:\.|\d+\.\d)\)$/;
  var PAUSA_CANDIDATA_SRC = '\\([' + WS + ']*(?<num>\\d*[.,]?\\d*)[' + WS + ']*(?<unidad>s|seg|segs|segundos?)?\\.?[' + WS + ']*\\)';
  function pausaCandidata() { return new RegExp(PAUSA_CANDIDATA_SRC, 'gi'); }

  /** Redondea a una décima con la regla escolar (0.25 -> 0.3), como Decimal ROUND_HALF_UP. */
  function redondearDecima(valor) {
    var s = typeof valor === 'string' ? valor : String(valor);
    var m = /^(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i.exec(s);
    if (!m) throw new RangeError('Número no válido: ' + s);
    var ent = m[1] || '', frac = m[2] || '', exp = parseInt(m[3] || '0', 10);
    var dig = ent + frac, pos = ent.length + exp;
    if (pos < 0) { dig = '0'.repeat(-pos) + dig; pos = 0; }
    if (pos > dig.length) dig += '0'.repeat(pos - dig.length);
    var d1 = dig.charAt(pos) || '0', d2 = dig.charAt(pos + 1) || '0';
    var n = BigInt((dig.slice(0, pos) || '0') + d1);
    if (d2 >= '5') n += 1n;
    var t = n.toString().padStart(2, '0');
    if (t.length > 28) throw new RangeError('Número demasiado grande para una pausa.');
    return t.slice(0, -1) + '.' + t.slice(-1);
  }

  /** Marca Jefferson de un silencio en segundos, o "" si es demasiado breve. */
  function formatoPausa(segundos, micropausa, umbral) {
    if (micropausa === undefined) micropausa = MICROPAUSA;
    if (umbral === undefined) umbral = UMBRAL_MINIMO;
    if (segundos === null || segundos === undefined) return '';
    var s = Number(segundos);
    if (s < 0) throw new RangeError('Una pausa no puede durar menos de cero segundos.');
    if (s < umbral) return '';
    if (s < micropausa) return '(.)';
    return '(' + redondearDecima(s) + ')';
  }

  function esPausaValida(marca) { return PAUSA_VALIDA.test(strip(marca)); }

  /** Corrige pausas mal escritas. Devuelve [texto_corregido, número_de_cambios]. */
  function normalizarPausas(texto) {
    var cambios = 0;
    var corregido = texto.replace(pausaCandidata(), function () {
      var original = arguments[0];
      var grupos = arguments[arguments.length - 1];
      var num = grupos.num.replace(/,/g, '.');
      if (num === '' || num === '.') return original;
      var valor = Number(num);
      if (!Number.isFinite(valor)) return original;
      var nuevo;
      try { nuevo = '(' + redondearDecima(String(valor)) + ')'; } catch (e) { return original; }
      if (nuevo !== original) cambios += 1;
      return nuevo;
    });
    return [corregido, cambios];
  }

  // ---------------------------------------------------------------------------
  // turnos.py (lectura de texto pegado y numeración)
  // ---------------------------------------------------------------------------
  function Turno(hablante, texto, linea) {
    return { hablante: hablante, texto: texto, inicio: null, fin: null, linea: linea === undefined ? null : linea };
  }
  function esSilencio(t) { return t.hablante === ''; }

  var PUNTUACION = /[.,;:!?¡¿«»“”"…]/g;
  function quitarPuntuacion(texto) {
    return strip(texto.replace(PUNTUACION, '').replace(new RegExp('[' + WS + ']{2,}', 'g'), ' '));
  }

  var W = '\\p{L}\\p{N}_';
  var NUMERO_LINEA = new RegExp('^[' + WS + ']*\\d{1,5}(?:[' + WS + ']+|$)');
  var ETIQUETA = new RegExp(
    '^(?<h>[A-ZÁÉÍÓÚÑ0-9][' + W + 'ÁÉÍÓÚÑáéíóúñü.\\-]{0,24}(?: [' + W + 'ÁÉÍÓÚÑáéíóúñü.\\-]{1,20}){0,2})' +
    ':(?:[' + WS + ']+|$)(?<t>.*)$', 'u');
  var SOLO_PAUSA = /^\((?:\.|\d+(?:[.,]\d+)?)\)$/;

  /** Lee un texto con turnos HABLANTE: habla y devuelve la lista de turnos. */
  function leerTranscripcion(texto) {
    var turnos = [];
    var brutas = splitlines(texto || '');
    var llenas = brutas.filter(function (b) { return strip(b) !== ''; });
    var conNumero = llenas.filter(function (b) { return NUMERO_LINEA.test(b); }).length;
    var numerado = llenas.length > 0 && conNumero >= 0.8 * llenas.length;
    brutas.forEach(function (bruta, i) {
      var n = i + 1;
      var linea = strip(numerado ? bruta.replace(NUMERO_LINEA, '') : bruta);
      if (!linea || linea.charAt(0) === '#') return;
      var m = ETIQUETA.exec(linea);
      var ultimo = turnos[turnos.length - 1];
      if (SOLO_PAUSA.test(linea)) {
        turnos.push(Turno('', linea, n));
      } else if (m) {
        turnos.push(Turno(strip(m.groups.h), strip(m.groups.t), n));
      } else if (ultimo && !esSilencio(ultimo)) {
        ultimo.texto = strip(ultimo.texto + ' ' + linea);
      } else {
        turnos.push(Turno('?', linea, n));
      }
    });
    return turnos;
  }

  function turnosATexto(turnos) {
    return turnos.map(function (t) { return esSilencio(t) ? t.texto : t.hablante + ': ' + t.texto; }).join('\n');
  }

  function expandirTabs(texto) {
    var out = '', col = 0;
    cp(texto).forEach(function (c) {
      if (c === '\t') { var n = 8 - (col % 8); out += ' '.repeat(n); col += n; }
      else if (c === '\n' || c === '\r') { out += c; col = 0; }
      else { out += c; col += 1; }
    });
    return out;
  }

  /** textwrap.wrap de Python con break_long_words=False y break_on_hyphens=False. */
  function envolver(texto, ancho, sangriaInicial) {
    texto = expandirTabs(texto).replace(/[\t\n\x0b\x0c\r ]/g, ' ');
    var trozos = texto.split(/([\t\n\x0b\x0c\r ]+)/).filter(function (c) { return c; });
    trozos.reverse();
    var lineas = [];
    while (trozos.length) {
      var actual = [], largo = 0;
      var sangria = lineas.length ? '' : sangriaInicial;
      var w = ancho - cpLen(sangria);
      if (strip(trozos[trozos.length - 1]) === '' && lineas.length) trozos.pop();
      while (trozos.length) {
        var l = cpLen(trozos[trozos.length - 1]);
        if (largo + l <= w) { actual.push(trozos.pop()); largo += l; } else break;
      }
      if (trozos.length && cpLen(trozos[trozos.length - 1]) > w && !actual.length) actual.push(trozos.pop());
      if (actual.length && strip(actual[actual.length - 1]) === '') actual.pop();
      if (actual.length) lineas.push(sangria + actual.join(''));
    }
    return lineas;
  }

  /** Líneas numeradas con etiquetas alineadas, turnos partidos y [ alineado. */
  function numerar(turnos, ancho) {
    if (ancho === undefined) ancho = 72;
    var etiquetas = turnos.filter(function (t) { return !esSilencio(t); }).map(function (t) { return t.hablante + ':'; });
    var anchoEtq = etiquetas.length ? Math.max.apply(null, etiquetas.map(cpLen)) : 2;
    var filas = [];
    turnos.forEach(function (t) {
      var etq = esSilencio(t) ? '' : t.hablante + ':';
      var sangria = '';
      var previa = filas[filas.length - 1];
      if (t.texto.charAt(0) === '[' && previa && previa[2] !== '' && previa[2] !== t.hablante) {
        var col = cp(previa[1]).lastIndexOf('[');
        if (col > 0) sangria = ' '.repeat(col);
      }
      var cuerpo = envolver(t.texto, Math.max(ancho - anchoEtq - 1, 20), sangria);
      if (!cuerpo.length) cuerpo = [''];
      filas.push([etq, cuerpo[0], t.hablante]);
      cuerpo.slice(1).forEach(function (resto) { filas.push(['', resto, t.hablante]); });
    });
    var anchoNum = Math.max(String(filas.length).length, 2);
    return filas.map(function (f, i) {
      var num = String(i + 1).padStart(anchoNum, '0');
      var etq = f[0] + ' '.repeat(Math.max(anchoEtq - cpLen(f[0]), 0));
      return rstrip(num + ' ' + etq + ' ' + f[1]);
    });
  }

  // ---------------------------------------------------------------------------
  // validador.py
  // ---------------------------------------------------------------------------
  var ERROR = 'error';
  var AVISO = 'aviso';
  var COMENTARIO = /\(\([^()]*\)\)/g;

  function _pausas(texto) {
    var problemas = [], m, re = pausaCandidata();
    while ((m = re.exec(texto)) !== null) {
      var marca = m[0];
      if (marca.replace(/ /g, '') === '()') continue;
      if (esPausaValida(marca)) {
        if (marca === '(0.0)') problemas.push([AVISO, 'La pausa (0.0) no mide nada; bórrala o usa (.) si hubo micropausa.']);
        continue;
      }
      var sugerida = normalizarPausas(marca)[0];
      if (sugerida !== marca) {
        problemas.push([ERROR, 'Pausa mal formada ' + marca + ': escríbela como ' + sugerida + ' (segundos con una décima y punto decimal).']);
      } else {
        problemas.push([ERROR, 'Pausa mal formada ' + marca + ': usa (.) para micropausa o segundos con una décima, como (0.5).']);
      }
    }
    return problemas;
  }

  function _parentesis(texto) {
    var problemas = [];
    var abre2 = contar(texto, '(('), cierra2 = contar(texto, '))');
    if (abre2 > cierra2) problemas.push([ERROR, 'Hay (( sin su )) de cierre en un comentario del transcriptor.']);
    else if (cierra2 > abre2) problemas.push([ERROR, 'Hay )) sin su (( de apertura.']);
    var sinComentarios = texto.replace(COMENTARIO, '');
    var profundidad = 0;
    for (var i = 0; i < sinComentarios.length; i++) {
      var c = sinComentarios.charAt(i);
      if (c === '(') profundidad += 1;
      else if (c === ')') { profundidad -= 1; if (profundidad < 0) break; }
    }
    if (abre2 === cierra2) {
      if (profundidad > 0) problemas.push([ERROR, 'Hay un paréntesis ( sin cerrar.']);
      else if (profundidad < 0) problemas.push([ERROR, 'Hay un paréntesis ) sin apertura.']);
    }
    return problemas;
  }

  function _velocidad(texto) {
    var pila = [];
    for (var i = 0; i < texto.length; i++) {
      var c = texto.charAt(i);
      if (c !== '<' && c !== '>') continue;
      var tope = pila[pila.length - 1];
      if (pila.length && ((tope === '>' && c === '<') || (tope === '<' && c === '>'))) pila.pop();
      else pila.push(c);
    }
    return pila.map(function (c) {
      if (c === '>') return [ERROR, 'Hay > sin su < de cierre (habla rápida: >así<).'];
      return [ERROR, 'Hay < sin su > de cierre (habla lenta: <así>). ' +
        'Si marcaste un arranque apresurado con < antes de una palabra, ignora este aviso.'];
    });
  }

  function _corchetes(texto) {
    var problemas = [], abiertos = 0;
    for (var i = 0; i < texto.length; i++) {
      var c = texto.charAt(i);
      if (c === '[') abiertos += 1;
      else if (c === ']') {
        if (abiertos === 0) problemas.push([ERROR, 'Hay ] sin [ previo: el fin de un solapamiento necesita su inicio.']);
        else abiertos -= 1;
      }
    }
    if (abiertos) problemas.push([AVISO, 'Hay [ sin ] de cierre: si conoces el final del solapamiento, márcalo con ].']);
    return problemas;
  }

  /** Lista de hallazgos {tipo, linea, hablante, mensaje}, ordenada por línea. */
  function validar(texto) {
    var turnos = leerTranscripcion(texto);
    var hallazgos = [];
    function agregar(t, problemas) {
      problemas.forEach(function (p) {
        hallazgos.push({ tipo: p[0], linea: t.linea || 0, hablante: t.hablante, mensaje: p[1] });
      });
    }
    turnos.forEach(function (t) {
      var x = t.texto;
      agregar(t, _pausas(x));
      if (esSilencio(t)) return;
      if (t.hablante === '?') agregar(t, [[AVISO, 'Línea sin etiqueta de hablante: escribe el turno como HABLANTE: texto.']]);
      agregar(t, _parentesis(x));
      if (contar(x, '°') % 2) agregar(t, [[ERROR, 'Hay un ° sin pareja: el habla en volumen bajo va entre dos °, como °así°.']]);
      agregar(t, _velocidad(x));
      agregar(t, _corchetes(x));
      if (contar(x, '_') % 2) agregar(t, [[AVISO, 'Hay un _ sin pareja: el énfasis se escribe entre guiones bajos, como _así_.']]);
      if (x.indexOf('¿') >= 0 || x.indexOf('¡') >= 0) {
        agregar(t, [[AVISO, '¿ y ¡ no son símbolos Jefferson: la entonación ascendente se marca con ? al final ' +
          'de la unidad y el volumen alto con MAYÚSCULAS.']]);
      }
    });
    var habla = turnos.filter(function (t) { return !esSilencio(t); });
    habla.forEach(function (t, i) {
      var previo = i > 0 ? habla[i - 1] : null;
      var siguiente = i + 1 < habla.length ? habla[i + 1] : null;
      if (t.texto.indexOf('[') >= 0) {
        var vecinos = [previo, siguiente].filter(function (v) { return v && v.hablante !== t.hablante; });
        if (!vecinos.some(function (v) { return v.texto.indexOf('[') >= 0; })) {
          agregar(t, [[AVISO, 'Este turno marca un solapamiento con [ pero el turno vecino de otro hablante no tiene [.']]);
        }
      }
      if (rstrip(t.texto).slice(-1) === '=' && !(siguiente && lstrip(siguiente.texto).charAt(0) === '=')) {
        agregar(t, [[AVISO, 'El turno termina con = (enganche) pero el siguiente no empieza con =.']]);
      }
      if (lstrip(t.texto).charAt(0) === '=' && !(previo && rstrip(previo.texto).slice(-1) === '=')) {
        agregar(t, [[AVISO, 'El turno empieza con = (enganche) pero el anterior no termina con =.']]);
      }
    });
    hallazgos.sort(function (a, b) {
      return (a.linea - b.linea) || ((a.tipo !== ERROR) - (b.tipo !== ERROR));
    });
    return hallazgos;
  }

  function resumen(hallazgos) {
    var errores = hallazgos.filter(function (h) { return h.tipo === ERROR; }).length;
    var avisos = hallazgos.length - errores;
    if (!hallazgos.length) return 'Sin problemas de notación detectados. Revisa igual la transcripción contra el audio.';
    return errores + ' error(es) y ' + avisos + ' aviso(s). Revisa cada línea indicada.';
  }

  // ---------------------------------------------------------------------------
  // simbolos.py
  // ---------------------------------------------------------------------------
  var SIMBOLOS = [
    ['[ ]', '[', ']', 'Inicio y fin de un solapamiento entre hablantes'],
    ['=', '=', '', 'Enganche: un turno sigue a otro sin pausa'],
    ['(0.5)', '(0.5)', '', 'Pausa medida en segundos y décimas'],
    ['(.)', '(.)', '', 'Micropausa, menor de dos décimas de segundo'],
    [':', ':', '', 'Alargamiento del sonido anterior'],
    ['↑', '↑', '', 'Subida marcada de la entonación'],
    ['↓', '↓', '', 'Bajada marcada de la entonación'],
    ['_énfasis_', '_', '_', 'Énfasis (subrayado en Word)'],
    ['°bajo°', '°', '°', 'Volumen más bajo que el habla que la rodea'],
    ['>rápido<', '>', '<', 'Habla más rápida'],
    ['<lento>', '<', '>', 'Habla más lenta'],
    ['.hh', '.hh', '', 'Inspiración audible'],
    ['hh', 'hh', '', 'Espiración audible'],
    ['( )', '( ', ')', 'Fragmento inaudible o transcripción dudosa'],
    ['((comentario))', '((', '))', 'Comentario del transcriptor: risas, gestos, acciones']
  ];
  var REFERENCIA = 'Jefferson, G. (2004). Glossary of transcript symbols with an introduction. ' +
    'En G. H. Lerner (Ed.), Conversation analysis: Studies from the first generation ' +
    '(pp. 13-31). John Benjamins. https://doi.org/10.1075/pbns.125.02jef';

  function tablaSimbolos() {
    var filas = SIMBOLOS.map(function (s) { return [s[0], s[3]]; });
    filas.push(['PALABRA', 'Volumen más alto que el habla que la rodea']);
    filas.push(['. , ?', 'Entonación descendente, continuativa y ascendente (no son puntuación)']);
    return filas;
  }

  // ---------------------------------------------------------------------------
  // exportar.py (.txt, .tsv, .docx)
  // ---------------------------------------------------------------------------
  function dos(n) { return String(n).padStart(2, '0'); }
  function fechaCorta(f) {
    return f.getFullYear() + '-' + dos(f.getMonth() + 1) + '-' + dos(f.getDate()) + ' ' + dos(f.getHours()) + ':' + dos(f.getMinutes());
  }

  function cabecera(titulo, version, fecha) {
    return [
      '# ' + (titulo || 'Transcripción con el sistema Jefferson'),
      '# Exportado: ' + fechaCorta(fecha || new Date()) + ' · ' + HERRAMIENTA + (version ? ' ' + version : ''),
      '# Transcripción asistida: revisa tiempos, pausas y solapamientos contra el audio.',
      '# Convenciones: Jefferson (2004). Énfasis en texto plano: _palabra_.'
    ];
  }

  function aTxt(turnos, titulo, ancho, version, fecha) {
    return cabecera(titulo, version, fecha).concat([''], numerar(turnos, ancho || 72)).join('\n') + '\n';
  }

  function campoTsv(v) {
    v = String(v);
    return /[\t"\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }

  /** Una fila por turno de habla. Sin audio, los tiempos quedan vacíos. */
  function aTsv(turnos) {
    var filas = [['hablante', 'inicio_s', 'fin_s', 'duracion_s', 'texto']];
    turnos.forEach(function (t) {
      if (esSilencio(t)) return;
      if (t.inicio !== null && t.fin !== null) {
        filas.push([t.hablante, t.inicio.toFixed(3), t.fin.toFixed(3), (t.fin - t.inicio).toFixed(3), t.texto]);
      } else {
        filas.push([t.hablante, '', '', '', t.texto]);
      }
    });
    return filas.map(function (f) { return f.map(campoTsv).join('\t'); }).join('\n') + '\n';
  }

  // --- Zip sin compresión (método "stored") con CRC32 propio ---
  var TABLA_CRC = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) c = TABLA_CRC[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function utf8(s) { return new TextEncoder().encode(s); }

  function crearZip(archivos, fecha) {
    fecha = fecha || new Date();
    var hora = (fecha.getHours() << 11) | (fecha.getMinutes() << 5) | (fecha.getSeconds() >> 1);
    var dia = ((Math.max(fecha.getFullYear(), 1980) - 1980) << 9) | ((fecha.getMonth() + 1) << 5) | fecha.getDate();
    var partes = [], central = [], desplazamiento = 0;
    archivos.forEach(function (a) {
      var nombre = utf8(a.nombre);
      var datos = typeof a.datos === 'string' ? utf8(a.datos) : a.datos;
      var crc = crc32(datos);
      var local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(6, 0x0800, true);
      local.setUint16(8, 0, true);
      local.setUint16(10, hora, true);
      local.setUint16(12, dia, true);
      local.setUint32(14, crc, true);
      local.setUint32(18, datos.length, true);
      local.setUint32(22, datos.length, true);
      local.setUint16(26, nombre.length, true);
      local.setUint16(28, 0, true);
      var cen = new DataView(new ArrayBuffer(46));
      cen.setUint32(0, 0x02014b50, true);
      cen.setUint16(4, 20, true);
      cen.setUint16(6, 20, true);
      cen.setUint16(8, 0x0800, true);
      cen.setUint16(10, 0, true);
      cen.setUint16(12, hora, true);
      cen.setUint16(14, dia, true);
      cen.setUint32(16, crc, true);
      cen.setUint32(20, datos.length, true);
      cen.setUint32(24, datos.length, true);
      cen.setUint16(28, nombre.length, true);
      cen.setUint32(42, desplazamiento, true);
      partes.push(new Uint8Array(local.buffer), nombre, datos);
      central.push(new Uint8Array(cen.buffer), nombre);
      desplazamiento += 30 + nombre.length + datos.length;
    });
    var tamCentral = central.reduce(function (s, p) { return s + p.length; }, 0);
    var fin = new DataView(new ArrayBuffer(22));
    fin.setUint32(0, 0x06054b50, true);
    fin.setUint16(8, archivos.length, true);
    fin.setUint16(10, archivos.length, true);
    fin.setUint32(12, tamCentral, true);
    fin.setUint32(16, desplazamiento, true);
    var todo = partes.concat(central, [new Uint8Array(fin.buffer)]);
    var total = todo.reduce(function (s, p) { return s + p.length; }, 0);
    var salida = new Uint8Array(total), pos = 0;
    todo.forEach(function (p) { salida.set(p, pos); pos += p.length; });
    return salida;
  }

  // --- Word (.docx) ---
  function xml(s) {
    return String(s)
      .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f￾￿]/g, '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  var FUENTE = '<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" w:cs="Courier New"/><w:sz w:val="20"/><w:szCs w:val="20"/>';
  function run(texto, opciones) {
    opciones = opciones || {};
    var rpr = (opciones.mono ? FUENTE : '') + (opciones.subrayado ? '<w:u w:val="single"/>' : '') + (opciones.cursiva ? '<w:i/>' : '');
    return '<w:r>' + (rpr ? '<w:rPr>' + rpr + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + xml(texto) + '</w:t></w:r>';
  }
  function parrafo(contenido, estilo, sinEspacio) {
    var ppr = (estilo ? '<w:pStyle w:val="' + estilo + '"/>' : '') + (sinEspacio ? '<w:spacing w:after="0"/>' : '');
    return '<w:p>' + (ppr ? '<w:pPr>' + ppr + '</w:pPr>' : '') + contenido + '</w:p>';
  }
  var ENFASIS = /_([^_\n]+)_/g;
  function parrafoConEnfasis(texto) {
    var runs = '', pos = 0, m;
    ENFASIS.lastIndex = 0;
    while ((m = ENFASIS.exec(texto)) !== null) {
      if (m.index > pos) runs += run(texto.slice(pos, m.index), { mono: true });
      runs += run(m[1], { mono: true, subrayado: true });
      pos = m.index + m[0].length;
    }
    if (pos < texto.length) runs += run(texto.slice(pos), { mono: true });
    return parrafo(runs, '', true);
  }
  function celda(texto, mono, ancho) {
    return '<w:tc><w:tcPr><w:tcW w:w="' + ancho + '" w:type="dxa"/></w:tcPr>' + parrafo(run(texto, { mono: mono }), '', true) + '</w:tc>';
  }

  function aDocx(turnos, titulo, ancho, version, fecha) {
    fecha = fecha || new Date();
    titulo = titulo || 'Transcripción con el sistema Jefferson';
    var NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
    var cuerpo = [];
    cuerpo.push(parrafo(run(titulo), 'Heading1'));
    cuerpo.push(parrafo(run(('Exportado: ' + fechaCorta(fecha) + ' · ' + HERRAMIENTA + ' ' + (version || '')).trim(), { cursiva: true })));
    cuerpo.push(parrafo(run('Transcripción asistida: las pausas y los solapamientos se escribieron a mano o se calcularon ' +
      'con otra herramienta; revísalos escuchando el audio.')));
    numerar(turnos, ancho || 72).forEach(function (l) { cuerpo.push(parrafoConEnfasis(l)); });
    cuerpo.push(parrafo(run('Símbolos usados'), 'Heading2'));
    var borde = '<w:top w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:left w:val="single" w:sz="4" w:space="0" w:color="auto"/>' +
      '<w:bottom w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:right w:val="single" w:sz="4" w:space="0" w:color="auto"/>' +
      '<w:insideH w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="auto"/>';
    var tabla = '<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>' + borde + '</w:tblBorders>' +
      '<w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="1" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr>' +
      '<w:tblGrid><w:gridCol w:w="2600"/><w:gridCol w:w="6760"/></w:tblGrid>';
    tabla += '<w:tr>' + celda('Símbolo', false, 2600) + celda('Qué registra', false, 6760) + '</w:tr>';
    tablaSimbolos().forEach(function (f) { tabla += '<w:tr>' + celda(f[0], true, 2600) + celda(f[1], false, 6760) + '</w:tr>'; });
    tabla += '</w:tbl>';
    cuerpo.push(tabla);
    cuerpo.push('<w:p/>');
    cuerpo.push(parrafo(run('Referencia: ' + REFERENCIA)));
    var documento = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document ' + NS + '><w:body>' +
      cuerpo.join('') +
      '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" ' +
      'w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>';

    var estilos = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:styles ' + NS + '>' +
      '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/>' +
      '<w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="es-CO"/></w:rPr></w:rPrDefault>' +
      '<w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>' +
      '<w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr>' +
      '<w:rPr><w:b/><w:color w:val="17181A"/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>' +
      '<w:pPr><w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="1"/></w:pPr>' +
      '<w:rPr><w:b/><w:color w:val="17181A"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style>' +
      '</w:styles>';

    var iso = fecha.toISOString().replace(/\.\d{3}Z$/, 'Z');
    var core = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
      'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" ' +
      'xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      '<dc:title>' + xml(titulo) + '</dc:title>' +
      '<dc:subject>Transcripción para análisis de la conversación</dc:subject>' +
      '<dc:creator></dc:creator><cp:lastModifiedBy></cp:lastModifiedBy>' +
      '<dc:description>' + xml(('Generado con ' + HERRAMIENTA + ' ' + (version || '')).trim()) + '</dc:description>' +
      '<dcterms:created xsi:type="dcterms:W3CDTF">' + iso + '</dcterms:created>' +
      '<dcterms:modified xsi:type="dcterms:W3CDTF">' + iso + '</dcterms:modified>' +
      '</cp:coreProperties>';
    var app = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">' +
      '<Application>' + xml(HERRAMIENTA) + '</Application></Properties>';
    var tipos = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
      '</Types>';
    var rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
      '</Relationships>';
    var relsDoc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>';
    return crearZip([
      { nombre: '[Content_Types].xml', datos: tipos },
      { nombre: '_rels/.rels', datos: rels },
      { nombre: 'word/document.xml', datos: documento },
      { nombre: 'word/_rels/document.xml.rels', datos: relsDoc },
      { nombre: 'word/styles.xml', datos: estilos },
      { nombre: 'docProps/core.xml', datos: core },
      { nombre: 'docProps/app.xml', datos: app }
    ], fecha);
  }

  var EJEMPLO = 'E: y cuando llegaste a la escuela (0.6) ¿qué encontraste?\n' +
    '(1.4)\n' +
    'P1: bueno (.) lo primero fue el pa:tio >todo estaba lleno< de [gente\n' +
    'E: [mhm\n' +
    'P1: y yo °no sabía para dónde ir° (0,8) la verdad\n' +
    'E: _nadie_ te recibió=\n' +
    'P1: =NADIE ((risas)) .hh fue raro';

  var Jefferson = {
    VERSION: VERSION, HERRAMIENTA: HERRAMIENTA, MICROPAUSA: MICROPAUSA, UMBRAL_MINIMO: UMBRAL_MINIMO,
    ERROR: ERROR, AVISO: AVISO, SIMBOLOS: SIMBOLOS, REFERENCIA: REFERENCIA, EJEMPLO: EJEMPLO,
    redondearDecima: redondearDecima, formatoPausa: formatoPausa, esPausaValida: esPausaValida,
    normalizarPausas: normalizarPausas, quitarPuntuacion: quitarPuntuacion, leerTranscripcion: leerTranscripcion,
    turnosATexto: turnosATexto, numerar: numerar, envolver: envolver, validar: validar, resumen: resumen,
    tablaSimbolos: tablaSimbolos, cabecera: cabecera, aTxt: aTxt, aTsv: aTsv, aDocx: aDocx,
    crc32: crc32, crearZip: crearZip, esSilencio: esSilencio
  };
  global.Jefferson = Jefferson;

  // ---------------------------------------------------------------------------
  // Interfaz (solo en el navegador)
  // ---------------------------------------------------------------------------
  if (typeof document === 'undefined') return;

  function iniciar() {
    var raiz = document.getElementById('jef-app');
    if (!raiz) return;
    raiz.classList.add('jef-listo');
    var editor = document.getElementById('jef-editor');
    var titulo = document.getElementById('jef-titulo');
    var anchoIn = document.getElementById('jef-ancho');
    var paleta = document.getElementById('jef-paleta');
    var estado = document.getElementById('jef-estado');
    var resumenEl = document.getElementById('jef-resumen');
    var lista = document.getElementById('jef-hallazgos');
    var vista = document.getElementById('jef-vista');

    SIMBOLOS.forEach(function (s) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'jef-simbolo';
      b.textContent = s[0];
      b.title = s[3];
      b.setAttribute('aria-label', 'Insertar ' + s[0] + ': ' + s[3]);
      // Evita que el botón robe la selección del editor al tocarlo.
      b.addEventListener('mousedown', function (e) { e.preventDefault(); });
      b.addEventListener('click', function () { insertar(s[1], s[2]); });
      paleta.appendChild(b);
    });

    function insertar(antes, despues) {
      var ini = editor.selectionStart, fin = editor.selectionEnd;
      var sel = editor.value.slice(ini, fin);
      editor.focus();
      editor.setRangeText(antes + sel + despues, ini, fin, 'end');
      if (!sel && despues) editor.selectionStart = editor.selectionEnd = ini + antes.length;
      actualizar();
    }

    function ancho() {
      var n = parseInt(anchoIn.value, 10);
      if (!Number.isFinite(n)) n = 72;
      return Math.min(Math.max(n, 50), 100);
    }

    function decir(msg) { estado.textContent = ''; window.setTimeout(function () { estado.textContent = msg; }, 30); }

    function irALinea(n) {
      var lineas = editor.value.split('\n');
      var ini = 0;
      for (var i = 0; i < n - 1 && i < lineas.length; i++) ini += lineas[i].length + 1;
      var fin = ini + (lineas[n - 1] || '').length;
      editor.focus();
      editor.setSelectionRange(ini, fin);
      var alto = parseFloat(getComputedStyle(editor).lineHeight) || 22;
      editor.scrollTop = Math.max((n - 3) * alto, 0);
    }

    var hallazgos = [];
    function actualizar() {
      var texto = editor.value;
      hallazgos = validar(texto);
      lista.innerHTML = '';
      if (!strip(texto)) {
        resumenEl.textContent = 'Pega o escribe una transcripción para revisarla.';
        vista.textContent = '';
        return;
      }
      resumenEl.textContent = resumen(hallazgos);
      resumenEl.className = 'jef-resumen ' + (hallazgos.some(function (h) { return h.tipo === ERROR; }) ? 'jef-hay-error' : hallazgos.length ? 'jef-hay-aviso' : 'jef-ok');
      hallazgos.forEach(function (h) {
        var li = document.createElement('li');
        li.className = 'jef-' + h.tipo;
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'jef-ir';
        b.textContent = 'Línea ' + h.linea;
        b.setAttribute('aria-label', (h.tipo === ERROR ? 'Error' : 'Aviso') + ' en la línea ' + h.linea + ': ir a la línea en el editor');
        b.addEventListener('click', function () { irALinea(h.linea); });
        var tipo = document.createElement('span');
        tipo.className = 'jef-tipo';
        tipo.textContent = h.tipo === ERROR ? 'Error' : 'Aviso';
        var msg = document.createElement('span');
        msg.className = 'jef-msg';
        msg.textContent = (h.hablante ? h.hablante === '?' ? '' : h.hablante + ' · ' : '(silencio) · ') + h.mensaje;
        li.appendChild(tipo); li.appendChild(b); li.appendChild(msg);
        lista.appendChild(li);
      });
      vista.textContent = numerar(leerTranscripcion(texto), ancho()).join('\n');
    }

    var espera = null;
    editor.addEventListener('input', function () { window.clearTimeout(espera); espera = window.setTimeout(actualizar, 300); });
    anchoIn.addEventListener('change', actualizar);

    document.getElementById('jef-ejemplo').addEventListener('click', function () {
      if (strip(editor.value) && !window.confirm('Esto reemplaza el texto del editor por el ejemplo inventado. ¿Continuar?')) return;
      editor.value = EJEMPLO;
      actualizar();
      decir('Ejemplo inventado cargado. ' + resumen(hallazgos));
    });
    document.getElementById('jef-pausas').addEventListener('click', function () {
      var r = normalizarPausas(editor.value);
      if (r[1]) { editor.focus(); editor.select(); editor.setRangeText(r[0], 0, editor.value.length, 'end'); }
      actualizar();
      decir(r[1] ? 'Se corrigieron ' + r[1] + ' pausa(s). ' + resumen(hallazgos) : 'No había pausas por corregir.');
    });
    document.getElementById('jef-validar').addEventListener('click', function () {
      actualizar();
      decir(strip(editor.value) ? resumen(hallazgos) : 'Pega o escribe una transcripción para revisarla.');
      if (hallazgos.length) lista.querySelector('button').focus();
    });

    function descargar(contenido, nombre, tipo) {
      var blob = new Blob([contenido], { type: tipo });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = nombre;
      document.body.appendChild(a); a.click(); a.remove();
      window.setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    }
    function exportar(formato) {
      if (!strip(editor.value)) { decir('Pega o escribe una transcripción antes de exportar.'); return; }
      actualizar();
      var turnos = leerTranscripcion(editor.value);
      var t = strip(titulo.value);
      if (formato === 'txt') descargar(aTxt(turnos, t, ancho(), VERSION), 'transcripcion-jefferson.txt', 'text/plain;charset=utf-8');
      if (formato === 'docx') descargar(aDocx(turnos, t, ancho(), VERSION), 'transcripcion-jefferson.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      if (formato === 'tsv') descargar(aTsv(turnos), 'transcripcion-jefferson.tsv', 'text/tab-separated-values;charset=utf-8');
      var errores = hallazgos.filter(function (h) { return h.tipo === ERROR; }).length;
      decir('Archivo .' + formato + ' generado en tu equipo.' + (errores ? ' Ojo: quedan ' + errores + ' error(es) de notación sin corregir.' : ''));
    }
    ['txt', 'docx', 'tsv'].forEach(function (f) {
      document.getElementById('jef-exp-' + f).addEventListener('click', function () { exportar(f); });
    });
    actualizar();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})(typeof globalThis !== 'undefined' ? globalThis : this);

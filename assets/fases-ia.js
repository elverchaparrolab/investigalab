/* Gráfico interactivo: uso de la IA en las seis fases de investigación. */
(function () {
const S = "https://elverchaparro.com";
const U = {"ChatGPT": "https://chatgpt.com/", "Claude": "https://claude.ai/", "Consensus": "https://consensus.app/", "Perplexity": "https://www.perplexity.ai/", "STORM": "https://storm.genie.stanford.edu/", "Elicit": "https://elicit.com/", "Semantic Scholar": "https://www.semanticscholar.org/", "Undermind": "https://www.undermind.ai/", "SciSpace": "https://scispace.com/", "Ai2 Asta": "https://asta.allen.ai/", "ResearchRabbit": "https://www.researchrabbit.ai/", "Connected Papers": "https://www.connectedpapers.com/", "Litmaps": "https://www.litmaps.com/", "Rayyan": "https://www.rayyan.ai/", "ASReview": "https://asreview.nl/", "Scite": "https://scite.ai/", "Scholarcy": "https://www.scholarcy.com/", "Gemini Notebook (antes NotebookLM)": "https://notebook.google/", "Google Pinpoint": "https://journaliststudio.google.com/pinpoint/about/es_es/", "Otter.ai": "https://otter.ai/", "Trint": "https://trint.com/", "Sonix": "https://sonix.ai/", "Happy Scribe": "https://www.happyscribe.com/", "f4 (audiotranskription)": "https://www.audiotranskription.de/en/", "ATLAS.ti": "https://atlasti.com/ai-info", "MAXQDA (AI Assist y Tailwind)": "https://www.maxqda.com/about", "NVivo": "https://lumivero.com/products/nvivo/", "QualCoder": "https://qualcoder.wordpress.com/", "Delve": "https://delvetool.com/", "InfraNodus": "https://infranodus.com/", "Gemini": "https://gemini.google.com/"};

const F = [
  {
    "t": "Formular la pregunta",
    "c": "#1d87b8",
    "capa": "Pregunta y objetivos",
    "prod": "Pregunta situada, alcance y objetivos.",
    "retoma": "Punto de partida: tu inquietud.",
    "ia": [
      [
        [
          "ChatGPT",
          "Claude"
        ],
        "proponen alternativas y ayudan a contrastar la coherencia de la pregunta"
      ],
      [
        [
          "Consensus",
          "Perplexity"
        ],
        "exploran antecedentes; Perplexity también consulta la web general"
      ],
      [
        [
          "STORM"
        ],
        "explora perspectivas y un esquema inicial con fuentes web; no reemplaza una revisión académica"
      ]
    ],
    "decide": "La pertinencia, el alcance y la viabilidad de tu pregunta.",
    "ras": "Alternativas, fuentes consultadas y razones para elegir la pregunta.",
    "lim": "Verifica las fuentes originales y el contexto; una síntesis no demuestra un vacío.",
    "links": [
      [
        "La fase en la Ruta",
        "https://investigium.github.io/ruta-investigacion-ia/?v=3#ruta"
      ]
    ],
    "obsidian": "Registra tu inquietud, conecta conceptos y conserva las preguntas descartadas con sus razones."
  },
  {
    "t": "Revisar la literatura",
    "c": "#1e8e75",
    "capa": "Tabla de evidencia y vacío",
    "prod": "Tabla de evidencia, criterios de selección y vacío argumentado.",
    "retoma": "Retoma la pregunta.",
    "ia": [
      [
        [
          "Elicit",
          "Consensus",
          "Semantic Scholar",
          "Undermind"
        ],
        "apoyan el descubrimiento de estudios; Elicit también ayuda a extraer datos en tablas"
      ],
      [
        [
          "SciSpace",
          "Ai2 Asta"
        ],
        "apoyan la búsqueda y la lectura con referencias que debes comprobar"
      ],
      [
        [
          "ResearchRabbit",
          "Connected Papers",
          "Litmaps"
        ],
        "exploran relaciones bibliográficas; Connected Papers muestra similitud, no un árbol directo de citas"
      ],
      [
        [
          "Rayyan",
          "ASReview"
        ],
        "apoyan el cribado y la priorización; tú aplicas y documentas los criterios"
      ],
      [
        [
          "Scite",
          "Scholarcy"
        ],
        "ayudan a revisar contextos de citación y a preparar fichas de lectura, respectivamente"
      ]
    ],
    "decide": "Qué estudios entran, la calidad de la evidencia y qué vacío puedes sostener.",
    "ras": "Base, búsqueda, fecha, duplicados, exclusiones y tabla de evidencia.",
    "lim": "Ningún servicio garantiza exhaustividad. Scite clasifica contextos de citas: no certifica por sí solo que una afirmación sea verdadera.",
    "links": [
      [
        "Revisión sistemática",
        "https://investigium.github.io/ruta-investigacion-ia/?v=3#rsl"
      ]
    ],
    "obsidian": "Escribe fichas bibliográficas y notas propias, enlaza conceptos y distingue citas literales de interpretaciones.",
    "vuelve": "Si los antecedentes muestran una pregunta resuelta o demasiado amplia, vuelve a formularla."
  },
  {
    "t": "Diseñar la metodología",
    "c": "#6d55b8",
    "capa": "Diseño e instrumentos",
    "prod": "Enfoque, método, muestreo, técnicas e instrumentos justificados.",
    "retoma": "Retoma la pregunta y la literatura.",
    "ia": [
      [
        [
          "Claude",
          "ChatGPT"
        ],
        "ayudan a contrastar alternativas de diseño y a revisar la matriz de coherencia"
      ],
      [
        [
          "Gemini Notebook (antes NotebookLM)"
        ],
        "permite consultar las fuentes metodológicas aportadas y revisar sus referencias"
      ]
    ],
    "decide": "El método y su coherencia con la pregunta, apoyándote en autores y fuentes originales.",
    "ras": "Decisiones, alternativas consideradas, autores y versiones de instrumentos.",
    "lim": "El método lo eliges y fundamentas tú. Los modelos pueden mezclar enfoques o inventar referencias.",
    "links": [
      [
        "Metodologías y laboratorios",
        "https://elverchaparro.com/metodologias/"
      ]
    ],
    "obsidian": "Mantén una nota de decisiones metodológicas enlazada a tus objetivos, autores e instrumentos."
  },
  {
    "t": "Recoger los datos",
    "c": "#9c6b12",
    "capa": "Corpus con consentimientos",
    "prod": "Corpus documentado, transcripciones revisadas y consentimientos.",
    "retoma": "Retoma los instrumentos.",
    "ia": [
      [
        [
          "Google Pinpoint"
        ],
        "ayuda a explorar documentos y a transcribir grabaciones; comprueba la disponibilidad de cada función"
      ],
      [
        [
          "Otter.ai",
          "Trint",
          "Sonix",
          "Happy Scribe"
        ],
        "proponen transcripciones que debes cotejar con el audio y el idioma de tus participantes"
      ],
      [
        [
          "f4 (audiotranskription)"
        ],
        "reúne transcripción y preparación de entrevistas para su análisis"
      ]
    ],
    "decide": "Qué recoger, con qué consentimiento y qué transcripción representa fielmente lo dicho.",
    "ras": "Originales intactos, origen, consentimiento, hablantes y correcciones de transcripción.",
    "lim": "Una plataforma externa puede recibir audio y texto. Revisa consentimiento, condiciones de datos y alternativas locales antes de cargar material.",
    "links": [
      [
        "Ética y datos",
        "https://investigium.github.io/ruta-investigacion-ia/?v=3#reglas"
      ]
    ],
    "obsidian": "Lleva el diario de campo y los metadatos autorizados; enlaza las notas sin publicar datos identificables.",
    "vuelve": "Si el piloto muestra problemas en un instrumento, vuelve al diseño metodológico."
  },
  {
    "t": "Analizar los datos",
    "c": "#b83d62",
    "capa": "Interpretaciones y evidencia",
    "prod": "Interpretaciones y hallazgos con evidencia, según el método elegido.",
    "retoma": "Retoma el corpus revisado.",
    "ia": [
      [
        [
          "ATLAS.ti",
          "MAXQDA (AI Assist y Tailwind)",
          "NVivo"
        ],
        "ofrecen funciones opcionales de IA para consultar, resumir o apoyar la codificación; revisa versión, licencia y servicio"
      ],
      [
        [
          "QualCoder",
          "Delve"
        ],
        "permiten análisis cualitativo con apoyos opcionales de IA; revisa dónde se procesan los datos"
      ],
      [
        [
          "InfraNodus"
        ],
        "explora redes textuales y conexiones temáticas; un grafo no sustituye la interpretación"
      ],
      [
        [
          "Claude",
          "ChatGPT",
          "Gemini"
        ],
        "proponen lecturas o contrastes de textos e imágenes que requieren comprobación contra el corpus"
      ]
    ],
    "decide": "La interpretación, la pertinencia de cada propuesta y la suficiencia de evidencia según tu enfoque.",
    "ras": "Fragmento original, memo, cambios y propuestas de IA aceptadas o descartadas con justificación.",
    "lim": "La codificación o la saturación no son exigencias universales. En ACD, fenomenología y Rizoma respeta los criterios propios de cada método. MAXQDA AI Assist y Tailwind son productos distintos.",
    "links": [
      [
        "Método y laboratorio ACD",
        "https://elverchaparro.com/metodologias/analisis-critico-del-discurso/"
      ],
      [
        "Laboratorios metodológicos",
        "https://elverchaparro.com/#laboratorios"
      ]
    ],
    "obsidian": "Conecta memos, fragmentos autorizados y argumentos; el grafo visualiza enlaces registrados, no demuestra relaciones causales.",
    "vuelve": "Si faltan contrastes o evidencia, revisa el corpus y decide si necesitas recoger más datos."
  },
  {
    "t": "Escribir y revisar",
    "c": "#992b25",
    "capa": "Informe y declaración de IA",
    "prod": "Argumento, informe y declaración del uso de IA.",
    "retoma": "Retoma las interpretaciones y su evidencia.",
    "ia": [
      [
        [
          "Claude",
          "ChatGPT",
          "Gemini"
        ],
        "ayudan a revisar claridad, estructura y coherencia del borrador"
      ],
      [
        [
          "SciSpace",
          "Gemini Notebook (antes NotebookLM)"
        ],
        "ayudan a volver a las fuentes durante la discusión; comprueba cada pasaje citado"
      ],
      [
        [
          "Scite"
        ],
        "permite examinar el contexto de las citas; la adecuación de la cita al argumento debes revisarla tú"
      ]
    ],
    "decide": "El argumento, la autoría y la versión final.",
    "ras": "Herramienta, tarea, fecha, fuentes, cambios y revisión humana.",
    "lim": "No atribuyas a una fuente lo que no dice. Revisa la política de IA de tu universidad o revista.",
    "links": [
      [
        "Rúbrica de coherencia",
        "https://investigium.github.io/ruta-investigacion-ia/?v=3#rubrica"
      ],
      [
        "Plantilla de trazabilidad",
        "https://investigium.github.io/ruta-investigacion-ia/plantilla-trazabilidad.docx"
      ]
    ],
    "obsidian": "Transforma notas conectadas en un esquema de escritura y mantén cada argumento enlazado a su evidencia.",
    "vuelve": "Antes de cerrar la discusión, actualiza la búsqueda bibliográfica."
  }
];
// Retornos: [desde, hacia]
const RET = [[1,0],[3,2],[4,3],[5,1]];

const NS = "http://www.w3.org/2000/svg", C = 280, RAD = 182;
const pos = i => { const a = -Math.PI/2 + i*2*Math.PI/F.length; return [C + RAD*Math.cos(a), C + RAD*Math.sin(a), a]; };
const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent && parent.appendChild(e); return e; };
const tools = f => [...new Set(f.ia.flatMap(x => x[0]))];

const gR = document.getElementById("retornos");
const retEls = RET.map(([a, b]) => {
  const [x1, y1] = pos(a), [x2, y2] = pos(b);
  const mx = C + (x1 + x2 - 2*C) * .18, my = C + (y1 + y2 - 2*C) * .18;
  const p = el("path", {d:`M${x1} ${y1} Q${mx} ${my} ${x2} ${y2}`, class:"retorno"}, gR);
  p.style.setProperty("--c", F[a].c); p.dataset.from = a; return p;
});

const gF = document.getElementById("fases");
const nodos = F.map((f, i) => {
  const [x, y, ang] = pos(i);
  const g = el("g", {class:"fase", tabindex:"0", role:"button", "aria-label":`Fase ${i+1}: ${f.t}`}, gF);
  g.style.setProperty("--c", f.c);
  el("circle", {class:"halo", cx:x, cy:y, r:52}, g);
  // Satélites de IA en órbita
  const orb = el("g", {class:"orbita"}, g);
  const ts = tools(f);
  ts.forEach((t, k) => {
    const a = k * 2*Math.PI/ts.length, sx = x + 40*Math.cos(a), sy = y + 40*Math.sin(a);
    el("circle", {class:"sat", cx:sx, cy:sy, r:8}, orb);
    const tx = el("text", {class:"satlbl", x:sx, y:sy}, orb); tx.textContent = t[0];
  });
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) orb.animate([{transform:`rotate(0deg)`},{transform:`rotate(360deg)`}], {duration: 26000 + i*3000, iterations: Infinity, direction: i % 2 ? "reverse" : "normal"});
  orb.style.transformOrigin = `${x}px ${y}px`;
  el("circle", {class:"nodo", cx:x, cy:y, r:24}, g);
  const n = el("text", {class:"num", x:x, y:y}, g); n.textContent = String(i+1).padStart(2, "0");
  const lx = x + 26*Math.sign(Math.round(Math.cos(ang)*100)), ly = y + 70*Math.sign(Math.sin(ang)) + 4;
  const words = f.t.split(" "), half = Math.ceil(words.length/2);
  [words.slice(0, half).join(" "), words.slice(half).join(" ")].forEach((w, k) => {
    const tt = el("text", {class:"nom", x:lx, y:ly, dy:`${(k - .5)*1.2}em`}, g); tt.textContent = w;
  });
  return g;
});

const capas = document.getElementById("capas");
const capaEls = F.map(f => { const d = document.createElement("div"); d.className = "capa"; d.textContent = f.capa; d.style.setProperty("--c", f.c); capas.appendChild(d); return d; });

const panel = document.getElementById("panel");
const link = (t, u) => `<a href="${u}" target="_blank" rel="noreferrer noopener">${t}</a>`;
function mostrar(i) {
  const f = F[i];
  nodos.forEach((g, k) => g.classList.toggle("on", k === i));
  capaEls.forEach((c, k) => { c.classList.toggle("llena", k <= i); c.classList.toggle("actual", k === i); });
  retEls.forEach(p => p.classList.toggle("on", +p.dataset.from === i));
  panel.style.setProperty("--c", f.c);
  panel.innerHTML = `<div class="fade">
    <div class="n">${String(i+1).padStart(2,"0")}</div><h3>${f.t}</h3><div class="retoma">${f.retoma}</div>
    <div class="lbl">Produce</div><p>${f.prod}</p>
    <div class="lbl c">Herramientas con funciones de IA</div>
    <ul class="ias">${f.ia.map(([ns, t]) => `<li><span>${ns.map(n => `<a class="chip" href="${U[n]}" target="_blank" rel="noreferrer noopener">${n}</a>`).join(" ")}</span><span>${t}.</span></li>`).join("")}</ul>
    <div class="support"><h4>Obsidian · notas y conexiones, sin IA obligatoria</h4><p>${f.obsidian}</p><p><a href="${S}/contenido/#obsidian" target="_top">Ver una práctica con Obsidian</a></p></div>
    <div class="lbl">Tú decides</div><p>${f.decide}</p>
    <div class="dos"><div><div class="lbl">Deja registrado</div><p>${f.ras}</p></div><div><div class="lbl">Cuidado</div><p>${f.lim}</p></div></div>
    ${f.vuelve ? `<div class="vuelve">↺ ${f.vuelve}</div>` : ""}
    <div class="links"><a href="#ia-fase-${i+1}">Ver esta fase en el directorio</a>${f.links.map(([t, u]) => link(t, u)).join("")}</div></div>`;
}

nodos.forEach((g, i) => {
  const ir = () => { if (!g.classList.contains("on")) mostrar(i); };
  g.addEventListener("mouseenter", ir); g.addEventListener("click", ir); g.addEventListener("focus", ir);
  g.addEventListener("keydown", e => { if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); nodos[(i+1) % F.length].focus(); } if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); nodos[(i+F.length-1) % F.length].focus(); } });
});
mostrar(0);
})();

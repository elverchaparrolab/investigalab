// Descargas (CSV, Excel, RIS, BibTeX) y envío a Zotero. La clave de Zotero va directo a api.zotero.org y solo vive en esta página mientras está abierta.
window.BuscadorExportar = (function () {
  const COLS = ["Título", "Autores", "Año", "Publicación", "Citas", "DOI", "Enlace", "Tipo", "Idioma", "Fuentes", "Resumen"];
  const fila = w => [w.title, w.authors.join("; "), w.year || "", w.venue || "", w.citations ?? "", w.doi || "", w.url || "", w.tipoN || "", w.idiomaN || "", w.fuentes.join("; "), w.abstract || ""];
  // Tipo de documento → [RIS, BibTeX, campo BibTeX de la publicación, Zotero, campo Zotero de la publicación]
  const CLASE = {
    articulo: ["JOUR", "article", "journal", "journalArticle", "publicationTitle"], revision: ["JOUR", "article", "journal", "journalArticle", "publicationTitle"], resena: ["JOUR", "article", "journal", "journalArticle", "publicationTitle"],
    preprint: ["UNPB", "misc", "howpublished", "preprint", "repository"], libro: ["BOOK", "book", "publisher", "book", "publisher"], capitulo: ["CHAP", "incollection", "booktitle", "bookSection", "bookTitle"],
    tesis: ["THES", "phdthesis", "school", "thesis", "university"], ponencia: ["CPAPER", "inproceedings", "booktitle", "conferencePaper", "proceedingsTitle"], informe: ["RPRT", "techreport", "institution", "report", "institution"],
    datos: ["DATA", "misc", "howpublished", "dataset", "repository"], otros: ["GEN", "misc", "howpublished", "document", "publisher"]
  };
  const clase = w => CLASE[w.tipo] || CLASE.otros;
  function bajar(nombre, datos, tipo) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([datos], { type: tipo }));
    a.download = nombre; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function csv(ws) {
    const c = v => { let s = String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
    return "﻿" + [COLS, ...ws.map(fila)].map(f => f.map(c).join(",")).join("\r\n");
  }
  const una = s => String(s || "").replace(/\s+/g, " ").trim();
  function ris(ws) {
    return "﻿" + ws.map(w => ["TY  - " + clase(w)[0], "TI  - " + una(w.title), ...w.authors.map(a => "AU  - " + una(a)), w.year && "PY  - " + w.year, w.venue && "T2  - " + una(w.venue), w.doi && "DO  - " + w.doi, w.url && "UR  - " + w.url, w.abstract && "AB  - " + una(w.abstract), "ER  - "].filter(Boolean).join("\r\n")).join("\r\n\r\n") + "\r\n";
  }
  function bibtex(ws) {
    const t = s => una(s).replace(/\\/g, "\\textbackslash ").replace(/[{}]/g, "").replace(/([&%$#_])/g, "\\$1"), vistas = {};
    return ws.map(w => {
      const ape = (w.authors[0] || "anonimo"), base = (ape.includes(",") ? ape.split(",")[0] : ape.split(" ").pop()).normalize("NFD").replace(/[^A-Za-z]/g, "").toLowerCase() || "anonimo";
      let k = base + (w.year || "sf"); vistas[k] = (vistas[k] || 0) + 1; if (vistas[k] > 1) k += "_" + vistas[k];
      const c = { title: `{${t(w.title)}}`, author: w.authors.map(t).join(" and "), year: w.year, [clase(w)[2]]: t(w.venue), doi: w.doi, url: w.url, abstract: t(w.abstract) };
      return `@${clase(w)[1]}{${k},\n${Object.entries(c).filter(x => x[1]).map(([a, b]) => `  ${a} = {${b}}`).join(",\n")}\n}`;
    }).join("\n\n") + "\n";
  }

  // Excel: un .xlsx es un ZIP con XML. Aquí se escribe sin compresión para no cargar una librería externa.
  const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = b => { let c = ~0; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
  function zip(archivos) {
    const E = new TextEncoder(), partes = [], indice = []; let pos = 0;
    const cab = (firma, campos) => { const l = campos.reduce((s, [n]) => s + n, 4), v = new DataView(new ArrayBuffer(l)); v.setUint32(0, firma, true); let p = 4; for (const [n, x] of campos) { n === 2 ? v.setUint16(p, x, true) : v.setUint32(p, x, true); p += n; } return new Uint8Array(v.buffer); };
    for (const [nombre, txt] of archivos) {
      const n = E.encode(nombre), d = E.encode(txt), comun = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 0x21], [4, crc(d)], [4, d.length], [4, d.length], [2, n.length], [2, 0]];
      const h = cab(0x04034b50, comun); partes.push(h, n, d);
      indice.push(cab(0x02014b50, [[2, 20], ...comun, [2, 0], [2, 0], [2, 0], [4, 0], [4, pos]]), n);
      pos += h.length + n.length + d.length;
    }
    const largo = indice.reduce((s, x) => s + x.length, 0);
    return new Blob([...partes, ...indice, cab(0x06054b50, [[2, 0], [2, 0], [2, archivos.length], [2, archivos.length], [4, largo], [4, pos], [2, 0]])]);
  }
  function excel(ws) {
    const X = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, "").replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c])).slice(0, 32000);
    const celda = (v, e) => typeof v === "number" ? `<c><v>${v}</v></c>` : `<c t="inlineStr"${e ? ' s="1"' : ""}><is><t xml:space="preserve">${X(v)}</t></is></c>`;
    const C = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', M = "http://schemas.openxmlformats.org/spreadsheetml/2006/main", R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", P = "http://schemas.openxmlformats.org/package/2006", T = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
    return zip([
      ["[Content_Types].xml", `${C}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${T}worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${T}styles+xml"/></Types>`],
      ["_rels/.rels", `${C}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ["xl/workbook.xml", `${C}<workbook xmlns="${M}" xmlns:r="${R}"><sheets><sheet name="Resultados" sheetId="1" r:id="rId1"/></sheets></workbook>`],
      ["xl/_rels/workbook.xml.rels", `${C}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
      ["xl/styles.xml", `${C}<styleSheet xmlns="${M}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf xfId="0"/><xf xfId="0" fontId="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
      ["xl/worksheets/sheet1.xml", `${C}<worksheet xmlns="${M}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${[60, 36, 8, 34, 8, 28, 40, 20, 14, 30, 90].map((a, i) => `<col min="${i + 1}" max="${i + 1}" width="${a}" customWidth="1"/>`).join("")}</cols><sheetData><row>${COLS.map(c => celda(c, 1)).join("")}</row>${ws.map(w => `<row>${fila(w).map(v => celda(v)).join("")}</row>`).join("")}</sheetData><autoFilter ref="A1:K${ws.length + 1}"/></worksheet>`]
    ]);
  }

  const ZOT = "https://api.zotero.org", cab = k => ({ "Zotero-API-Key": k, "Zotero-API-Version": "3" });
  async function zoteroEntrar(clave) {
    const r = await fetch(ZOT + "/keys/current", { headers: cab(clave) });
    if (!r.ok) throw new Error("Zotero no reconoce esa clave.");
    const d = await r.json();
    if (!d.access?.user?.library || !d.access.user.write) throw new Error("La clave no tiene permiso para escribir en tu biblioteca.");
    return { id: d.userID, nombre: d.username };
  }
  const item = w => ({
    itemType: clase(w)[3], title: una(w.title),
    creators: w.authors.map(a => { const [ap, no] = a.split(/,\s*/); return no ? { creatorType: "author", lastName: ap, firstName: no } : { creatorType: "author", name: a }; }),
    abstractNote: w.abstract || "", date: String(w.year || ""), DOI: w.doi || "", url: w.url || "", libraryCatalog: w.fuentes.join(", "),
    [clase(w)[4]]: una(w.venue), tags: [{ tag: "Investiga Lab" }]
  });
  async function zoteroEnviar(clave, usuario, ws, nombre) {
    const manda = async (que, datos) => {
      const r = await fetch(`${ZOT}/users/${usuario}/${que}`, { method: "POST", headers: { ...cab(clave), "Content-Type": "application/json", "Zotero-Write-Token": [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, "0")).join("") }, body: JSON.stringify(datos) });
      if (!r.ok) throw new Error(r.status === 413 ? "Tu biblioteca de Zotero no tiene espacio." : `Zotero respondió con error ${r.status}.`);
      return r.json();
    };
    const c = await manda("collections", [{ name: nombre.slice(0, 120) }]), col = c.successful?.["0"]?.key;
    if (!col) throw new Error("Zotero no pudo crear la colección.");
    let bien = 0, mal = 0;
    for (let i = 0; i < ws.length; i += 50) {
      const r = await manda("items", ws.slice(i, i + 50).map(w => ({ ...item(w), collections: [col] })));
      bien += Object.keys(r.successful || {}).length; mal += Object.keys(r.failed || {}).length;
    }
    return { bien, mal };
  }
  const F = {
    csv: ws => bajar("busqueda-investigalab.csv", csv(ws), "text/csv"),
    xlsx: ws => bajar("busqueda-investigalab.xlsx", excel(ws), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
    ris: ws => bajar("busqueda-investigalab.ris", ris(ws), "application/x-research-info-systems"),
    bib: ws => bajar("busqueda-investigalab.bib", bibtex(ws), "application/x-bibtex")
  };
  return { descargar: (f, ws) => F[f](ws), bajar, zoteroEntrar, zoteroEnviar, _: { csv, ris, bibtex, excel, item } };
})();

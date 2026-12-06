// ==========================================================================
// WAY — ESTANTE DE PDFs & DRAW, CADERNO DE ERROS, ESTATÍSTICAS & CONTEXTO IA
// ==========================================================================

import {
  computeTopicMastery,
  computeOverallMastery,
  getAutoReviewSchedule,
  getFsrsStats,
  createDefaultFsrsState
} from "./way-fsrs-cockpit.js";

const $ = (id) => document.getElementById(id);

function escapeHTML(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function generateId(prefix = "id") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function getDateKeyOffset(daysOffset) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatHoursMinutes(totalMin = 0) {
  const mins = Math.max(0, Math.round(totalMin));
  const h = Math.floor(mins / 60);
  const m = String(mins % 60).padStart(2, "0");
  return `${h}h ${m}m`;
}

// ==========================================================================
// ESTADO INTERNO DO MÓDULO STUDIO + INDEXEDDB LOCAL
// ==========================================================================
const studioState = {
  db: null,
  deps: null,

  // Leitor de PDF + Draw
  pdf: {
    items: [], // metadados carregados do IndexedDB
    activeId: null,
    activeMeta: null,
    pdfDoc: null,
    pageNum: 1,
    totalPages: 1,
    scale: 1.25,
    rendering: false,
    tool: "none", // none | pen | highlighter | eraser
    isDrawing: false,
    lastX: 0,
    lastY: 0
  }
};

function openStudioDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("WayStudioDB", 1);
    req.onupgradeneeded = (e) => {
      const idb = e.target.result;
      if (!idb.objectStoreNames.contains("pdfs")) {
        idb.createObjectStore("pdfs", { keyPath: "id" });
      }
      if (!idb.objectStoreNames.contains("pdfDrawings")) {
        idb.createObjectStore("pdfDrawings", { keyPath: "id" });
      }
      if (!idb.objectStoreNames.contains("errorImages")) {
        idb.createObjectStore("errorImages", { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function idbPut(storeName, value) {
  if (!studioState.db) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const tx = studioState.db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function idbGet(storeName, key) {
  if (!studioState.db) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const tx = studioState.db.transaction(storeName, "readonly");
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function idbGetAll(storeName) {
  if (!studioState.db) return Promise.resolve([]);
  return new Promise((resolve) => {
    try {
      const tx = studioState.db.transaction(storeName, "readonly");
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

function idbDelete(storeName, key) {
  if (!studioState.db) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const tx = studioState.db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ==========================================================================
// 1. ESTANTE DE PDFs + LEITOR VISUAL COM CANETA (DRAW)
// ==========================================================================
function getPdfDrawingKey(pdfId, pageNum) {
  return `${pdfId}__p${pageNum}`;
}

export async function renderPdfShelfView() {
  const userData = studioState.deps?.getUserData?.();
  const uid = studioState.deps?.getUid?.() || "local";
  if (!userData) return;

  // Popula selects de matérias
  const uploadSel = $("pdf-shelf-subject-select");
  const filterSel = $("pdf-shelf-filter");
  const subjects = userData.subjects || [];

  if (uploadSel) {
    const prev = uploadSel.value;
    uploadSel.innerHTML = `<option value="geral">Geral (Sem matéria)</option>`;
    subjects.forEach((s) => {
      const opt = document.createElement("option");
      opt.value = s.id;
      opt.textContent = s.name;
      uploadSel.appendChild(opt);
    });
    if (prev && Array.from(uploadSel.options).some((o) => o.value === prev)) {
      uploadSel.value = prev;
    }
  }

  if (filterSel) {
    const prev = filterSel.value || "all";
    filterSel.innerHTML = `<option value="all">Todas as matérias</option><option value="geral">Geral</option>`;
    subjects.forEach((s) => {
      const opt = document.createElement("option");
      opt.value = s.id;
      opt.textContent = s.name;
      filterSel.appendChild(opt);
    });
    if (Array.from(filterSel.options).some((o) => o.value === prev)) {
      filterSel.value = prev;
    }
  }

  const allPdfs = await idbGetAll("pdfs");
  studioState.pdf.items = allPdfs
    .filter((p) => p.uid === uid)
    .sort((a, b) => (b.lastOpenedAt || b.createdAt) - (a.lastOpenedAt || a.createdAt));

  renderPdfShelfGrid();
}

function renderPdfShelfGrid() {
  const grid = $("pdf-shelf-grid");
  if (!grid) return;

  const userData = studioState.deps?.getUserData?.();
  const filterVal = $("pdf-shelf-filter")?.value || "all";
  const subjects = userData?.subjects || [];

  const filtered = studioState.pdf.items.filter((item) => {
    if (filterVal === "all") return true;
    return (item.subjectId || "geral") === filterVal;
  });

  if (filtered.length === 0) {
    grid.innerHTML = `
      <div class="sm:col-span-2 lg:col-span-3 way-card p-10 text-center space-y-2.5">
        <div class="w-12 h-12 rounded-2xl bg-way-100 text-way-700 flex items-center justify-center mx-auto">
          <i data-lucide="file-pen-line" class="w-6 h-6"></i>
        </div>
        <h4 class="text-sm font-bold text-way-950">Sua Estante de PDFs está vazia</h4>
        <p class="text-xs text-slate-500 max-w-md mx-auto">
          Clique em <strong>Adicionar PDF à Estante</strong> para ler seus materiais com caneta, marca-texto e borracha direto na Way.
        </p>
      </div>`;
    studioState.deps?.refreshIcons?.();
    return;
  }

  grid.innerHTML = filtered
    .map((item) => {
      const subj = subjects.find((s) => s.id === item.subjectId);
      const subjLabel = subj ? subj.name : "Geral";
      const pct =
        item.totalPages > 0
          ? Math.min(100, Math.round(((item.lastPage || 1) / item.totalPages) * 100))
          : 0;
      const sizeMb = item.size ? `${(item.size / (1024 * 1024)).toFixed(1)} MB` : "";

      return `
        <div class="way-card p-4 flex flex-col justify-between space-y-3">
          <div class="space-y-2">
            <div class="flex items-start justify-between gap-2">
              <span class="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-way-100 text-way-800 truncate max-w-[75%]">${escapeHTML(subjLabel)}</span>
              <button type="button" data-pdf-del="${item.id}" class="p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 shrink-0" title="Remover PDF da estante">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            </div>
            <h4 class="text-sm font-bold text-way-950 line-clamp-2 leading-snug">${escapeHTML(item.name)}</h4>
            <p class="text-[11px] text-slate-500">
              Página ${item.lastPage || 1}${item.totalPages ? ` de ${item.totalPages}` : ""} ${sizeMb ? `· ${sizeMb}` : ""}
            </p>
            <div class="w-full h-1.5 bg-way-100 rounded-full overflow-hidden">
              <div class="h-full bg-way-600 rounded-full" style="width: ${pct}%"></div>
            </div>
          </div>

          <button type="button" data-pdf-open="${item.id}" class="w-full py-2 rounded-xl bg-way-600 hover:bg-way-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors">
            <i data-lucide="book-open-check" class="w-3.5 h-3.5"></i>
            <span>Continuar Leitura &amp; Draw</span>
          </button>
        </div>
      `;
    })
    .join("");

  studioState.deps?.refreshIcons?.();
}

async function openPdfInReader(pdfId) {
  if (!window.pdfjsLib) {
    studioState.deps?.showToast?.("Biblioteca PDF.js não carregada.", "error");
    return;
  }

  const record = await idbGet("pdfs", pdfId);
  if (!record || !record.blob) {
    studioState.deps?.showToast?.("Arquivo PDF não encontrado no armazenamento local.", "error");
    return;
  }

  try {
    const arrayBuffer = await record.blob.arrayBuffer();
    const pdfDoc = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;

    studioState.pdf.activeId = pdfId;
    studioState.pdf.activeMeta = record;
    studioState.pdf.pdfDoc = pdfDoc;
    studioState.pdf.totalPages = pdfDoc.numPages;
    studioState.pdf.pageNum = Math.min(Math.max(1, record.lastPage || 1), pdfDoc.numPages);

    record.totalPages = pdfDoc.numPages;
    record.lastOpenedAt = Date.now();
    await idbPut("pdfs", record);

    $("pdf-reader-title").textContent = record.name;
    $("pdf-reader-panel").classList.remove("hidden");
    $("pdf-reader-panel").scrollIntoView({ behavior: "smooth", block: "start" });

    await renderPdfPage();
    await renderPdfShelfView();
  } catch (err) {
    console.error("Erro ao abrir PDF:", err);
    studioState.deps?.showToast?.(`Erro ao abrir PDF: ${err.message}`, "error");
  }
}

async function renderPdfPage() {
  const { pdfDoc, pageNum, scale, activeId, activeMeta } = studioState.pdf;
  if (!pdfDoc || studioState.pdf.rendering) return;
  studioState.pdf.rendering = true;

  try {
    const page = await pdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale });

    const renderCanvas = $("pdf-render-canvas");
    const drawCanvas = $("pdf-draw-canvas");
    const renderCtx = renderCanvas.getContext("2d");

    renderCanvas.width = viewport.width;
    renderCanvas.height = viewport.height;
    drawCanvas.width = viewport.width;
    drawCanvas.height = viewport.height;

    await page.render({ canvasContext: renderCtx, viewport }).promise;

    // Carrega rabiscos/grifos salvos para esta página
    const drawCtx = drawCanvas.getContext("2d");
    drawCtx.clearRect(0, 0, drawCanvas.width, drawCanvas.height);

    const savedDraw = await idbGet("pdfDrawings", getPdfDrawingKey(activeId, pageNum));
    if (savedDraw?.dataUrl) {
      const img = new Image();
      img.onload = () => {
        drawCtx.drawImage(img, 0, 0, drawCanvas.width, drawCanvas.height);
      };
      img.src = savedDraw.dataUrl;
    }

    $("pdf-page-indicator").textContent = `${pageNum} / ${pdfDoc.numPages}`;
    $("pdf-reader-meta").textContent = `Página ${pageNum} de ${pdfDoc.numPages} · Zoom ${Math.round(scale * 100)}%`;

    if (activeMeta) {
      activeMeta.lastPage = pageNum;
      activeMeta.totalPages = pdfDoc.numPages;
      activeMeta.lastOpenedAt = Date.now();
      await idbPut("pdfs", activeMeta);
    }
  } finally {
    studioState.pdf.rendering = false;
  }
}

async function saveCurrentPdfPageDrawing() {
  const { activeId, pageNum } = studioState.pdf;
  const drawCanvas = $("pdf-draw-canvas");
  if (!activeId || !drawCanvas) return;

  await idbPut("pdfDrawings", {
    id: getPdfDrawingKey(activeId, pageNum),
    pdfId: activeId,
    pageNum,
    dataUrl: drawCanvas.toDataURL("image/png"),
    updatedAt: Date.now()
  });
}

function updatePdfDrawCursor() {
  const drawCanvas = $("pdf-draw-canvas");
  if (!drawCanvas) return;
  if (studioState.pdf.tool === "none") {
    drawCanvas.style.pointerEvents = "none";
    drawCanvas.style.cursor = "default";
  } else {
    drawCanvas.style.pointerEvents = "auto";
    drawCanvas.style.cursor = "crosshair";
  }
}

function setupPdfShelfEvents() {
  $("pdf-shelf-upload")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const uid = studioState.deps?.getUid?.() || "local";
    const subjectId = $("pdf-shelf-subject-select")?.value || "geral";

    const item = {
      id: generateId("pdf"),
      uid,
      subjectId,
      name: file.name.replace(/\.pdf$/i, ""),
      size: file.size,
      blob: file,
      lastPage: 1,
      totalPages: 0,
      createdAt: Date.now(),
      lastOpenedAt: Date.now()
    };

    try {
      await idbPut("pdfs", item);
      e.target.value = "";
      await renderPdfShelfView();
      studioState.deps?.showToast?.(`"${item.name}" adicionado à sua Estante de PDFs!`, "success");
    } catch (err) {
      console.error("Erro ao salvar PDF:", err);
      studioState.deps?.showToast?.("Não foi possível salvar o PDF no navegador.", "error");
    }
  });

  $("pdf-shelf-filter")?.addEventListener("change", renderPdfShelfGrid);

  $("pdf-shelf-grid")?.addEventListener("click", async (e) => {
    const openBtn = e.target.closest("button[data-pdf-open]");
    if (openBtn) {
      openPdfInReader(openBtn.dataset.pdfOpen);
      return;
    }

    const delBtn = e.target.closest("button[data-pdf-del]");
    if (delBtn) {
      if (!confirm("Remover este PDF e suas anotações da estante local?")) return;
      const id = delBtn.dataset.pdfDel;
      await idbDelete("pdfs", id);
      if (studioState.pdf.activeId === id) {
        $("pdf-reader-panel")?.classList.add("hidden");
        studioState.pdf.activeId = null;
        studioState.pdf.pdfDoc = null;
      }
      await renderPdfShelfView();
      studioState.deps?.showToast?.("PDF removido da estante.", "info");
    }
  });

  $("btn-pdf-prev")?.addEventListener("click", async () => {
    if (!studioState.pdf.pdfDoc || studioState.pdf.pageNum <= 1) return;
    studioState.pdf.pageNum--;
    await renderPdfPage();
  });

  $("btn-pdf-next")?.addEventListener("click", async () => {
    if (!studioState.pdf.pdfDoc || studioState.pdf.pageNum >= studioState.pdf.totalPages) return;
    studioState.pdf.pageNum++;
    await renderPdfPage();
  });

  $("btn-pdf-zoom-in")?.addEventListener("click", async () => {
    if (!studioState.pdf.pdfDoc) return;
    studioState.pdf.scale = Math.min(2.4, Number((studioState.pdf.scale + 0.2).toFixed(2)));
    await renderPdfPage();
  });

  $("btn-pdf-zoom-out")?.addEventListener("click", async () => {
    if (!studioState.pdf.pdfDoc) return;
    studioState.pdf.scale = Math.max(0.6, Number((studioState.pdf.scale - 0.2).toFixed(2)));
    await renderPdfPage();
  });

  $("btn-pdf-close")?.addEventListener("click", () => {
    $("pdf-reader-panel")?.classList.add("hidden");
    renderPdfShelfView();
  });

  // Ferramentas Draw (Leitura / Caneta / Marca-texto / Borracha)
  document.querySelectorAll(".pdf-tool-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      studioState.pdf.tool = btn.dataset.pdftool;
      document.querySelectorAll(".pdf-tool-btn").forEach((b) => b.classList.toggle("active", b === btn));
      updatePdfDrawCursor();
    });
  });

  $("btn-pdf-clear-page")?.addEventListener("click", async () => {
    const drawCanvas = $("pdf-draw-canvas");
    if (!drawCanvas || !confirm("Apagar todos os rabiscos desta página?")) return;
    drawCanvas.getContext("2d").clearRect(0, 0, drawCanvas.width, drawCanvas.height);
    await saveCurrentPdfPageDrawing();
    studioState.deps?.showToast?.("Anotações da página limpas.", "info");
  });

  // Eventos de desenho no Canvas sobreposto ao PDF
  const drawCanvas = $("pdf-draw-canvas");
  if (drawCanvas) {
    const ctx = drawCanvas.getContext("2d");

    const getPos = (e) => {
      const rect = drawCanvas.getBoundingClientRect();
      return {
        x: (e.clientX - rect.left) * (drawCanvas.width / rect.width),
        y: (e.clientY - rect.top) * (drawCanvas.height / rect.height)
      };
    };

    drawCanvas.addEventListener("pointerdown", (e) => {
      if (studioState.pdf.tool === "none") return;
      drawCanvas.setPointerCapture(e.pointerId);
      studioState.pdf.isDrawing = true;
      const pos = getPos(e);
      studioState.pdf.lastX = pos.x;
      studioState.pdf.lastY = pos.y;
    });

    drawCanvas.addEventListener("pointermove", (e) => {
      if (!studioState.pdf.isDrawing || studioState.pdf.tool === "none") return;
      const pos = getPos(e);
      const color = $("pdf-draw-color")?.value || "#1f4d34";
      const size = Number($("pdf-draw-size")?.value || 3);

      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      if (studioState.pdf.tool === "eraser") {
        ctx.globalCompositeOperation = "destination-out";
        ctx.lineWidth = Math.max(14, size * 3);
      } else if (studioState.pdf.tool === "highlighter") {
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 0.28;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(16, size * 3.5);
      } else {
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;
        ctx.strokeStyle = color;
        ctx.lineWidth = size;
      }

      ctx.beginPath();
      ctx.moveTo(studioState.pdf.lastX, studioState.pdf.lastY);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
      ctx.restore();

      studioState.pdf.lastX = pos.x;
      studioState.pdf.lastY = pos.y;
    });

    const finishStroke = async () => {
      if (!studioState.pdf.isDrawing) return;
      studioState.pdf.isDrawing = false;
      await saveCurrentPdfPageDrawing();
    };

    drawCanvas.addEventListener("pointerup", finishStroke);
    drawCanvas.addEventListener("pointercancel", finishStroke);
  }

  updatePdfDrawCursor();
}

// ==========================================================================
// 2. CADERNO DE ERROS ESTRUTURADO (+ PRINT LOCAL + CONVERSÃO PARA FLASHCARD)
// ==========================================================================
function populateErrorTopics() {
  const userData = studioState.deps?.getUserData?.();
  const sId = $("err-subject-select")?.value;
  const topicSel = $("err-topic-select");
  if (!topicSel) return;

  topicSel.innerHTML = `<option value="">Geral</option>`;
  const subj = (userData?.subjects || []).find((s) => s.id === sId);
  if (!subj) return;

  (subj.topics || []).forEach((t) => {
    const opt = document.createElement("option");
    opt.value = t.id;
    opt.textContent = t.name;
    topicSel.appendChild(opt);
  });
}

export async function renderErrorsView() {
  const userData = studioState.deps?.getUserData?.();
  if (!userData) return;

  const subjects = userData.subjects || [];
  const formSubj = $("err-subject-select");
  const filterSubj = $("err-filter-subject");

  if (formSubj) {
    const prev = formSubj.value;
    formSubj.innerHTML = `<option value="">Selecione...</option>`;
    subjects.forEach((s) => {
      const opt = document.createElement("option");
      opt.value = s.id;
      opt.textContent = s.name;
      formSubj.appendChild(opt);
    });
    if (prev && Array.from(formSubj.options).some((o) => o.value === prev)) {
      formSubj.value = prev;
    }
    populateErrorTopics();
  }

  if (filterSubj) {
    const prev = filterSubj.value || "all";
    filterSubj.innerHTML = `<option value="all">Todas as matérias</option>`;
    subjects.forEach((s) => {
      const opt = document.createElement("option");
      opt.value = s.id;
      opt.textContent = s.name;
      filterSubj.appendChild(opt);
    });
    if (Array.from(filterSubj.options).some((o) => o.value === prev)) {
      filterSubj.value = prev;
    }
  }

  await renderErrorsList();
}

async function renderErrorsList() {
  const userData = studioState.deps?.getUserData?.();
  const listEl = $("error-notebook-list");
  if (!userData || !listEl) return;

  const filterSubj = $("err-filter-subject")?.value || "all";
  const filterStatus = $("err-filter-status")?.value || "pending";

  const errors = (userData.errorNotebook || []).filter((item) => {
    if (filterSubj !== "all" && item.subjectId !== filterSubj) return false;
    if (filterStatus === "pending" && item.resolved) return false;
    if (filterStatus === "resolved" && !item.resolved) return false;
    return true;
  });

  if (errors.length === 0) {
    listEl.innerHTML = `
      <div class="way-card p-8 text-center text-xs text-slate-400">
        Nenhum erro encontrado neste filtro. Cada erro revisado é um ponto garantido na prova!
      </div>`;
    return;
  }

  // Carrega imagens locais (se existirem no IndexedDB)
  const imageMap = {};
  for (const err of errors) {
    if (err.imageId) {
      const rec = await idbGet("errorImages", err.imageId);
      if (rec?.dataUrl) imageMap[err.id] = rec.dataUrl;
    }
  }

  listEl.innerHTML = errors
    .map((err) => {
      const dateStr = new Date(err.createdAt).toLocaleDateString("pt-BR");
      const imgHtml = imageMap[err.id]
        ? `<img src="${imageMap[err.id]}" alt="Print da questão" class="w-full max-h-56 object-contain rounded-xl border border-way-100 bg-slate-50 mt-2" />`
        : "";

      return `
        <article class="way-card p-5 space-y-3 ${err.resolved ? "opacity-80" : ""}">
          <div class="flex items-start justify-between gap-2">
            <div class="space-y-1 min-w-0">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-way-100 text-way-900">${escapeHTML(err.subjectName)}</span>
                ${err.topicName ? `<span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">${escapeHTML(err.topicName)}</span>` : ""}
                <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">${escapeHTML(err.reason || "Erro")}</span>
              </div>
              <p class="text-[11px] text-slate-400">${dateStr}</p>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <button type="button" data-err-to-fc="${err.id}" class="px-2.5 py-1 rounded-lg bg-way-50 hover:bg-way-100 text-way-800 border border-way-200 text-[11px] font-semibold" title="Transformar este erro em Flashcard FSRS">
                + Flashcard
              </button>
              <button type="button" data-err-toggle="${err.id}" class="px-2.5 py-1 rounded-lg ${err.resolved ? "bg-slate-100 text-slate-600" : "bg-way-600 text-white hover:bg-way-700"} text-[11px] font-semibold">
                ${err.resolved ? "Reabrir" : "Superado ✓"}
              </button>
              <button type="button" data-err-del="${err.id}" class="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50" title="Excluir">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            </div>
          </div>

          <div class="space-y-2 text-xs">
            <div class="p-3 rounded-xl bg-red-50/60 border border-red-100">
              <p class="text-[10px] font-bold uppercase text-red-700 mb-0.5">O que eu errei</p>
              <p class="text-slate-800 whitespace-pre-line leading-relaxed">${escapeHTML(err.question)}</p>
            </div>
            <div class="p-3 rounded-xl bg-way-50/80 border border-way-200">
              <p class="text-[10px] font-bold uppercase text-way-800 mb-0.5">Raciocínio correto / Regra</p>
              <p class="text-way-950 whitespace-pre-line leading-relaxed">${escapeHTML(err.correction)}</p>
            </div>
            ${imgHtml}
          </div>
        </article>
      `;
    })
    .join("");

  studioState.deps?.refreshIcons?.();
}

function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function setupErrorsEvents() {
  $("err-subject-select")?.addEventListener("change", populateErrorTopics);
  $("err-filter-subject")?.addEventListener("change", renderErrorsList);
  $("err-filter-status")?.addEventListener("change", renderErrorsList);

  $("error-notebook-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const userData = studioState.deps?.getUserData?.();
    if (!userData) return;

    const sId = $("err-subject-select").value;
    const tId = $("err-topic-select").value;
    const question = $("err-question-input").value.trim();
    const correction = $("err-correction-input").value.trim();
    const reason = $("err-reason-select").value;
    const imgFile = $("err-image-input")?.files?.[0];

    if (!sId || !question || !correction) return;

    const subj = (userData.subjects || []).find((s) => s.id === sId);
    const topic = subj?.topics?.find((t) => t.id === tId);

    let imageId = "";
    if (imgFile) {
      try {
        const dataUrl = await readFileAsDataURL(imgFile);
        imageId = generateId("errimg");
        await idbPut("errorImages", { id: imageId, dataUrl, createdAt: Date.now() });
      } catch (err) {
        console.warn("Falha ao salvar imagem do erro:", err);
      }
    }

    if (!Array.isArray(userData.errorNotebook)) userData.errorNotebook = [];
    userData.errorNotebook.unshift({
      id: generateId("err"),
      subjectId: sId,
      subjectName: subj?.name || "Matéria",
      topicId: tId || "",
      topicName: topic?.name || "",
      question,
      correction,
      reason,
      imageId,
      resolved: false,
      createdAt: new Date().toISOString()
    });

    $("err-question-input").value = "";
    $("err-correction-input").value = "";
    if ($("err-image-input")) $("err-image-input").value = "";

    await studioState.deps?.saveUserData?.();
    await renderErrorsList();
    studioState.deps?.onDataChanged?.();
    studioState.deps?.showToast?.("Erro salvo no Caderno de Erros!", "success");
  });

  $("error-notebook-list")?.addEventListener("click", async (e) => {
    const userData = studioState.deps?.getUserData?.();
    if (!userData) return;

    const toggleBtn = e.target.closest("button[data-err-toggle]");
    if (toggleBtn) {
      const item = (userData.errorNotebook || []).find((x) => x.id === toggleBtn.dataset.errToggle);
      if (item) {
        item.resolved = !item.resolved;
        item.resolvedAt = item.resolved ? new Date().toISOString() : null;
        await studioState.deps?.saveUserData?.();
        await renderErrorsList();
        studioState.deps?.onDataChanged?.();
        studioState.deps?.showToast?.(item.resolved ? "Erro marcado como superado!" : "Erro reaberto.", "success");
      }
      return;
    }

    const delBtn = e.target.closest("button[data-err-del]");
    if (delBtn) {
      if (!confirm("Excluir este registro do Caderno de Erros?")) return;
      const id = delBtn.dataset.errDel;
      const item = (userData.errorNotebook || []).find((x) => x.id === id);
      if (item?.imageId) await idbDelete("errorImages", item.imageId);
      userData.errorNotebook = (userData.errorNotebook || []).filter((x) => x.id !== id);
      await studioState.deps?.saveUserData?.();
      await renderErrorsList();
      studioState.deps?.onDataChanged?.();
      return;
    }

    const fcBtn = e.target.closest("button[data-err-to-fc]");
    if (fcBtn) {
      const item = (userData.errorNotebook || []).find((x) => x.id === fcBtn.dataset.errToFc);
      if (!item) return;

      const subj = (userData.subjects || []).find((s) => s.id === item.subjectId);
      let topic = subj?.topics?.find((t) => t.id === item.topicId);
      if (!topic && subj) {
        if (!subj.topics.length) {
          subj.topics.push({ id: generateId("topic"), name: "Geral", studiedCount: 0, reverseStudy: null });
        }
        topic = subj.topics[0];
      }

      if (!topic) {
        studioState.deps?.showToast?.("Vincule a uma matéria existente para criar o flashcard.", "warning");
        return;
      }

      if (!Array.isArray(topic.customFlashcards)) topic.customFlashcards = [];
      topic.customFlashcards.push({
        id: generateId("fc"),
        q: `[Caderno de Erros] ${item.question}`,
        a: item.correction,
        fsrs: createDefaultFsrsState()
      });

      await studioState.deps?.saveUserData?.();
      studioState.deps?.onDataChanged?.();
      studioState.deps?.showToast?.("Erro convertido em Flashcard FSRS com sucesso!", "success");
    }
  });
}

// ==========================================================================
// 3. ESTATÍSTICAS AVANÇADAS DE DESEMPENHO
// ==========================================================================
export function renderStatsView() {
  const userData = studioState.deps?.getUserData?.();
  const calcStreak = studioState.deps?.calculateStreak;
  if (!userData) return;

  const stats = userData.stats || {};
  const dailyMinutes = stats.dailyMinutes || {};
  const streakInfo = calcStreak ? calcStreak(dailyMinutes) : { currentStreak: 0, maxStreak: 0 };
  const fsrsStats = getFsrsStats(userData);
  const overallMastery = computeOverallMastery(userData);

  // KPI 1: Tempo total e blocos
  $("stats-total-hours").textContent = formatHoursMinutes(stats.totalMinutes || 0);
  $("stats-total-blocks").textContent = `${userData.cycleState?.completedBlocks || 0} blocos concluídos (${userData.cycleState?.completedCycles || 0} ciclos 3:1)`;

  // KPI 2: Média 7 dias e recorde
  const last7Days = [];
  let sum7 = 0;
  for (let i = -6; i <= 0; i++) {
    const key = getDateKeyOffset(i);
    const mins = Math.round(dailyMinutes[key] || 0);
    sum7 += mins;
    const dObj = new Date();
    dObj.setDate(dObj.getDate() + i);
    const label = dObj.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "");
    last7Days.push({ key, label, mins });
  }
  $("stats-avg-daily").textContent = `${Math.round(sum7 / 7)} min/dia`;
  $("stats-best-streak").textContent = `Recorde de ofensiva: ${streakInfo.maxStreak} ${streakInfo.maxStreak === 1 ? "dia" : "dias"}`;

  // KPI 3: Precisão + Retenção FSRS
  const totalQ = stats.totalQuestions || 0;
  const totalC = stats.totalCorrect || 0;
  $("stats-overall-accuracy").textContent = totalQ > 0 ? `${Math.round((totalC / totalQ) * 100)}%` : "--%";
  $("stats-fsrs-retention").textContent =
    fsrsStats.retentionRate !== null
      ? `Retenção FSRS: ${fsrsStats.retentionRate}% (${fsrsStats.reviewedCards} revisados)`
      : `Retenção FSRS: --% (${fsrsStats.totalCards} cards)`;

  // KPI 4: Caderno de Erros
  const errors = userData.errorNotebook || [];
  const resolved = errors.filter((e) => e.resolved).length;
  $("stats-errors-resolved").textContent = `${resolved} / ${errors.length}`;
  $("stats-errors-rate").textContent =
    errors.length > 0
      ? `Taxa de superação: ${Math.round((resolved / errors.length) * 100)}%`
      : "Nenhum erro registrado";

  // Gráfico de Barras — Últimos 7 Dias
  const chartEl = $("stats-weekly-chart");
  if (chartEl) {
    const maxVal = Math.max(120, ...last7Days.map((d) => d.mins));
    chartEl.innerHTML = last7Days
      .map((d) => {
        const heightPct = Math.max(4, Math.round((d.mins / maxVal) * 100));
        const hitGoal = d.mins >= 120;
        const barColor = hitGoal ? "bg-way-600" : d.mins > 0 ? "bg-way-300" : "bg-slate-200";
        return `
          <div class="flex flex-col items-center gap-1.5">
            <span class="text-[10px] font-bold ${hitGoal ? "text-way-800" : "text-slate-500"}">${d.mins}m</span>
            <div class="stats-bar-track">
              <div class="stats-bar-fill ${barColor}" style="height: ${heightPct}%"></div>
            </div>
            <span class="text-[11px] font-semibold text-slate-600 capitalize">${escapeHTML(d.label)}</span>
          </div>`;
      })
      .join("");
  }

  // Distribuição de Fases do Edital
  const phasesEl = $("stats-phases-breakdown");
  if (phasesEl) {
    const phaseMeta = [
      { key: "Confirmado", color: "bg-way-600", cls: "phase-confirmado" },
      { key: "Dominado", color: "bg-way-400", cls: "phase-dominado" },
      { key: "Consolidação", color: "bg-sky-400", cls: "phase-consolidacao" },
      { key: "Descoberta", color: "bg-amber-400", cls: "phase-descoberta" },
      { key: "Novo", color: "bg-slate-300", cls: "phase-novo" }
    ];

    const totalT = Math.max(1, overallMastery.totalTopics);
    phasesEl.innerHTML = phaseMeta
      .map((pm) => {
        const count = overallMastery.phaseCounts[pm.key] || 0;
        const pct = overallMastery.totalTopics > 0 ? Math.round((count / totalT) * 100) : 0;
        return `
          <div class="space-y-1">
            <div class="flex items-center justify-between text-xs">
              <span class="phase-badge ${pm.cls}">${pm.key}</span>
              <span class="font-bold text-slate-700">${count} (${pct}%)</span>
            </div>
            <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div class="h-full ${pm.color} rounded-full" style="width: ${pct}%"></div>
            </div>
          </div>`;
      })
      .join("");
  }

  // Tabela Raio-X por Matéria
  const tbody = $("stats-subjects-table-tbody");
  const subjects = userData.subjects || [];
  if (tbody) {
    if (subjects.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="py-6 text-center text-slate-400">Cadastre matérias e registre seus estudos para ver o Raio-X.</td></tr>`;
    } else {
      tbody.innerHTML = subjects
        .map((subj) => {
          const logs = (userData.questionLogs || []).filter((l) => l.subjectId === subj.id);
          const qTotal = logs.reduce((a, b) => a + Number(b.total || 0), 0);
          const qCorrect = logs.reduce((a, b) => a + Number(b.correct || 0), 0);
          const acc = qTotal > 0 ? Math.round((qCorrect / qTotal) * 100) : null;

          const topics = subj.topics || [];
          const masteryAvg =
            topics.length > 0
              ? Math.round(
                  topics.reduce((a, t) => a + computeTopicMastery(userData, subj.id, t).score, 0) /
                    topics.length
                )
              : 0;

          const pendingErr = (userData.errorNotebook || []).filter(
            (e) => e.subjectId === subj.id && !e.resolved
          ).length;

          let actionText = "Iniciar conteúdo novo";
          let actionColor = "text-slate-500";
          if (acc !== null && acc < 60) {
            actionText = "Revisão Crítica (24h) + Caderno de Erros";
            actionColor = "text-red-600 font-bold";
          } else if (acc !== null && acc < 80) {
            actionText = "Revisão 3d + Flashcards FSRS";
            actionColor = "text-amber-700 font-semibold";
          } else if (acc !== null) {
            actionText = "Manutenção semanal (7d)";
            actionColor = "text-way-700 font-semibold";
          }

          return `
            <tr class="hover:bg-way-50/50">
              <td class="py-2.5 pr-4 font-bold text-way-950">${escapeHTML(subj.name)}</td>
              <td class="py-2.5 pr-4">${qTotal}</td>
              <td class="py-2.5 pr-4 font-bold ${acc !== null && acc < 60 ? "text-red-600" : acc !== null && acc < 80 ? "text-amber-600" : "text-way-700"}">${acc !== null ? `${acc}%` : "--"}</td>
              <td class="py-2.5 pr-4 font-semibold text-way-900">${masteryAvg}/100</td>
              <td class="py-2.5 pr-4">${pendingErr}</td>
              <td class="py-2.5 ${actionColor}">${actionText}</td>
            </tr>`;
        })
        .join("");
    }
  }
}

// ==========================================================================
// 4. EXPORTAR CONTEXTO DO ESTUDO (CLAUDE / CHATGPT)
// ==========================================================================
export async function exportStudyContextToClipboard() {
  const userData = studioState.deps?.getUserData?.();
  const calcStreak = studioState.deps?.calculateStreak;
  if (!userData) return;

  const stats = userData.stats || {};
  const streak = calcStreak ? calcStreak(stats.dailyMinutes || {}) : { currentStreak: 0, maxStreak: 0 };
  const fsrs = getFsrsStats(userData);
  const mastery = computeOverallMastery(userData);
  const autoReviews = getAutoReviewSchedule(userData);
  const pendingErrors = (userData.errorNotebook || []).filter((e) => !e.resolved);

  const totalQ = stats.totalQuestions || 0;
  const totalC = stats.totalCorrect || 0;
  const overallAcc = totalQ > 0 ? `${Math.round((totalC / totalQ) * 100)}%` : "sem dados";

  const lines = [
    `# Contexto Atual dos Meus Estudos — Plataforma Way`,
    `- **Estudante:** ${userData.profile?.name || "Estudante"}`,
    `- **Modalidade:** ${userData.profile?.modality || "concurso"}`,
    `- **Ofensiva atual:** ${streak.currentStreak} dias (meta mínima: 2h/dia) | Recorde: ${streak.maxStreak} dias`,
    `- **Tempo total estudado:** ${formatHoursMinutes(stats.totalMinutes || 0)} (${userData.cycleState?.completedBlocks || 0} blocos no ciclo 3:1)`,
    `- **Questões registradas:** ${totalQ} (${overallAcc} de acertos)`,
    `- **Domínio médio do edital:** ${mastery.averageScore}/100 em ${mastery.totalTopics} tópicos`,
    `- **Flashcards FSRS:** ${fsrs.dueToday} vencidos hoje de ${fsrs.totalCards} cards (retenção: ${fsrs.retentionRate ?? "--"}%)`,
    "",
    "## Prioridades de Revisão Automática (por % de acerto):"
  ];

  if (autoReviews.length === 0) {
    lines.push("- Nenhuma questão registrada por tópico ainda.");
  } else {
    autoReviews.slice(0, 8).forEach((r) => {
      lines.push(`- ${r.subjectName} › ${r.topicName}: ${r.accuracy}% (${r.correct}/${r.total}) — ${r.levelLabel}${r.isDue ? " [VENCIDO]" : ""}`);
    });
  }

  lines.push("", "## Erros Pendentes no Caderno de Erros:");
  if (pendingErrors.length === 0) {
    lines.push("- Nenhum erro pendente.");
  } else {
    pendingErrors.slice(0, 8).forEach((e) => {
      lines.push(`- [${e.subjectName}${e.topicName ? ` · ${e.topicName}` : ""}] Erro: ${e.question} | Regra: ${e.correction}`);
    });
  }

  lines.push(
    "",
    "Com base nesse diagnóstico real, me ajude a priorizar meus próximos blocos de estudo e revisar os pontos críticos."
  );

  try {
    await navigator.clipboard.writeText(lines.join("\n"));
    studioState.deps?.showToast?.("Contexto completo copiado! Cole no Claude ou ChatGPT.", "success", 5000);
  } catch {
    studioState.deps?.showToast?.("Não foi possível acessar a área de transferência.", "error");
  }
}

// ==========================================================================
// INICIALIZAÇÃO DO MÓDULO STUDIO
// ==========================================================================
export async function initStudioModule(deps) {
  studioState.deps = deps;

  try {
    studioState.db = await openStudioDB();
  } catch (err) {
    console.error("Erro ao abrir WayStudioDB:", err);
  }

  setupPdfShelfEvents();
  setupErrorsEvents();

  $("btn-export-ai-context")?.addEventListener("click", exportStudyContextToClipboard);
  $("btn-dash-export-context")?.addEventListener("click", exportStudyContextToClipboard);
}

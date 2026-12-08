// ==========================================================================
// WAY — MOTOR FSRS, REVISÃO AUTOMÁTICA POR %, DOMÍNIO (0-100), KATEX & COCKPIT
// ==========================================================================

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

// ==========================================================================
// 0. HELPER DE RENDERIZAÇÃO KATEX (FÓRMULAS MATEMÁTICAS, FÍSICAS E QUÍMICAS)
// ==========================================================================
export function renderMath(element) {
  if (!element || typeof window.renderMathInElement !== "function") return;
  try {
    window.renderMathInElement(element, {
      delimiters: [
        { left: "$$", right: "$$", display: true },
        { left: "$", right: "$", display: false },
        { left: "\\(", right: "\\)", display: false },
        { left: "\\[", right: "\\]", display: true }
      ],
      throwOnError: false
    });
  } catch (err) {
    console.warn("Aviso ao renderizar fórmulas KaTeX:", err);
  }
}

// ==========================================================================
// 1. ALGORITMO FSRS (REPETIÇÃO ESPAÇADA REAL)
// ==========================================================================
const DAY_MS = 24 * 60 * 60 * 1000;
const MIN_MS = 60 * 1000;

export function createDefaultFsrsState() {
  return {
    stability: 0,
    difficulty: 5.0,
    reps: 0,
    lapses: 0,
    lastReview: null,
    due: null,
    lastRating: null
  };
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function computeNextFsrs(prevState, rating, nowMs = Date.now()) {
  const s0 = prevState ? { ...createDefaultFsrsState(), ...prevState } : createDefaultFsrsState();
  const r = Number(rating); // 1=Errei, 2=Difícil, 3=Bom, 4=Fácil

  let { stability, difficulty, reps, lapses } = s0;
  let intervalMs = 0;

  if (reps === 0 || !stability) {
    if (r === 1) {
      stability = 0.2;
      difficulty = clamp(difficulty + 1.2, 1, 10);
      lapses += 1;
      intervalMs = 10 * MIN_MS;
    } else if (r === 2) {
      stability = 1.0;
      difficulty = clamp(difficulty + 0.5, 1, 10);
      reps = 1;
      intervalMs = 1 * DAY_MS;
    } else if (r === 3) {
      stability = 3.0;
      difficulty = clamp(difficulty - 0.15, 1, 10);
      reps = 1;
      intervalMs = 3 * DAY_MS;
    } else {
      stability = 6.0;
      difficulty = clamp(difficulty - 0.8, 1, 10);
      reps = 1;
      intervalMs = 6 * DAY_MS;
    }
  } else {
    const elapsedDays = s0.lastReview
      ? Math.max(0.1, (nowMs - new Date(s0.lastReview).getTime()) / DAY_MS)
      : stability;
    const retrievability = Math.exp(Math.log(0.9) * (elapsedDays / Math.max(0.1, stability)));

    if (r === 1) {
      lapses += 1;
      difficulty = clamp(difficulty + 1.1, 1, 10);
      stability = Math.max(0.3, stability * 0.35);
      intervalMs = 10 * MIN_MS;
    } else {
      reps += 1;
      const diffFactor = (11 - difficulty) / 5;
      const recallBonus = 1 + (1 - retrievability) * 0.8;

      if (r === 2) {
        difficulty = clamp(difficulty + 0.45, 1, 10);
        stability = Math.max(1, stability * (1.2 + 0.15 * diffFactor));
      } else if (r === 3) {
        difficulty = clamp(difficulty - 0.1, 1, 10);
        stability = Math.max(2, stability * (1.7 + 0.45 * diffFactor) * recallBonus);
      } else {
        difficulty = clamp(difficulty - 0.65, 1, 10);
        stability = Math.max(4, stability * (2.3 + 0.6 * diffFactor) * recallBonus);
      }

      const days = Math.max(1, Math.min(365, Math.round(stability)));
      intervalMs = days * DAY_MS;
    }
  }

  return {
    stability: Number(stability.toFixed(2)),
    difficulty: Number(difficulty.toFixed(2)),
    reps,
    lapses,
    lastReview: new Date(nowMs).toISOString(),
    due: new Date(nowMs + intervalMs).toISOString(),
    lastRating: r,
    intervalMs
  };
}

export function formatIntervalShort(intervalMs) {
  if (intervalMs < 60 * MIN_MS) {
    return `${Math.max(1, Math.round(intervalMs / MIN_MS))} min`;
  }
  const days = Math.round(intervalMs / DAY_MS);
  if (days < 30) return `${days} ${days === 1 ? "dia" : "dias"}`;
  const months = Math.round(days / 30);
  return `${months} ${months === 1 ? "mês" : "meses"}`;
}

export function previewFsrsIntervals(fsrsState) {
  const now = Date.now();
  return {
    1: formatIntervalShort(computeNextFsrs(fsrsState, 1, now).intervalMs),
    2: formatIntervalShort(computeNextFsrs(fsrsState, 2, now).intervalMs),
    3: formatIntervalShort(computeNextFsrs(fsrsState, 3, now).intervalMs),
    4: formatIntervalShort(computeNextFsrs(fsrsState, 4, now).intervalMs)
  };
}

export function scheduleFsrsCard(fsrsState, rating) {
  const next = computeNextFsrs(fsrsState, rating, Date.now());
  delete next.intervalMs;
  return next;
}

export function isCardDue(card, nowMs = Date.now()) {
  if (!card?.fsrs || !card.fsrs.due) return true;
  if (card.fsrs.lastRating === 1) return true;
  return new Date(card.fsrs.due).getTime() <= nowMs;
}

export function collectAllFlashcards(userData, filterSubjectId = "all", onlyDue = false) {
  const subjects = userData?.subjects || [];
  const list = [];
  const now = Date.now();

  subjects.forEach((subj) => {
    if (filterSubjectId !== "all" && subj.id !== filterSubjectId) return;
    (subj.topics || []).forEach((topic) => {
      const revCards = topic.reverseStudy?.flashcards || [];
      revCards.forEach((fc, idx) => {
        const item = {
          source: "reverse",
          subjectId: subj.id,
          subjectName: subj.name,
          topicId: topic.id,
          topicName: topic.name,
          cardIndex: idx,
          cardRef: fc,
          q: fc.q,
          a: fc.a,
          fsrs: fc.fsrs || null
        };
        if (!onlyDue || isCardDue(item, now)) list.push(item);
      });

      const customCards = topic.customFlashcards || [];
      customCards.forEach((fc, idx) => {
        const item = {
          source: "custom",
          subjectId: subj.id,
          subjectName: subj.name,
          topicId: topic.id,
          topicName: topic.name,
          cardIndex: idx,
          cardRef: fc,
          q: fc.q,
          a: fc.a,
          fsrs: fc.fsrs || null
        };
        if (!onlyDue || isCardDue(item, now)) list.push(item);
      });
    });
  });

  list.sort((a, b) => {
    const da = a.fsrs?.due ? new Date(a.fsrs.due).getTime() : 0;
    const db = b.fsrs?.due ? new Date(b.fsrs.due).getTime() : 0;
    return da - db;
  });

  return list;
}

export function getFsrsStats(userData) {
  const all = collectAllFlashcards(userData, "all", false);
  const now = Date.now();
  let dueToday = 0;
  let totalReps = 0;
  let totalLapses = 0;
  let reviewedCards = 0;

  all.forEach((item) => {
    if (isCardDue(item, now)) dueToday++;
    if (item.fsrs && (item.fsrs.reps > 0 || item.fsrs.lapses > 0)) {
      reviewedCards++;
      totalReps += item.fsrs.reps || 0;
      totalLapses += item.fsrs.lapses || 0;
    }
  });

  const attempts = totalReps + totalLapses;
  const retentionRate = attempts > 0 ? Math.round((totalReps / attempts) * 100) : null;

  return {
    totalCards: all.length,
    dueToday,
    reviewedCards,
    retentionRate
  };
}

// ==========================================================================
// 2. SCORE DE DOMÍNIO (0–100) & FASES DO EDITAL POR TÓPICO
// ==========================================================================
export function computeTopicMastery(userData, subjectId, topic) {
  const logs = (userData?.questionLogs || []).filter(
    (l) => l.subjectId === subjectId && l.topicId === topic.id
  );
  const totalQuestions = logs.reduce((acc, l) => acc + Number(l.total || 0), 0);
  const correctQuestions = logs.reduce((acc, l) => acc + Number(l.correct || 0), 0);
  const accuracy = totalQuestions > 0 ? Math.round((correctQuestions / totalQuestions) * 100) : null;

  const studiedCount = Number(topic.studiedCount || 0);
  const subtopics = Array.isArray(topic.subtopics) ? topic.subtopics : [];
  const subtopicsDone = subtopics.filter((st) => st.done).length;
  const subtopicPct = subtopics.length > 0 ? (subtopicsDone / subtopics.length) * 100 : null;

  const cards = [
    ...(topic.reverseStudy?.flashcards || []),
    ...(topic.customFlashcards || [])
  ];
  let fcStrong = 0;
  let fcReviewed = 0;
  cards.forEach((c) => {
    if (c.fsrs && c.fsrs.reps > 0) {
      fcReviewed++;
      if ((c.fsrs.stability || 0) >= 3) fcStrong++;
    }
  });
  const fcScore = cards.length > 0 && fcReviewed > 0 ? (fcStrong / cards.length) * 100 : null;

  const pendingErrors = (userData?.errorNotebook || []).filter(
    (e) => e.subjectId === subjectId && e.topicId === topic.id && !e.resolved
  ).length;

  let score = 0;
  if (totalQuestions > 0) {
    const volumeFactor = Math.min(1, totalQuestions / 25);
    const studyPart = Math.min(100, studiedCount * 35);
    const extraPart =
      fcScore !== null
        ? fcScore
        : subtopicPct !== null
        ? subtopicPct
        : studyPart;

    score = Math.round(accuracy * 0.65 * (0.65 + 0.35 * volumeFactor) + studyPart * 0.15 + extraPart * 0.2);
  } else if (studiedCount > 0 || fcReviewed > 0 || subtopicsDone > 0) {
    const baseStudy = Math.min(35, studiedCount * 20);
    const baseSub = subtopicPct !== null ? subtopicPct * 0.25 : 0;
    const baseFc = fcScore !== null ? fcScore * 0.3 : 0;
    score = Math.round(Math.min(55, baseStudy + baseSub + baseFc));
  }

  score = clamp(score - Math.min(15, pendingErrors * 3), 0, 100);

  let phase = "Novo";
  let phaseClass = "phase-novo";
  if (score >= 88 && totalQuestions >= 15 && pendingErrors === 0) {
    phase = "Confirmado";
    phaseClass = "phase-confirmado";
  } else if (score >= 75) {
    phase = "Dominado";
    phaseClass = "phase-dominado";
  } else if (score >= 45) {
    phase = "Consolidação";
    phaseClass = "phase-consolidacao";
  } else if (score > 0 || studiedCount > 0 || totalQuestions > 0) {
    phase = "Descoberta";
    phaseClass = "phase-descoberta";
  }

  return {
    score,
    phase,
    phaseClass,
    accuracy,
    totalQuestions,
    correctQuestions,
    pendingErrors,
    subtopicsDone,
    subtopicsTotal: subtopics.length
  };
}

export function computeOverallMastery(userData) {
  const subjects = userData?.subjects || [];
  let totalTopics = 0;
  let scoreSum = 0;
  const phaseCounts = {
    Novo: 0,
    Descoberta: 0,
    "Consolidação": 0,
    Dominado: 0,
    Confirmado: 0
  };

  subjects.forEach((subj) => {
    (subj.topics || []).forEach((topic) => {
      totalTopics++;
      const m = computeTopicMastery(userData, subj.id, topic);
      scoreSum += m.score;
      phaseCounts[m.phase] = (phaseCounts[m.phase] || 0) + 1;
    });
  });

  return {
    totalTopics,
    averageScore: totalTopics > 0 ? Math.round(scoreSum / totalTopics) : 0,
    phaseCounts
  };
}

// ==========================================================================
// 3. REVISÃO AUTOMÁTICA COM BASE NA PORCENTAGEM DE ACERTO
// ==========================================================================
export function getAutoReviewSchedule(userData) {
  const subjects = userData?.subjects || [];
  const logs = userData?.questionLogs || [];
  const now = Date.now();
  const schedule = [];

  subjects.forEach((subj) => {
    (subj.topics || []).forEach((topic) => {
      const topicLogs = logs.filter((l) => l.subjectId === subj.id && l.topicId === topic.id);
      const total = topicLogs.reduce((a, b) => a + Number(b.total || 0), 0);
      if (total === 0) return;

      const correct = topicLogs.reduce((a, b) => a + Number(b.correct || 0), 0);
      const accuracy = Math.round((correct / total) * 100);

      const latestLogTime = topicLogs.reduce((maxT, l) => {
        const t = new Date(l.date).getTime();
        return t > maxT ? t : maxT;
      }, 0);
      const lastReviewedTime = topic.lastAutoReviewAt
        ? new Date(topic.lastAutoReviewAt).getTime()
        : 0;
      const referenceTime = Math.max(latestLogTime, lastReviewedTime);

      let intervalDays = 7;
      let level = "good";
      let levelLabel = "Manutenção (7d)";
      if (accuracy < 60) {
        intervalDays = 1;
        level = "critical";
        levelLabel = "Crítico (24h)";
      } else if (accuracy < 80) {
        intervalDays = 3;
        level = "attention";
        levelLabel = "Atenção (3d)";
      }

      const nextDueMs = referenceTime + intervalDays * DAY_MS;
      const isDue = nextDueMs <= now;
      const daysUntil = Math.ceil((nextDueMs - now) / DAY_MS);

      schedule.push({
        subjectId: subj.id,
        subjectName: subj.name,
        topicId: topic.id,
        topicName: topic.name,
        total,
        correct,
        accuracy,
        intervalDays,
        level,
        levelLabel,
        nextDueMs,
        isDue,
        daysUntil
      });
    });
  });

  schedule.sort((a, b) => {
    if (a.isDue !== b.isDue) return a.isDue ? -1 : 1;
    if (a.accuracy !== b.accuracy) return a.accuracy - b.accuracy;
    return a.nextDueMs - b.nextDueMs;
  });

  return schedule;
}

export function renderAutoReviewList(userData, containerEl, { onStudyTopic, onMarkReviewed }) {
  if (!containerEl) return;
  const items = getAutoReviewSchedule(userData);

  if (items.length === 0) {
    containerEl.innerHTML = `<p class="md:col-span-2 text-xs text-slate-400 text-center py-6">Registre suas questões na aba Estudo para o motor calcular automaticamente suas revisões por % de acerto.</p>`;
    return;
  }

  containerEl.innerHTML = items
    .slice(0, 8)
    .map((item) => {
      const badgeStyle =
        item.level === "critical"
          ? "bg-red-50 text-red-700 border-red-200"
          : item.level === "attention"
          ? "bg-amber-50 text-amber-800 border-amber-200"
          : "bg-way-100 text-way-800 border-way-200";

      const dueText = item.isDue
        ? `<span class="text-[10px] font-extrabold text-red-600">Venceu — Revisar agora</span>`
        : `<span class="text-[10px] font-semibold text-slate-500">Próxima em ${item.daysUntil} ${item.daysUntil === 1 ? "dia" : "dias"}</span>`;

      return `
        <div class="p-3.5 rounded-2xl bg-slate-50/80 border ${item.isDue ? "border-amber-300 bg-amber-50/30" : "border-slate-100"} flex flex-col justify-between gap-2.5">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <p class="text-xs font-bold text-way-950 truncate">${escapeHTML(item.topicName)}</p>
              <p class="text-[11px] text-slate-500 truncate">${escapeHTML(item.subjectName)} · ${item.correct}/${item.total} acertos</p>
            </div>
            <span class="text-xs font-extrabold px-2 py-0.5 rounded-lg border ${badgeStyle} shrink-0">${item.accuracy}%</span>
          </div>
          <div class="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/60">
            <div class="flex items-center gap-2">
              <span class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${badgeStyle}">${item.levelLabel}</span>
              ${dueText}
            </div>
            <div class="flex items-center gap-1.5">
              <button type="button" data-auto-study="${item.subjectId}::${item.topicId}" class="px-2.5 py-1 rounded-lg bg-way-600 hover:bg-way-700 text-white text-[11px] font-semibold">Revisar</button>
              ${
                item.isDue
                  ? `<button type="button" data-auto-done="${item.subjectId}::${item.topicId}" class="px-2 py-1 rounded-lg bg-white hover:bg-way-100 text-way-800 border border-way-200 text-[11px] font-semibold" title="Marcar como revisado hoje">✓</button>`
                  : ""
              }
            </div>
          </div>
        </div>
      `;
    })
    .join("");

  containerEl.querySelectorAll("button[data-auto-study]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const [sId, tId] = btn.dataset.autoStudy.split("::");
      if (typeof onStudyTopic === "function") onStudyTopic(sId, tId);
    });
  });

  containerEl.querySelectorAll("button[data-auto-done]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const [sId, tId] = btn.dataset.autoDone.split("::");
      if (typeof onMarkReviewed === "function") onMarkReviewed(sId, tId);
    });
  });

  renderMath(containerEl);
}

// ==========================================================================
// 4. COCKPIT DO TÓPICO (SUBTÓPICOS + NOTAS + CANVAS + MAPA MENTAL)
// ==========================================================================
const cockpitState = {
  subjectId: null,
  topicId: null,
  drawTool: "pen",
  isDrawing: false,
  lastX: 0,
  lastY: 0,
  mindmapReviewMode: false,
  drawDb: null,
  deps: null
};

function openDrawDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("WayCockpitDrawDB", 1);
    req.onupgradeneeded = (e) => {
      const idb = e.target.result;
      if (!idb.objectStoreNames.contains("drawings")) {
        idb.createObjectStore("drawings", { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function saveDrawingToDB(key, dataUrl) {
  if (!cockpitState.drawDb) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const tx = cockpitState.drawDb.transaction("drawings", "readwrite");
    tx.objectStore("drawings").put({ id: key, dataUrl, updatedAt: Date.now() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function loadDrawingFromDB(key) {
  if (!cockpitState.drawDb) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const tx = cockpitState.drawDb.transaction("drawings", "readonly");
      const req = tx.objectStore("drawings").get(key);
      req.onsuccess = () => resolve(req.result?.dataUrl || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function getActiveCockpitRefs() {
  const { getUserData } = cockpitState.deps || {};
  const userData = getUserData ? getUserData() : null;
  if (!userData) return { userData: null, subject: null, topic: null };
  const subject = (userData.subjects || []).find((s) => s.id === cockpitState.subjectId);
  const topic = subject?.topics?.find((t) => t.id === cockpitState.topicId);
  return { userData, subject, topic };
}

function getDrawingKey() {
  const uid = cockpitState.deps?.getUid?.() || "local";
  return `${uid}__${cockpitState.subjectId}__${cockpitState.topicId}`;
}

export async function openTopicCockpit(subjectId, topicId) {
  cockpitState.subjectId = subjectId;
  cockpitState.topicId = topicId;
  cockpitState.mindmapReviewMode = false;

  const { userData, subject, topic } = getActiveCockpitRefs();
  if (!subject || !topic) return;

  if (!Array.isArray(topic.subtopics)) topic.subtopics = [];
  if (!Array.isArray(topic.mindmap)) topic.mindmap = [];

  const mastery = computeTopicMastery(userData, subjectId, topic);

  $("cockpit-subject-name").textContent = subject.name;
  $("cockpit-topic-title").textContent = topic.name;
  $("cockpit-phase-badge").textContent = mastery.phase;
  $("cockpit-phase-badge").className = `phase-badge ${mastery.phaseClass}`;
  $("cockpit-score-badge").textContent = `Domínio: ${mastery.score}/100`;

  $("cockpit-relevance-select").value = topic.relevance || "media";
  $("cockpit-qbank-url").value = topic.qbankUrl || "";
  $("cockpit-notes-textarea").value = topic.notes || "";
  updateQbankOpenLink();

  renderCockpitSubtopics();
  renderMindmap();
  switchCockpitTab("overview");

  const modal = $("topic-cockpit-modal");
  modal.classList.remove("hidden");
  modal.classList.add("flex");

  await loadCockpitCanvasImage();
  cockpitState.deps?.refreshIcons?.();
}

function closeTopicCockpit() {
  $("topic-cockpit-modal")?.classList.add("hidden");
  $("topic-cockpit-modal")?.classList.remove("flex");
}

function switchCockpitTab(tabName) {
  document.querySelectorAll(".cockpit-tab").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.ctab === tabName);
  });
  document.querySelectorAll(".cockpit-panel").forEach((panel) => {
    panel.classList.toggle("hidden", panel.id !== `cockpit-panel-${tabName}`);
  });
}

function updateQbankOpenLink() {
  const url = $("cockpit-qbank-url")?.value.trim();
  const link = $("cockpit-qbank-open");
  if (!link) return;
  if (url) {
    link.href = url;
    link.classList.remove("hidden");
    link.classList.add("inline-flex");
  } else {
    link.classList.add("hidden");
    link.classList.remove("inline-flex");
  }
}

function renderCockpitSubtopics() {
  const { topic } = getActiveCockpitRefs();
  const listEl = $("cockpit-subtopics-list");
  if (!topic || !listEl) return;

  const subs = topic.subtopics || [];
  if (subs.length === 0) {
    listEl.innerHTML = `<p class="text-[11px] text-slate-400 italic py-2">Nenhum subtópico cadastrado ainda.</p>`;
    return;
  }

  listEl.innerHTML = subs
    .map(
      (st) => `
      <div class="flex items-center justify-between gap-2 p-2 rounded-xl bg-white border border-way-100">
        <label class="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
          <input type="checkbox" data-sub-toggle="${st.id}" ${st.done ? "checked" : ""} class="accent-way-600 rounded shrink-0" />
          <span class="text-xs ${st.done ? "line-through text-slate-400" : "text-slate-700"} truncate">${escapeHTML(st.name)}</span>
        </label>
        <button type="button" data-sub-del="${st.id}" class="p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50">
          <i data-lucide="x" class="w-3.5 h-3.5"></i>
        </button>
      </div>`
    )
    .join("");

  renderMath(listEl);
  cockpitState.deps?.refreshIcons?.();
}

function renderMindmap() {
  const { topic } = getActiveCockpitRefs();
  const area = $("mindmap-canvas-area");
  const modeBtn = $("btn-mindmap-review-mode");
  if (!topic || !area) return;

  if (modeBtn) {
    modeBtn.innerHTML = cockpitState.mindmapReviewMode
      ? `<i data-lucide="eye" class="w-3.5 h-3.5"></i><span>Modo Revisão: ON (Toque para revelar)</span>`
      : `<i data-lucide="eye-off" class="w-3.5 h-3.5"></i><span>Modo Revisão: OFF</span>`;
  }

  const nodes = topic.mindmap || [];
  if (nodes.length === 0) {
    area.innerHTML = `
      <div class="text-center py-10 text-xs text-slate-400">
        Adicione ramos acima para montar o Mapa Mental de <strong>${escapeHTML(topic.name)}</strong>.<br/>
        Ative o <strong>Modo Revisão</strong> para ocultar os detalhes e testar sua memória ativa!
      </div>`;
    cockpitState.deps?.refreshIcons?.();
    return;
  }

  area.innerHTML = `
    <div class="text-center">
      <span class="inline-block px-5 py-2.5 rounded-2xl bg-way-600 text-white text-sm font-extrabold shadow-sm">
        ${escapeHTML(topic.name)}
      </span>
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
      ${nodes
        .map((node) => {
          const detailClass = cockpitState.mindmapReviewMode
            ? "mindmap-detail-masked text-xs text-slate-700 mt-2"
            : "text-xs text-slate-600 mt-2";
          return `
            <div class="mindmap-node flex flex-col justify-between">
              <div class="flex items-start justify-between gap-2">
                <h5 class="text-xs font-extrabold text-way-950">${escapeHTML(node.title)}</h5>
                <button type="button" data-mm-del="${node.id}" class="p-0.5 text-slate-400 hover:text-red-600" title="Remover nó">
                  <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                </button>
              </div>
              ${
                node.detail
                  ? `<p class="${detailClass}" data-mm-reveal="1">${escapeHTML(node.detail)}</p>`
                  : `<p class="text-[11px] text-slate-400 italic mt-1.5">Sem detalhes extras</p>`
              }
            </div>`;
        })
        .join("")}
    </div>
  `;

  area.querySelectorAll("[data-mm-reveal]").forEach((p) => {
    p.addEventListener("click", () => {
      if (cockpitState.mindmapReviewMode) {
        p.classList.toggle("revealed");
      }
    });
  });

  renderMath(area);
  cockpitState.deps?.refreshIcons?.();
}

// --- Canvas à Mão Livre do Cockpit ---
async function loadCockpitCanvasImage() {
  const canvas = $("cockpit-freehand-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const dataUrl = await loadDrawingFromDB(getDrawingKey());
  if (!dataUrl) return;

  const img = new Image();
  img.onload = () => {
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  };
  img.src = dataUrl;
}

function getCanvasPointerPos(canvas, e) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  return {
    x: (e.clientX - rect.left) * scaleX,
    y: (e.clientY - rect.top) * scaleY
  };
}

function setupCockpitCanvas() {
  const canvas = $("cockpit-freehand-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    cockpitState.isDrawing = true;
    const pos = getCanvasPointerPos(canvas, e);
    cockpitState.lastX = pos.x;
    cockpitState.lastY = pos.y;
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!cockpitState.isDrawing) return;
    const pos = getCanvasPointerPos(canvas, e);
    const color = $("cockpit-draw-color")?.value || "#1a402c";
    const size = Number($("cockpit-draw-size")?.value || 3);

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (cockpitState.drawTool === "eraser") {
      ctx.globalCompositeOperation = "destination-out";
      ctx.lineWidth = Math.max(12, size * 3);
    } else if (cockpitState.drawTool === "highlighter") {
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 0.25;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(14, size * 3.5);
    } else {
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.strokeStyle = color;
      ctx.lineWidth = size;
    }

    ctx.beginPath();
    ctx.moveTo(cockpitState.lastX, cockpitState.lastY);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    ctx.restore();

    cockpitState.lastX = pos.x;
    cockpitState.lastY = pos.y;
  });

  const endDraw = () => {
    cockpitState.isDrawing = false;
  };
  canvas.addEventListener("pointerup", endDraw);
  canvas.addEventListener("pointercancel", endDraw);

  document.querySelectorAll(".cockpit-draw-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      cockpitState.drawTool = btn.dataset.ctool;
      document.querySelectorAll(".cockpit-draw-btn").forEach((b) => b.classList.toggle("active", b === btn));
    });
  });

  $("btn-cockpit-canvas-clear")?.addEventListener("click", async () => {
    if (!confirm("Limpar todo o desenho deste tópico?")) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    await saveDrawingToDB(getDrawingKey(), canvas.toDataURL("image/png"));
    cockpitState.deps?.showToast?.("Desenho limpo.", "info");
  });

  $("btn-cockpit-canvas-save")?.addEventListener("click", async () => {
    await saveDrawingToDB(getDrawingKey(), canvas.toDataURL("image/png"));
    cockpitState.deps?.showToast?.("Desenho salvo localmente no navegador!", "success");
  });
}

export async function initCockpitModule(deps) {
  cockpitState.deps = deps;

  try {
    cockpitState.drawDb = await openDrawDB();
  } catch (err) {
    console.error("Erro ao abrir IndexedDB de desenhos:", err);
  }

  $("btn-close-cockpit")?.addEventListener("click", closeTopicCockpit);

  document.querySelectorAll(".cockpit-tab").forEach((btn) => {
    btn.addEventListener("click", () => switchCockpitTab(btn.dataset.ctab));
  });

  $("cockpit-qbank-url")?.addEventListener("input", updateQbankOpenLink);

  $("cockpit-subtopic-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const { topic } = getActiveCockpitRefs();
    const input = $("cockpit-subtopic-input");
    const name = input.value.trim();
    if (!topic || !name) return;

    topic.subtopics.push({ id: generateId("sub"), name, done: false });
    input.value = "";
    renderCockpitSubtopics();
    await cockpitState.deps?.saveUserData?.();
    cockpitState.deps?.onDataChanged?.();
  });

  $("cockpit-subtopics-list")?.addEventListener("click", async (e) => {
    const { topic } = getActiveCockpitRefs();
    if (!topic) return;

    const delBtn = e.target.closest("button[data-sub-del]");
    if (delBtn) {
      topic.subtopics = topic.subtopics.filter((s) => s.id !== delBtn.dataset.subDel);
      renderCockpitSubtopics();
      await cockpitState.deps?.saveUserData?.();
      cockpitState.deps?.onDataChanged?.();
      return;
    }

    const chk = e.target.closest("input[data-sub-toggle]");
    if (chk) {
      const sub = topic.subtopics.find((s) => s.id === chk.dataset.subToggle);
      if (sub) sub.done = chk.checked;
      renderCockpitSubtopics();
      await cockpitState.deps?.saveUserData?.();
      cockpitState.deps?.onDataChanged?.();
    }
  });

  $("btn-cockpit-save-overview")?.addEventListener("click", async () => {
    const { topic } = getActiveCockpitRefs();
    if (!topic) return;

    topic.relevance = $("cockpit-relevance-select").value;
    topic.qbankUrl = $("cockpit-qbank-url").value.trim();
    topic.notes = $("cockpit-notes-textarea").value;
    updateQbankOpenLink();

    await cockpitState.deps?.saveUserData?.();
    cockpitState.deps?.onDataChanged?.();
    cockpitState.deps?.showToast?.("Cockpit do tópico salvo na nuvem!", "success");
  });

  $("mindmap-add-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const { topic } = getActiveCockpitRefs();
    const title = $("mindmap-node-title").value.trim();
    const detail = $("mindmap-node-detail").value.trim();
    if (!topic || !title) return;

    topic.mindmap.push({ id: generateId("mm"), title, detail });
    $("mindmap-node-title").value = "";
    $("mindmap-node-detail").value = "";
    renderMindmap();
    await cockpitState.deps?.saveUserData?.();
  });

  $("mindmap-canvas-area")?.addEventListener("click", async (e) => {
    const delBtn = e.target.closest("button[data-mm-del]");
    if (!delBtn) return;
    const { topic } = getActiveCockpitRefs();
    if (!topic) return;

    topic.mindmap = topic.mindmap.filter((n) => n.id !== delBtn.dataset.mmDel);
    renderMindmap();
    await cockpitState.deps?.saveUserData?.();
  });

  $("btn-mindmap-review-mode")?.addEventListener("click", () => {
    cockpitState.mindmapReviewMode = !cockpitState.mindmapReviewMode;
    renderMindmap();
  });

  setupCockpitCanvas();
}

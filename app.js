// ==========================================================================
// WAY — PLATAFORMA DE ESTUDOS (ISOLAMENTO TOTAL POR CONTA + ZONA DE PERIGO)
// ==========================================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  runTransaction
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import {
  renderMath,
  isCardDue,
  createDefaultFsrsState,
  previewFsrsIntervals,
  scheduleFsrsCard,
  collectAllFlashcards,
  getFsrsStats,
  computeTopicMastery,
  computeOverallMastery,
  getAutoReviewSchedule,
  renderAutoReviewList,
  openTopicCockpit,
  initCockpitModule
} from "./way-fsrs-cockpit.js";

import {
  renderPdfShelfView,
  renderErrorsView,
  renderStatsView,
  initStudioModule
} from "./way-studio.js";

// ==========================================================================
// COLE SEU FIREBASE CONFIG AQUI
// ==========================================================================
const firebaseConfig = {
  apiKey: "AIzaSyDL4wOzofQM2KTyQ6FxK48Han2KWY1cljE",
  authDomain: "way-estudos.firebaseapp.com",
  projectId: "way-estudos",
  storageBucket: "way-estudos.firebasestorage.app",
  messagingSenderId: "817802833930",
  appId: "1:817802833930:web:07968ca736d2110c332ff3",
  measurementId: "G-QSXH4THL1E"
};

// ==========================================================================
// CONFIGURAÇÃO OFICIAL DA GEMINI API (TEXTO + PODCAST MULTI-SPEAKER TTS)
// ==========================================================================
const GEMINI_TEXT_MODEL = "gemini-3.5-flash-lite";
const GEMINI_TEXT_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_TEXT_MODEL}:generateContent`;

const GEMINI_TTS_MODEL = "gemini-3.8-flash-tts";
const GEMINI_TTS_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_TTS_MODEL}:generateContent`;

const PODCAST_SPEAKER_1 = "Apresentador 1";
const PODCAST_SPEAKER_2 = "Apresentador 2";

// ==========================================================================
// INICIALIZAÇÃO DO FIREBASE E PDF.JS
// ==========================================================================
const isFirebaseConfigured =
  firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith("SUA_");

let app = null;
let auth = null;
let db = null;

if (isFirebaseConfigured) {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
}

if (window.pdfjsLib) {
  window.pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
}

// ==========================================================================
// CONSTANTES E MODELOS PADRÃO
// ==========================================================================
const MAX_ACCOUNTS = 3;
const DAILY_GOAL_MINUTES = 120; // 2 horas mínimas para contar na ofensiva
const DANGER_CONFIRM_PHRASE = "quero excluir";

const PEACE_QUOTES = [
  "Respire fundo. Um passo firme hoje constrói o amanhã.",
  "A constância tranquila vence a pressa ansiosa.",
  "Cada bloco concluído é um tijolo sólido no seu caminho.",
  "Estude em paz: o progresso diário importa mais que a perfeição.",
  "Foco no próximo passo. Você está exatamente onde precisa estar."
];

const MODALITY_LABELS = {
  concurso: "Concurso Público",
  enem: "ENEM",
  faculdade: "Faculdade"
};

const ENEM_DEFAULT_SUBJECTS = [
  {
    id: "enem_ling",
    name: "Linguagens, Códigos e suas Tecnologias",
    notebookUrl: "",
    topics: [
      { id: "t_ling_1", name: "Interpretação de Textos e Gêneros Textuais", relevance: "alta", studiedCount: 0, reverseStudy: null },
      { id: "t_ling_2", name: "Funções da Linguagem e Figuras de Linguagem", relevance: "media", studiedCount: 0, reverseStudy: null },
      { id: "t_ling_3", name: "Literatura Brasileira (Escolas Literárias)", relevance: "media", studiedCount: 0, reverseStudy: null },
      { id: "t_ling_4", name: "Variação Linguística e Norma Culta", relevance: "media", studiedCount: 0, reverseStudy: null }
    ]
  },
  {
    id: "enem_hum",
    name: "Ciências Humanas e suas Tecnologias",
    notebookUrl: "",
    topics: [
      { id: "t_hum_1", name: "História do Brasil (Colônia, Império e República)", relevance: "alta", studiedCount: 0, reverseStudy: null },
      { id: "t_hum_2", name: "História Geral e Geopolítica Contemporânea", relevance: "alta", studiedCount: 0, reverseStudy: null },
      { id: "t_hum_3", name: "Geografia Física, Agrária e Urbana", relevance: "media", studiedCount: 0, reverseStudy: null },
      { id: "t_hum_4", name: "Filosofia e Sociologia (Cidadania e Cultura)", relevance: "media", studiedCount: 0, reverseStudy: null }
    ]
  },
  {
    id: "enem_nat",
    name: "Ciências da Natureza e suas Tecnologias",
    notebookUrl: "",
    topics: [
      { id: "t_nat_1", name: "Biologia: Ecologia, Genética e Fisiologia", relevance: "alta", studiedCount: 0, reverseStudy: null },
      { id: "t_nat_2", name: "Química: Estequiometria, Orgânica e Físico-Química", relevance: "alta", studiedCount: 0, reverseStudy: null },
      { id: "t_nat_3", name: "Física: Mecânica, Termologia e Eletricidade", relevance: "alta", studiedCount: 0, reverseStudy: null }
    ]
  },
  {
    id: "enem_mat",
    name: "Matemática e suas Tecnologias",
    notebookUrl: "",
    topics: [
      { id: "t_mat_1", name: "Razão, Proporção, Porcentagem e Regra de Três", relevance: "alta", studiedCount: 0, reverseStudy: null },
      { id: "t_mat_2", name: "Funções (1º grau, 2º grau, Exponencial e Logarítmica)", relevance: "alta", studiedCount: 0, reverseStudy: null },
      { id: "t_mat_3", name: "Geometria Plana e Espacial", relevance: "alta", studiedCount: 0, reverseStudy: null },
      { id: "t_mat_4", name: "Estatística, Análise Combinatória e Probabilidade", relevance: "alta", studiedCount: 0, reverseStudy: null }
    ]
  },
  {
    id: "enem_red",
    name: "Redação",
    notebookUrl: "",
    topics: [
      { id: "t_red_1", name: "Estrutura Dissertativo-Argumentativa (5 Competências)", relevance: "alta", studiedCount: 0, reverseStudy: null },
      { id: "t_red_2", name: "Repertório Sociocultural e Proposta de Intervenção", relevance: "alta", studiedCount: 0, reverseStudy: null }
    ]
  }
];

const ACHIEVEMENTS_CATALOG = [
  {
    id: "first_step",
    title: "Primeiro Passo",
    desc: "Concluiu seu primeiro bloco de estudos na Way.",
    icon: "footprints",
    check: (s) => (s.cycleState?.completedBlocks || 0) >= 1
  },
  {
    id: "flame_lit",
    title: "Chama Acesa",
    desc: "Atingiu a meta mínima de 2 horas de estudo em um dia.",
    icon: "flame",
    check: (s) => calculateStreak(s.stats?.dailyMinutes || {}).maxStreak >= 1
  },
  {
    id: "streak_3",
    title: "Passos Constantes",
    desc: "Manteve 3 dias seguidos cumprindo a meta de 2h.",
    icon: "calendar-check",
    check: (s) => calculateStreak(s.stats?.dailyMinutes || {}).maxStreak >= 3
  },
  {
    id: "streak_7",
    title: "Semana no Caminho",
    desc: "Completou 7 dias consecutivos de ofensiva.",
    icon: "sun",
    check: (s) => calculateStreak(s.stats?.dailyMinutes || {}).maxStreak >= 7
  },
  {
    id: "first_cycle",
    title: "Ritmo 3:1",
    desc: "Completou um ciclo inteiro de 3 blocos novos + 1 revisão.",
    icon: "repeat",
    check: (s) => (s.cycleState?.completedCycles || 0) >= 1
  },
  {
    id: "reverse_master",
    title: "Mente Preparada",
    desc: "Gerou seu primeiro Estudo Reverso com IA (Resumo Detalhado e 10 Flashcards).",
    icon: "sparkles",
    check: (s) => (s.stats?.reverseStudiesCount || 0) >= 1
  },
  {
    id: "questions_50",
    title: "Prática Firme",
    desc: "Registrou 50 ou mais questões resolvidas.",
    icon: "target",
    check: (s) => (s.stats?.totalQuestions || 0) >= 50
  },
  {
    id: "questions_250",
    title: "Precisão na Estrada",
    desc: "Alcançou a marca de 250 questões registradas.",
    icon: "crosshair",
    check: (s) => (s.stats?.totalQuestions || 0) >= 250
  },
  {
    id: "flash_survivor",
    title: "Reflexo Rápido",
    desc: "Completou sua primeira Revisão Relâmpago surpresa.",
    icon: "zap",
    check: (s) => (s.stats?.flashReviewsCount || 0) >= 1
  },
  {
    id: "grateful_heart",
    title: "Coração em Paz",
    desc: "Registrou sua primeira meditação bíblica ou relato da jornada.",
    icon: "heart-handshake",
    check: (s) => (s.meditations?.length || 0) + (s.journal?.length || 0) >= 1
  }
];

// ==========================================================================
// ESTADO GLOBAL DA APLICAÇÃO
// ==========================================================================
const state = {
  user: null,
  userData: null,
  currentView: "dashboard",

  timer: {
    running: false,
    seconds: 0,
    intervalId: null
  },

  flashcards: {
    list: [],
    index: 0,
    flipped: false,
    saving: false
  },

  revFlashcards: {
    list: [],
    index: 0,
    flipped: false,
    subjectName: "",
    saving: false
  },

  flashReview: {
    currentItem: null,
    flipped: false,
    schedulerId: null
  },

  extractedEdital: null,
  spiritualUnlocked: false,
  dangerActionMode: null,

  podcast: {
    currentObjectUrl: null,
    currentTopicKey: null,
    speed: 1
  },
  tts: {
    script: "",
    utterance: null
  },

  audio: {
    db: null,
    tracks: [],
    currentIndex: -1,
    isPlaying: false,
    mode: "background"
  }
};

// ==========================================================================
// UTILITÁRIOS GERAIS & CHAVES ISOLADAS POR CONTA
// ==========================================================================
const $ = (id) => document.getElementById(id);

function getActiveUid() {
  return state.user?.uid || null;
}

function getScopedStorageKey(baseKey) {
  const uid = getActiveUid();
  return uid ? `${baseKey}_${uid}` : baseKey;
}

function generateId(prefix = "id") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function getTodayKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getDateKeyOffset(daysOffset) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatTimer(totalSec) {
  const h = String(Math.floor(totalSec / 3600)).padStart(2, "0");
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, "0");
  const s = String(totalSec % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

function formatAudioTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return "00:00";
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(Math.floor(sec % 60)).padStart(2, "0");
  return `${m}:${s}`;
}

function escapeHTML(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatSummaryHTML(rawText = "") {
  const safe = escapeHTML(rawText).replace(/\r\n/g, "\n");
  return safe
    .replace(/^---$/gm, '<hr class="my-4 border-way-200" />')
    .replace(/^####\s+(.+)$/gm, '<h6 class="text-xs font-bold uppercase tracking-wide text-way-800 mt-3 mb-1">$1</h6>')
    .replace(/^###\s+(.+)$/gm, '<h5 class="text-sm font-bold text-way-900 mt-4 mb-1">$1</h5>')
    .replace(/^##\s+(.+)$/gm, '<h4 class="text-base font-extrabold text-way-950 mt-5 mb-2 pb-1 border-b border-way-200">$1</h4>')
    .replace(/^#\s+(.+)$/gm, '<h3 class="text-lg font-extrabold text-way-950 mt-4 mb-2">$1</h3>')
    .replace(/^&gt;\s+(.+)$/gm, '<blockquote class="border-l-4 border-way-500 bg-white/80 pl-3 py-1.5 my-2 text-way-900 italic rounded-r-lg">$1</blockquote>')
    .replace(/^\s*[-*]\s+(.+)$/gm, '<div class="flex items-start gap-2 my-1"><span class="text-way-600 font-bold mt-0.5">•</span><span class="flex-1">$1</span></div>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong class="font-bold text-way-950">$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em class="italic text-slate-800">$2</em>');
}

function slugifyFileName(str = "podcast-way") {
  return String(str)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, 60) || "podcast-way";
}

async function hashText(text) {
  const data = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function refreshIcons() {
  if (window.lucide) {
    window.lucide.createIcons();
  }
}

function showToast(message, type = "info", duration = 4500) {
  const container = $("toast-container");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = `toast-item toast-${type}`;
  toast.innerHTML = `<span class="flex-1 break-words">${escapeHTML(message)}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateX(20px)";
    toast.style.transition = "all 0.25s ease";
    setTimeout(() => toast.remove(), 260);
  }, duration);
}

// ==========================================================================
// MODO ESCURO / CLARO (ISOLADO POR CONTA NO NAVEGADOR)
// ==========================================================================
function applyTheme(theme, persist = true) {
  const isDark = theme === "dark";
  document.documentElement.classList.toggle("dark", isDark);
  if (persist) {
    localStorage.setItem(getScopedStorageKey("way_theme"), isDark ? "dark" : "light");
  }

  const btn = $("btn-toggle-theme");
  if (btn) {
    btn.innerHTML = isDark
      ? `<i data-lucide="sun" class="w-4 h-4 text-amber-400"></i>`
      : `<i data-lucide="moon" class="w-4 h-4"></i>`;
    btn.title = isDark ? "Mudar para Modo Claro" : "Mudar para Modo Escuro";
    refreshIcons();
  }
}

function loadUserScopedPreferences() {
  const scopedTheme =
    localStorage.getItem(getScopedStorageKey("way_theme")) ||
    localStorage.getItem("way_theme") ||
    "light";
  applyTheme(scopedTheme === "dark" ? "dark" : "light", false);

  const scopedMode =
    localStorage.getItem(getScopedStorageKey("way_music_mode")) ||
    "background";
  state.audio.mode = scopedMode;
  const modeSelect = $("music-playback-mode");
  if (modeSelect) modeSelect.value = scopedMode;
}

function setupThemeToggle() {
  const saved = localStorage.getItem("way_theme") === "dark" ? "dark" : "light";
  applyTheme(saved, false);

  $("btn-toggle-theme")?.addEventListener("click", () => {
    const isDarkNow = document.documentElement.classList.contains("dark");
    applyTheme(isDarkNow ? "light" : "dark", true);
  });
}

function clearSessionMemory() {
  resetTimer();
  stopFlashReviewScheduler();

  state.flashcards = { list: [], index: 0, flipped: false, saving: false };
  state.revFlashcards = { list: [], index: 0, flipped: false, subjectName: "", saving: false };
  state.flashReview = { currentItem: null, flipped: false, schedulerId: null };
  state.extractedEdital = null;
  state.spiritualUnlocked = false;
  state.dangerActionMode = null;

  resetPodcastPlayerUI();
  state.podcast.currentTopicKey = null;
  state.tts.script = "";
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }

  const audioEl = $("way-audio-element");
  if (audioEl) {
    audioEl.pause();
    audioEl.removeAttribute("src");
    audioEl.load();
  }
  state.audio.tracks.forEach((t) => t.url && URL.revokeObjectURL(t.url));
  state.audio.tracks = [];
  state.audio.currentIndex = -1;
  state.audio.isPlaying = false;
  updateAudioUI();

  ["rev-text-input", "edital-text-input", "spiritual-password-input"].forEach((id) => {
    if ($(id)) $(id).value = "";
  });
  if ($("way-print-area")) $("way-print-area").innerHTML = "";

  $("flash-review-modal")?.classList.add("hidden");
  $("flash-review-modal")?.classList.remove("flex");
  $("danger-confirm-modal")?.classList.add("hidden");
  $("danger-confirm-modal")?.classList.remove("flex");
}

function calculateStreak(dailyMinutes = {}) {
  const todayKey = getTodayKey();
  const yesterdayKey = getDateKeyOffset(-1);

  let currentStreak = 0;
  let offset = (dailyMinutes[todayKey] || 0) >= DAILY_GOAL_MINUTES ? 0 : -1;

  if (offset === -1 && (dailyMinutes[yesterdayKey] || 0) < DAILY_GOAL_MINUTES) {
    currentStreak = 0;
  } else {
    while ((dailyMinutes[getDateKeyOffset(offset)] || 0) >= DAILY_GOAL_MINUTES) {
      currentStreak++;
      offset--;
    }
  }

  const qualifiedDates = Object.keys(dailyMinutes)
    .filter((k) => (dailyMinutes[k] || 0) >= DAILY_GOAL_MINUTES)
    .sort();

  let maxStreak = 0;
  let running = 0;
  let prevTime = null;

  for (const key of qualifiedDates) {
    const [y, m, d] = key.split("-").map(Number);
    const currTime = Date.UTC(y, m - 1, d);
    if (prevTime !== null && currTime - prevTime === 86400000) {
      running++;
    } else {
      running = 1;
    }
    if (running > maxStreak) maxStreak = running;
    prevTime = currTime;
  }

  return {
    currentStreak,
    maxStreak: Math.max(maxStreak, currentStreak)
  };
}

// ==========================================================================
// PERSISTÊNCIA NO FIRESTORE (USERS/{UID})
// ==========================================================================
function createInitialUserData(name, email, modality) {
  const subjects =
    modality === "enem"
      ? JSON.parse(JSON.stringify(ENEM_DEFAULT_SUBJECTS))
      : [];

  return {
    profile: {
      name,
      email,
      modality,
      createdAt: new Date().toISOString()
    },
    settings: {
      geminiApiKey: "",
      driveFolderUrl: ""
    },
    stats: {
      dailyMinutes: {},
      totalMinutes: 0,
      totalQuestions: 0,
      totalCorrect: 0,
      reverseStudiesCount: 0,
      flashReviewsCount: 0
    },
    cycleState: {
      step: 0,
      completedBlocks: 0,
      completedCycles: 0
    },
    subjects,
    reviewQueue: [],
    questionLogs: [],
    errorNotebook: [],
    achievements: [],
    spiritualPasswordHash: "",
    meditations: [],
    journal: []
  };
}

async function loadUserData(uid) {
  const userRef = doc(db, "users", uid);
  const snap = await getDoc(userRef);

  if (snap.exists()) {
    const data = snap.data();
    return {
      ...createInitialUserData(
        data.profile?.name || "Estudante",
        data.profile?.email || "",
        data.profile?.modality || "concurso"
      ),
      ...data,
      profile: { name: "Estudante", email: "", modality: "concurso", ...(data.profile || {}) },
      settings: { geminiApiKey: "", driveFolderUrl: "", ...(data.settings || {}) },
      stats: {
        dailyMinutes: {},
        totalMinutes: 0,
        totalQuestions: 0,
        totalCorrect: 0,
        reverseStudiesCount: 0,
        flashReviewsCount: 0,
        ...(data.stats || {})
      },
      cycleState: { step: 0, completedBlocks: 0, completedCycles: 0, ...(data.cycleState || {}) },
      subjects: Array.isArray(data.subjects) ? data.subjects : [],
      reviewQueue: Array.isArray(data.reviewQueue) ? data.reviewQueue : [],
      questionLogs: Array.isArray(data.questionLogs) ? data.questionLogs : [],
      errorNotebook: Array.isArray(data.errorNotebook) ? data.errorNotebook : [],
      achievements: Array.isArray(data.achievements) ? data.achievements : [],
      meditations: Array.isArray(data.meditations) ? data.meditations : [],
      journal: Array.isArray(data.journal) ? data.journal : []
    };
  }

  return null;
}

async function saveUserData(partialUpdate = null, { overwrite = false } = {}) {
  if (!state.user || !state.userData || !db) return;
  const userRef = doc(db, "users", state.user.uid);
  try {
    if (partialUpdate) {
      await updateDoc(userRef, partialUpdate);
    } else if (overwrite) {
      await setDoc(userRef, state.userData);
    } else {
      await setDoc(userRef, state.userData, { merge: true });
    }
  } catch (err) {
    console.error("Erro ao salvar no Firestore:", err);
    showToast(`Erro ao sincronizar no Firestore: ${err.message}`, "error", 7000);
  }
}

async function getRegisteredAccountsCount() {
  if (!db) return 0;
  try {
    const metaRef = doc(db, "meta", "accounts");
    const snap = await getDoc(metaRef);
    if (!snap.exists()) return 0;
    const data = snap.data();
    if (Array.isArray(data.uids)) return data.uids.length;
    return Number(data.count || 0);
  } catch (err) {
    console.warn("Não foi possível ler meta/accounts:", err);
    return 0;
  }
}

async function registerAccountSlot(uid) {
  const metaRef = doc(db, "meta", "accounts");
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(metaRef);
    const currentUids = snap.exists() && Array.isArray(snap.data().uids)
      ? snap.data().uids
      : [];

    if (!currentUids.includes(uid)) {
      if (currentUids.length >= MAX_ACCOUNTS) {
        throw new Error("LIMIT_REACHED");
      }
      const nextUids = [...currentUids, uid];
      tx.set(metaRef, { uids: nextUids, count: nextUids.length }, { merge: true });
    }
  });
}

// ==========================================================================
// AUTENTICAÇÃO (LOGIN, CADASTRO COM LIMITE DE 3 CONTAS E MOSTRAR SENHA)
// ==========================================================================
async function updateSlotsIndicator() {
  const el = $("slots-indicator");
  if (!el) return;

  if (!isFirebaseConfigured) {
    el.innerHTML = `<i data-lucide="alert-triangle" class="w-4 h-4 shrink-0 text-amber-600"></i>
      <span>Configure o <strong>firebaseConfig</strong> no topo do arquivo <code>app.js</code> para ativar login e nuvem.</span>`;
    refreshIcons();
    return;
  }

  const count = await getRegisteredAccountsCount();
  const remaining = Math.max(0, MAX_ACCOUNTS - count);
  if (remaining === 0) {
    el.className = "text-xs bg-red-50 text-red-700 border border-red-200 rounded-xl px-3.5 py-2.5 flex items-center gap-2";
    el.innerHTML = `<i data-lucide="shield-alert" class="w-4 h-4 shrink-0"></i>
      <span>Limite atingido: todas as ${MAX_ACCOUNTS} contas permitidas já estão cadastradas.</span>`;
  } else {
    el.className = "text-xs bg-way-50 text-way-800 border border-way-200 rounded-xl px-3.5 py-2.5 flex items-center gap-2";
    el.innerHTML = `<i data-lucide="users" class="w-4 h-4 shrink-0 text-way-600"></i>
      <span><strong>${remaining}</strong> de ${MAX_ACCOUNTS} vagas disponíveis para novas contas.</span>`;
  }
  refreshIcons();
}

function showAuthError(msg) {
  const el = $("auth-error-msg");
  if (!el) return;
  if (!msg) {
    el.classList.add("hidden");
    el.textContent = "";
  } else {
    el.textContent = msg;
    el.classList.remove("hidden");
  }
}

function setupAuthUI() {
  const tabLogin = $("tab-login");
  const tabRegister = $("tab-register");
  const loginForm = $("login-form");
  const registerForm = $("register-form");

  tabLogin?.addEventListener("click", () => {
    tabLogin.classList.add("active");
    tabRegister.classList.remove("active");
    loginForm.classList.remove("hidden");
    registerForm.classList.add("hidden");
    showAuthError("");
  });

  tabRegister?.addEventListener("click", () => {
    tabRegister.classList.add("active");
    tabLogin.classList.remove("active");
    registerForm.classList.remove("hidden");
    loginForm.classList.add("hidden");
    showAuthError("");
    updateSlotsIndicator();
  });

  document.addEventListener("click", (e) => {
    const btn = e.target.closest(".toggle-password-btn");
    if (!btn) return;
    const input = $(btn.dataset.target);
    if (!input) return;

    const isPassword = input.type === "password";
    input.type = isPassword ? "text" : "password";
    btn.innerHTML = isPassword
      ? `<i data-lucide="eye-off" class="w-4 h-4"></i>`
      : `<i data-lucide="eye" class="w-4 h-4"></i>`;
    refreshIcons();
  });

  loginForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    showAuthError("");
    if (!isFirebaseConfigured) {
      showAuthError("Cole suas credenciais do Firebase no topo do arquivo app.js antes de entrar.");
      return;
    }

    const email = $("login-email").value.trim();
    const password = $("login-password").value;
    const btn = $("btn-login-submit");
    btn.disabled = true;

    try {
      await signInWithEmailAndPassword(auth, email, password);
      showToast("Bem-vindo(a) de volta ao seu caminho!", "success");
    } catch (err) {
      showAuthError(mapFirebaseAuthError(err.code));
    } finally {
      btn.disabled = false;
    }
  });

  registerForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    showAuthError("");
    if (!isFirebaseConfigured) {
      showAuthError("Cole suas credenciais do Firebase no topo do arquivo app.js antes de cadastrar.");
      return;
    }

    const name = $("reg-name").value.trim();
    const email = $("reg-email").value.trim();
    const password = $("reg-password").value;
    const modality = $("reg-modality").value;
    const btn = $("btn-register-submit");
    btn.disabled = true;

    try {
      const currentCount = await getRegisteredAccountsCount();
      if (currentCount >= MAX_ACCOUNTS) {
        showAuthError(`O limite máximo de ${MAX_ACCOUNTS} contas na plataforma Way já foi atingido.`);
        return;
      }

      const cred = await createUserWithEmailAndPassword(auth, email, password);
      const initialData = createInitialUserData(name, email, modality);

      await setDoc(doc(db, "users", cred.user.uid), initialData);
      try {
        await registerAccountSlot(cred.user.uid);
      } catch (slotErr) {
        console.warn("Aviso ao atualizar contagem de vagas:", slotErr);
      }

      state.userData = initialData;
      showToast("Conta criada com sucesso! Que sua jornada seja abençoada e produtiva.", "success");
    } catch (err) {
      showAuthError(mapFirebaseAuthError(err.code));
    } finally {
      btn.disabled = false;
    }
  });

  $("btn-logout")?.addEventListener("click", async () => {
    clearSessionMemory();
    await signOut(auth);
    showToast("Você saiu da sua conta. Até logo!", "info");
  });
}

function mapFirebaseAuthError(code) {
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "E-mail ou senha incorretos.";
    case "auth/email-already-in-use":
      return "Este e-mail já está cadastrado na plataforma.";
    case "auth/weak-password":
      return "A senha precisa ter pelo menos 6 caracteres.";
    case "auth/invalid-email":
      return "Digite um endereço de e-mail válido.";
    default:
      return "Não foi possível autenticar. Verifique sua conexão e credenciais do Firebase.";
  }
}

// ==========================================================================
// NAVEGAÇÃO ENTRE VIEWS
// ==========================================================================
const VIEW_TITLES = {
  dashboard: "Painel & Hoje",
  study: "Estudo & Blocos 3:1",
  subjects: "Edital & Cockpit",
  notebook: "Gemini Notebook & IA",
  "pdf-shelf": "Estante de PDFs & Draw",
  reviews: "Revisões Auto & FSRS",
  errors: "Caderno de Erros",
  stats: "Estatísticas",
  achievements: "Conquistas da Jornada",
  spiritual: "Espaço Espiritual & Diário",
  settings: "Configurações"
};

function navigateTo(viewName) {
  state.currentView = viewName;

  document.querySelectorAll(".view-section").forEach((sec) => {
    sec.classList.toggle("hidden", sec.id !== `view-${viewName}`);
  });

  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.view === viewName);
  });

  const titleEl = $("current-view-title");
  if (titleEl) titleEl.textContent = VIEW_TITLES[viewName] || "Way";

  closeMobileSidebar();

  if (viewName === "dashboard") renderDashboard();
  if (viewName === "study") renderStudyView();
  if (viewName === "subjects") renderSubjectsView();
  if (viewName === "notebook") renderNotebookView();
  if (viewName === "pdf-shelf") renderPdfShelfView();
  if (viewName === "reviews") renderReviewsView();
  if (viewName === "errors") renderErrorsView();
  if (viewName === "stats") renderStatsView();
  if (viewName === "achievements") renderAchievementsView();
  if (viewName === "spiritual") renderSpiritualView();
  if (viewName === "settings") renderSettingsView();

  updateHeaderMiniTimer();
  refreshIcons();
}

function closeMobileSidebar() {
  $("sidebar")?.classList.add("-translate-x-full");
  $("sidebar-overlay")?.classList.add("hidden");
}

function setupNavigation() {
  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => navigateTo(btn.dataset.view));
  });

  $("mobile-menu-btn")?.addEventListener("click", () => {
    $("sidebar")?.classList.remove("-translate-x-full");
    $("sidebar-overlay")?.classList.remove("hidden");
  });

  $("btn-close-sidebar")?.addEventListener("click", closeMobileSidebar);
  $("sidebar-overlay")?.addEventListener("click", closeMobileSidebar);

  $("btn-dash-go-study")?.addEventListener("click", () => navigateTo("study"));
  $("header-mini-timer")?.addEventListener("click", () => navigateTo("study"));
  $("btn-study-open-pdf-shelf")?.addEventListener("click", () => navigateTo("pdf-shelf"));
  $("btn-study-go-errors")?.addEventListener("click", () => {
    const sId = $("study-subject-select")?.value;
    const tId = $("study-topic-select")?.value;
    navigateTo("errors");
    if (sId && $("err-subject-select")) {
      $("err-subject-select").value = sId;
      $("err-subject-select").dispatchEvent(new Event("change"));
      if (tId && $("err-topic-select")) $("err-topic-select").value = tId;
    }
  });
}

// ==========================================================================
// CÁLCULO DE MÉTRICAS E DIAGNÓSTICO DE DIFICULDADE
// ==========================================================================
function getSubjectPerformanceList() {
  const subjects = state.userData?.subjects || [];
  const logs = state.userData?.questionLogs || [];

  const map = new Map();
  subjects.forEach((s) => {
    map.set(s.id, {
      subjectId: s.id,
      subjectName: s.name,
      total: 0,
      correct: 0,
      accuracy: null,
      topics: {}
    });
  });

  logs.forEach((log) => {
    if (!map.has(log.subjectId)) {
      map.set(log.subjectId, {
        subjectId: log.subjectId,
        subjectName: log.subjectName || "Matéria",
        total: 0,
        correct: 0,
        accuracy: null,
        topics: {}
      });
    }
    const entry = map.get(log.subjectId);
    entry.total += Number(log.total || 0);
    entry.correct += Number(log.correct || 0);

    if (log.topicId) {
      if (!entry.topics[log.topicId]) {
        entry.topics[log.topicId] = {
          topicId: log.topicId,
          topicName: log.topicName || "Tópico",
          total: 0,
          correct: 0
        };
      }
      entry.topics[log.topicId].total += Number(log.total || 0);
      entry.topics[log.topicId].correct += Number(log.correct || 0);
    }
  });

  return Array.from(map.values())
    .filter((item) => item.total > 0)
    .map((item) => ({
      ...item,
      accuracy: Math.round((item.correct / item.total) * 100)
    }))
    .sort((a, b) => a.accuracy - b.accuracy);
}

// ==========================================================================
// RENDERIZAÇÃO: SIDEBAR, HEADER E DASHBOARD ("HOJE")
// ==========================================================================
function renderShellMeta() {
  if (!state.userData) return;
  const { profile, settings, stats } = state.userData;

  const initials = (profile.name || "W")
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("");

  $("sidebar-avatar").textContent = initials || "W";
  $("sidebar-user-name").textContent = profile.name || "Estudante";
  $("sidebar-user-modality").textContent = MODALITY_LABELS[profile.modality] || "Estudos";

  const { currentStreak } = calculateStreak(stats.dailyMinutes || {});
  $("sidebar-streak").textContent = currentStreak;

  const fsrsStats = getFsrsStats(state.userData);
  const fsrsBadge = $("sidebar-fsrs-due");
  if (fsrsBadge) {
    if (fsrsStats.dueToday > 0) {
      fsrsBadge.textContent = fsrsStats.dueToday;
      fsrsBadge.classList.remove("hidden");
    } else {
      fsrsBadge.classList.add("hidden");
    }
  }

  const pendingErrors = (state.userData.errorNotebook || []).filter((e) => !e.resolved).length;
  const errBadge = $("sidebar-errors-pending");
  if (errBadge) {
    if (pendingErrors > 0) {
      errBadge.textContent = pendingErrors;
      errBadge.classList.remove("hidden");
    } else {
      errBadge.classList.add("hidden");
    }
  }

  const driveHeader = $("header-drive-link");
  if (settings.driveFolderUrl) {
    driveHeader.href = settings.driveFolderUrl;
    driveHeader.classList.remove("hidden");
    driveHeader.classList.add("inline-flex");
  } else {
    driveHeader.classList.add("hidden");
    driveHeader.classList.remove("inline-flex");
  }

  const dayIndex = new Date().getDate() % PEACE_QUOTES.length;
  $("daily-peace-quote").textContent = PEACE_QUOTES[dayIndex];
}

function renderDashboard() {
  if (!state.userData) return;
  renderShellMeta();

  const { profile, settings, stats, cycleState, achievements } = state.userData;
  const todayMinutes = Math.floor(stats.dailyMinutes?.[getTodayKey()] || 0);
  const goalPct = Math.min(100, Math.round((todayMinutes / DAILY_GOAL_MINUTES) * 100));
  const { currentStreak } = calculateStreak(stats.dailyMinutes || {});
  const overallMastery = computeOverallMastery(state.userData);
  const fsrsStats = getFsrsStats(state.userData);
  const autoReviews = getAutoReviewSchedule(state.userData);
  const dueAutoReviews = autoReviews.filter((r) => r.isDue);
  const pendingErrors = (state.userData.errorNotebook || []).filter((e) => !e.resolved);

  $("dash-modality-banner").textContent = `Jornada Way · ${MODALITY_LABELS[profile.modality] || "Estudos"}`;
  $("dash-greeting").textContent = `Paz e foco, ${profile.name.split(" ")[0]}!`;
  $("dash-today-minutes").textContent = `${todayMinutes} / ${DAILY_GOAL_MINUTES} min`;
  $("dash-daily-goal-bar").style.width = `${goalPct}%`;
  $("dash-goal-status").textContent =
    todayMinutes >= DAILY_GOAL_MINUTES
      ? "Meta diária de 2h concluída! Sua ofensiva de hoje está garantida."
      : `Faltam ${DAILY_GOAL_MINUTES - todayMinutes} min para garantir a ofensiva de hoje.`;

  $("dash-streak-days").textContent = currentStreak;

  const step = cycleState.step || 0;
  const dots = $("dash-cycle-indicator").querySelectorAll(".cycle-dot");
  dots.forEach((dot, idx) => {
    dot.classList.remove("done", "current");
    if (idx < step) dot.classList.add("done");
    else if (idx === step) dot.classList.add("current");
  });

  $("dash-cycle-caption").textContent =
    step < 3
      ? `Próximo: Bloco ${step + 1} (Conteúdo Novo)`
      : "Próximo: Bloco 4 (Revisão Sequencial ou Automática)";

  const totalQ = stats.totalQuestions || 0;
  const totalC = stats.totalCorrect || 0;
  $("dash-accuracy-rate").textContent = totalQ > 0 ? `${Math.round((totalC / totalQ) * 100)}%` : "--%";
  $("dash-questions-summary").textContent = `${totalQ} questões registradas (${totalC} acertos)`;
  $("dash-achievements-count").textContent = `${achievements.length} / ${ACHIEVEMENTS_CATALOG.length}`;
  $("dash-mastery-avg").textContent = `Domínio médio do edital: ${overallMastery.averageScore}/100`;

  const routeBox = $("dash-today-route-box");
  if (routeBox) {
    const topDue = dueAutoReviews[0] || autoReviews[0] || null;
    routeBox.innerHTML = `
      <div class="p-4 rounded-2xl bg-way-50/80 border border-way-100 flex flex-col justify-between gap-2.5">
        <div>
          <span class="text-[10px] font-bold uppercase tracking-wider text-way-700">Revisão Automática (%)</span>
          <p class="text-sm font-bold text-way-950 mt-1">
            ${dueAutoReviews.length > 0 ? `${dueAutoReviews.length} tópico(s) vencidos hoje` : "Nenhuma revisão vencida"}
          </p>
          <p class="text-xs text-slate-500 mt-0.5 truncate">
            ${topDue ? `Prioridade: ${escapeHTML(topDue.topicName)} (${topDue.accuracy}%)` : "Registre questões para ativar o agendamento."}
          </p>
        </div>
        <button type="button" data-route-go="reviews" class="w-full py-2 rounded-xl bg-white hover:bg-way-100 text-way-800 border border-way-200 text-xs font-semibold">
          Abrir Revisões
        </button>
      </div>

      <div class="p-4 rounded-2xl bg-amber-50/70 border border-amber-200/70 flex flex-col justify-between gap-2.5">
        <div>
          <span class="text-[10px] font-bold uppercase tracking-wider text-amber-800">Flashcards FSRS</span>
          <p class="text-sm font-bold text-way-950 mt-1">${fsrsStats.dueToday} cards para revisar hoje</p>
          <p class="text-xs text-slate-600 mt-0.5">
            ${fsrsStats.retentionRate !== null ? `Retenção atual: ${fsrsStats.retentionRate}%` : `Total no baralho: ${fsrsStats.totalCards} cards`}
          </p>
        </div>
        <button type="button" data-route-go="reviews" class="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold">
          Praticar FSRS
        </button>
      </div>

      <div class="p-4 rounded-2xl bg-red-50/60 border border-red-200/70 flex flex-col justify-between gap-2.5">
        <div>
          <span class="text-[10px] font-bold uppercase tracking-wider text-red-700">Caderno de Erros</span>
          <p class="text-sm font-bold text-way-950 mt-1">${pendingErrors.length} erro(s) pendente(s)</p>
          <p class="text-xs text-slate-600 mt-0.5 truncate">
            ${pendingErrors[0] ? `${escapeHTML(pendingErrors[0].subjectName)}: ${escapeHTML(pendingErrors[0].question)}` : "Tudo limpo! Nenhum erro pendente."}
          </p>
        </div>
        <button type="button" data-route-go="errors" class="w-full py-2 rounded-xl bg-white hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold">
          Revisar Erros
        </button>
      </div>
    `;

    routeBox.querySelectorAll("button[data-route-go]").forEach((btn) => {
      btn.addEventListener("click", () => navigateTo(btn.dataset.routeGo));
    });
    renderMath(routeBox);
  }

  const nextStepBody = $("dash-next-step-body");
  if (step < 3) {
    nextStepBody.innerHTML = `
      <p class="text-xs font-semibold text-way-700 uppercase">Bloco ${step + 1} de 3 · Conteúdo Novo</p>
      <p class="text-sm text-slate-700">Siga o fluxo de <strong>Estudo Reverso</strong>: gere o guia detalhado + podcast (opcional) + 10 flashcards, leia o PDF e registre suas questões.</p>
    `;
  } else {
    const nextQueue = state.userData.reviewQueue?.[0];
    const perf = getSubjectPerformanceList();
    const weakest = perf[0];
    let suggestion = "Faça sua revisão por questões externas, Caderno de Erros e flashcards FSRS.";
    if (dueAutoReviews[0]) {
      suggestion = `Revisão automática vencida: <strong>${escapeHTML(dueAutoReviews[0].subjectName)} — ${escapeHTML(dueAutoReviews[0].topicName)}</strong> (${dueAutoReviews[0].accuracy}%).`;
    } else if (nextQueue) {
      const s = state.userData.subjects.find((x) => x.id === nextQueue.subjectId);
      const t = s?.topics?.find((x) => x.id === nextQueue.topicId);
      if (s && t) {
        suggestion = `Fila sequencial: <strong>${escapeHTML(s.name)} — ${escapeHTML(t.name)}</strong>.`;
      }
    } else if (weakest) {
      suggestion = `Revisão direcionada sugerida: <strong>${escapeHTML(weakest.subjectName)}</strong> (${weakest.accuracy}% de acertos).`;
    }

    nextStepBody.innerHTML = `
      <p class="text-xs font-semibold text-amber-700 uppercase">Bloco 4 · Hora da Revisão</p>
      <p class="text-sm text-slate-700">${suggestion}</p>
    `;
  }

  const driveStatus = $("dash-drive-status");
  if (settings.driveFolderUrl) {
    driveStatus.innerHTML = `<a href="${escapeHTML(settings.driveFolderUrl)}" target="_blank" rel="noopener noreferrer" class="text-way-700 font-semibold hover:underline">Conectada ↗</a>`;
  } else {
    driveStatus.textContent = "Não configurada";
  }

  const aiStatus = $("dash-ai-status");
  aiStatus.innerHTML = settings.geminiApiKey
    ? `<span class="text-way-700 font-semibold">Ativa (${GEMINI_TEXT_MODEL} + TTS)</span>`
    : `<span class="text-amber-600 font-semibold">Pendente</span>`;

  const diagContainer = $("dash-diagnostics-list");
  const perfList = getSubjectPerformanceList();

  if (perfList.length === 0) {
    diagContainer.innerHTML = `
      <div class="text-center py-10 text-slate-400 text-sm">
        Registre questões resolvidas na aba <strong>Estudo &amp; Blocos 3:1</strong> para ver seu diagnóstico de dificuldade.
      </div>`;
  } else {
    diagContainer.innerHTML = perfList
      .map((item) => {
        const isWeak = item.accuracy < 60;
        const isMedium = item.accuracy >= 60 && item.accuracy < 80;
        const barColor = isWeak ? "bg-red-500" : isMedium ? "bg-amber-500" : "bg-way-600";
        const badge = isWeak
          ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-50 text-red-700">Crítico (24h)</span>`
          : isMedium
          ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">Atenção (3d)</span>`
          : `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-way-100 text-way-800">Dominando (7d)</span>`;

        return `
          <div class="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-100 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0">
                <span class="text-sm font-bold text-way-950 truncate">${escapeHTML(item.subjectName)}</span>
                ${badge}
              </div>
              <span class="text-sm font-extrabold text-way-950 shrink-0">${item.accuracy}%</span>
            </div>
            <div class="w-full h-2 bg-slate-200/80 rounded-full overflow-hidden">
              <div class="h-full ${barColor} rounded-full transition-all" style="width: ${item.accuracy}%"></div>
            </div>
            <p class="text-[11px] text-slate-500">${item.correct} acertos de ${item.total} questões (${item.total - item.correct} erros)</p>
          </div>
        `;
      })
      .join("");
  }
}

// ==========================================================================
// VIEW 2: ESTUDO & BLOCOS 3:1 (CRONÔMETRO + ESTUDO REVERSO + QUESTÕES)
// ==========================================================================
function populateSubjectSelect(selectId, includeEmpty = true) {
  const select = $(selectId);
  if (!select) return;
  const prev = select.value;
  const subjects = state.userData?.subjects || [];

  select.innerHTML = includeEmpty
    ? `<option value="">Selecione uma matéria...</option>`
    : `<option value="all">Todas as matérias</option>`;

  subjects.forEach((s) => {
    const opt = document.createElement("option");
    opt.value = s.id;
    opt.textContent = s.name;
    select.appendChild(opt);
  });

  if (prev && Array.from(select.options).some((o) => o.value === prev)) {
    select.value = prev;
  }
}

function populateTopicSelect(subjectSelectId, topicSelectId, emptyLabel = "Selecione um tópico...") {
  const sId = $(subjectSelectId)?.value;
  const topicSelect = $(topicSelectId);
  if (!topicSelect) return;

  const prev = topicSelect.value;
  topicSelect.innerHTML = `<option value="">${emptyLabel}</option>`;

  const subject = (state.userData?.subjects || []).find((s) => s.id === sId);
  if (!subject) return;

  (subject.topics || []).forEach((t) => {
    const opt = document.createElement("option");
    opt.value = t.id;
    opt.textContent = t.name;
    topicSelect.appendChild(opt);
  });

  if (prev && Array.from(topicSelect.options).some((o) => o.value === prev)) {
    topicSelect.value = prev;
  }
}

function renderStudyView() {
  if (!state.userData) return;

  const step = state.userData.cycleState?.step || 0;
  const pills = $("study-cycle-steps").querySelectorAll(".cycle-pill");
  pills.forEach((pill, idx) => {
    pill.classList.remove("active", "completed");
    if (idx < step) pill.classList.add("completed");
    else if (idx === step) pill.classList.add("active");
  });

  updateStudyModeBadge();
  populateSubjectSelect("study-subject-select", true);
  populateTopicSelect("study-subject-select", "study-topic-select");
  renderStudyPrepPreview();

  const driveBtn = $("study-drive-btn");
  if (state.userData.settings?.driveFolderUrl) {
    driveBtn.href = state.userData.settings.driveFolderUrl;
    driveBtn.classList.remove("hidden");
    driveBtn.classList.add("inline-flex");
  } else {
    driveBtn.classList.add("hidden");
    driveBtn.classList.remove("inline-flex");
  }
}

function updateStudyModeBadge() {
  const override = $("study-mode-override")?.value || "auto";
  const step = state.userData?.cycleState?.step || 0;
  const badge = $("study-block-type-badge");
  if (!badge) return;

  if (override === "new" || (override === "auto" && step < 3)) {
    badge.textContent = `Bloco ${Math.min(step + 1, 3)} de 3 · Conteúdo Novo`;
  } else if (override === "review-weak") {
    badge.textContent = "Bloco de Revisão Direcionada (Dificuldade)";
  } else {
    badge.textContent = "Bloco 4 · Revisão Sequencial (Fila 3:1)";
  }
}

function renderStudyPrepPreview() {
  const sId = $("study-subject-select")?.value;
  const tId = $("study-topic-select")?.value;
  const preview = $("study-prep-preview");
  const nbBtn = $("study-notebook-btn");

  const subject = (state.userData?.subjects || []).find((s) => s.id === sId);
  if (subject?.notebookUrl) {
    nbBtn.href = subject.notebookUrl;
    nbBtn.classList.remove("hidden");
    nbBtn.classList.add("inline-flex");
  } else {
    nbBtn.classList.add("hidden");
    nbBtn.classList.remove("inline-flex");
  }

  const topic = subject?.topics?.find((t) => t.id === tId);
  if (!topic) {
    preview.innerHTML =
      "Selecione uma matéria e tópico ao lado para carregar o resumo detalhado, o podcast e os 10 flashcards salvos.";
    return;
  }

  if (!topic.reverseStudy) {
    preview.innerHTML = `
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <span>Ainda não há Estudo Reverso salvo para <strong>${escapeHTML(topic.name)}</strong>.</span>
        <button type="button" id="btn-quick-open-cockpit" class="px-2.5 py-1 rounded-lg bg-white border border-way-200 text-way-800 text-[11px] font-semibold hover:bg-way-100">
          Abrir Cockpit do Tópico
        </button>
      </div>`;
    $("btn-quick-open-cockpit")?.addEventListener("click", () => openTopicCockpit(sId, tId));
    return;
  }

  const rs = topic.reverseStudy;
  preview.innerHTML = `
    <div class="space-y-2.5">
      <div class="flex items-center justify-between flex-wrap gap-2">
        <span class="font-bold text-way-900">Estudo Reverso pronto · ${rs.flashcards?.length || 0} flashcards</span>
        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" id="btn-quick-open-cockpit" class="px-2.5 py-1 rounded-lg bg-white border border-way-200 text-way-800 text-[11px] font-semibold hover:bg-way-100">
            Cockpit
          </button>
          ${
            rs.audioScript
              ? `<button type="button" id="btn-quick-open-podcast" class="px-2.5 py-1 rounded-lg bg-way-600 text-white text-[11px] font-semibold hover:bg-way-700">
                   Ouvir Podcast
                 </button>`
              : ""
          }
          <button type="button" id="btn-quick-open-fc" class="px-2.5 py-1 rounded-lg bg-white border border-way-200 text-way-800 text-[11px] font-semibold hover:bg-way-100">
            Flashcards FSRS
          </button>
        </div>
      </div>
      <div id="study-prep-summary-box" class="text-slate-700 max-h-48 overflow-y-auto whitespace-pre-line leading-relaxed bg-white p-3.5 rounded-xl border border-way-100">
        ${formatSummaryHTML(rs.summary || "")}
      </div>
    </div>
  `;

  renderMath($("study-prep-summary-box"));

  $("btn-quick-open-cockpit")?.addEventListener("click", () => openTopicCockpit(sId, tId));
  $("btn-quick-open-podcast")?.addEventListener("click", () => {
    navigateTo("notebook");
    $("rev-subject-select").value = sId;
    populateTopicSelect("rev-subject-select", "rev-topic-select");
    $("rev-topic-select").value = tId;
    loadSavedReverseStudy();
    switchReverseResultTab("audio");
  });

  $("btn-quick-open-fc")?.addEventListener("click", () => {
    navigateTo("reviews");
    $("flashcard-filter-subject").value = sId;
    loadFlashcardsDeck(sId);
  });
}

// --- Cronômetro Contínuo ---
function startTimer() {
  if (state.timer.running) return;
  state.timer.running = true;

  const btn = $("btn-timer-toggle");
  if (btn) btn.innerHTML = `<i data-lucide="pause" class="w-4 h-4"></i><span>Pausar</span>`;
  refreshIcons();

  state.timer.intervalId = setInterval(() => {
    state.timer.seconds++;
    const formatted = formatTimer(state.timer.seconds);
    if ($("timer-display")) $("timer-display").textContent = formatted;
    if ($("header-mini-timer-text")) $("header-mini-timer-text").textContent = formatted;
  }, 1000);

  updateHeaderMiniTimer();
  syncAudioWithStudyState();
}

function pauseTimer() {
  if (!state.timer.running) return;
  state.timer.running = false;
  clearInterval(state.timer.intervalId);
  state.timer.intervalId = null;

  const btn = $("btn-timer-toggle");
  if (btn) btn.innerHTML = `<i data-lucide="play" class="w-4 h-4"></i><span>Continuar</span>`;
  refreshIcons();

  updateHeaderMiniTimer();
  syncAudioWithStudyState();
}

function resetTimer() {
  pauseTimer();
  state.timer.seconds = 0;
  if ($("timer-display")) $("timer-display").textContent = "00:00:00";
  if ($("header-mini-timer-text")) $("header-mini-timer-text").textContent = "00:00:00";
  if ($("btn-timer-toggle")) {
    $("btn-timer-toggle").innerHTML = `<i data-lucide="play" class="w-4 h-4"></i><span>Iniciar</span>`;
  }
  updateHeaderMiniTimer();
  refreshIcons();
}

function updateHeaderMiniTimer() {
  const mini = $("header-mini-timer");
  if (!mini) return;
  if (state.timer.running && state.currentView !== "study") {
    mini.classList.remove("hidden");
    mini.classList.add("inline-flex");
  } else {
    mini.classList.add("hidden");
    mini.classList.remove("inline-flex");
  }
}

async function finishStudyBlock() {
  const elapsedMin = Math.max(1, Math.round(state.timer.seconds / 60));
  if (state.timer.seconds < 10) {
    showToast("Inicie o cronômetro antes de concluir o bloco de estudo.", "warning");
    return;
  }

  pauseTimer();

  const sId = $("study-subject-select").value;
  const tId = $("study-topic-select").value;
  const override = $("study-mode-override").value;
  const step = state.userData.cycleState.step || 0;
  const isReview =
    override === "review-queue" ||
    override === "review-weak" ||
    (override === "auto" && step === 3);

  const todayKey = getTodayKey();
  if (!state.userData.stats.dailyMinutes) state.userData.stats.dailyMinutes = {};
  const prevToday = state.userData.stats.dailyMinutes[todayKey] || 0;
  state.userData.stats.dailyMinutes[todayKey] = prevToday + elapsedMin;
  state.userData.stats.totalMinutes = (state.userData.stats.totalMinutes || 0) + elapsedMin;

  if (sId && tId) {
    const subj = state.userData.subjects.find((s) => s.id === sId);
    const topic = subj?.topics?.find((t) => t.id === tId);
    if (topic) {
      topic.studiedCount = (topic.studiedCount || 0) + 1;
      topic.lastStudiedAt = new Date().toISOString();
      if (isReview) topic.lastAutoReviewAt = new Date().toISOString();
    }

    if (!isReview) {
      const exists = state.userData.reviewQueue.some(
        (q) => q.subjectId === sId && q.topicId === tId
      );
      if (!exists) {
        state.userData.reviewQueue.push({
          subjectId: sId,
          topicId: tId,
          addedAt: new Date().toISOString()
        });
      }
    } else if (override !== "review-weak" && state.userData.reviewQueue.length > 0) {
      const first = state.userData.reviewQueue.shift();
      state.userData.reviewQueue.push({ ...first, reviewedAt: new Date().toISOString() });
    }
  }

  state.userData.cycleState.completedBlocks = (state.userData.cycleState.completedBlocks || 0) + 1;
  if (step === 3) {
    state.userData.cycleState.step = 0;
    state.userData.cycleState.completedCycles = (state.userData.cycleState.completedCycles || 0) + 1;
  } else {
    state.userData.cycleState.step = step + 1;
  }

  $("study-step2-check").checked = false;
  resetTimer();

  await checkAndUnlockAchievements();
  await saveUserData();
  renderStudyView();
  renderShellMeta();

  const newToday = state.userData.stats.dailyMinutes[todayKey];
  if (prevToday < DAILY_GOAL_MINUTES && newToday >= DAILY_GOAL_MINUTES) {
    showToast(`Bloco concluído (+${elapsedMin} min)! Meta diária de 2h batida — ofensiva garantida!`, "success", 5500);
  } else {
    showToast(`Bloco registrado com sucesso (+${elapsedMin} min)!`, "success");
  }
}

function setupStudyEvents() {
  $("btn-timer-toggle")?.addEventListener("click", () => {
    state.timer.running ? pauseTimer() : startTimer();
  });

  $("btn-timer-finish")?.addEventListener("click", finishStudyBlock);
  $("btn-timer-reset")?.addEventListener("click", resetTimer);

  $("study-subject-select")?.addEventListener("change", () => {
    populateTopicSelect("study-subject-select", "study-topic-select");
    renderStudyPrepPreview();
  });

  $("study-topic-select")?.addEventListener("change", renderStudyPrepPreview);
  $("study-mode-override")?.addEventListener("change", updateStudyModeBadge);

  $("btn-go-reverse-prep")?.addEventListener("click", () => {
    const sId = $("study-subject-select").value;
    const tId = $("study-topic-select").value;
    navigateTo("notebook");
    if (sId) {
      $("rev-subject-select").value = sId;
      populateTopicSelect("rev-subject-select", "rev-topic-select");
      if (tId) $("rev-topic-select").value = tId;
      loadSavedReverseStudy();
    }
  });

  $("question-log-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const sId = $("study-subject-select").value;
    const tId = $("study-topic-select").value;
    const total = parseInt($("log-q-total").value, 10);
    const correct = parseInt($("log-q-correct").value, 10);

    if (!sId) {
      showToast("Selecione a matéria antes de registrar as questões.", "warning");
      return;
    }
    if (isNaN(total) || total <= 0 || isNaN(correct) || correct < 0 || correct > total) {
      showToast("O número de acertos deve estar entre 0 e o total de questões.", "error");
      return;
    }

    const subj = state.userData.subjects.find((s) => s.id === sId);
    const topic = subj?.topics?.find((t) => t.id === tId);

    state.userData.stats.totalQuestions = (state.userData.stats.totalQuestions || 0) + total;
    state.userData.stats.totalCorrect = (state.userData.stats.totalCorrect || 0) + correct;

    state.userData.questionLogs.unshift({
      id: generateId("qlog"),
      date: new Date().toISOString(),
      subjectId: sId,
      subjectName: subj?.name || "Matéria",
      topicId: tId || "",
      topicName: topic?.name || "Geral",
      total,
      correct
    });

    if (state.userData.questionLogs.length > 300) {
      state.userData.questionLogs = state.userData.questionLogs.slice(0, 300);
    }

    const pct = Math.round((correct / total) * 100);
    $("log-q-total").value = "";
    $("log-q-correct").value = "";

    await checkAndUnlockAchievements();
    await saveUserData();
    renderShellMeta();

    const nextRevLabel = pct < 60 ? "Revisão automática agendada para 24h" : pct < 80 ? "Revisão automática em 3 dias" : "Revisão de manutenção em 7 dias";
    showToast(`Registrado: ${correct}/${total} (${pct}%). ${nextRevLabel}!`, "success", 5000);
  });
}

// ==========================================================================
// VIEW 3: ÁRVORE DO EDITAL, SCORE DE DOMÍNIO (0-100), FASES & COCKPIT
// ==========================================================================
function renderSubjectsView() {
  if (!state.userData) return;
  const modality = state.userData.profile.modality;
  $("subjects-modality-badge").textContent = MODALITY_LABELS[modality] || "Estudos";

  const grid = $("subjects-grid");
  const subjects = state.userData.subjects || [];

  if (subjects.length === 0) {
    grid.innerHTML = `
      <div class="md:col-span-2 way-card p-10 text-center space-y-3">
        <div class="w-12 h-12 rounded-2xl bg-way-100 text-way-700 flex items-center justify-center mx-auto">
          <i data-lucide="book-open" class="w-6 h-6"></i>
        </div>
        <h4 class="text-base font-bold text-way-950">Nenhuma matéria cadastrada ainda</h4>
        <p class="text-xs text-slate-500 max-w-md mx-auto">
          Cadastre manualmente clicando em <strong>Nova Matéria</strong> ou use <strong>Extrair Edital com IA</strong> para montar seu plano automaticamente.
        </p>
      </div>`;
    refreshIcons();
    return;
  }

  grid.innerHTML = subjects
    .map((subj) => {
      const topics = subj.topics || [];
      const subjectScoreAvg =
        topics.length > 0
          ? Math.round(
              topics.reduce((acc, t) => acc + computeTopicMastery(state.userData, subj.id, t).score, 0) /
                topics.length
            )
          : 0;

      const topicsHtml =
        topics.length === 0
          ? `<p class="text-xs text-slate-400 italic py-2">Nenhum tópico cadastrado nesta matéria.</p>`
          : topics
              .map((t) => {
                const m = computeTopicMastery(state.userData, subj.id, t);
                const relBadge =
                  t.relevance === "alta"
                    ? `<span class="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-red-50 text-red-700">Alta</span>`
                    : t.relevance === "baixa"
                    ? `<span class="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">Baixa</span>`
                    : "";

                return `
                  <div class="p-2.5 rounded-xl bg-way-50/70 border border-way-100 hover:border-way-300 transition-colors space-y-1.5">
                    <div class="flex items-center justify-between gap-2">
                      <button type="button" data-action="open-cockpit" data-sid="${subj.id}" data-tid="${t.id}" class="min-w-0 flex items-center gap-2 text-left flex-1 group">
                        <span class="phase-badge ${m.phaseClass} shrink-0">${m.phase}</span>
                        <span class="text-xs font-semibold text-way-950 group-hover:text-way-700 truncate">${escapeHTML(t.name)}</span>
                        ${relBadge}
                      </button>
                      <div class="flex items-center gap-1 shrink-0">
                        <span class="text-[11px] font-extrabold text-way-800 mr-1" title="Score de Domínio (0–100)">${m.score}/100</span>
                        <button data-action="open-cockpit" data-sid="${subj.id}" data-tid="${t.id}" class="p-1.5 rounded-lg text-way-700 hover:bg-way-200/70" title="Abrir Cockpit (Subtópicos, Caneta e Mapa Mental)">
                          <i data-lucide="sliders-horizontal" class="w-3.5 h-3.5"></i>
                        </button>
                        <button data-action="send-topic-nb" data-sid="${subj.id}" data-tid="${t.id}" class="p-1.5 rounded-lg text-way-700 hover:bg-way-200/70" title="Enviar para Gemini Notebook">
                          <i data-lucide="sparkles" class="w-3.5 h-3.5"></i>
                        </button>
                        <button data-action="edit-topic" data-sid="${subj.id}" data-tid="${t.id}" class="p-1.5 rounded-lg text-slate-500 hover:bg-white hover:text-way-800" title="Renomear tópico">
                          <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
                        </button>
                        <button data-action="delete-topic" data-sid="${subj.id}" data-tid="${t.id}" class="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600" title="Excluir tópico">
                          <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                        </button>
                      </div>
                    </div>
                    <div class="w-full h-1.5 bg-way-100 rounded-full overflow-hidden">
                      <div class="h-full bg-way-600 rounded-full" style="width: ${m.score}%"></div>
                    </div>
                  </div>
                `;
              })
              .join("");

      const nbLinkHtml = subj.notebookUrl
        ? `<a href="${escapeHTML(subj.notebookUrl)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-[11px] font-semibold text-way-700 hover:underline">
             <i data-lucide="external-link" class="w-3 h-3"></i>
             <span>Abrir Caderno</span>
           </a>`
        : `<span class="text-[11px] text-slate-400">Sem caderno vinculado</span>`;

      return `
        <div class="way-card p-5 flex flex-col justify-between space-y-4">
          <div class="space-y-3">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <h4 class="text-base font-bold text-way-950 truncate">${escapeHTML(subj.name)}</h4>
                  <span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-way-100 text-way-800 shrink-0">${subjectScoreAvg}/100</span>
                </div>
                <div class="mt-0.5">${nbLinkHtml}</div>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button data-action="edit-subject" data-sid="${subj.id}" class="p-1.5 rounded-lg text-slate-400 hover:bg-way-50 hover:text-way-800" title="Editar matéria">
                  <i data-lucide="pencil" class="w-4 h-4"></i>
                </button>
                <button data-action="delete-subject" data-sid="${subj.id}" class="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600" title="Excluir matéria">
                  <i data-lucide="trash-2" class="w-4 h-4"></i>
                </button>
              </div>
            </div>

            <div class="space-y-2 max-h-72 overflow-y-auto pr-1">
              ${topicsHtml}
            </div>
          </div>

          <div class="pt-3 border-t border-way-100 flex items-center justify-between gap-2">
            <button data-action="add-topic" data-sid="${subj.id}" class="px-3 py-1.5 rounded-xl bg-way-50 hover:bg-way-100 text-way-800 text-xs font-semibold flex items-center gap-1">
              <i data-lucide="plus" class="w-3.5 h-3.5"></i>
              <span>Adicionar Tópico</span>
            </button>
            <button data-action="send-subject-nb" data-sid="${subj.id}" class="px-3 py-1.5 rounded-xl bg-white hover:bg-way-50 border border-way-200 text-way-800 text-xs font-semibold flex items-center gap-1">
              <i data-lucide="external-link" class="w-3.5 h-3.5"></i>
              <span>Gemini Notebook</span>
            </button>
          </div>
        </div>
      `;
    })
    .join("");

  refreshIcons();
}

function openSubjectModal(subject = null) {
  $("subject-edit-id").value = subject ? subject.id : "";
  $("subject-modal-title").textContent = subject ? "Editar Matéria" : "Nova Matéria";
  $("subject-name-input").value = subject ? subject.name : "";
  $("subject-nb-url-input").value = subject ? subject.notebookUrl || "" : "";
  $("subject-modal").classList.remove("hidden");
  $("subject-modal").classList.add("flex");
}

function closeSubjectModal() {
  $("subject-modal").classList.add("hidden");
  $("subject-modal").classList.remove("flex");
}

function openTopicModal(subjectId, topic = null) {
  $("topic-subject-id").value = subjectId;
  $("topic-edit-id").value = topic ? topic.id : "";
  $("topic-modal-title").textContent = topic ? "Editar Tópico" : "Novo Tópico";
  $("topic-name-input").value = topic ? topic.name : "";
  if ($("topic-relevance-input")) {
    $("topic-relevance-input").value = topic ? topic.relevance || "media" : "media";
  }
  $("topic-modal").classList.remove("hidden");
  $("topic-modal").classList.add("flex");
}

function closeTopicModal() {
  $("topic-modal").classList.add("hidden");
  $("topic-modal").classList.remove("flex");
}

function setupSubjectsEvents() {
  $("btn-add-subject")?.addEventListener("click", () => openSubjectModal());
  $("btn-close-subject-modal")?.addEventListener("click", closeSubjectModal);
  $("btn-close-topic-modal")?.addEventListener("click", closeTopicModal);

  $("subject-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const editId = $("subject-edit-id").value;
    const name = $("subject-name-input").value.trim();
    const notebookUrl = $("subject-nb-url-input").value.trim();
    if (!name) return;

    if (editId) {
      const subj = state.userData.subjects.find((s) => s.id === editId);
      if (subj) {
        subj.name = name;
        subj.notebookUrl = notebookUrl;
      }
    } else {
      state.userData.subjects.push({
        id: generateId("subj"),
        name,
        notebookUrl,
        topics: []
      });
    }

    closeSubjectModal();
    await saveUserData();
    renderSubjectsView();
    showToast(editId ? "Matéria atualizada!" : "Matéria adicionada!", "success");
  });

  $("topic-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const sId = $("topic-subject-id").value;
    const editId = $("topic-edit-id").value;
    const name = $("topic-name-input").value.trim();
    const relevance = $("topic-relevance-input")?.value || "media";
    if (!name) return;

    const subj = state.userData.subjects.find((s) => s.id === sId);
    if (!subj) return;

    if (editId) {
      const topic = subj.topics.find((t) => t.id === editId);
      if (topic) {
        topic.name = name;
        topic.relevance = relevance;
      }
    } else {
      subj.topics.push({
        id: generateId("topic"),
        name,
        relevance,
        studiedCount: 0,
        reverseStudy: null,
        subtopics: [],
        mindmap: []
      });
    }

    closeTopicModal();
    await saveUserData();
    renderSubjectsView();
    showToast(editId ? "Tópico atualizado!" : "Tópico adicionado!", "success");
  });

  $("subjects-grid")?.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;

    const action = btn.dataset.action;
    const sId = btn.dataset.sid;
    const tId = btn.dataset.tid;
    const subj = state.userData.subjects.find((s) => s.id === sId);
    if (!subj) return;

    if (action === "open-cockpit") {
      openTopicCockpit(sId, tId);
    } else if (action === "edit-subject") {
      openSubjectModal(subj);
    } else if (action === "delete-subject") {
      if (!confirm(`Excluir a matéria "${subj.name}" e todos os seus tópicos?`)) return;
      state.userData.subjects = state.userData.subjects.filter((s) => s.id !== sId);
      state.userData.reviewQueue = state.userData.reviewQueue.filter((q) => q.subjectId !== sId);
      await saveUserData();
      renderSubjectsView();
      showToast("Matéria removida.", "info");
    } else if (action === "add-topic") {
      openTopicModal(sId);
    } else if (action === "edit-topic") {
      const topic = subj.topics.find((t) => t.id === tId);
      if (topic) openTopicModal(sId, topic);
    } else if (action === "delete-topic") {
      subj.topics = subj.topics.filter((t) => t.id !== tId);
      state.userData.reviewQueue = state.userData.reviewQueue.filter((q) => q.topicId !== tId);
      await saveUserData();
      renderSubjectsView();
      showToast("Tópico removido.", "info");
    } else if (action === "send-subject-nb") {
      sendToGeminiNotebook(subj, null);
    } else if (action === "send-topic-nb") {
      const topic = subj.topics.find((t) => t.id === tId);
      sendToGeminiNotebook(subj, topic || null);
    }
  });

  $("btn-open-edital-modal")?.addEventListener("click", () => {
    $("edital-preview-box").classList.add("hidden");
    $("btn-confirm-edital-import").classList.add("hidden");
    state.extractedEdital = null;
    $("edital-modal").classList.remove("hidden");
    $("edital-modal").classList.add("flex");
  });

  $("btn-close-edital-modal")?.addEventListener("click", () => {
    $("edital-modal").classList.add("hidden");
    $("edital-modal").classList.remove("flex");
  });

  $("edital-pdf-input")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    $("edital-pdf-status").textContent = `Lendo "${file.name}"...`;
    try {
      const text = await extractTextFromPDF(file);
      $("edital-text-input").value = text;
      $("edital-pdf-status").textContent = `PDF lido: ${file.name} (${text.length} caracteres)`;
      showToast("Texto do edital extraído do PDF!", "success");
    } catch (err) {
      console.error(err);
      $("edital-pdf-status").textContent = "Erro ao ler PDF.";
      showToast(`Erro ao ler PDF: ${err.message}`, "error", 7000);
    }
  });

  $("btn-extract-edital")?.addEventListener("click", async () => {
    const apiKey = state.userData?.settings?.geminiApiKey?.trim();
    if (!apiKey) {
      showToast("Salve sua Gemini API Key na aba Configurações primeiro.", "warning");
      return;
    }

    const rawText = $("edital-text-input").value.trim();
    const filterSubjects = $("edital-filter-subjects").value.trim();
    if (!rawText) {
      showToast("Envie o PDF do edital ou cole o conteúdo programático.", "warning");
      return;
    }

    const btn = $("btn-extract-edital");
    btn.disabled = true;
    btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i><span>Analisando edital...</span>`;
    refreshIcons();

    try {
      const filterInstruction = filterSubjects
        ? `FILTRE E EXTRAIA APENAS as seguintes matérias: ${filterSubjects}. Ignore outras disciplinas.`
        : "Extraia todas as matérias e seus respectivos tópicos principais.";

      const prompt = `Você é um especialista em organização de editais de concursos públicos no Brasil.
Analise o conteúdo programático abaixo. ${filterInstruction}

Retorne APENAS um JSON válido (sem markdown, sem comentários) exatamente neste formato:
{
  "subjects": [
    {
      "name": "Nome da Matéria",
      "topics": ["Tópico 1", "Tópico 2"]
    }
  ]
}

CONTEÚDO DO EDITAL:
${rawText.slice(0, 28000)}`;

      const parsed = await callGeminiJSON(prompt, apiKey);
      if (!parsed || !Array.isArray(parsed.subjects) || parsed.subjects.length === 0) {
        throw new Error("A IA respondeu, mas nenhuma matéria foi identificada no texto enviado.");
      }

      state.extractedEdital = parsed.subjects;
      $("edital-preview-list").innerHTML = parsed.subjects
        .map(
          (s) => `
          <div class="p-2.5 rounded-xl bg-white border border-way-100">
            <p class="font-bold text-way-950">${escapeHTML(s.name)} (${s.topics?.length || 0} tópicos)</p>
            <p class="text-[11px] text-slate-500 mt-0.5">${(s.topics || []).map(escapeHTML).join(" · ")}</p>
          </div>`
        )
        .join("");

      $("edital-preview-box").classList.remove("hidden");
      $("btn-confirm-edital-import").classList.remove("hidden");
      showToast(`${parsed.subjects.length} matérias extraídas com sucesso!`, "success");
    } catch (err) {
      console.error("Erro Gemini API (Edital):", err);
      showToast(`Erro Gemini API: ${err.message}`, "error", 9000);
    } finally {
      btn.disabled = false;
      btn.innerHTML = `<i data-lucide="sparkles" class="w-4 h-4"></i><span>Analisar com IA</span>`;
      refreshIcons();
    }
  });

  $("btn-confirm-edital-import")?.addEventListener("click", async () => {
    if (!Array.isArray(state.extractedEdital)) return;

    state.extractedEdital.forEach((item) => {
      state.userData.subjects.push({
        id: generateId("subj"),
        name: item.name,
        notebookUrl: "",
        topics: (item.topics || []).map((tName) => ({
          id: generateId("topic"),
          name: String(tName),
          relevance: "media",
          studiedCount: 0,
          reverseStudy: null,
          subtopics: [],
          mindmap: []
        }))
      });
    });

    await saveUserData();
    $("edital-modal").classList.add("hidden");
    $("edital-modal").classList.remove("flex");
    renderSubjectsView();
    showToast("Edital importado para suas matérias!", "success");
  });
}

// ==========================================================================
// VIEW 4: GEMINI NOTEBOOK, ESTUDO REVERSO, EXPORTAR PDF & PODCAST
// ==========================================================================
async function extractTextFromPDF(file) {
  if (!window.pdfjsLib) {
    throw new Error("Biblioteca PDF.js não carregada.");
  }
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  let fullText = "";

  const maxPages = Math.min(pdf.numPages, 60);
  for (let i = 1; i <= maxPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items.map((item) => item.str).join(" ");
    fullText += pageText + "\n\n";
  }
  return fullText.trim();
}

async function callGeminiAPI(prompt, apiKey, { responseMimeType = "application/json", temperature = 0.45, maxOutputTokens = 8192 } = {}) {
  const url = `${GEMINI_TEXT_ENDPOINT}?key=${encodeURIComponent(apiKey)}`;

  const generationConfig = {
    temperature,
    maxOutputTokens
  };
  if (responseMimeType) {
    generationConfig.responseMimeType = responseMimeType;
  }

  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig
      })
    });
  } catch (networkErr) {
    throw new Error(`Falha de rede ao conectar à API do Google: ${networkErr.message}`);
  }

  const rawBody = await response.text();
  let data = null;
  try {
    data = JSON.parse(rawBody);
  } catch {
    data = null;
  }

  if (!response.ok) {
    const apiErr = data?.error;
    if (apiErr) {
      const statusTag = apiErr.status || apiErr.code || response.status;
      throw new Error(`[${statusTag}] ${apiErr.message || rawBody}`);
    }
    throw new Error(`[HTTP ${response.status}] ${rawBody || response.statusText}`);
  }

  const candidate = data?.candidates?.[0];
  if (!candidate) {
    const blockReason = data?.promptFeedback?.blockReason;
    if (blockReason) {
      throw new Error(`Conteúdo bloqueado pela API do Google (${blockReason}).`);
    }
    throw new Error("A API do Google retornou uma resposta sem conteúdo (candidates vazio).");
  }

  if (candidate.finishReason && candidate.finishReason !== "STOP" && candidate.finishReason !== "MAX_TOKENS") {
    throw new Error(`Geração interrompida pela API do Google (finishReason: ${candidate.finishReason}).`);
  }

  const text = candidate.content?.parts?.map((p) => p.text || "").join("") || "";
  if (!text.trim()) {
    throw new Error("A API do Google retornou texto vazio.");
  }

  return text;
}

async function callGeminiMarkdown(prompt, apiKey) {
  const raw = await callGeminiAPI(prompt, apiKey, {
    responseMimeType: "text/plain",
    temperature: 0.45,
    maxOutputTokens: 8192
  });
  return raw
    .replace(/^```markdown\s*/i, "")
    .replace(/^```md\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
}

async function callGeminiJSON(prompt, apiKey) {
  const raw = await callGeminiAPI(prompt, apiKey, {
    responseMimeType: "application/json",
    temperature: 0.45,
    maxOutputTokens: 8192
  });
  const cleaned = raw
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error(`A resposta da IA não veio em JSON válido. Início recebido: "${cleaned.slice(0, 120)}..."`);
  }
}

// --- Exportar Resumo Detalhado em PDF (A4 Vetorial com KaTeX) ---
function exportSummaryToPDF() {
  const sId = $("rev-subject-select")?.value;
  const tId = $("rev-topic-select")?.value;
  const subj = (state.userData?.subjects || []).find((s) => s.id === sId);
  const topic = subj?.topics?.find((t) => t.id === tId);
  const summaryText = topic?.reverseStudy?.summary || "";

  if (!summaryText.trim()) {
    showToast("Nenhum resumo gerado para exportar em PDF.", "warning");
    return;
  }

  const printArea = $("way-print-area");
  if (!printArea) return;

  const dateStr = new Date().toLocaleDateString("pt-BR");
  const studentName = state.userData?.profile?.name || "Estudante Way";
  const modalityLabel = MODALITY_LABELS[state.userData?.profile?.modality] || "Estudos";

  printArea.innerHTML = `
    <div class="way-print-header">
      <div class="way-print-brand">Way · Guia de Estudo Reverso (${escapeHTML(modalityLabel)})</div>
      <h1 class="way-print-title">${escapeHTML(topic.name)}</h1>
      <div class="way-print-meta">
        Matéria: <strong>${escapeHTML(subj.name)}</strong> &nbsp;·&nbsp; Estudante: ${escapeHTML(studentName)} &nbsp;·&nbsp; Gerado em ${dateStr}
      </div>
    </div>
    <div class="way-print-body">${formatSummaryHTML(summaryText)}</div>
    <div class="way-print-footer">
      Plataforma Way — Foco, paz e constância em cada passo do caminho.
    </div>
  `;

  renderMath(printArea);

  const originalTitle = document.title;
  document.title = `${slugifyFileName(subj.name)}-${slugifyFileName(topic.name)}-way`;

  const restoreTitle = () => {
    document.title = originalTitle;
    window.removeEventListener("afterprint", restoreTitle);
  };
  window.addEventListener("afterprint", restoreTitle);

  showToast("Abrindo janela de PDF — selecione 'Salvar como PDF' para baixar.", "info", 4500);
  setTimeout(() => {
    window.print();
    setTimeout(restoreTitle, 3000);
  }, 120);
}

// --- Multi-Speaker TTS (gemini-3.8-flash-tts em 3 blocos) ---
function parseDialogueToMultiSpeakerParts(dialogueScript = "") {
  const normalized = String(dialogueScript)
    .replace(/\r\n/g, "\n")
    .replace(/(?=(?:\*{0,2}\s*(?:Apresentador|Narrador|Speaker)\s*[12]\s*\*{0,2}\s*:))/gi, "\n");

  const lines = normalized
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const parts = [];
  let currentSpeaker = PODCAST_SPEAKER_1;
  let foundExplicitSpeaker = false;

  const speakerRegex = /^\*{0,2}\s*(?:Apresentador|Narrador|Speaker)\s*([12])\s*\*{0,2}\s*:\s*(.*)$/i;

  for (const line of lines) {
    const match = line.match(speakerRegex);
    if (match) {
      foundExplicitSpeaker = true;
      currentSpeaker = match[1] === "2" ? PODCAST_SPEAKER_2 : PODCAST_SPEAKER_1;
      const speechText = match[2].trim();
      if (!speechText) continue;

      const last = parts[parts.length - 1];
      if (last && last.speech_metadata.speaker === currentSpeaker) {
        last.text = `${last.text} ${speechText}`;
      } else {
        parts.push({
          text: speechText,
          speech_metadata: { speaker: currentSpeaker }
        });
      }
    } else if (foundExplicitSpeaker) {
      const last = parts[parts.length - 1];
      if (last && last.speech_metadata.speaker === currentSpeaker) {
        last.text = `${last.text} ${line}`;
      } else {
        parts.push({
          text: line,
          speech_metadata: { speaker: currentSpeaker }
        });
      }
    }
  }

  if (parts.length === 0 && lines.length > 0) {
    lines.forEach((line, idx) => {
      const speaker = idx % 2 === 0 ? PODCAST_SPEAKER_1 : PODCAST_SPEAKER_2;
      parts.push({ text: line, speech_metadata: { speaker } });
    });
  }

  return parts;
}

function splitPartsIntoBlocks(parts, targetBlocks = 3, maxPartsPerBlock = 10) {
  if (parts.length <= 1) return [parts];
  const blockCount = Math.max(
    Math.min(targetBlocks, parts.length),
    Math.ceil(parts.length / maxPartsPerBlock)
  );
  const blocks = [];
  const baseSize = Math.floor(parts.length / blockCount);
  let remainder = parts.length % blockCount;
  let start = 0;

  for (let i = 0; i < blockCount; i++) {
    const size = baseSize + (remainder > 0 ? 1 : 0);
    if (remainder > 0) remainder--;
    blocks.push(parts.slice(start, start + size));
    start += size;
  }
  return blocks.filter((b) => b.length > 0);
}

function base64ToUint8Array(base64) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = binaryString.charCodeAt(i);
  return bytes;
}

function pcmToWavBlob(pcmBytes, sampleRate = 24000, numChannels = 1, bitsPerSample = 16) {
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const buffer = new ArrayBuffer(44 + pcmBytes.length);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + pcmBytes.length, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, "data");
  view.setUint32(40, pcmBytes.length, true);

  new Uint8Array(buffer, 44).set(pcmBytes);
  return new Blob([buffer], { type: "audio/wav" });
}

function extractPcmFromInlineAudio(base64Data, mimeType = "audio/wav") {
  const bytes = base64ToUint8Array(base64Data);
  const isRiffWav =
    bytes.length >= 44 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46;

  if (isRiffWav) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let sampleRate = 24000;
    let numChannels = 1;
    let bitsPerSample = 16;
    let dataOffset = 44;
    let dataSize = bytes.length - 44;

    let offset = 12;
    while (offset + 8 <= bytes.length) {
      const chunkId = String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
      const chunkSize = view.getUint32(offset + 4, true);

      if (chunkId === "fmt " && offset + 24 <= bytes.length) {
        numChannels = view.getUint16(offset + 10, true) || 1;
        sampleRate = view.getUint32(offset + 12, true) || 24000;
        bitsPerSample = view.getUint16(offset + 22, true) || 16;
      } else if (chunkId === "data") {
        dataOffset = offset + 8;
        dataSize = Math.min(chunkSize, bytes.length - dataOffset);
        break;
      }
      offset += 8 + chunkSize + (chunkSize % 2);
    }

    return { pcm: bytes.subarray(dataOffset, dataOffset + dataSize), sampleRate, numChannels, bitsPerSample };
  }

  const rateMatch = mimeType.match(/rate=(\d+)/i);
  const sampleRate = rateMatch ? parseInt(rateMatch[1], 10) : 24000;
  return { pcm: bytes, sampleRate, numChannels: 1, bitsPerSample: 16 };
}

function concatenatePcmChunksToWavBlob(chunks) {
  if (!chunks.length) throw new Error("Nenhum bloco de áudio foi retornado pela API.");

  const { sampleRate, numChannels, bitsPerSample } = chunks[0];
  const bytesPerSample = Math.max(1, bitsPerSample / 8);
  const blockAlign = numChannels * bytesPerSample;
  const silenceBytesLength = Math.floor(sampleRate * 0.15) * blockAlign;

  let totalLength = 0;
  chunks.forEach((c, idx) => {
    totalLength += c.pcm.length;
    if (idx < chunks.length - 1) totalLength += silenceBytesLength;
  });

  const mergedPcm = new Uint8Array(totalLength);
  let writeOffset = 0;
  chunks.forEach((c, idx) => {
    mergedPcm.set(c.pcm, writeOffset);
    writeOffset += c.pcm.length;
    if (idx < chunks.length - 1) writeOffset += silenceBytesLength;
  });

  return pcmToWavBlob(mergedPcm, sampleRate, numChannels, bitsPerSample);
}

async function requestTtsBlock(blockParts, apiKey, blockIndex, totalBlocks) {
  const url = `${GEMINI_TTS_ENDPOINT}?key=${encodeURIComponent(apiKey)}`;

  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: blockParts }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            multiSpeakerVoiceConfig: {
              speakerVoiceConfigs: [
                { speaker: PODCAST_SPEAKER_1, voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } } },
                { speaker: PODCAST_SPEAKER_2, voiceConfig: { prebuiltVoiceConfig: { voiceName: "Puck" } } }
              ]
            }
          }
        }
      })
    });
  } catch (networkErr) {
    throw new Error(`Falha de rede na parte ${blockIndex}/${totalBlocks}: ${networkErr.message}`);
  }

  const rawBody = await response.text();
  let data = null;
  try {
    data = JSON.parse(rawBody);
  } catch {
    data = null;
  }

  if (!response.ok) {
    const apiErr = data?.error;
    if (apiErr) {
      const statusTag = apiErr.status || apiErr.code || response.status;
      throw new Error(`[${statusTag}] (Parte ${blockIndex}/${totalBlocks}) ${apiErr.message || rawBody}`);
    }
    throw new Error(`[HTTP ${response.status}] (Parte ${blockIndex}/${totalBlocks}) ${rawBody || response.statusText}`);
  }

  const parts = data?.candidates?.[0]?.content?.parts || [];
  const audioPart = parts.find((p) => p.inlineData && p.inlineData.data);
  if (!audioPart) {
    throw new Error(`A API de voz não retornou áudio na parte ${blockIndex}/${totalBlocks} (inlineData ausente).`);
  }

  return extractPcmFromInlineAudio(audioPart.inlineData.data, audioPart.inlineData.mimeType || "audio/wav");
}

async function generatePodcastAudioTTS(dialogueScript, apiKey, onProgress = null) {
  const speakerParts = parseDialogueToMultiSpeakerParts(dialogueScript);
  if (speakerParts.length === 0) {
    throw new Error("Não foi possível identificar falas válidas no roteiro do podcast.");
  }

  const blocks = splitPartsIntoBlocks(speakerParts, 3, 10);
  const pcmChunks = [];

  for (let i = 0; i < blocks.length; i++) {
    const current = i + 1;
    const total = blocks.length;
    if (typeof onProgress === "function") {
      onProgress(current, total, `Gravando parte ${current} de ${total}...`);
    }
    const pcmChunk = await requestTtsBlock(blocks[i], apiKey, current, total);
    pcmChunks.push(pcmChunk);
  }

  if (typeof onProgress === "function") {
    onProgress(blocks.length, blocks.length, "Unindo blocos de áudio em um podcast contínuo...");
  }

  return concatenatePcmChunksToWavBlob(pcmChunks);
}

function getPodcastStorageKey(subjectId, topicId) {
  return `${getActiveUid() || "local"}__${subjectId}__${topicId}`;
}

function savePodcastBlobToDB(key, blob, topicName) {
  if (!state.audio.db) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const tx = state.audio.db.transaction("podcasts", "readwrite");
    tx.objectStore("podcasts").put({ id: key, uid: getActiveUid() || "local", blob, topicName, updatedAt: Date.now() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function loadPodcastBlobFromDB(key) {
  if (!state.audio.db) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const tx = state.audio.db.transaction("podcasts", "readonly");
      const req = tx.objectStore("podcasts").get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function deleteUserAudioCacheFromDB(uid) {
  if (!state.audio.db || !uid) return;
  const prefix = `${uid}__`;

  await new Promise((resolve) => {
    try {
      const tx = state.audio.db.transaction(["podcasts", "tracks"], "readwrite");
      const podStore = tx.objectStore("podcasts");
      const podReq = podStore.getAll();
      podReq.onsuccess = () => {
        (podReq.result || []).forEach((item) => {
          if (item.uid === uid || String(item.id || "").startsWith(prefix)) {
            podStore.delete(item.id);
          }
        });
      };

      const trkStore = tx.objectStore("tracks");
      const trkReq = trkStore.getAll();
      trkReq.onsuccess = () => {
        (trkReq.result || []).forEach((item) => {
          if (item.uid === uid) {
            trkStore.delete(item.id);
          }
        });
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function attachPodcastBlobToPlayer(blob, topicName = "podcast-way") {
  if (state.podcast.currentObjectUrl) {
    URL.revokeObjectURL(state.podcast.currentObjectUrl);
    state.podcast.currentObjectUrl = null;
  }

  const url = URL.createObjectURL(blob);
  state.podcast.currentObjectUrl = url;

  const player = $("podcast-audio-player");
  const container = $("podcast-player-container");
  const downloadBtn = $("btn-podcast-download");
  const statusEl = $("podcast-status-text");
  const fallbackNotice = $("tts-fallback-notice");

  if (player) {
    player.src = url;
    player.playbackRate = state.podcast.speed || 1;
  }
  if (container) container.classList.remove("hidden");
  if (downloadBtn) {
    downloadBtn.href = url;
    downloadBtn.download = `${slugifyFileName(topicName)}-podcast-way.wav`;
  }
  if (statusEl) {
    statusEl.textContent = `Podcast pronto (${GEMINI_TTS_MODEL} · 2 narradores em audio/wav)`;
  }
  if (fallbackNotice) {
    fallbackNotice.textContent = "Plano B (Voz local do navegador — Web Speech API)";
    fallbackNotice.className = "text-[11px] font-semibold text-slate-500";
  }
}

function resetPodcastPlayerUI(message = "Áudio ainda não sintetizado para este tópico.") {
  if (state.podcast.currentObjectUrl) {
    URL.revokeObjectURL(state.podcast.currentObjectUrl);
    state.podcast.currentObjectUrl = null;
  }
  const player = $("podcast-audio-player");
  if (player) {
    player.pause();
    player.removeAttribute("src");
    player.load();
  }
  $("podcast-player-container")?.classList.add("hidden");
  const statusEl = $("podcast-status-text");
  if (statusEl) statusEl.textContent = message;
}

function setPodcastSpeed(speed) {
  state.podcast.speed = Number(speed) || 1;
  const player = $("podcast-audio-player");
  if (player) player.playbackRate = state.podcast.speed;

  document.querySelectorAll(".podcast-speed-btn").forEach((btn) => {
    const active = Number(btn.dataset.speed) === state.podcast.speed;
    btn.className = active
      ? "podcast-speed-btn px-2.5 py-1 rounded-lg text-xs font-bold bg-way-600 text-white transition-colors"
      : "podcast-speed-btn px-2.5 py-1 rounded-lg text-xs font-bold bg-white text-way-800 border border-way-200 hover:bg-way-100 transition-colors";
  });
}

function switchReverseResultTab(target) {
  document.querySelectorAll(".rev-result-tab").forEach((b) => {
    b.classList.toggle("active", b.dataset.revtab === target);
  });
  document.querySelectorAll(".rev-result-panel").forEach((p) => {
    p.classList.toggle("hidden", p.id !== `rev-panel-${target}`);
  });
}

async function sendToGeminiNotebook(subject, topic = null) {
  const topicText = topic ? `Tópico específico: ${topic.name}` : "Todos os tópicos da matéria";
  const modalityLabel = MODALITY_LABELS[state.userData?.profile?.modality] || "Estudos";

  const structuredPrompt = `Roteiro de Estudo — Plataforma Way (${modalityLabel})
Matéria: ${subject.name}
${topicText}

Por favor, com base nas fontes anexadas neste caderno do Gemini Notebook:
1. Gere um Resumo Detalhado estruturado com os conceitos mais cobrados (usando notação LaTeX entre $...$ para fórmulas e íons).
2. Prepare um Resumo em Áudio (Podcast) claro e direto para revisão auditiva.
3. Crie 10 Flashcards (Pergunta e Resposta objetiva) focados em pegadinhas e pontos-chave.
4. Sugira pontos principais para um Resumo em Vídeo de revisão rápida.`;

  try {
    await navigator.clipboard.writeText(structuredPrompt);
    showToast("Prompt estruturado copiado! Abrindo Gemini Notebook...", "success");
  } catch {
    showToast("Abrindo Gemini Notebook...", "info");
  }

  const targetUrl = subject.notebookUrl || "https://notebooklm.google.com/";
  window.open(targetUrl, "_blank", "noopener,noreferrer");
}

function renderNotebookView() {
  if (!state.userData) return;
  populateSubjectSelect("nb-flow1-subject", true);
  populateTopicSelect("nb-flow1-subject", "nb-flow1-topic", "Todos os tópicos da matéria");

  populateSubjectSelect("rev-subject-select", true);
  populateTopicSelect("rev-subject-select", "rev-topic-select", "Selecione um tópico...");

  syncFlow1NotebookLink();
  loadSavedReverseStudy();
}

function syncFlow1NotebookLink() {
  const sId = $("nb-flow1-subject")?.value;
  const subj = (state.userData?.subjects || []).find((s) => s.id === sId);
  $("nb-link-input").value = subj?.notebookUrl || "";
}

async function loadSavedReverseStudy() {
  const sId = $("rev-subject-select")?.value;
  const tId = $("rev-topic-select")?.value;
  const wrapper = $("rev-results-wrapper");

  const subj = (state.userData?.subjects || []).find((s) => s.id === sId);
  const topic = subj?.topics?.find((t) => t.id === tId);

  if (!topic || !topic.reverseStudy) {
    wrapper.classList.add("hidden");
    state.revFlashcards.list = [];
    state.revFlashcards.index = 0;
    state.revFlashcards.flipped = false;
    state.revFlashcards.subjectName = "";
    renderRevActiveFlashcard();
    resetPodcastPlayerUI();
    return;
  }

  renderReverseStudyOutput(topic.reverseStudy, subj?.name || "");

  const key = getPodcastStorageKey(sId, tId);
  state.podcast.currentTopicKey = key;
  const cached = await loadPodcastBlobFromDB(key);
  if (cached?.blob) {
    attachPodcastBlobToPlayer(cached.blob, topic.name);
  } else if (topic.reverseStudy.audioScript) {
    resetPodcastPlayerUI("Roteiro salvo! Clique em 'Gerar / Regerar Áudio' para sintetizar o podcast com 2 narradores.");
  } else {
    resetPodcastPlayerUI("Podcast não gerado para este tópico. Marque 'Gerar também o áudio do Podcast' quando desejar.");
  }
}

function renderReverseStudyOutput(rs, subjectName = "") {
  $("rev-results-wrapper").classList.remove("hidden");

  const summaryEl = $("rev-summary-output");
  summaryEl.innerHTML = formatSummaryHTML(rs.summary || "");
  renderMath(summaryEl);

  $("rev-audio-script-output").textContent =
    rs.audioScript || "Nenhum roteiro de podcast foi gerado (opção de podcast desmarcada).";
  state.tts.script = rs.audioScript || rs.summary || "";

  state.revFlashcards.list = Array.isArray(rs.flashcards) ? rs.flashcards : [];
  state.revFlashcards.index = 0;
  state.revFlashcards.flipped = false;
  state.revFlashcards.subjectName = subjectName || "";
  renderRevActiveFlashcard();
}

function formatNextDueNote(fsrs) {
  if (!fsrs?.due) return "";
  const dueDate = new Date(fsrs.due);
  const diffDays = Math.max(1, Math.ceil((dueDate.getTime() - Date.now()) / (24 * 60 * 60 * 1000)));
  const dateStr = dueDate.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  return `✓ Já revisado — próxima revisão em ${diffDays} ${diffDays === 1 ? "dia" : "dias"} (${dateStr}).`;
}

function setReviewedNote(ratingBarEl, noteId, text) {
  if (!ratingBarEl) return;
  let noteEl = $(noteId);
  if (!noteEl) {
    noteEl = document.createElement("p");
    noteEl.id = noteId;
    noteEl.className = "hidden text-center text-xs font-semibold text-way-700 bg-way-50 border border-way-200 rounded-xl py-2.5 px-3";
    ratingBarEl.insertAdjacentElement("afterend", noteEl);
  }
  if (text) {
    noteEl.textContent = text;
    noteEl.classList.remove("hidden");
  } else {
    noteEl.classList.add("hidden");
  }
}

function renderRevActiveFlashcard() {
  const { list, index, flipped, subjectName } = state.revFlashcards;
  const box = $("rev-active-flashcard");
  const sideBadge = $("rev-flashcard-side-badge");
  const textEl = $("rev-flashcard-text");
  const counterEl = $("rev-flashcard-counter");
  const ratingBar = $("rev-fsrs-rating-bar");

  if (!box || !sideBadge || !textEl || !counterEl) return;

  if (list.length === 0) {
    box.classList.remove("flipped");
    ratingBar?.classList.add("hidden");
    setReviewedNote(ratingBar, "rev-fsrs-reviewed-note", "");
    sideBadge.textContent = "Flashcards";
    textEl.textContent = "Gere o Estudo Reverso para praticar os 10 flashcards aqui.";
    counterEl.textContent = "0 / 0";
    return;
  }

  const card = list[index];
  box.classList.toggle("flipped", flipped);
  const subjSuffix = subjectName ? ` · ${subjectName}` : "";
  sideBadge.textContent = flipped
    ? `Resposta${subjSuffix}`
    : `Pergunta${subjSuffix}`;
  textEl.textContent = flipped ? card.a : card.q;
  counterEl.textContent = `${index + 1} / ${list.length}`;

  renderMath(textEl);

  if (flipped && ratingBar) {
    if (isCardDue(card)) {
      const intervals = previewFsrsIntervals(card.fsrs);
      $("rev-fsrs-int-1").textContent = intervals[1];
      $("rev-fsrs-int-2").textContent = intervals[2];
      $("rev-fsrs-int-3").textContent = intervals[3];
      $("rev-fsrs-int-4").textContent = intervals[4];
      ratingBar.classList.remove("hidden");
      setReviewedNote(ratingBar, "rev-fsrs-reviewed-note", "");
    } else {
      ratingBar.classList.add("hidden");
      setReviewedNote(ratingBar, "rev-fsrs-reviewed-note", formatNextDueNote(card.fsrs));
    }
  } else {
    ratingBar?.classList.add("hidden");
    setReviewedNote(ratingBar, "rev-fsrs-reviewed-note", "");
  }
}

function cleanScriptForWebSpeech(script = "") {
  return String(script)
    .replace(/\|[^|]+\|/g, "")
    .replace(/Apresentador\s*[12]\s*:/gi, "")
    .replace(/[#*_>`$]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function speakText(text, rate = 1) {
  if (!("speechSynthesis" in window)) {
    showToast("Seu navegador não suporta síntese de voz (Web Speech API).", "warning");
    return;
  }
  const cleanText = cleanScriptForWebSpeech(text);
  if (!cleanText) {
    showToast("Nenhum texto disponível para leitura.", "warning");
    return;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(cleanText);
  utterance.lang = "pt-BR";
  utterance.rate = Number(rate) || 1;

  const voices = window.speechSynthesis.getVoices();
  const ptVoice =
    voices.find((v) => v.lang.toLowerCase().includes("pt-br")) ||
    voices.find((v) => v.lang.toLowerCase().startsWith("pt"));
  if (ptVoice) utterance.voice = ptVoice;

  state.tts.utterance = utterance;
  window.speechSynthesis.speak(utterance);
}

async function synthesizeAndAttachPodcast(
  subjectId,
  topicId,
  topicName,
  dialogueScript,
  apiKey,
  onProgressLabel = null
) {
  const statusEl = $("podcast-status-text");
  const fallbackNotice = $("tts-fallback-notice");
  if (statusEl) statusEl.textContent = "Preparando blocos de áudio (2 narradores)...";

  try {
    const wavBlob = await generatePodcastAudioTTS(dialogueScript, apiKey, (_curr, _tot, label) => {
      if (statusEl) statusEl.textContent = label;
      if (typeof onProgressLabel === "function") onProgressLabel(label);
    });

    const key = getPodcastStorageKey(subjectId, topicId);
    state.podcast.currentTopicKey = key;
    await savePodcastBlobToDB(key, wavBlob, topicName);
    attachPodcastBlobToPlayer(wavBlob, topicName);
    showToast("Podcast completo com 2 narradores gerado com sucesso!", "success");
    return true;
  } catch (ttsErr) {
    console.error("Erro Gemini TTS (ativando Plano B Web Speech API):", ttsErr);
    resetPodcastPlayerUI(`Falha na API de voz: ${ttsErr.message}`);
    if (fallbackNotice) {
      fallbackNotice.textContent = "Plano B ativado automaticamente (Web Speech API) devido a erro na API de voz.";
      fallbackNotice.className = "text-[11px] font-bold text-amber-700";
    }
    showToast(`Erro Gemini TTS (${GEMINI_TTS_MODEL}): ${ttsErr.message} — Plano B disponível.`, "warning", 9500);
    return false;
  }
}

function setupNotebookEvents() {
  $("nb-flow1-subject")?.addEventListener("change", () => {
    populateTopicSelect("nb-flow1-subject", "nb-flow1-topic", "Todos os tópicos da matéria");
    syncFlow1NotebookLink();
  });

  $("btn-send-to-notebooklm")?.addEventListener("click", () => {
    const sId = $("nb-flow1-subject").value;
    const tId = $("nb-flow1-topic").value;
    const subj = state.userData.subjects.find((s) => s.id === sId);
    if (!subj) {
      showToast("Selecione uma matéria para enviar ao Gemini Notebook.", "warning");
      return;
    }
    const topic = subj.topics.find((t) => t.id === tId) || null;
    sendToGeminiNotebook(subj, topic);
  });

  $("btn-save-nb-link")?.addEventListener("click", async () => {
    const sId = $("nb-flow1-subject").value;
    const url = $("nb-link-input").value.trim();
    const subj = state.userData.subjects.find((s) => s.id === sId);
    if (!subj) {
      showToast("Selecione uma matéria primeiro.", "warning");
      return;
    }
    subj.notebookUrl = url;
    await saveUserData();
    showToast("Link do Gemini Notebook salvo na matéria!", "success");
  });

  $("rev-subject-select")?.addEventListener("change", () => {
    populateTopicSelect("rev-subject-select", "rev-topic-select", "Selecione um tópico...");
    loadSavedReverseStudy();
  });

  $("rev-topic-select")?.addEventListener("change", loadSavedReverseStudy);

  $("btn-download-summary-pdf")?.addEventListener("click", exportSummaryToPDF);

  $("rev-active-flashcard")?.addEventListener("click", () => {
    if (state.revFlashcards.list.length === 0) return;
    state.revFlashcards.flipped = !state.revFlashcards.flipped;
    renderRevActiveFlashcard();
  });

  $("btn-rev-fc-prev")?.addEventListener("click", () => {
    const len = state.revFlashcards.list.length;
    if (len === 0) return;
    state.revFlashcards.index = (state.revFlashcards.index - 1 + len) % len;
    state.revFlashcards.flipped = false;
    renderRevActiveFlashcard();
  });

  $("btn-rev-fc-next")?.addEventListener("click", () => {
    const len = state.revFlashcards.list.length;
    if (len === 0) return;
    state.revFlashcards.index = (state.revFlashcards.index + 1) % len;
    state.revFlashcards.flipped = false;
    renderRevActiveFlashcard();
  });

  $("rev-fsrs-rating-bar")?.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-rev-fsrs]");
    if (!btn || state.revFlashcards.list.length === 0 || state.revFlashcards.saving) return;

    const currentCard = state.revFlashcards.list[state.revFlashcards.index];
    if (!currentCard || !isCardDue(currentCard)) return;

    state.revFlashcards.saving = true;
    const rating = Number(btn.dataset.revFsrs);
    currentCard.fsrs = scheduleFsrsCard(currentCard.fsrs, rating);

    state.revFlashcards.index = (state.revFlashcards.index + 1) % state.revFlashcards.list.length;
    state.revFlashcards.flipped = false;
    renderRevActiveFlashcard();
    renderShellMeta();

    try {
      await saveUserData();
    } finally {
      state.revFlashcards.saving = false;
    }
  });

  $("rev-pdf-input")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    $("rev-pdf-status").textContent = `Extraindo texto de "${file.name}"...`;
    try {
      const text = await extractTextFromPDF(file);
      $("rev-text-input").value = text;
      $("rev-pdf-status").textContent = `PDF carregado: ${file.name} (${text.length} caracteres)`;
      showToast("PDF lido com sucesso no navegador!", "success");
    } catch (err) {
      console.error(err);
      $("rev-pdf-status").textContent = "Não foi possível extrair texto deste PDF.";
      showToast(`Erro ao ler o PDF: ${err.message}`, "error", 7000);
    }
  });

  $("btn-process-reverse-study")?.addEventListener("click", async () => {
    const apiKey = state.userData?.settings?.geminiApiKey?.trim();
    if (!apiKey) {
      showToast("Adicione sua Gemini API Key na aba Configurações para usar a IA.", "warning");
      return;
    }

    const sId = $("rev-subject-select").value;
    const tId = $("rev-topic-select").value;
    const sourceText = $("rev-text-input").value.trim();
    const shouldGeneratePodcast = Boolean($("rev-generate-podcast-checkbox")?.checked);

    if (!sId || !tId) {
      showToast("Selecione a matéria e o tópico de destino.", "warning");
      return;
    }
    if (sourceText.length < 40) {
      showToast("Carregue um PDF ou cole o material de estudo antes de gerar.", "warning");
      return;
    }

    const subj = state.userData.subjects.find((s) => s.id === sId);
    const topic = subj?.topics?.find((t) => t.id === tId);
    if (!subj || !topic) return;

    const btn = $("btn-process-reverse-study");
    btn.disabled = true;

    try {
      btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i><span>Etapa 1/2: Escrevendo Resumo Detalhado (1.200–2.000 palavras)...</span>`;
      refreshIcons();

      const summaryPrompt = `Você é um professor especialista e mentor de estudos de alto nível.
Matéria: ${subj.name}
Tópico: ${topic.name}

Com base no material enviado abaixo, escreva em Português do Brasil (em formato **Markdown puro**, NÃO retorne JSON) um **guia de estudos completo, profundo e extremamente didático**.

REQUISITOS OBRIGATÓRIOS:
1. EXTENSÃO: escreva entre **1.200 e 2.000 palavras**. Desenvolva cada ponto com profundidade real — NÃO resuma demais e NÃO corte explicações.
2. ESTRUTURA ORGANIZADA:
   - Use títulos principais com "##" para cada grande tema do material e subtópicos com "###" para detalhamentos.
   - Use listas com "-" para organizar regras, características, classificações, etapas e exceções.
   - Destaque **palavras-chave**, termos técnicos, definições e conceitos centrais em **negrito**.
3. FÓRMULAS E NOTAÇÃO CIENTÍFICA (KATEX):
   - Para QUALQUER fórmula matemática, física ou química, íon, fração, raiz, potência, vetor ou equação, use SEMPRE sintaxe padrão do LaTeX delimitada por $ ... $ (na mesma linha, ex: $Fe^{2+}$, $H_2SO_4$, $\\frac{a}{b}$, $\\sqrt{x}$) ou $$ ... $$ (em bloco destacado para equações principais).
4. DIDÁTICA E EXEMPLOS PRÁTICOS:
   - Explique com clareza o "porquê" e o "como" de cada conceito.
   - Inclua **exemplos práticos concretos** (situações reais, casos aplicados ou exemplos no estilo de questões de prova) em cada tópico importante.
   - Sempre que houver conceitos parecidos que costumam gerar confusão, faça uma comparação direta mostrando a diferença.
5. BLOCO FINAL OBRIGATÓRIO:
   - Encerre com a seção "## Pontos Mais Cobrados em Prova", listando detalhadamente pegadinhas recorrentes, exceções que derrubam candidatos, termos-chave para memorizar e um checklist rápido de revisão do assunto.

MATERIAL BASE:
${sourceText.slice(0, 28000)}`;

      const detailedSummary = await callGeminiMarkdown(summaryPrompt, apiKey);

      btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i><span>${
        shouldGeneratePodcast
          ? "Etapa 2/3: Gerando 10 Flashcards e Roteiro do Podcast (6+ min)..."
          : "Etapa 2/2: Gerando os 10 Flashcards FSRS..."
      }</span>`;
      refreshIcons();

      const latexRuleForFlashcards =
        "Sempre que houver qualquer fórmula matemática, física, química, íon, fração ou raiz nas perguntas ou respostas dos flashcards, use sintaxe padrão do LaTeX entre $ ... $ (na linha) ou $$ ... $$ (destacado), escapando corretamente as barras invertidas no JSON (ex: \\\\frac{a}{b}, $Fe^{2+}$).";

      const jsonPrompt = shouldGeneratePodcast
        ? `Você é um mentor de estudos de alta performance aplicando o método de Estudo Reverso.
Matéria: ${subj.name}
Tópico: ${topic.name}

Com base no material abaixo, gere em Português do Brasil:

1. "flashcards": Exatamente 10 flashcards de alta qualidade no formato { "q": "pergunta objetiva focada em prova", "a": "resposta direta, clara e completa" }.
   - ${latexRuleForFlashcards}
2. "audioScript": Um roteiro de podcast profundo, detalhado, envolvente e didático entre dois apresentadores ("${PODCAST_SPEAKER_1}" e "${PODCAST_SPEAKER_2}") sobre os pontos principais do material, pensado para durar no mínimo 6 minutos quando narrado.
   - EXTENSÃO OBRIGATÓRIA: escreva entre 950 e 1.100 palavras no total, distribuídas em 24 a 30 falas alternadas (cada fala com 30 a 55 palavras bem desenvolvidas). NÃO resuma demais.
   - CONTEÚDO DO DIÁLOGO: apresentem o tema com contexto, expliquem cada conceito-chave com profundidade, tragam exemplos práticos do dia a dia ou de prova, alertem sobre pegadinhas comuns e façam perguntas rápidas de fixação entre si com respostas explicadas.
   - FORMATO OBRIGATÓRIO: use EXATAMENTE os rótulos "${PODCAST_SPEAKER_1}:" e "${PODCAST_SPEAKER_2}:" no início de cada fala, sempre em linhas separadas.
   - NATURALIDADE: inclua reações curtas e naturais entre barras verticais durante o diálogo (ex: |aham|, |exato|, |faz sentido|, |boa|) para deixar a conversa fluida.
   - NO ROTEIRO DE ÁUDIO, escreva fórmulas por extenso em português falado (sem código LaTeX, sem cifrões, sem asteriscos, emojis ou marcações técnicas como [música]).

Retorne APENAS um JSON válido neste formato exato:
{
  "flashcards": [{ "q": "...", "a": "..." }],
  "audioScript": "${PODCAST_SPEAKER_1}: ...\\n${PODCAST_SPEAKER_2}: ..."
}

MATERIAL BASE:
${sourceText.slice(0, 28000)}`
        : `Você é um mentor de estudos de alta performance aplicando o método de Estudo Reverso.
Matéria: ${subj.name}
Tópico: ${topic.name}

Com base no material abaixo, gere em Português do Brasil exatamente 10 flashcards de alta qualidade focados nos conceitos mais cobrados em prova, regras e exceções.
- ${latexRuleForFlashcards}

Retorne APENAS um JSON válido neste formato exato:
{
  "flashcards": [{ "q": "pergunta objetiva", "a": "resposta direta e completa" }]
}

MATERIAL BASE:
${sourceText.slice(0, 28000)}`;

      const jsonResult = await callGeminiJSON(jsonPrompt, apiKey);
      if (!jsonResult || !Array.isArray(jsonResult.flashcards) || jsonResult.flashcards.length === 0) {
        throw new Error("A resposta da IA não continha o array de flashcards esperado.");
      }

      topic.reverseStudy = {
        summary: detailedSummary,
        audioScript: shouldGeneratePodcast ? (jsonResult.audioScript || "") : "",
        flashcards: jsonResult.flashcards.slice(0, 10).map((fc) => ({
          q: fc.q,
          a: fc.a,
          fsrs: createDefaultFsrsState()
        })),
        updatedAt: new Date().toISOString()
      };

      state.userData.stats.reverseStudiesCount = (state.userData.stats.reverseStudiesCount || 0) + 1;

      await checkAndUnlockAchievements();
      await saveUserData();
      renderReverseStudyOutput(topic.reverseStudy, subj.name);
      renderShellMeta();

      if (shouldGeneratePodcast && topic.reverseStudy.audioScript) {
        await synthesizeAndAttachPodcast(
          sId,
          tId,
          topic.name,
          topic.reverseStudy.audioScript,
          apiKey,
          (progressLabel) => {
            btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i><span>Etapa 3/3: ${escapeHTML(progressLabel)}</span>`;
            refreshIcons();
          }
        );
      } else {
        resetPodcastPlayerUI("Áudio do podcast pulado conforme sua escolha. Apenas Resumo Detalhado e 10 Flashcards FSRS foram gerados.");
        switchReverseResultTab("summary");
        showToast("Resumo Detalhado + 10 Flashcards FSRS gerados e salvos na nuvem!", "success");
      }
    } catch (err) {
      console.error("Erro Gemini API (Estudo Reverso):", err);
      showToast(`Erro Gemini API: ${err.message}`, "error", 9500);
    } finally {
      btn.disabled = false;
      btn.innerHTML = `<i data-lucide="wand-2" class="w-4 h-4"></i><span>Gerar Estudo Reverso (Resumo + Podcast + 10 Flashcards)</span>`;
      refreshIcons();
    }
  });

  $("btn-podcast-regenerate")?.addEventListener("click", async () => {
    const apiKey = state.userData?.settings?.geminiApiKey?.trim();
    if (!apiKey) {
      showToast("Salve sua Gemini API Key na aba Configurações primeiro.", "warning");
      return;
    }

    const sId = $("rev-subject-select").value;
    const tId = $("rev-topic-select").value;
    const subj = state.userData.subjects.find((s) => s.id === sId);
    const topic = subj?.topics?.find((t) => t.id === tId);
    const script = topic?.reverseStudy?.audioScript || "";

    if (!sId || !tId || !script) {
      showToast("Este tópico não possui roteiro de podcast salvo. Marque a caixinha do podcast e gere o Estudo Reverso.", "warning", 6000);
      return;
    }

    const btn = $("btn-podcast-regenerate");
    btn.disabled = true;
    btn.innerHTML = `<i data-lucide="loader-2" class="w-3.5 h-3.5 animate-spin"></i><span>Preparando...</span>`;
    refreshIcons();

    try {
      await synthesizeAndAttachPodcast(sId, tId, topic.name, script, apiKey, (progressLabel) => {
        btn.innerHTML = `<i data-lucide="loader-2" class="w-3.5 h-3.5 animate-spin"></i><span>${escapeHTML(progressLabel)}</span>`;
        refreshIcons();
      });
    } finally {
      btn.disabled = false;
      btn.innerHTML = `<i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i><span>Gerar / Regerar Áudio</span>`;
      refreshIcons();
    }
  });

  document.querySelectorAll(".podcast-speed-btn").forEach((btn) => {
    btn.addEventListener("click", () => setPodcastSpeed(Number(btn.dataset.speed)));
  });

  document.querySelectorAll(".rev-result-tab").forEach((tabBtn) => {
    tabBtn.addEventListener("click", () => switchReverseResultTab(tabBtn.dataset.revtab));
  });

  $("btn-tts-play")?.addEventListener("click", () => {
    if (window.speechSynthesis.paused) window.speechSynthesis.resume();
    else speakText(state.tts.script, Number($("tts-rate").value || 1));
  });

  $("btn-tts-pause")?.addEventListener("click", () => {
    if (window.speechSynthesis.speaking) window.speechSynthesis.pause();
  });

  $("btn-tts-stop")?.addEventListener("click", () => window.speechSynthesis.cancel());

  $("tts-rate")?.addEventListener("change", () => {
    if (window.speechSynthesis.speaking) speakText(state.tts.script, Number($("tts-rate").value || 1));
  });
}

// ==========================================================================
// VIEW 6: REVISÕES AUTOMÁTICAS POR %, FSRS & REVISÃO RELÂMPAGO (COM KATEX)
// ==========================================================================
function renderReviewsView() {
  if (!state.userData) return;

  renderAutoReviewList(state.userData, $("auto-review-priority-list"), {
    onStudyTopic: (sId, tId) => {
      navigateTo("study");
      $("study-subject-select").value = sId;
      populateTopicSelect("study-subject-select", "study-topic-select");
      $("study-topic-select").value = tId;
      $("study-mode-override").value = "review-weak";
      updateStudyModeBadge();
      renderStudyPrepPreview();
    },
    onMarkReviewed: async (sId, tId) => {
      const subj = state.userData.subjects.find((s) => s.id === sId);
      const topic = subj?.topics?.find((t) => t.id === tId);
      if (topic) {
        topic.lastAutoReviewAt = new Date().toISOString();
        await saveUserData();
        renderReviewsView();
        renderShellMeta();
        showToast(`Revisão de "${topic.name}" marcada como concluída!`, "success");
      }
    }
  });

  const queueEl = $("review-queue-list");
  const queue = state.userData.reviewQueue || [];

  if (queue.length === 0) {
    queueEl.innerHTML = `<p class="text-xs text-slate-400 text-center py-6">Conclua blocos de conteúdo novo para alimentar sua fila sequencial.</p>`;
  } else {
    queueEl.innerHTML = queue
      .map((item, idx) => {
        const s = state.userData.subjects.find((x) => x.id === item.subjectId);
        const t = s?.topics?.find((x) => x.id === item.topicId);
        if (!s || !t) return "";
        return `
          <div class="p-3 rounded-xl bg-way-50/80 border border-way-100 flex items-center justify-between gap-3">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="w-6 h-6 rounded-full ${idx === 0 ? "bg-way-600 text-white" : "bg-way-200 text-way-900"} text-[11px] font-bold flex items-center justify-center shrink-0">${idx + 1}</span>
              <div class="min-w-0">
                <p class="text-xs font-bold text-way-950 truncate">${escapeHTML(t.name)}</p>
                <p class="text-[11px] text-slate-500 truncate">${escapeHTML(s.name)}</p>
              </div>
            </div>
            ${idx === 0 ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-way-600 text-white shrink-0">Próximo</span>` : ""}
          </div>`;
      })
      .join("");
  }

  const weakEl = $("review-weak-list");
  const perfList = getSubjectPerformanceList();

  if (perfList.length === 0) {
    weakEl.innerHTML = `<p class="text-xs text-slate-400 text-center py-6">Registre suas questões para identificar automaticamente os pontos fracos.</p>`;
  } else {
    weakEl.innerHTML = perfList
      .slice(0, 6)
      .map((item) => {
        const color = item.accuracy < 60 ? "text-red-700 bg-red-50 border-red-200" : item.accuracy < 80 ? "text-amber-700 bg-amber-50 border-amber-200" : "text-way-800 bg-way-100 border-way-200";
        return `
          <div class="p-3 rounded-xl bg-white border border-slate-100 flex items-center justify-between gap-2">
            <div class="min-w-0">
              <p class="text-xs font-bold text-way-950 truncate">${escapeHTML(item.subjectName)}</p>
              <p class="text-[11px] text-slate-500">${item.correct}/${item.total} acertos</p>
            </div>
            <span class="text-xs font-extrabold px-2.5 py-1 rounded-lg border ${color} shrink-0">${item.accuracy}%</span>
          </div>`;
      })
      .join("");
  }

  populateSubjectSelect("flashcard-filter-subject", false);
  loadFlashcardsDeck($("flashcard-filter-subject").value || "all");

  const tbody = $("questions-history-tbody");
  const logs = state.userData.questionLogs || [];
  if (logs.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="py-6 text-center text-slate-400">Nenhum registro de questões ainda.</td></tr>`;
  } else {
    tbody.innerHTML = logs
      .slice(0, 25)
      .map((log) => {
        const pct = Math.round((log.correct / log.total) * 100);
        const dateStr = new Date(log.date).toLocaleDateString("pt-BR");
        const pctColor = pct < 60 ? "text-red-600" : pct < 80 ? "text-amber-600" : "text-way-700";
        return `
          <tr class="hover:bg-way-50/50">
            <td class="py-2.5 pr-4 text-slate-500">${dateStr}</td>
            <td class="py-2.5 pr-4 font-semibold text-way-950">${escapeHTML(log.subjectName)}</td>
            <td class="py-2.5 pr-4 text-slate-600">${escapeHTML(log.topicName || "Geral")}</td>
            <td class="py-2.5 pr-4">${log.total}</td>
            <td class="py-2.5 pr-4">${log.correct}</td>
            <td class="py-2.5 font-bold ${pctColor}">${pct}%</td>
          </tr>`;
      })
      .join("");
  }
}

function loadFlashcardsDeck(filterSubjectId = "all") {
  const onlyDue = Boolean($("fsrs-only-due-toggle")?.checked);
  const fsrsStats = getFsrsStats(state.userData);

  if ($("fsrs-due-badge")) {
    $("fsrs-due-badge").textContent = `${fsrsStats.dueToday} vencidos hoje`;
  }
  if ($("fsrs-retention-label")) {
    $("fsrs-retention-label").textContent =
      fsrsStats.retentionRate !== null
        ? `Retenção FSRS: ${fsrsStats.retentionRate}% · ${fsrsStats.totalCards} cards no baralho.`
        : "Avalie cada cartão após virar para o FSRS agendar o retorno ideal pela curva de memória.";
  }

  state.flashcards.list = collectAllFlashcards(state.userData, filterSubjectId, onlyDue);
  state.flashcards.index = 0;
  state.flashcards.flipped = false;
  renderActiveFlashcard();
}

function renderActiveFlashcard() {
  const { list, index, flipped } = state.flashcards;
  const box = $("active-flashcard");
  const sideBadge = $("flashcard-side-badge");
  const textEl = $("flashcard-text");
  const counterEl = $("flashcard-counter");
  const ratingBar = $("fsrs-rating-bar");

  if (list.length === 0) {
    box.classList.remove("flipped");
    ratingBar?.classList.add("hidden");
    setReviewedNote(ratingBar, "fsrs-reviewed-note", "");
    const onlyDue = Boolean($("fsrs-only-due-toggle")?.checked);
    sideBadge.textContent = "FSRS";
    textEl.textContent = onlyDue
      ? "Parabéns! Nenhum flashcard vencido para hoje neste filtro. Desmarque 'Somente vencidos hoje' para revisar todos."
      : 'Gere flashcards na aba "Gemini Notebook & IA" ou converta erros no Caderno de Erros.';
    counterEl.textContent = "0 / 0";
    return;
  }

  const card = list[index];
  box.classList.toggle("flipped", flipped);
  sideBadge.textContent = flipped
    ? `Resposta · ${card.subjectName}`
    : `Pergunta · ${card.subjectName}`;
  textEl.textContent = flipped ? card.a : card.q;
  counterEl.textContent = `${index + 1} / ${list.length}`;

  renderMath(textEl);

  if (flipped && ratingBar) {
    if (isCardDue(card)) {
      const intervals = previewFsrsIntervals(card.fsrs);
      $("fsrs-int-1").textContent = intervals[1];
      $("fsrs-int-2").textContent = intervals[2];
      $("fsrs-int-3").textContent = intervals[3];
      $("fsrs-int-4").textContent = intervals[4];
      ratingBar.classList.remove("hidden");
      setReviewedNote(ratingBar, "fsrs-reviewed-note", "");
    } else {
      ratingBar.classList.add("hidden");
      setReviewedNote(ratingBar, "fsrs-reviewed-note", formatNextDueNote(card.fsrs));
    }
  } else {
    ratingBar?.classList.add("hidden");
    setReviewedNote(ratingBar, "fsrs-reviewed-note", "");
  }
}

function triggerFlashReview(isManual = false) {
  if (!state.userData) return;

  const perfList = getSubjectPerformanceList();
  const weakest = perfList[0] || null;
  const pendingErrors = (state.userData.errorNotebook || []).filter((e) => !e.resolved);

  let chosenCard = null;
  let reason = "";
  let sourceTag = "Revisão Relâmpago Surpresa";

  if (weakest) {
    const weakErrors = pendingErrors.filter((e) => e.subjectId === weakest.subjectId);
    if (weakErrors.length > 0 && Math.random() < 0.6) {
      const err = weakErrors[Math.floor(Math.random() * weakErrors.length)];
      chosenCard = {
        subjectName: err.subjectName,
        topicName: err.topicName || "Caderno de Erros",
        q: err.question,
        a: err.correction
      };
      sourceTag = "Relâmpago · Caderno de Erros";
      reason = `Você tem ${weakest.accuracy}% de acertos em ${weakest.subjectName}. Relembre este erro registrado para não cair mais nessa pegadinha!`;
    }
  }

  if (!chosenCard && weakest) {
    const weakCards = collectAllFlashcards(state.userData, weakest.subjectId, false);
    if (weakCards.length > 0) {
      chosenCard = weakCards[Math.floor(Math.random() * weakCards.length)];
      sourceTag = "Relâmpago · Ponto Crítico";
      reason = `Sua taxa de acertos em ${weakest.subjectName} está em ${weakest.accuracy}%. Vamos reforçar este conceito agora!`;
    }
  }

  if (!chosenCard && pendingErrors.length > 0) {
    const err = pendingErrors[Math.floor(Math.random() * pendingErrors.length)];
    chosenCard = {
      subjectName: err.subjectName,
      topicName: err.topicName || "Caderno de Erros",
      q: err.question,
      a: err.correction
    };
    sourceTag = "Relâmpago · Caderno de Erros";
    reason = "Revisão relâmpago puxada diretamente do seu Caderno de Erros pendentes!";
  }

  if (!chosenCard) {
    const dueCards = collectAllFlashcards(state.userData, "all", true);
    const pool = dueCards.length > 0 ? dueCards : collectAllFlashcards(state.userData, "all", false);
    if (pool.length > 0) {
      chosenCard = pool[Math.floor(Math.random() * pool.length)];
      reason = weakest
        ? `Reforço relâmpago ativo! Aproveite para revisar e depois resolva 5 questões de ${weakest.subjectName} (${weakest.accuracy}%).`
        : "Revisão Relâmpago surpresa para fixar o conteúdo na memória de longo prazo!";
    }
  }

  if (!chosenCard && weakest) {
    chosenCard = {
      subjectName: weakest.subjectName,
      topicName: "Reforço Rápido",
      q: `Desafio Relâmpago de ${weakest.subjectName}: resolva agora 5 questões rápidas na sua plataforma externa e anote os erros no Caderno de Erros!`,
      a: `Taxa atual: ${weakest.accuracy}% (${weakest.correct}/${weakest.total}). Após resolver, registre o novo desempenho na aba Estudo.`
    };
    reason = `Detectamos dificuldade em ${weakest.subjectName} (${weakest.accuracy}% de acertos).`;
  }

  if (!chosenCard) {
    if (isManual) {
      showToast("Gere flashcards, registre erros ou contabilize questões para ativar as Revisões Relâmpago.", "info");
    }
    return;
  }

  state.flashReview.currentItem = chosenCard;
  state.flashReview.flipped = false;

  if ($("flash-modal-source-tag")) $("flash-modal-source-tag").textContent = sourceTag;
  $("flash-modal-subject").textContent = `${chosenCard.subjectName} — ${chosenCard.topicName}`;
  $("flash-modal-reason").textContent = reason;
  $("flash-modal-side").textContent = "Pergunta";
  const qEl = $("flash-modal-question");
  qEl.textContent = chosenCard.q;
  renderMath(qEl);

  const modal = $("flash-review-modal");
  modal.classList.remove("hidden");
  modal.classList.add("flex");
  refreshIcons();
}

function startFlashReviewScheduler() {
  stopFlashReviewScheduler();
  const intervalMs = (18 + Math.floor(Math.random() * 8)) * 60 * 1000;
  state.flashReview.schedulerId = setInterval(() => {
    const modalOpen = !$("flash-review-modal").classList.contains("hidden");
    if (!modalOpen && state.userData && state.currentView !== "spiritual") {
      triggerFlashReview(false);
    }
  }, intervalMs);
}

function stopFlashReviewScheduler() {
  if (state.flashReview.schedulerId) {
    clearInterval(state.flashReview.schedulerId);
    state.flashReview.schedulerId = null;
  }
}

function setupReviewsEvents() {
  $("flashcard-filter-subject")?.addEventListener("change", (e) => {
    loadFlashcardsDeck(e.target.value);
  });

  $("fsrs-only-due-toggle")?.addEventListener("change", () => {
    loadFlashcardsDeck($("flashcard-filter-subject")?.value || "all");
  });

  $("active-flashcard")?.addEventListener("click", () => {
    if (state.flashcards.list.length === 0) return;
    state.flashcards.flipped = !state.flashcards.flipped;
    renderActiveFlashcard();
  });

  $("fsrs-rating-bar")?.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-fsrs]");
    if (!btn || state.flashcards.list.length === 0 || state.flashcards.saving) return;

    const current = state.flashcards.list[state.flashcards.index];
    if (!current || !current.cardRef || !isCardDue(current)) return;

    state.flashcards.saving = true;
    const rating = Number(btn.dataset.fsrs);
    const nextFsrs = scheduleFsrsCard(current.cardRef.fsrs, rating);
    current.cardRef.fsrs = nextFsrs;
    current.fsrs = nextFsrs;

    const onlyDue = Boolean($("fsrs-only-due-toggle")?.checked);
    if (onlyDue && rating > 1) {
      state.flashcards.list.splice(state.flashcards.index, 1);
      if (state.flashcards.index >= state.flashcards.list.length) {
        state.flashcards.index = 0;
      }
    } else {
      state.flashcards.index = (state.flashcards.index + 1) % state.flashcards.list.length;
    }

    state.flashcards.flipped = false;
    const fsrsStats = getFsrsStats(state.userData);
    if ($("fsrs-due-badge")) $("fsrs-due-badge").textContent = `${fsrsStats.dueToday} vencidos hoje`;
    if ($("fsrs-retention-label") && fsrsStats.retentionRate !== null) {
      $("fsrs-retention-label").textContent = `Retenção FSRS: ${fsrsStats.retentionRate}% · ${fsrsStats.totalCards} cards no baralho.`;
    }
    renderActiveFlashcard();
    renderShellMeta();

    try {
      await saveUserData();
    } finally {
      state.flashcards.saving = false;
    }
  });

  $("btn-fc-prev")?.addEventListener("click", () => {
    const len = state.flashcards.list.length;
    if (len === 0) return;
    state.flashcards.index = (state.flashcards.index - 1 + len) % len;
    state.flashcards.flipped = false;
    renderActiveFlashcard();
  });

  $("btn-fc-next")?.addEventListener("click", () => {
    const len = state.flashcards.list.length;
    if (len === 0) return;
    state.flashcards.index = (state.flashcards.index + 1) % len;
    state.flashcards.flipped = false;
    renderActiveFlashcard();
  });

  $("btn-trigger-flash-review")?.addEventListener("click", () => triggerFlashReview(true));
  $("btn-manual-flash-review")?.addEventListener("click", () => triggerFlashReview(true));

  const closeFlashModal = () => {
    $("flash-review-modal").classList.add("hidden");
    $("flash-review-modal").classList.remove("flex");
  };

  $("btn-close-flash-modal")?.addEventListener("click", closeFlashModal);
  $("btn-flash-snooze")?.addEventListener("click", closeFlashModal);

  $("flash-modal-card")?.addEventListener("click", () => {
    const item = state.flashReview.currentItem;
    if (!item) return;
    state.flashReview.flipped = !state.flashReview.flipped;
    $("flash-modal-side").textContent = state.flashReview.flipped ? "Resposta" : "Pergunta";
    const qEl = $("flash-modal-question");
    qEl.textContent = state.flashReview.flipped ? item.a : item.q;
    renderMath(qEl);
  });

  $("btn-flash-complete")?.addEventListener("click", async () => {
    state.userData.stats.flashReviewsCount = (state.userData.stats.flashReviewsCount || 0) + 1;
    closeFlashModal();
    await checkAndUnlockAchievements();
    await saveUserData();
    showToast("Revisão Relâmpago concluída! Memória reforçada.", "success");
  });
}

// ==========================================================================
// CONQUISTAS DA JORNADA (GAMIFICAÇÃO)
// ==========================================================================
async function checkAndUnlockAchievements() {
  if (!state.userData) return;
  const unlocked = new Set(state.userData.achievements || []);
  let newlyUnlocked = 0;

  for (const ach of ACHIEVEMENTS_CATALOG) {
    if (!unlocked.has(ach.id) && ach.check(state.userData)) {
      unlocked.add(ach.id);
      newlyUnlocked++;
      showToast(`Nova conquista desbloqueada: ${ach.title}!`, "success", 5000);
    }
  }

  if (newlyUnlocked > 0) {
    state.userData.achievements = Array.from(unlocked);
  }
}

function getJourneyRank(count) {
  if (count >= 9) return "Mestre do Caminho";
  if (count >= 6) return "Caminhante Firme";
  if (count >= 3) return "Explorador Constante";
  if (count >= 1) return "Em Movimento";
  return "Primeiro Passo";
}

function renderAchievementsView() {
  if (!state.userData) return;
  const unlocked = new Set(state.userData.achievements || []);
  const total = ACHIEVEMENTS_CATALOG.length;
  const count = unlocked.size;
  const pct = Math.round((count / total) * 100);

  $("ach-rank-title").textContent = getJourneyRank(count);
  $("ach-progress-text").textContent = `${count} de ${total} medalhas`;
  $("ach-progress-bar").style.width = `${pct}%`;

  $("achievements-grid").innerHTML = ACHIEVEMENTS_CATALOG.map((ach) => {
    const isUnlocked = unlocked.has(ach.id);
    return `
      <div class="achievement-card ${isUnlocked ? "unlocked" : "locked"} flex items-start gap-3.5">
        <div class="w-11 h-11 rounded-2xl ${isUnlocked ? "bg-way-600 text-white" : "bg-slate-200 text-slate-500"} flex items-center justify-center shrink-0">
          <i data-lucide="${ach.icon}" class="w-5 h-5"></i>
        </div>
        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <h4 class="text-sm font-bold text-way-950">${escapeHTML(ach.title)}</h4>
            ${isUnlocked ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-way-100 text-way-800">Conquistada</span>` : ""}
          </div>
          <p class="text-xs text-slate-500 mt-1 leading-relaxed">${escapeHTML(ach.desc)}</p>
        </div>
      </div>
    `;
  }).join("");

  refreshIcons();
}

// ==========================================================================
// ESPAÇO ESPIRITUAL & DIÁRIO DE JORNADA (PROTEGIDO POR SENHA)
// ==========================================================================
function renderSpiritualView() {
  if (!state.userData) return;
  const hasPassword = Boolean(state.userData.spiritualPasswordHash);

  if (!state.spiritualUnlocked) {
    $("spiritual-lock-screen").classList.remove("hidden");
    $("spiritual-content").classList.add("hidden");
    $("spiritual-lock-error").classList.add("hidden");
    $("spiritual-password-input").value = "";

    if (!hasPassword) {
      $("spiritual-lock-title").textContent = "Crie a Senha do seu Espaço Espiritual";
      $("spiritual-lock-desc").textContent =
        "Defina uma senha pessoal para proteger suas meditações bíblicas e relatos da jornada.";
      $("btn-spiritual-unlock").textContent = "Definir Senha e Entrar";
    } else {
      $("spiritual-lock-title").textContent = "Espaço Espiritual Protegido";
      $("spiritual-lock-desc").textContent =
        "Digite sua senha para acessar suas meditações na Palavra de Deus e relatos da preparação.";
      $("btn-spiritual-unlock").textContent = "Desbloquear Espaço";
    }
    return;
  }

  $("spiritual-lock-screen").classList.add("hidden");
  $("spiritual-content").classList.remove("hidden");
  renderBibleMeditations();
  renderPrepJournal();
}

function renderBibleMeditations() {
  const listEl = $("bible-meditations-list");
  const items = state.userData?.meditations || [];

  if (items.length === 0) {
    listEl.innerHTML = `
      <div class="way-card p-8 text-center text-xs text-slate-400 font-serif">
        Nenhuma meditação bíblica registrada ainda. Reserve um momento de paz para escrever sua primeira reflexão.
      </div>`;
    return;
  }

  listEl.innerHTML = items
    .map(
      (item) => `
      <article class="way-card p-5 space-y-2.5">
        <div class="flex items-start justify-between gap-2">
          <div>
            <span class="text-[11px] font-bold uppercase tracking-wider text-way-700">${escapeHTML(item.reference)}</span>
            <h5 class="text-base font-bold text-way-950 font-serif">${escapeHTML(item.title)}</h5>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <span class="text-[11px] text-slate-400">${new Date(item.createdAt).toLocaleDateString("pt-BR")}</span>
            <button data-del-med="${item.id}" class="p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50" title="Excluir">
              <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
            </button>
          </div>
        </div>
        <p class="text-sm text-slate-700 font-serif whitespace-pre-line leading-relaxed">${escapeHTML(item.text)}</p>
      </article>`
    )
    .join("");

  refreshIcons();
}

function renderPrepJournal() {
  const listEl = $("prep-journal-list");
  const items = state.userData?.journal || [];

  if (items.length === 0) {
    listEl.innerHTML = `
      <div class="way-card p-8 text-center text-xs text-slate-400 font-serif">
        Nenhum relato da preparação ainda. Escreva suas vivências para relembrar no final tudo o que Deus fez por você.
      </div>`;
    return;
  }

  listEl.innerHTML = items
    .map(
      (item) => `
      <article class="way-card p-5 space-y-2.5">
        <div class="flex items-start justify-between gap-2">
          <div>
            <span class="inline-block text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-way-100 text-way-800 mb-1">${escapeHTML(item.mood)}</span>
            <h5 class="text-base font-bold text-way-950 font-serif">${escapeHTML(item.title)}</h5>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <span class="text-[11px] text-slate-400">${new Date(item.createdAt).toLocaleDateString("pt-BR")}</span>
            <button data-del-journal="${item.id}" class="p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50" title="Excluir">
              <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
            </button>
          </div>
        </div>
        <p class="text-sm text-slate-700 font-serif whitespace-pre-line leading-relaxed">${escapeHTML(item.text)}</p>
      </article>`
    )
    .join("");

  refreshIcons();
}

function setupSpiritualEvents() {
  $("spiritual-unlock-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const pass = $("spiritual-password-input").value;
    const errEl = $("spiritual-lock-error");
    errEl.classList.add("hidden");

    if (pass.length < 4) {
      errEl.textContent = "A senha deve ter pelo menos 4 caracteres.";
      errEl.classList.remove("hidden");
      return;
    }

    const hashed = await hashText(pass);

    if (!state.userData.spiritualPasswordHash) {
      state.userData.spiritualPasswordHash = hashed;
      await saveUserData();
      state.spiritualUnlocked = true;
      renderSpiritualView();
      showToast("Senha do Espaço Espiritual configurada com sucesso!", "success");
    } else if (hashed === state.userData.spiritualPasswordHash) {
      state.spiritualUnlocked = true;
      renderSpiritualView();
    } else {
      errEl.textContent = "Senha incorreta. Tente novamente.";
      errEl.classList.remove("hidden");
    }
  });

  $("btn-lock-spiritual")?.addEventListener("click", () => {
    state.spiritualUnlocked = false;
    renderSpiritualView();
    showToast("Espaço Espiritual trancado.", "info");
  });

  document.querySelectorAll(".spiritual-subtab").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.sptab;
      document.querySelectorAll(".spiritual-subtab").forEach((b) => b.classList.toggle("active", b === btn));
      document.querySelectorAll(".spiritual-panel").forEach((p) => {
        p.classList.toggle("hidden", p.id !== `spiritual-tab-${target}`);
      });
    });
  });

  $("bible-meditation-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const reference = $("bible-ref").value.trim();
    const title = $("bible-title").value.trim();
    const text = $("bible-text").value.trim();
    if (!reference || !title || !text) return;

    state.userData.meditations.unshift({
      id: generateId("med"),
      reference,
      title,
      text,
      createdAt: new Date().toISOString()
    });

    $("bible-ref").value = "";
    $("bible-title").value = "";
    $("bible-text").value = "";

    await checkAndUnlockAchievements();
    await saveUserData();
    renderBibleMeditations();
    showToast("Meditação bíblica salva na nuvem.", "success");
  });

  $("prep-journal-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = $("journal-title").value.trim();
    const mood = $("journal-mood").value;
    const text = $("journal-text").value.trim();
    if (!title || !text) return;

    state.userData.journal.unshift({
      id: generateId("jour"),
      title,
      mood,
      text,
      createdAt: new Date().toISOString()
    });

    $("journal-title").value = "";
    $("journal-text").value = "";

    await checkAndUnlockAchievements();
    await saveUserData();
    renderPrepJournal();
    showToast("Relato da jornada registrado.", "success");
  });

  $("bible-meditations-list")?.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-del-med]");
    if (!btn) return;
    if (!confirm("Remover esta meditação bíblica?")) return;
    state.userData.meditations = state.userData.meditations.filter((m) => m.id !== btn.dataset.delMed);
    await saveUserData();
    renderBibleMeditations();
  });

  $("prep-journal-list")?.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-del-journal]");
    if (!btn) return;
    if (!confirm("Remover este relato da jornada?")) return;
    state.userData.journal = state.userData.journal.filter((j) => j.id !== btn.dataset.delJournal);
    await saveUserData();
    renderPrepJournal();
  });
}

// ==========================================================================
// CONFIGURAÇÕES + ZONA DE PERIGO (TRAVA "QUERO EXCLUIR")
// ==========================================================================
function renderSettingsView() {
  if (!state.userData) return;
  $("settings-gemini-key").value = state.userData.settings.geminiApiKey || "";
  $("settings-drive-link").value = state.userData.settings.driveFolderUrl || "";
  $("settings-name").value = state.userData.profile.name || "";
  $("settings-modality").value = state.userData.profile.modality || "concurso";
}

function mountDangerZoneUI() {
  const settingsView = $("view-settings");
  if (settingsView && !$("danger-zone-card")) {
    const card = document.createElement("div");
    card.id = "danger-zone-card";
    card.className = "way-card p-6 mt-6 border border-red-200/80 space-y-4";
    card.innerHTML = `
      <div class="flex items-start gap-3">
        <div class="w-10 h-10 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
          <i data-lucide="shield-alert" class="w-5 h-5"></i>
        </div>
        <div class="min-w-0">
          <h4 class="text-base font-bold text-red-700">Zona de Perigo · Limpeza da Conta</h4>
          <p class="text-xs text-slate-500 mt-0.5 leading-relaxed">
            Estas ações afetam <strong>exclusivamente a sua conta conectada</strong> e nunca interferem em outros usuários da plataforma. Para evitar toques acidentais, você precisará digitar <strong>"${DANGER_CONFIRM_PHRASE}"</strong> antes de confirmar.
          </p>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
        <div class="p-4 rounded-2xl bg-amber-50/70 border border-amber-200/70 flex flex-col justify-between gap-3">
          <div>
            <p class="text-sm font-bold text-way-950">Zerar Progresso de Estudos</p>
            <p class="text-xs text-slate-600 mt-1 leading-relaxed">
              Ideal para limpar testes. Zera horas, ofensiva, ciclo 3:1, questões, Caderno de Erros, conquistas e o agendamento FSRS — <strong>mantendo</strong> matérias, tópicos, resumos, Espaço Espiritual e suas chaves.
            </p>
          </div>
          <button type="button" id="btn-danger-reset-progress" class="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center justify-center gap-2">
            <i data-lucide="rotate-ccw" class="w-4 h-4"></i>
            <span>Zerar Progresso de Estudos</span>
          </button>
        </div>

        <div class="p-4 rounded-2xl bg-red-50/60 border border-red-200/70 flex flex-col justify-between gap-3">
          <div>
            <p class="text-sm font-bold text-red-700">Reset Total da Conta</p>
            <p class="text-xs text-slate-600 mt-1 leading-relaxed">
              Apaga todo o progresso <strong>e também</strong> matérias, tópicos, resumos, flashcards, podcasts/músicas em cache e Espaço Espiritual desta conta (mantém apenas seu login, nome e API Key/Drive).
            </p>
          </div>
          <button type="button" id="btn-danger-reset-all" class="w-full py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center justify-center gap-2">
            <i data-lucide="trash-2" class="w-4 h-4"></i>
            <span>Apagar Tudo da Minha Conta</span>
          </button>
        </div>
      </div>
    `;
    settingsView.appendChild(card);
  }

  if (!$("danger-confirm-modal")) {
    const modal = document.createElement("div");
    modal.id = "danger-confirm-modal";
    modal.className = "fixed inset-0 z-50 hidden items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4";
    modal.innerHTML = `
      <div class="way-card w-full max-w-md p-6 space-y-4 animate-fade-in">
        <div class="flex items-start justify-between gap-3">
          <div class="flex items-center gap-2.5">
            <div class="w-9 h-9 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
              <i data-lucide="alert-triangle" class="w-5 h-5"></i>
            </div>
            <h4 id="danger-modal-title" class="text-base font-bold text-way-950">Confirmar Exclusão</h4>
          </div>
          <button type="button" id="btn-close-danger-modal" class="p-1.5 rounded-lg text-slate-400 hover:text-way-900">
            <i data-lucide="x" class="w-4 h-4"></i>
          </button>
        </div>

        <p id="danger-modal-desc" class="text-xs text-slate-600 leading-relaxed"></p>

        <div class="space-y-1.5">
          <label for="danger-confirm-input" class="block text-xs font-semibold text-way-950">
            Digite <span class="font-extrabold text-red-600 select-all">${DANGER_CONFIRM_PHRASE}</span> para liberar o botão:
          </label>
          <input
            id="danger-confirm-input"
            type="text"
            autocomplete="off"
            placeholder="${DANGER_CONFIRM_PHRASE}"
            class="way-input w-full px-3.5 py-2.5 text-sm"
          />
        </div>

        <div class="flex items-center justify-end gap-2 pt-2">
          <button type="button" id="btn-cancel-danger-modal" class="px-4 py-2 rounded-xl bg-way-50 hover:bg-way-100 text-slate-600 text-xs font-semibold">
            Cancelar
          </button>
          <button
            type="button"
            id="btn-execute-danger-action"
            disabled
            class="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold opacity-40 cursor-not-allowed transition-opacity"
          >
            Confirmar Exclusão
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  }

  refreshIcons();
}

function openDangerModal(mode) {
  state.dangerActionMode = mode;
  const modal = $("danger-confirm-modal");
  const titleEl = $("danger-modal-title");
  const descEl = $("danger-modal-desc");
  const input = $("danger-confirm-input");
  const confirmBtn = $("btn-execute-danger-action");

  if (!modal || !input || !confirmBtn) return;

  if (mode === "progress") {
    titleEl.textContent = "Zerar Progresso de Estudos";
    descEl.innerHTML =
      "Você está prestes a zerar <strong>horas estudadas, ofensiva, ciclo 3:1, questões, Caderno de Erros, fila de revisão, conquistas e histórico FSRS</strong> da sua conta. Suas matérias, tópicos, resumos, Espaço Espiritual e chaves serão preservados.";
  } else {
    titleEl.textContent = "Reset Total da Conta";
    descEl.innerHTML =
      "Esta ação é <strong>irreversível</strong> e apagará todo o progresso, matérias, tópicos, resumos, flashcards, áudios em cache e Espaço Espiritual <strong>desta conta</strong>. Apenas seu login, nome/modalidade e chaves de integração permanecerão salvos.";
  }

  input.value = "";
  confirmBtn.disabled = true;
  confirmBtn.classList.add("opacity-40", "cursor-not-allowed");

  modal.classList.remove("hidden");
  modal.classList.add("flex");
  setTimeout(() => input.focus(), 60);
  refreshIcons();
}

function closeDangerModal() {
  state.dangerActionMode = null;
  const modal = $("danger-confirm-modal");
  if (!modal) return;
  modal.classList.add("hidden");
  modal.classList.remove("flex");
}

async function executeDangerAction() {
  if (!state.user || !state.userData) return;
  const mode = state.dangerActionMode;
  const confirmBtn = $("btn-execute-danger-action");
  if (!mode || !confirmBtn) return;

  confirmBtn.disabled = true;
  confirmBtn.textContent = "Limpando...";

  try {
    resetTimer();

    if (mode === "progress") {
      state.userData.stats = {
        dailyMinutes: {},
        totalMinutes: 0,
        totalQuestions: 0,
        totalCorrect: 0,
        reverseStudiesCount: 0,
        flashReviewsCount: 0
      };
      state.userData.cycleState = {
        step: 0,
        completedBlocks: 0,
        completedCycles: 0
      };
      state.userData.reviewQueue = [];
      state.userData.questionLogs = [];
      state.userData.errorNotebook = [];
      state.userData.achievements = [];

      (state.userData.subjects || []).forEach((subj) => {
        (subj.topics || []).forEach((topic) => {
          topic.studiedCount = 0;
          delete topic.lastStudiedAt;
          delete topic.lastAutoReviewAt;
          if (Array.isArray(topic.reverseStudy?.flashcards)) {
            topic.reverseStudy.flashcards.forEach((fc) => {
              fc.fsrs = createDefaultFsrsState();
            });
          }
        });
      });

      await saveUserData(null, { overwrite: true });
      closeDangerModal();
      renderShellMeta();
      navigateTo("dashboard");
      showToast("Progresso de estudos zerado com sucesso! Suas matérias e resumos foram mantidos.", "success", 5500);
    } else if (mode === "all") {
      const preservedProfile = { ...state.userData.profile };
      const preservedSettings = { ...state.userData.settings };

      const freshData = createInitialUserData(
        preservedProfile.name,
        preservedProfile.email,
        preservedProfile.modality
      );
      freshData.profile = preservedProfile;
      freshData.settings = preservedSettings;

      state.userData = freshData;
      state.spiritualUnlocked = false;

      await deleteUserAudioCacheFromDB(state.user.uid);
      await loadTracksFromIndexedDB();
      resetPodcastPlayerUI();

      await saveUserData(null, { overwrite: true });
      closeDangerModal();
      renderShellMeta();
      navigateTo("dashboard");
      showToast("Reset total concluído! Sua conta está limpa e pronta para recomeçar.", "success", 5500);
    }
  } catch (err) {
    console.error("Erro ao limpar dados da conta:", err);
    showToast(`Erro ao limpar dados: ${err.message}`, "error", 7000);
  } finally {
    confirmBtn.textContent = "Confirmar Exclusão";
  }
}

function setupSettingsEvents() {
  mountDangerZoneUI();

  $("settings-integrations-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    state.userData.settings.geminiApiKey = $("settings-gemini-key").value.trim();
    state.userData.settings.driveFolderUrl = $("settings-drive-link").value.trim();

    await saveUserData();
    renderShellMeta();
    showToast("Chave Gemini API e link do Google Drive salvos com segurança!", "success");
  });

  $("settings-profile-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const newName = $("settings-name").value.trim();
    const newModality = $("settings-modality").value;
    if (!newName) return;

    const prevModality = state.userData.profile.modality;
    state.userData.profile.name = newName;
    state.userData.profile.modality = newModality;

    if (newModality === "enem" && prevModality !== "enem" && state.userData.subjects.length === 0) {
      state.userData.subjects = JSON.parse(JSON.stringify(ENEM_DEFAULT_SUBJECTS));
    }

    await saveUserData();
    renderShellMeta();
    showToast("Perfil atualizado!", "success");
  });

  $("settings-spiritual-pass-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const newPass = $("settings-new-spiritual-pass").value;
    if (newPass.length < 4) {
      showToast("A nova senha precisa ter pelo menos 4 caracteres.", "warning");
      return;
    }

    state.userData.spiritualPasswordHash = await hashText(newPass);
    $("settings-new-spiritual-pass").value = "";
    await saveUserData();
    showToast("Senha do Espaço Espiritual atualizada!", "success");
  });

  // Eventos da Zona de Perigo
  $("btn-danger-reset-progress")?.addEventListener("click", () => openDangerModal("progress"));
  $("btn-danger-reset-all")?.addEventListener("click", () => openDangerModal("all"));
  $("btn-close-danger-modal")?.addEventListener("click", closeDangerModal);
  $("btn-cancel-danger-modal")?.addEventListener("click", closeDangerModal);

  $("danger-confirm-modal")?.addEventListener("click", (e) => {
    if (e.target === $("danger-confirm-modal")) closeDangerModal();
  });

  $("danger-confirm-input")?.addEventListener("input", (e) => {
    const matches = e.target.value.trim().toLowerCase() === DANGER_CONFIRM_PHRASE;
    const btn = $("btn-execute-danger-action");
    if (!btn) return;
    btn.disabled = !matches;
    btn.classList.toggle("opacity-40", !matches);
    btn.classList.toggle("cursor-not-allowed", !matches);
  });

  $("btn-execute-danger-action")?.addEventListener("click", () => {
    const val = $("danger-confirm-input")?.value.trim().toLowerCase();
    if (val !== DANGER_CONFIRM_PHRASE) return;
    executeDangerAction();
  });
}

// ==========================================================================
// AMBIENTE SONORO: PLAYER DE MÚSICA LOCAL + PODCASTS (ISOLADO POR UID)
// ==========================================================================
function openAudioDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("WayAudioDB", 2);
    req.onupgradeneeded = (e) => {
      const idb = e.target.result;
      if (!idb.objectStoreNames.contains("tracks")) {
        idb.createObjectStore("tracks", { keyPath: "id" });
      }
      if (!idb.objectStoreNames.contains("podcasts")) {
        idb.createObjectStore("podcasts", { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function initAudioPlayer() {
  try {
    state.audio.db = await openAudioDB();
  } catch (err) {
    console.error("Erro ao abrir IndexedDB de áudio:", err);
  }

  const modeSelect = $("music-playback-mode");
  if (modeSelect) modeSelect.value = state.audio.mode;

  const audioEl = $("way-audio-element");
  audioEl.volume = Number($("player-volume")?.value || 0.6);

  const openDrawer = () => $("music-drawer-overlay").classList.remove("hidden");
  const closeDrawer = () => $("music-drawer-overlay").classList.add("hidden");

  $("btn-open-music-drawer")?.addEventListener("click", openDrawer);
  $("btn-open-music-drawer-side")?.addEventListener("click", openDrawer);
  $("btn-close-music-drawer")?.addEventListener("click", closeDrawer);
  $("music-drawer-overlay")?.addEventListener("click", (e) => {
    if (e.target === $("music-drawer-overlay")) closeDrawer();
  });

  modeSelect?.addEventListener("change", (e) => {
    state.audio.mode = e.target.value;
    localStorage.setItem(getScopedStorageKey("way_music_mode"), state.audio.mode);
    syncAudioWithStudyState();
    updateAudioUI();
  });

  $("music-file-input")?.addEventListener("change", async (e) => {
    const files = Array.from(e.target.files || []);
    const uid = getActiveUid();
    if (files.length === 0 || !state.audio.db || !uid) return;

    for (const file of files) {
      const track = {
        id: generateId("trk"),
        uid,
        name: file.name.replace(/\.[^/.]+$/, ""),
        type: file.type,
        blob: file,
        createdAt: Date.now()
      };
      await saveTrackToIndexedDB(track);
    }

    e.target.value = "";
    await loadTracksFromIndexedDB();
    showToast(`${files.length} música(s) adicionada(s) à sua playlist privada!`, "success");
  });

  $("btn-player-play")?.addEventListener("click", toggleAudioPlay);
  $("mini-audio-play")?.addEventListener("click", toggleAudioPlay);
  $("btn-player-prev")?.addEventListener("click", () => stepTrack(-1));
  $("btn-player-next")?.addEventListener("click", () => stepTrack(1));

  $("player-volume")?.addEventListener("input", (e) => {
    audioEl.volume = Number(e.target.value);
  });

  $("player-seek-bar")?.addEventListener("input", (e) => {
    if (audioEl.duration) {
      audioEl.currentTime = (Number(e.target.value) / 100) * audioEl.duration;
    }
  });

  audioEl.addEventListener("timeupdate", () => {
    if (!audioEl.duration) return;
    const pct = (audioEl.currentTime / audioEl.duration) * 100;
    $("player-seek-bar").value = pct;
    $("player-time-display").textContent = `${formatAudioTime(audioEl.currentTime)} / ${formatAudioTime(audioEl.duration)}`;
  });

  audioEl.addEventListener("ended", () => stepTrack(1));
  audioEl.addEventListener("play", () => {
    state.audio.isPlaying = true;
    updateAudioUI();
  });
  audioEl.addEventListener("pause", () => {
    state.audio.isPlaying = false;
    updateAudioUI();
  });

  $("music-playlist-list")?.addEventListener("click", async (e) => {
    const delBtn = e.target.closest("button[data-del-track]");
    if (delBtn) {
      await deleteTrackFromIndexedDB(delBtn.dataset.delTrack);
      await loadTracksFromIndexedDB();
      return;
    }

    const row = e.target.closest("[data-play-index]");
    if (row) playTrackAtIndex(Number(row.dataset.playIndex));
  });

  updateAudioUI();
}

function saveTrackToIndexedDB(track) {
  return new Promise((resolve, reject) => {
    const tx = state.audio.db.transaction("tracks", "readwrite");
    tx.objectStore("tracks").put(track);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function deleteTrackFromIndexedDB(id) {
  const uid = getActiveUid();
  if (!state.audio.db || !uid) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const tx = state.audio.db.transaction("tracks", "readwrite");
    const store = tx.objectStore("tracks");
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      if (getReq.result && getReq.result.uid === uid) {
        store.delete(id);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function loadTracksFromIndexedDB() {
  state.audio.tracks.forEach((t) => t.url && URL.revokeObjectURL(t.url));

  const uid = getActiveUid();
  if (!state.audio.db || !uid) {
    state.audio.tracks = [];
    state.audio.currentIndex = -1;
    renderPlaylist();
    updateAudioUI();
    return;
  }

  const rawTracks = await new Promise((resolve, reject) => {
    const tx = state.audio.db.transaction("tracks", "readonly");
    const req = tx.objectStore("tracks").getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });

  state.audio.tracks = rawTracks
    .filter((t) => t.uid === uid)
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((t) => ({ ...t, url: URL.createObjectURL(t.blob) }));

  if (state.audio.currentIndex >= state.audio.tracks.length) {
    state.audio.currentIndex = state.audio.tracks.length > 0 ? 0 : -1;
  }

  renderPlaylist();
  updateAudioUI();
}

function renderPlaylist() {
  const container = $("music-playlist-list");
  if (!container) return;

  if (state.audio.tracks.length === 0) {
    container.innerHTML = `<p class="text-xs text-slate-400 text-center py-6">Nenhuma música adicionada ainda.</p>`;
    return;
  }

  container.innerHTML = state.audio.tracks
    .map((track, idx) => {
      const isCurrent = idx === state.audio.currentIndex;
      return `
        <div data-play-index="${idx}" class="playlist-item ${isCurrent ? "playing" : ""} flex items-center justify-between gap-2 p-2.5 rounded-xl border border-way-100 bg-way-50/40 hover:bg-way-50 cursor-pointer">
          <div class="flex items-center gap-2.5 min-w-0">
            <i data-lucide="${isCurrent && state.audio.isPlaying ? "volume-2" : "music"}" class="w-4 h-4 text-way-600 shrink-0"></i>
            <span class="text-xs font-semibold text-way-950 truncate">${escapeHTML(track.name)}</span>
          </div>
          <button data-del-track="${track.id}" class="p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 shrink-0" title="Remover música">
            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
          </button>
        </div>`;
    })
    .join("");

  refreshIcons();
}

function playTrackAtIndex(index) {
  if (state.audio.mode === "off") {
    showToast('O áudio está no modo "Desligado". Altere o modo para ouvir.', "info");
    return;
  }
  if (index < 0 || index >= state.audio.tracks.length) return;

  const audioEl = $("way-audio-element");
  state.audio.currentIndex = index;
  audioEl.src = state.audio.tracks[index].url;
  audioEl.play().catch(() => {});
  renderPlaylist();
  updateAudioUI();
}

function toggleAudioPlay() {
  if (state.audio.mode === "off") {
    showToast('O áudio está configurado como "Desligado".', "info");
    return;
  }
  if (state.audio.tracks.length === 0) {
    $("music-drawer-overlay").classList.remove("hidden");
    showToast("Adicione arquivos de música (.mp3, .wav, .ogg) para começar.", "info");
    return;
  }

  const audioEl = $("way-audio-element");
  if (state.audio.currentIndex === -1) {
    playTrackAtIndex(0);
    return;
  }

  if (audioEl.paused) {
    if (!audioEl.src) audioEl.src = state.audio.tracks[state.audio.currentIndex].url;
    audioEl.play().catch(() => {});
  } else {
    audioEl.pause();
  }
}

function stepTrack(delta) {
  const len = state.audio.tracks.length;
  if (len === 0) return;
  const next = state.audio.currentIndex === -1 ? 0 : (state.audio.currentIndex + delta + len) % len;
  playTrackAtIndex(next);
}

function syncAudioWithStudyState() {
  const audioEl = $("way-audio-element");
  if (!audioEl) return;

  if (state.audio.mode === "off") {
    audioEl.pause();
    return;
  }

  if (state.audio.mode === "study-only") {
    if (state.timer.running && state.audio.tracks.length > 0) {
      if (state.audio.currentIndex === -1) {
        playTrackAtIndex(0);
      } else if (audioEl.paused) {
        if (!audioEl.src) audioEl.src = state.audio.tracks[state.audio.currentIndex].url;
        audioEl.play().catch(() => {});
      }
    } else {
      audioEl.pause();
    }
  }
}

function updateAudioUI() {
  const current = state.audio.tracks[state.audio.currentIndex];
  const modeTextMap = {
    background: "Plano de fundo",
    "study-only": "Apenas nos estudos",
    off: "Áudio desligado"
  };

  if ($("player-current-track")) {
    $("player-current-track").textContent = current ? current.name : "Nenhuma música selecionada";
  }
  if ($("mini-audio-title")) {
    $("mini-audio-title").textContent = current ? current.name : "Ambiente Sonoro";
  }
  if ($("mini-audio-mode-label")) {
    $("mini-audio-mode-label").textContent = modeTextMap[state.audio.mode] || "";
  }

  const iconName = state.audio.isPlaying ? "pause" : "play";
  if ($("btn-player-play")) $("btn-player-play").innerHTML = `<i data-lucide="${iconName}" class="w-5 h-5"></i>`;
  if ($("mini-audio-play")) $("mini-audio-play").innerHTML = `<i data-lucide="${iconName}" class="w-4 h-4"></i>`;

  renderPlaylist();
  refreshIcons();
}

// ==========================================================================
// BOOTSTRAP DA APLICAÇÃO
// ==========================================================================
function hideInitialLoader() {
  const loader = $("app-loading");
  if (!loader) return;
  loader.classList.add("opacity-0", "pointer-events-none");
  setTimeout(() => loader.classList.add("hidden"), 300);
}

function showAuthScreen() {
  $("app-shell").classList.add("hidden");
  $("auth-screen").classList.remove("hidden");
  updateSlotsIndicator();
  hideInitialLoader();
  refreshIcons();
}

async function showAppShell() {
  $("auth-screen").classList.add("hidden");
  $("app-shell").classList.remove("hidden");
  loadUserScopedPreferences();
  await loadTracksFromIndexedDB();
  hideInitialLoader();
  navigateTo("dashboard");
  startFlashReviewScheduler();
  refreshIcons();
}

async function bootstrap() {
  setupThemeToggle();
  setupAuthUI();
  setupNavigation();
  setupStudyEvents();
  setupSubjectsEvents();
  setupNotebookEvents();
  setupReviewsEvents();
  setupSpiritualEvents();
  setupSettingsEvents();
  await initAudioPlayer();

  const sharedDeps = {
    getUserData: () => state.userData,
    getUid: () => state.user?.uid || "local",
    saveUserData,
    showToast,
    refreshIcons,
    calculateStreak,
    onDataChanged: () => {
      renderShellMeta();
      if (state.currentView === "subjects") renderSubjectsView();
      if (state.currentView === "dashboard") renderDashboard();
      if (state.currentView === "stats") renderStatsView();
    }
  };

  await initCockpitModule(sharedDeps);
  await initStudioModule(sharedDeps);
  refreshIcons();

  if (!isFirebaseConfigured) {
    showAuthScreen();
    showToast("Configure o bloco firebaseConfig no topo de app.js para ativar o banco na nuvem.", "warning", 6000);
    return;
  }

  onAuthStateChanged(auth, async (user) => {
    clearSessionMemory();

    if (!user) {
      state.user = null;
      state.userData = null;
      showAuthScreen();
      return;
    }

    state.user = user;
    try {
      let data = await loadUserData(user.uid);
      if (!data) {
        data = createInitialUserData(user.email.split("@")[0], user.email, "concurso");
        await setDoc(doc(db, "users", user.uid), data);
      }
      state.userData = data;
      await showAppShell();
    } catch (err) {
      console.error("Erro ao carregar perfil:", err);
      showToast(`Erro ao carregar seus dados no Firestore: ${err.message}`, "error", 7000);
      showAuthScreen();
    }
  });
}

bootstrap();

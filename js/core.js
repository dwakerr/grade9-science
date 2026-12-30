// Core helpers shared by all views: safe HTML/math rendering, formatting,
// localStorage wrappers, exam sampling and grading.

export const STORAGE = {
  progress: 'g9sci.progress.v1',
  history: 'g9sci.examHistory.v1',
  activeExam: 'g9sci.activeExam.v1',
  bookInk: 'g9sci.bookInk.v1',
  bookScratch: 'g9sci.bookScratch.v1',
  voiceSettings: 'g9sci.voiceSettings.v1',
};

export const BOOK_PAGES = 217;
/** A lesson-based exam is always exactly this many questions, no matter how many lessons are chosen. */
export const LESSON_EXAM_QUESTIONS = 20;
/** A whole-chapter exam takes this many questions per chapter (5 chapters = 75 questions). */
export const CHAPTER_EXAM_QUESTIONS = 15;

export function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Renders text where `$...$` math segments are wrapped in isolated spans.
 * Math follows the Saudi textbook convention: expressions mixing Arabic
 * variables (س، ص، …) and digits are laid out RTL, so the span inherits the
 * page's RTL direction instead of being forced LTR. Everything is
 * HTML-escaped first, so question content can never inject markup.
 */
export function rich(value) {
  const parts = String(value ?? '').split('$');
  let out = '';
  for (let i = 0; i < parts.length; i += 1) {
    if (i % 2 === 1) {
      const math = esc(parts[i])
        .replaceAll('\\{', '{')
        .replaceAll('\\}', '}')
        .replaceAll('\\_', '_');
      out += `<span class="math">${math}</span>`;
    } else {
      out += esc(parts[i]);
    }
  }
  return out;
}

export function icon(name, size = 20, extraClass = '') {
  const paths = ICONS[name] ?? ICONS.info;
  return `<svg class="ic ${extraClass}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths}</svg>`;
}

const ICONS = {
  home: '<path d="M3.5 10.8 12 4l8.5 6.8V20a.9.9 0 0 1-.9.9h-5.1v-6.4H9.5v6.4H4.4a.9.9 0 0 1-.9-.9z"/>',
  play: '<path d="M8 5.2v13.6L19 12z" fill="currentColor" stroke="none"/>',
  video: '<rect x="3" y="5" width="13" height="14" rx="2.5"/><path d="m16 10 5-3v10l-5-3z"/>',
  book: '<path d="M12 6.5C10.5 5.2 8.3 4.5 4.5 4.5v13c3.8 0 6 .7 7.5 2 1.5-1.3 3.7-2 7.5-2v-13c-3.8 0-6 .7-7.5 2z"/><path d="M12 6.5v13"/>',
  bank: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1.1" fill="currentColor" stroke="none"/><circle cx="4" cy="12" r="1.1" fill="currentColor" stroke="none"/><circle cx="4" cy="18" r="1.1" fill="currentColor" stroke="none"/>',
  exam: '<rect x="5" y="4" width="14" height="17" rx="2.2"/><path d="M9 3.5h6V6H9z"/><path d="m9 13 2 2 4-4"/>',
  chart: '<path d="M4 20V4"/><path d="M4 20h16"/><rect x="7" y="12" width="3" height="5" rx="1"/><rect x="12" y="8" width="3" height="9" rx="1"/><rect x="17" y="5" width="3" height="12" rx="1"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  check: '<path d="m5 12.5 4.2 4.2L19 7"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.7 2.7L16 9.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  xCircle: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>',
  arrowLeft: '<path d="M19 12H5"/><path d="m11 6-6 6 6 6"/>',
  arrowRight: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  chevronLeft: '<path d="m14.5 5.5-6.5 6.5 6.5 6.5"/>',
  chevronRight: '<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  zoomIn: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5M8.5 11h5M11 8.5v5"/>',
  zoomOut: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5M8.5 11h5"/>',
  minimize: '<path d="M3 8h5V3M21 8h-5V3M16 21v-5h5M8 21v-5H3"/>',
  maximize: '<path d="M8 3H3v5M16 3h5v5M21 16v5h-5M8 21H3v-5"/>',
  sidebar: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M15 4v16"/>',
  download: '<path d="M12 4v11"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M5 20h14"/>',
  external: '<path d="M14 4h6v6M20 4l-8 8"/><path d="M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.7-3.5L4 9"/><path d="M4 4v5h5"/><path d="M4 13a8 8 0 0 0 14.7 3.5L20 15"/><path d="M20 20v-5h-5"/>',
  trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.7v.1"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 12 9 5 9-5"/><path d="m3 16 9 5 9-5"/>',
  shuffle: '<path d="M3 7h3.5c4.5 0 6.5 10 11 10H21"/><path d="m17 13 4 4-4 4"/><path d="M3 17h3.5c1.5 0 2.7-1.1 3.8-2.6M14.3 8.7C15.2 7.6 16 7 17.5 7H21"/><path d="m17 3 4 4-4 4"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  filter: '<path d="M4 5h16l-6 7.2V19l-4 1.5v-8.3z"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  star: '<path d="m12 3 2.4 5.6L20 9.2l-4.2 3.8 1.2 5.6L12 15.8 7 18.6l1.2-5.6L4 9.2l5.6-.6z"/>',
  flag: '<path d="M6 21V4"/><path d="M6 5c4-2 8 2 12 0v9c-4 2-8-2-12 0"/>',
  pen: '<path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17z"/><path d="m14 7 3 3"/>',
  pencil: '<path d="M3.6 20.4 4.7 15.9 16.3 4.3a2.1 2.1 0 0 1 3 0l.4.4a2.1 2.1 0 0 1 0 3L8.1 19.3z"/><path d="m15 5.6 3.4 3.4"/><path d="m4.7 15.9 3.4.9"/>',
  marker: '<path d="M8.4 11.9 15.6 4.7a1.8 1.8 0 0 1 2.6 0l1.2 1.2a1.8 1.8 0 0 1 0 2.6L12.2 15.7z"/><path d="m7 13.3-2.6 6.4 6.4-2.6z"/><path d="M3.6 21.4h16.8"/>',
  mic: '<path d="M12 2a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v1a7 7 0 0 1-14 0v-1M12 18v4M8 22h8"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  eraser: '<path d="m7 17 10-10a2.2 2.2 0 0 1 3.1 3.1l-7.2 7.2H8.5z"/><path d="M9.5 20H20"/><path d="m10 11 4 4"/>',
  undo: '<path d="M9 6 4 11l5 5"/><path d="M4 11h9.5a5.5 5.5 0 0 1 0 11H8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  bookmark: '<path d="M6 4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21l-6-4-6 4z"/>',
  note: '<path d="M6 3.5h8.3L19 8.2V20a.5.5 0 0 1-.5.5h-12A.5.5 0 0 1 6 20z"/><path d="M14.3 3.5v4.7H19"/><path d="M9.2 12h5.6M9.2 15.4h3.6"/>',
};

export function shuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function videoStorageKey(lessonKey, video) {
  return `${lessonKey}::${video.id}::${video.n}`;
}

export function generateId(prefix = 'ex') {
  const time = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${time}-${rand}`;
}

/* ------------------------------------------------------------------ */
/* Storage                                                             */
/* ------------------------------------------------------------------ */

export function loadStored(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

export function saveStored(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.warn('تعذّر حفظ البيانات المحلية:', error);
    return false;
  }
}

export function removeStored(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage failures.
  }
}

/* ------------------------------------------------------------------ */
/* Formatting                                                          */
/* ------------------------------------------------------------------ */

export function formatClock(totalSeconds) {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatDurationText(totalSeconds) {
  const safe = Math.max(0, Math.round(Number(totalSeconds) || 0));
  if (safe < 60) return `${safe} ثانية`;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const parts = [];
  if (hours) parts.push(`${hours} ساعة`);
  if (minutes) parts.push(`${minutes} دقيقة`);
  if (seconds && !hours) parts.push(`${seconds} ثانية`);
  return parts.join(' و');
}

export function formatDate(isoOrMs) {
  const date = isoOrMs instanceof Date ? isoOrMs : new Date(isoOrMs);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('ar', {
      calendar: 'gregory',
      numberingSystem: 'latn',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleString('ar');
  }
}

export function formatShortDate(isoOrMs) {
  const date = isoOrMs instanceof Date ? isoOrMs : new Date(isoOrMs);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('ar', {
      calendar: 'gregory',
      numberingSystem: 'latn',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleString('ar');
  }
}

export const DIFFICULTY = {
  easy: { label: 'سهل', className: 'diff-easy' },
  medium: { label: 'متوسط', className: 'diff-medium' },
  hard: { label: 'صعب', className: 'diff-hard' },
};

export const OPTION_LETTERS = ['أ', 'ب', 'جـ', 'د'];

export function pagesLabel(pages) {
  const start = Array.isArray(pages) ? Number(pages[0]) : NaN;
  const end = Array.isArray(pages) ? Number(pages[1]) : NaN;
  if (!Number.isFinite(start)) return '';
  if (Number.isFinite(end) && end !== start) return `صفحات ${start}–${end}`;
  return `صفحة ${start}`;
}

export function percentColor(percent) {
  if (percent >= 80) return 'var(--success)';
  if (percent >= 65) return 'var(--brand)';
  if (percent >= 50) return 'var(--amber)';
  return 'var(--danger)';
}

export function resultMessage(percent) {
  if (percent >= 90) return { title: 'أداء استثنائي!', text: 'إتقان ممتاز للمادة، استمر على هذا المستوى.' };
  if (percent >= 80) return { title: 'أحسنت جدًا!', text: 'نتيجة قوية، راجع الأخطاء القليلة لتصل إلى الإتقان.' };
  if (percent >= 65) return { title: 'أداء جيد', text: 'أساس جيد، ومراجعة الأسئلة الخاطئة سترفع نتيجتك.' };
  if (percent >= 50) return { title: 'تحتاج إلى مراجعة', text: 'راجع شرح الأسئلة الخاطئة ثم أعد الاختبار.' };
  return { title: 'لا تستسلم', text: 'راجع الدرس والفيديوهات ثم أعد المحاولة، ستتحسن بسرعة.' };
}

/* ------------------------------------------------------------------ */
/* Exam sampling and grading                                          */
/* ------------------------------------------------------------------ */

/**
 * Picks `total` question ids from a list of `{ key, pool }` entries, sharing
 * them out fairly: every entry gets one first, then the rest are handed out
 * round-robin until the requested count is reached.
 */
function distributeQuestions(pools, total) {
  const usable = pools.filter((entry) => entry.pool.length > 0);
  if (!usable.length || total <= 0) return [];

  const available = usable.reduce((sum, entry) => sum + entry.pool.length, 0);
  const wanted = Math.min(total, available);

  if (usable.length > wanted) {
    return shuffle(usable)
      .slice(0, wanted)
      .map((entry) => entry.pool[0].id);
  }

  const entries = shuffle(usable).map((entry) => ({ pool: entry.pool, take: 1 }));
  let remaining = wanted - entries.length;
  let index = 0;
  let guard = 0;
  while (remaining > 0 && guard < 100000) {
    const entry = entries[index % entries.length];
    if (entry.take < entry.pool.length) {
      entry.take += 1;
      remaining -= 1;
    }
    index += 1;
    guard += 1;
    if (entries.every((e) => e.take >= e.pool.length)) break;
  }

  const ids = [];
  for (const entry of entries) {
    for (const question of entry.pool.slice(0, entry.take)) ids.push(question.id);
  }
  return ids;
}

/**
 * Builds the ordered list of question ids for an exam.
 * - mode === 'perChapter': CHAPTER_EXAM_QUESTIONS (15) questions for every
 *   chapter covered by the selected lessons (5 chapters = 75 questions).
 * - anything else ('total', the lesson exam): always exactly
 *   LESSON_EXAM_QUESTIONS (20) questions, shared fairly across the selected
 *   lessons regardless of how many lessons were chosen.
 */
export function buildExamQuestions(lessonKeys, mode, questionsByLesson, chapters = []) {
  const keys = [...new Set(lessonKeys)];
  if (!keys.length) return [];

  const poolFor = (key) => shuffle(questionsByLesson.get(key) ?? []);

  if (mode === 'perChapter') {
    const keySet = new Set(keys);
    const ids = [];
    for (const chapter of chapters) {
      const chapterKeys = (chapter.lessons ?? [])
        .map((lesson) => lesson.key)
        .filter((key) => keySet.has(key));
      if (!chapterKeys.length) continue;
      const pools = chapterKeys.map((key) => ({ key, pool: poolFor(key) }));
      ids.push(...distributeQuestions(pools, CHAPTER_EXAM_QUESTIONS));
    }
    if (ids.length) return shuffle(ids);
  }

  const pools = keys.map((key) => ({ key, pool: poolFor(key) }));
  return shuffle(distributeQuestions(pools, LESSON_EXAM_QUESTIONS));
}

/**
 * Number of questions a selection will produce.
 * Lesson exams are always 20; chapter exams take 15 per chapter.
 */
export function countExamQuestions({ lessonCount = 0, chapterCount = 0, mode = 'total' } = {}) {
  if (mode === 'perChapter') return chapterCount > 0 ? chapterCount * CHAPTER_EXAM_QUESTIONS : 0;
  return lessonCount > 0 ? LESSON_EXAM_QUESTIONS : 0;
}

/**
 * Grades an exam and returns totals plus a per-lesson breakdown.
 */
export function gradeExam(questionIds, answers, questionById) {
  let correct = 0;
  let wrong = 0;
  let unanswered = 0;
  const byLesson = new Map();

  questionIds.forEach((questionId, index) => {
    const question = questionById.get(questionId);
    if (!question) return;
    const raw = Array.isArray(answers) ? answers[index] : null;
    const hasAnswer = Number.isInteger(raw) && raw >= 0 && raw < question.options.length;
    const isCorrect = hasAnswer && raw === question.answer;

    if (!byLesson.has(question.lessonId)) {
      byLesson.set(question.lessonId, {
        lessonId: question.lessonId,
        total: 0,
        correct: 0,
        wrong: 0,
        unanswered: 0,
      });
    }
    const bucket = byLesson.get(question.lessonId);
    bucket.total += 1;

    if (isCorrect) {
      correct += 1;
      bucket.correct += 1;
    } else if (hasAnswer) {
      wrong += 1;
      bucket.wrong += 1;
    } else {
      unanswered += 1;
      bucket.unanswered += 1;
    }
  });

  const total = correct + wrong + unanswered;
  const percent = total > 0 ? Math.round((correct / total) * 100) : 0;

  return {
    total,
    correct,
    wrong,
    unanswered,
    percent,
    byLesson: [...byLesson.values()],
  };
}

export function isExamExpired(exam, now = Date.now()) {
  if (!exam?.timer) return false;
  return now >= Number(exam.timer.endsAt);
}

export function remainingExamSeconds(exam, now = Date.now()) {
  if (!exam?.timer) return null;
  return Math.max(0, Math.ceil((Number(exam.timer.endsAt) - now) / 1000));
}

export function bestLessonScores(history) {
  const map = new Map();
  for (const result of history ?? []) {
    for (const item of result.byLesson ?? []) {
      if (!item.total) continue;
      const percent = Math.round((item.correct / item.total) * 100);
      const current = map.get(item.lessonId);
      if (!current || percent > current.percent) {
        map.set(item.lessonId, { percent, resultId: result.id, correct: item.correct, total: item.total });
      }
    }
  }
  return map;
}

export function isValidProgress(value) {
  return Boolean(value && typeof value === 'object' && typeof value.bookPage === 'number');
}

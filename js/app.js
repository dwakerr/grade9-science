import {
  STORAGE,
  BOOK_PAGES,
  clamp,
  esc,
  icon,
  loadStored,
  saveStored,
  removeStored,
  generateId,
  buildExamQuestions,
  gradeExam,
  isExamExpired,
  videoStorageKey,
} from './core.js';

import { renderHome } from './views/home.js';
import { renderVideos, renderChapter } from './views/videos.js';
import { renderBook } from './views/book.js';
import { renderBank } from './views/bank.js';
import { renderBuilder } from './views/exams.js';
import { renderExam } from './views/exam.js';
import { renderResult } from './views/result.js';
import { renderProgress } from './views/progress.js';
import { renderRules } from './views/rules.js';
import { renderNotFound } from './views/notfound.js';

const viewEl = document.getElementById('view');
const modalRoot = document.getElementById('modalRoot');
const toastWrap = document.getElementById('toastWrap');
const topbar = document.getElementById('topbar');
const examPill = document.getElementById('examPill');
const examPillText = document.getElementById('examPillText');
const mainNav = document.getElementById('mainNav');

const state = {
  ready: false,
  meta: null,
  chapters: [],
  lessons: [],
  lessonByKey: new Map(),
  chapterById: new Map(),
  questions: [],
  questionById: new Map(),
  questionsByLesson: new Map(),
  videoIndex: new Map(),
  progress: { bookPage: 1, watchedVideos: {}, questionStats: {} },
  history: [],
  activeExam: null,
  cleanup: null,
  routeName: 'home',
};

/* ------------------------------------------------------------------ */
/* Toasts and modals                                                   */
/* ------------------------------------------------------------------ */

function toast(message, type = 'info') {
  if (!toastWrap) return;
  const iconName = type === 'success' ? 'checkCircle' : type === 'error' ? 'xCircle' : type === 'warn' ? 'clock' : 'info';
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  el.innerHTML = `${icon(iconName, 19)}<span>${esc(message)}</span>`;
  toastWrap.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 260);
  }, 3600);
}

let activeModal = null;

function closeModal(reason = 'api') {
  if (!activeModal) return;
  const { wrap, lastFocused, onClose } = activeModal;
  activeModal = null;
  wrap.remove();
  if (lastFocused && typeof lastFocused.focus === 'function' && document.contains(lastFocused)) {
    try {
      lastFocused.focus({ preventScroll: true });
    } catch {
      // Ignore focus restoration errors.
    }
  }
  try {
    onClose?.(reason);
  } catch (error) {
    console.error(error);
  }
}

function showModal({ title = '', body = '', footer = '', size = 'md', dismissible = true, className = '', onMount, onClose }) {
  closeModal('replace');
  const lastFocused = document.activeElement;
  const wrap = document.createElement('div');
  wrap.className = 'modal-backdrop';
  wrap.innerHTML = `
    <div class="modal modal-${size} ${className}" role="dialog" aria-modal="true" aria-labelledby="modalTitle" tabindex="-1">
      <div class="modal-head">
        <h2 id="modalTitle">${esc(title)}</h2>
        <button type="button" class="icon-btn modal-close" data-modal-close aria-label="إغلاق النافذة">${icon('x', 22)}</button>
      </div>
      <div class="modal-body">${body}</div>
      ${footer ? `<div class="modal-foot">${footer}</div>` : ''}
    </div>`;
  modalRoot.appendChild(wrap);
  const modalEl = wrap.querySelector('.modal');
  activeModal = { wrap, lastFocused, dismissible, onClose };

  wrap.addEventListener('mousedown', (event) => {
    if (event.target === wrap && activeModal?.wrap === wrap && activeModal.dismissible) closeModal('backdrop');
  });
  wrap.querySelector('[data-modal-close]')?.addEventListener('click', () => closeModal('button'));

  let api;
  api = {
    wrap,
    el: modalEl,
    bodyEl: wrap.querySelector('.modal-body'),
    footEl: wrap.querySelector('.modal-foot'),
    close: () => {
      if (activeModal?.wrap === wrap) closeModal('api');
    },
  };

  requestAnimationFrame(() => {
    if (!activeModal || activeModal.wrap !== wrap) return;
    const target =
      modalEl.querySelector('[autofocus]') ||
      modalEl.querySelector('.modal-body iframe, .modal-body button, .modal-foot button, .modal-foot a') ||
      modalEl;
    try {
      target.focus({ preventScroll: true });
    } catch {
      // Ignore focus errors on iframes.
    }
  });

  try {
    onMount?.(wrap, api);
  } catch (error) {
    console.error(error);
  }
  return api;
}

function confirmDialog({ title, message, confirmText = 'تأكيد', cancelText = 'إلغاء', danger = false }) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    let modalApi = null;
    modalApi = showModal({
      title,
      size: 'sm',
      body: `<div class="confirm-body">${message}</div>`,
      footer: `
        <button type="button" class="btn btn-ghost" data-act="cancel">${esc(cancelText)}</button>
        <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-act="ok" autofocus>${esc(confirmText)}</button>`,
      onClose: () => finish(false),
      onMount: (wrap) => {
        wrap.querySelector('[data-act="cancel"]')?.addEventListener('click', () => modalApi?.close());
        wrap.querySelector('[data-act="ok"]')?.addEventListener('click', () => {
          finish(true);
          modalApi?.close();
        });
      },
    });
  });
}

/* ------------------------------------------------------------------ */
/* Header, navigation and routing                                      */
/* ------------------------------------------------------------------ */

function navigate(hash) {
  const target = hash.startsWith('#') ? hash : `#${hash}`;
  if (location.hash === target) {
    renderRoute();
  } else {
    location.hash = target;
  }
}

function parseRoute() {
  let raw = location.hash.replace(/^#/, '') || '/';
  if (!raw.startsWith('/')) raw = `/${raw}`;
  const [pathPart, queryPart = ''] = raw.split('?');
  const segments = pathPart
    .split('/')
    .filter(Boolean)
    .map((part) => {
      try {
        return decodeURIComponent(part);
      } catch {
        return part;
      }
    });
  return { path: pathPart || '/', segments, query: new URLSearchParams(queryPart) };
}

function updateHeaderHeight() {
  const height = topbar?.offsetHeight || 70;
  document.documentElement.style.setProperty('--header-h', `${height}px`);
}

function updateHeaderChrome() {
  if (examPill) {
    const exam = state.activeExam;
    if (exam) {
      const answered = exam.answers.filter((value) => value !== null && value !== undefined).length;
      examPill.hidden = false;
      examPillText.textContent = `اختبار جارٍ · ${answered}/${exam.questionIds.length}`;
    } else {
      examPill.hidden = true;
    }
  }
  if (mainNav) {
    const navKey = state.routeName === 'chapter' ? 'videos' : state.routeName;
    mainNav.querySelectorAll('.nav-link').forEach((link) => {
      const isActive = link.dataset.nav === navKey;
      link.classList.toggle('active', isActive);
      if (isActive) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  }
}

function setDocumentTitle(title) {
  document.title = title ? `${title} · علوم ٣ متوسط` : 'علوم ٣ متوسط · الفصل الدراسي الأول';
}

function renderRoute(options = {}) {
  if (!state.ready) return;
  if (!options.keepModal && !options.keepView) closeModal('route');

  if (typeof state.cleanup === 'function') {
    try {
      state.cleanup();
    } catch (error) {
      console.error('View cleanup failed:', error);
    }
    state.cleanup = null;
  }

  const route = parseRoute();
  const [first = '', second = '', third = ''] = route.segments;
  const scrollBefore = options.holdScroll ? window.scrollY : 0;

  let viewFn = null;
  let viewParams = {};
  let routeName = 'notfound';
  let title = '';

  if (route.segments.length === 0) {
    viewFn = renderHome;
    routeName = 'home';
    title = 'الرئيسية';
  } else if (first === 'videos' || first === 'chapters') {
    viewFn = renderVideos;
    routeName = 'videos';
    title = 'الدروس والفيديوهات';
  } else if (first === 'chapter' && second && route.segments.length === 2) {
    const chapter = state.chapterById.get(Number(second));
    if (chapter) {
      viewFn = renderChapter;
      viewParams = { chapter };
      routeName = 'chapter';
      title = `الفصل ${chapter.subtitle?.replace('الفصل ', '') || chapter.id} · ${chapter.title}`;
    } else {
      viewFn = renderNotFound;
      routeName = 'notfound';
      title = 'الفصل غير موجود';
    }
  } else if (first === 'book' && route.segments.length <= 2) {
    viewFn = renderBook;
    viewParams = { pageParam: second ?? null };
    routeName = 'book';
    title = 'الكتاب المدرسي';
  } else if (first === 'bank' && route.segments.length <= 2) {
    viewFn = renderBank;
    viewParams = { lessonKeyParam: second ?? null };
    routeName = 'bank';
    title = 'بنك الأسئلة';
  } else if (first === 'exams' && route.segments.length === 1) {
    viewFn = renderBuilder;
    viewParams = { query: route.query };
    routeName = 'exams';
    title = 'منشئ الاختبارات';
  } else if (first === 'exam' && route.segments.length === 1) {
    viewFn = renderExam;
    routeName = 'exams';
    title = 'الاختبار';
  } else if (first === 'exam' && second === 'result' && route.segments.length <= 3) {
    viewFn = renderResult;
    viewParams = { resultId: third || null };
    routeName = 'exams';
    title = 'نتيجة الاختبار';
  } else if (first === 'rules' && route.segments.length === 1) {
    viewFn = renderRules;
    routeName = 'rules';
    title = 'ملخصات العلوم';
  } else if (first === 'progress' && route.segments.length === 1) {
    viewFn = renderProgress;
    routeName = 'progress';
    title = 'تقدمي';
  } else {
    viewFn = renderNotFound;
    routeName = 'notfound';
    title = 'الصفحة غير موجودة';
  }

  // A timed exam that expired while the user was away submits as soon as
  // they try to open it.
  if (first === 'exam' && route.segments.length === 1 && state.activeExam && isExamExpired(state.activeExam)) {
    submitExam(true);
    return;
  }

  state.routeName = routeName;
  document.body.dataset.route = routeName;
  updateHeaderChrome();
  setDocumentTitle(title);

  try {
    const result = viewFn(ctx, viewParams, route);
    state.cleanup = typeof result === 'function' ? result : typeof result?.cleanup === 'function' ? result.cleanup : null;
  } catch (error) {
    console.error('Failed to render view:', error);
    viewEl.innerHTML = `
      <div class="container page-pad">
        <div class="empty-state">
          <div class="empty-icon">${icon('xCircle', 34)}</div>
          <h2>حدث خطأ غير متوقع</h2>
          <p>تعذّر عرض هذه الصفحة. حاول إعادة التحميل أو العودة إلى الرئيسية.</p>
          <div class="empty-actions">
            <a class="btn btn-primary" href="#/">العودة إلى الرئيسية</a>
            <button class="btn btn-secondary" type="button" onclick="location.reload()">${icon('refresh', 17)} إعادة التحميل</button>
          </div>
        </div>
      </div>`;
  }

  if (options.holdScroll) {
    window.scrollTo({ top: scrollBefore, behavior: 'instant' });
  } else if (!options.keepScroll) {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
}

function refreshView() {
  renderRoute({ keepModal: true, holdScroll: true });
}

/* ------------------------------------------------------------------ */
/* Progress, history, and active exam state                            */
/* ------------------------------------------------------------------ */

function saveProgress() {
  const ok = saveStored(STORAGE.progress, state.progress);
  return ok;
}

function updateQuestionStat(questionId, isCorrect) {
  if (!state.questionById.has(questionId)) return;
  const current = state.progress.questionStats[questionId] ?? { attempts: 0, correct: 0 };
  current.attempts += 1;
  if (isCorrect) current.correct += 1;
  state.progress.questionStats[questionId] = current;
  saveProgress();
}

function saveHistory() {
  let ok = false;
  while (state.history.length > 0) {
    ok = saveStored(STORAGE.history, state.history);
    if (ok) break;
    state.history.pop();
  }
  if (!ok) saveStored(STORAGE.history, []);
  return ok;
}

function persistActiveExam() {
  if (!state.activeExam) {
    removeStored(STORAGE.activeExam);
    return true;
  }
  const ok = saveStored(STORAGE.activeExam, state.activeExam);
  if (!ok) toast('تعذّر حفظ حالة الاختبار محليًا. قد لا تتمكن من استئنافه بعد إغلاق الصفحة.', 'warn');
  return ok;
}

function normalizeProgress(raw) {
  const progress = { bookPage: 1, watchedVideos: {}, questionStats: {} };
  if (!raw || typeof raw !== 'object') return progress;
  const page = Number(raw.bookPage);
  if (Number.isFinite(page)) progress.bookPage = clamp(Math.round(page), 1, BOOK_PAGES);
  if (raw.watchedVideos && typeof raw.watchedVideos === 'object') {
    for (const [key, value] of Object.entries(raw.watchedVideos)) {
      if (value && state.videoIndex.has(key)) progress.watchedVideos[key] = true;
    }
  }
  if (raw.questionStats && typeof raw.questionStats === 'object') {
    for (const [id, value] of Object.entries(raw.questionStats)) {
      if (!state.questionById.has(id) || !value || typeof value !== 'object') continue;
      const attempts = Math.max(0, Math.floor(Number(value.attempts) || 0));
      const correct = clamp(Math.floor(Number(value.correct) || 0), 0, attempts);
      if (attempts > 0) progress.questionStats[id] = { attempts, correct };
    }
  }
  return progress;
}

function normalizeHistory(raw) {
  if (!Array.isArray(raw)) return [];
  const results = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || typeof item.id !== 'string') continue;
    if (!Array.isArray(item.questionIds) || !Array.isArray(item.answers)) continue;
    if (!item.questionIds.length || item.questionIds.some((id) => !state.questionById.has(id))) continue;
    const answers = item.questionIds.map((_, index) => {
      const value = item.answers[index];
      return Number.isInteger(value) && value >= 0 && value <= 3 ? value : null;
    });
    const grade = gradeExam(item.questionIds, answers, state.questionById);
    const lessonKeys = (Array.isArray(item.config?.lessonKeys) ? item.config.lessonKeys : []).filter((key) => state.lessonByKey.has(key));
    const mode = item.config?.mode === 'perChapter' ? 'perChapter' : 'total';
    const createdAt = Number.isFinite(Number(item.createdAt)) ? Number(item.createdAt) : Date.now();
    const startedAt = Number.isFinite(Number(item.startedAt)) ? Number(item.startedAt) : createdAt;
    const durationSeconds = Number.isFinite(Number(item.durationSeconds))
      ? Math.max(0, Math.round(Number(item.durationSeconds)))
      : Math.max(0, Math.round((createdAt - startedAt) / 1000));
    results.push({
      id: item.id,
      createdAt,
      startedAt,
      finishedAt: Number.isFinite(Number(item.finishedAt)) ? Number(item.finishedAt) : createdAt,
      durationSeconds,
      timedOut: Boolean(item.timedOut),
      title: typeof item.title === 'string' ? item.title : buildExamTitle(lessonKeys, mode),
      config: {
        lessonKeys,
        mode,
        timedMinutes: Number.isFinite(Number(item.config?.timedMinutes)) ? Number(item.config.timedMinutes) : null,
      },
      questionIds: [...item.questionIds],
      answers,
      ...grade,
    });
    if (results.length >= 30) break;
  }
  return results;
}

function normalizeActiveExam(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (!Array.isArray(raw.questionIds) || !Array.isArray(raw.answers)) return null;
  if (!raw.questionIds.length || raw.questionIds.some((id) => !state.questionById.has(id))) return null;
  const lessonKeys = (Array.isArray(raw.lessonKeys) ? raw.lessonKeys : []).filter((key) => state.lessonByKey.has(key));
  if (!lessonKeys.length) return null;
  const mode = raw.mode === 'perChapter' ? 'perChapter' : 'total';
  const answers = raw.questionIds.map((_, index) => {
    const value = raw.answers[index];
    return Number.isInteger(value) && value >= 0 && value <= 3 ? value : null;
  });
  const timer =
    raw.timer && Number.isFinite(Number(raw.timer.endsAt)) && Number(raw.timer.limitSeconds) > 0
      ? { limitSeconds: Math.round(Number(raw.timer.limitSeconds)), endsAt: Number(raw.timer.endsAt) }
      : null;
  return {
    id: typeof raw.id === 'string' ? raw.id : generateId('exam'),
    createdAt: Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : Date.now(),
    startedAt: Number.isFinite(Number(raw.startedAt)) ? Number(raw.startedAt) : Date.now(),
    mode,
    lessonKeys,
    questionIds: [...raw.questionIds],
    answers,
    current: clamp(Math.floor(Number(raw.current) || 0), 0, raw.questionIds.length - 1),
    timer,
    title: typeof raw.title === 'string' && raw.title ? raw.title : buildExamTitle(lessonKeys, mode),
  };
}

/* ------------------------------------------------------------------ */
/* Exam lifecycle                                                      */
/* ------------------------------------------------------------------ */

function lessonCountLabel(count) {
  if (count === 1) return 'درس واحد';
  if (count === 2) return 'درسان';
  if (count >= 3 && count <= 10) return `${count} دروس`;
  return `${count} درسًا`;
}

function buildExamTitle(lessonKeys, mode) {
  const keys = [...new Set(lessonKeys)];
  const set = new Set(keys);
  const allKeys = state.lessons.map((lesson) => lesson.key);
  if (keys.length === allKeys.length && allKeys.every((key) => set.has(key))) {
    return 'اختبار شامل — الفصول 1–6';
  }
  const fullChapters = state.chapters.filter(
    (chapter) => chapter.lessons.length > 0 && chapter.lessons.every((lesson) => set.has(lesson.key)),
  );
  const coveredLessons = fullChapters.reduce((sum, chapter) => sum + chapter.lessons.length, 0);
  if (fullChapters.length && coveredLessons === keys.length) {
    if (fullChapters.length === 1) return `اختبار الفصل · ${fullChapters[0].title}`;
    const labels = fullChapters.map((chapter) => chapter.subtitle || `الفصل ${chapter.id}`).join('، ');
    return `اختبار الفصول · ${labels}`;
  }
  if (keys.length === 1) {
    const lesson = state.lessonByKey.get(keys[0]);
    return `اختبار الدرس · ${lesson.title}`;
  }
  return `اختبار مخصص · ${lessonCountLabel(keys.length)}`;
}

function orderedLessonKeys(keys) {
  const set = new Set(keys);
  return state.lessons.filter((lesson) => set.has(lesson.key)).map((lesson) => lesson.key);
}

async function startExam({ lessonKeys, mode = 'total', timedMinutes = null }) {
  const keys = orderedLessonKeys((lessonKeys ?? []).filter((key) => state.lessonByKey.has(key)));
  if (!keys.length) {
    toast('اختر درسًا واحدًا على الأقل لبدء الاختبار.', 'error');
    return false;
  }
  const normalizedMode = mode === 'perChapter' ? 'perChapter' : 'total';
  const minutes = Number.isFinite(Number(timedMinutes)) && Number(timedMinutes) > 0 ? clamp(Math.round(Number(timedMinutes)), 1, 720) : null;

  if (state.activeExam) {
    const answered = state.activeExam.answers.filter((value) => value !== null).length;
    const confirmed = await confirmDialog({
      title: 'لديك اختبار جارٍ',
      message: `<p>يوجد اختبار غير مكتمل (أجبت عن <strong>${answered}</strong> من <strong>${state.activeExam.questionIds.length}</strong> سؤالًا).</p><p>بدء اختبار جديد الآن سيلغي الاختبار الحالي ولا يمكن استعادته.</p>`,
      confirmText: 'ابدأ الاختبار الجديد',
      cancelText: 'العودة للاختبار الحالي',
      danger: true,
    });
    if (!confirmed) return false;
  }

  const ids = buildExamQuestions(keys, normalizedMode, state.questionsByLesson, state.chapters);
  if (!ids.length) {
    toast('تعذّر إنشاء أسئلة الاختبار من الدروس المحددة.', 'error');
    return false;
  }

  const now = Date.now();
  const limitSeconds = minutes ? minutes * 60 : null;
  state.activeExam = {
    id: generateId('exam'),
    createdAt: now,
    startedAt: now,
    mode: normalizedMode,
    lessonKeys: keys,
    questionIds: ids,
    answers: ids.map(() => null),
    current: 0,
    timer: limitSeconds ? { limitSeconds, endsAt: now + limitSeconds * 1000 } : null,
    title: buildExamTitle(keys, normalizedMode),
  };
  persistActiveExam();
  updateHeaderChrome();
  navigate('#/exam');
  return true;
}

function submitExam(auto = false) {
  const exam = state.activeExam;
  if (!exam) return;
  const grade = gradeExam(exam.questionIds, exam.answers, state.questionById);
  const now = Date.now();
  const result = {
    id: generateId('res'),
    createdAt: now,
    startedAt: exam.startedAt,
    finishedAt: now,
    durationSeconds: Math.max(0, Math.round((now - exam.startedAt) / 1000)),
    timedOut: Boolean(auto),
    title: exam.title,
    config: {
      lessonKeys: [...exam.lessonKeys],
      mode: exam.mode,
      timedMinutes: exam.timer ? Math.round(exam.timer.limitSeconds / 60) : null,
    },
    questionIds: [...exam.questionIds],
    answers: [...exam.answers],
    ...grade,
  };
  state.history.unshift(result);
  if (state.history.length > 30) state.history.length = 30;
  const saved = saveHistory();
  state.activeExam = null;
  removeStored(STORAGE.activeExam);
  updateHeaderChrome();
  if (!saved) toast('تم تصحيح الاختبار، لكن تعذّر حفظه في سجل النتائج لامتلاء التخزين المحلي.', 'warn');
  else if (auto) toast('انتهى الوقت! تم تسليم الاختبار تلقائيًا.', 'warn');
  navigate(`#/exam/result/${encodeURIComponent(result.id)}`);
}

async function abandonExam() {
  if (!state.activeExam) return;
  const answered = state.activeExam.answers.filter((value) => value !== null).length;
  const confirmed = await confirmDialog({
    title: 'إنهاء الاختبار دون تسليم؟',
    message: `<p>سيتم إلغاء الاختبار الحالي وفقدان إجاباتك (<strong>${answered}</strong> إجابة).</p><p>إذا أردت معرفة نتيجتك فاستخدم زر «تسليم الاختبار».</p>`,
    confirmText: 'نعم، ألغِ الاختبار',
    cancelText: 'متابعة الاختبار',
    danger: true,
  });
  if (!confirmed) return;
  state.activeExam = null;
  removeStored(STORAGE.activeExam);
  updateHeaderChrome();
  toast('تم إلغاء الاختبار الحالي.', 'info');
  navigate('#/exams');
}

function retakeResult(result) {
  const config = result?.config;
  if (!config?.lessonKeys?.length) {
    toast('تعذّر إعادة الاختبار: إعدادات الاختبار غير متاحة.', 'error');
    return;
  }
  startExam({
    lessonKeys: config.lessonKeys,
    mode: config.mode,
    timedMinutes: config.timedMinutes,
  });
}

/* ------------------------------------------------------------------ */
/* Videos                                                              */
/* ------------------------------------------------------------------ */

function isWatched(key) {
  return Boolean(state.progress.watchedVideos[key]);
}

function toggleWatched(key, force) {
  if (!state.videoIndex.has(key)) return false;
  const next = typeof force === 'boolean' ? force : !state.progress.watchedVideos[key];
  if (next) state.progress.watchedVideos[key] = true;
  else delete state.progress.watchedVideos[key];
  saveProgress();
  return next;
}

function openVideo(key) {
  const entry = state.videoIndex.get(key);
  if (!entry) return;
  const { chapter, lesson, video } = entry;
  const wasWatched = isWatched(key);
  if (!wasWatched) toggleWatched(key, true);

  const label = video.title || `الفيديو ${video.n}`;
  const topic = video.videoTitle || '';
  const teacher = video.teacher || 'فيديو تعليمي';
  const duration = video.duration || '';
  const modalTitle = `${lesson.title} — ${label}`;

  const body = `
    <div class="video-modal-meta">
      <span class="chip" style="--chip-color:${esc(chapter.color)}">${esc(chapter.subtitle || `الفصل ${chapter.id}`)}</span>
      <span class="chip chip-soft">${esc(lesson.title)}</span>
      <span class="chip chip-soft">${esc(label)} · ${esc(teacher)}</span>
      ${duration ? `<span class="chip chip-soft video-duration-chip" dir="ltr">${icon('clock', 14)} ${esc(duration)}</span>` : ''}
    </div>
    ${topic ? `<p class="video-topic-line">${icon('play', 15)} <span>${esc(topic)}</span></p>` : ''}
    <div class="video-frame">
      <iframe
        src="${esc(video.embedUrl)}"
        title="${esc(`${lesson.title} — ${label}${topic ? `: ${topic}` : ''}`)}"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen
        loading="eager"></iframe>
    </div>
    <p class="video-help">${icon('info', 16)} <span>إذا لم يبدأ تشغيل الفيديو، يمكنك فتحه مباشرة على يوتيوب من الزر بالأسفل.</span></p>`;

  const footer = `
    <button type="button" class="btn btn-soft watched-toggle" data-watched-toggle></button>
    <a class="btn btn-secondary" href="${esc(video.youtubeUrl)}" target="_blank" rel="noopener noreferrer">${icon('external', 17)} فتح على يوتيوب</a>`;

  showModal({
    title: modalTitle,
    body,
    footer,
    size: 'lg',
    className: 'video-modal',
    onMount: (wrap) => {
      const button = wrap.querySelector('[data-watched-toggle]');
      const sync = () => {
        const watched = isWatched(key);
        button.classList.toggle('is-watched', watched);
        button.innerHTML = watched
          ? `${icon('checkCircle', 17)} تمت المشاهدة — إلغاء العلامة`
          : `${icon('eye', 17)} وضع علامة كمشاهد`;
      };
      sync();
      button.addEventListener('click', () => {
        toggleWatched(key);
        sync();
        refreshView();
      });
    },
  });
  refreshView();
}

/* ------------------------------------------------------------------ */
/* Context passed to views                                             */
/* ------------------------------------------------------------------ */

const ctx = {
  state,
  viewEl,
  navigate,
  refreshView,
  toast,
  showModal,
  closeModal,
  confirm: confirmDialog,
  startExam,
  submitExam,
  abandonExam,
  retakeResult,
  openVideo,
  isWatched,
  toggleWatched,
  saveProgress,
  updateQuestionStat,
  persistActiveExam,
  updateHeaderChrome,
  orderedLessonKeys,
  buildExamTitle,
  formatChapterLabel(chapter) {
    return chapter.subtitle || `الفصل ${chapter.id}`;
  },
  videoKey: videoStorageKey,
};

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */

async function loadJson(url) {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  return response.json();
}

function prepareData(curriculum, questionData, rulesData = {}) {
  state.meta = curriculum.meta ?? {};
  state.chapters = Array.isArray(curriculum.chapters) ? curriculum.chapters : [];
  state.lessons = [];
  state.lessonByKey = new Map();
  state.chapterById = new Map();
  state.videoIndex = new Map();

  for (const chapter of state.chapters) {
    state.chapterById.set(Number(chapter.id), chapter);
    chapter.lessons = Array.isArray(chapter.lessons) ? chapter.lessons : [];
    for (const lesson of chapter.lessons) {
      lesson.videos = Array.isArray(lesson.videos) ? lesson.videos : [];
      lesson.rules = Array.isArray(rulesData[lesson.key]) ? rulesData[lesson.key] : [];
      lesson.chapter = chapter;
      state.lessons.push(lesson);
      state.lessonByKey.set(lesson.key, lesson);
      for (const video of lesson.videos) {
        const key = videoStorageKey(lesson.key, video);
        state.videoIndex.set(key, { key, chapter, lesson, video });
      }
    }
  }

  state.questions = Array.isArray(questionData.questions) ? questionData.questions : [];
  state.questionById = new Map();
  state.questionsByLesson = new Map();
  for (const question of state.questions) {
    state.questionById.set(question.id, question);
    if (!state.questionsByLesson.has(question.lessonId)) state.questionsByLesson.set(question.lessonId, []);
    state.questionsByLesson.get(question.lessonId).push(question);
  }
}

async function boot() {
  try {
    const [curriculum, questions, rules] = await Promise.all([
      loadJson('data/curriculum.json'),
      loadJson('data/questions.json'),
      loadJson('data/rules.json').catch(() => ({})),
    ]);
    prepareData(curriculum, questions, rules);

    state.progress = normalizeProgress(loadStored(STORAGE.progress, null));
    if (!state.progress) state.progress = { bookPage: 1, watchedVideos: {}, questionStats: {} };
    state.history = normalizeHistory(loadStored(STORAGE.history, []));
    state.activeExam = normalizeActiveExam(loadStored(STORAGE.activeExam, null));
    state.ready = true;

    if (saveProgress() === false) {
      // Non-fatal: the app continues to work in memory.
    }

    updateHeaderHeight();
    if (typeof ResizeObserver !== 'undefined' && topbar) {
      new ResizeObserver(updateHeaderHeight).observe(topbar);
    }
    window.addEventListener('resize', updateHeaderHeight);

    window.addEventListener('hashchange', () => {
      renderRoute();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && activeModal) {
        if (activeModal.dismissible) {
          event.preventDefault();
          closeModal('escape');
        }
      }
    });

    if (!location.hash) {
      history.replaceState(null, '', '#/');
    }
    renderRoute();
  } catch (error) {
    console.error(error);
    state.ready = false;
    viewEl.innerHTML = `
      <div class="container page-pad">
        <div class="empty-state">
          <div class="empty-icon">${icon('info', 34)}</div>
          <h2>تعذّر تحميل بيانات التطبيق</h2>
          <p>تأكد من تشغيل الخادم المحلي عبر <code>start.bat</code> أو الأمر <code>npm run serve</code>، ثم أعد المحاولة.</p>
          <div class="empty-actions">
            <button class="btn btn-primary" type="button" id="bootRetry">${icon('refresh', 17)} إعادة المحاولة</button>
          </div>
        </div>
      </div>`;
    document.getElementById('bootRetry')?.addEventListener('click', () => {
      viewEl.innerHTML = '<div class="boot-screen"><div class="spinner spinner-lg" aria-hidden="true"></div><p>جارٍ تجهيز المحتوى…</p></div>';
      boot();
    });
  }
}

boot();

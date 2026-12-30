import {
  BOOK_PAGES,
  STORAGE,
  esc,
  icon,
  clamp,
  pagesLabel,
  loadStored,
  saveStored,
} from '../core.js';

let lastSideTab = 'lessons';

const INK_BASE_WIDTH = 1200;
const INK_BASE_HEIGHT = 1547;
const PEN_MAX_ITEMS_PER_PAGE = 600;
const PEN_MAX_POINTS = 2400;
const PEN_MIN_POINT_DIST = 1.5;
const PEN_UNDO_LIMIT = 25;
const PEN_DEFAULT_COLOR = '#ef4444';
const PEN_DEFAULT_WIDTH = 5;
const PEN_DEFAULT_FONT = 48;

// Freehand tools that write on the textbook page.
// - pen: solid stroke
// - pencil: thinner and semi-transparent (graphite look)
// - highlighter: wide translucent stroke for marking text
const PEN_TOOL_STYLES = {
  pen: { alpha: 1, widthScale: 1, cap: 'round', join: 'round', label: 'قلم' },
  pencil: { alpha: 0.6, widthScale: 0.85, cap: 'round', join: 'round', label: 'قلم رصاص' },
  highlighter: { alpha: 0.35, widthScale: 3.4, cap: 'butt', join: 'round', label: 'قلم تظليل' },
};
const PEN_TOOL_SET = new Set(Object.keys(PEN_TOOL_STYLES));
const PENCIL_DEFAULT_COLOR = '#111827';
const HIGHLIGHTER_DEFAULT_COLOR = '#fbbf24';

const SCRATCH_BASE_WIDTH = 320;
const SCRATCH_MAX_ITEMS_PER_PAGE = 400;
const SCRATCH_MAX_POINTS = 2000;
const SCRATCH_MIN_POINT_DIST = 1.1;
const SCRATCH_UNDO_LIMIT = 25;
const SCRATCH_DEFAULT_COLOR = '#1e293b';
const SCRATCH_DEFAULT_WIDTH = 3;

const SCRATCH_COLORS = [
  { value: '#1e293b', label: 'كحلي' },
  { value: '#2563eb', label: 'أزرق' },
  { value: '#dc2626', label: 'أحمر' },
  { value: '#15803d', label: 'أخضر' },
  { value: '#b45309', label: 'برتقالي' },
];
const SCRATCH_COLOR_VALUES = new Set(SCRATCH_COLORS.map((color) => color.value));

const PEN_COLORS = [
  { value: '#fbbf24', label: 'أصفر تظليل' },
  { value: '#92400e', label: 'بني' },
  { value: '#ec4899', label: 'وردي' },
  { value: '#06b6d4', label: 'سماوي' },
  { value: '#8b5cf6', label: 'بنفسجي' },
  { value: '#f97316', label: 'برتقالي' },
  { value: '#22c55e', label: 'أخضر' },
  { value: '#3b82f6', label: 'أزرق' },
  { value: '#ef4444', label: 'أحمر' },
  { value: '#111827', label: 'أسود' },
];
const PEN_COLOR_VALUES = new Set(PEN_COLORS.map((color) => color.value));
const SCRATCH_TEXT_COLOR_VALUES = new Set([...SCRATCH_COLOR_VALUES, ...PEN_COLOR_VALUES]);

const PEN_SHAPES = [
  { name: 'line', label: 'خط' },
  { name: 'arrow', label: 'سهم' },
  { name: 'rect', label: 'مستطيل' },
  { name: 'ellipse', label: 'دائرة' },
  { name: 'triangle', label: 'مثلث' },
  { name: 'diamond', label: 'معيّن' },
  { name: 'star', label: 'نجمة' },
];
const PEN_SHAPE_SET = new Set(PEN_SHAPES.map((shape) => shape.name));

const PEN_SYMBOLS = ['+', '−', '×', '÷', '=', '≠', '<', '>', '≤', '≥', '±', '√', 'π', '∞', '%', '°', '²', '³', '≈', '∠', 'س', 'ص'];
const PEN_SYMBOL_SET = new Set(PEN_SYMBOLS);

const PEN_NUMBERS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const PEN_NUMBERS_ARABIC = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
const PEN_NUMBER_SET = new Set([...PEN_NUMBERS, ...PEN_NUMBERS_ARABIC]);

const SHAPE_ICONS = {
  line: '<path d="M4 19 20 5"/>',
  arrow: '<path d="M4 19 20 5"/><path d="M13 5h7v7"/>',
  rect: '<rect x="4" y="6" width="16" height="12" rx="1.8"/>',
  ellipse: '<ellipse cx="12" cy="12" rx="8.5" ry="6.5"/>',
  triangle: '<path d="M12 4.5 20 19H4z"/>',
  diamond: '<path d="M12 3.5 20.5 12 12 20.5 3.5 12z"/>',
  star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.2 1 5.9-5.2-2.7-5.2 2.7 1-5.9-4.3-4.2 5.9-.8z"/>',
};

function shapeIcon(name) {
  return `<svg class="ic" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SHAPE_ICONS[name] || ''}</svg>`;
}

function roundUnit(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(clamp(n, 0, 1) * 10000) / 10000;
}

function normalizeInkItem(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const color = typeof raw.color === 'string' ? raw.color.toLowerCase() : '';
  if (!PEN_COLOR_VALUES.has(color)) return null;
  const width = clamp(Math.round(Number(raw.width) || PEN_DEFAULT_WIDTH), 1, 24);

  let kind = raw.kind;
  if (!kind) {
    if (Array.isArray(raw.points)) kind = 'ink';
    else if (typeof raw.text === 'string') kind = 'text';
    else if (typeof raw.shape === 'string') kind = 'shape';
  }

  if (kind === 'ink') {
    if (!Array.isArray(raw.points)) return null;
    const points = [];
    for (const pt of raw.points) {
      if (!Array.isArray(pt) || pt.length < 2) continue;
      const x = Number(pt[0]);
      const y = Number(pt[1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      points.push([roundUnit(x), roundUnit(y)]);
      if (points.length >= PEN_MAX_POINTS) break;
    }
    if (!points.length) return null;
    const tool = PEN_TOOL_SET.has(raw.tool) ? raw.tool : 'pen';
    return { kind: 'ink', tool, color, width, points };
  }

  if (kind === 'shape') {
    if (typeof raw.shape !== 'string' || !PEN_SHAPE_SET.has(raw.shape)) return null;
    const x1 = Number(raw.x1);
    const y1 = Number(raw.y1);
    const x2 = Number(raw.x2);
    const y2 = Number(raw.y2);
    if (![x1, y1, x2, y2].every(Number.isFinite)) return null;
    return {
      kind: 'shape',
      shape: raw.shape,
      color,
      width,
      x1: roundUnit(x1),
      y1: roundUnit(y1),
      x2: roundUnit(x2),
      y2: roundUnit(y2),
    };
  }

  if (kind === 'text') {
    const text = typeof raw.text === 'string' ? raw.text.replace(/\s+/g, ' ').trim().slice(0, 24) : '';
    if (!text) return null;
    const x = Number(raw.x);
    const y = Number(raw.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    const size = clamp(Math.round(Number(raw.size) || PEN_DEFAULT_FONT), 16, 160);
    return { kind: 'text', text, color, size, x: roundUnit(x), y: roundUnit(y) };
  }

  return null;
}

function normalizeInkPage(list) {
  if (!Array.isArray(list)) return [];
  const items = [];
  for (const raw of list) {
    const item = normalizeInkItem(raw);
    if (item) items.push(item);
    if (items.length >= PEN_MAX_ITEMS_PER_PAGE) break;
  }
  return items;
}

function normalizeInkStore(raw) {
  const store = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return store;
  for (let n = 1; n <= BOOK_PAGES; n += 1) {
    const items = normalizeInkPage(raw[String(n)]);
    if (items.length) store[String(n)] = items;
  }
  return store;
}

function normalizeScratchItem(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;

  // Placed digit / symbol / custom text on the scratch sheet (click-to-place).
  if (raw.kind === 'text') {
    const text = typeof raw.text === 'string' ? raw.text.replace(/\s+/g, ' ').trim().slice(0, 24) : '';
    if (!text) return null;
    const color = typeof raw.color === 'string' ? raw.color.toLowerCase() : '';
    if (!SCRATCH_TEXT_COLOR_VALUES.has(color)) return null;
    const x = Number(raw.x);
    const y = Number(raw.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    const size = clamp(Math.round(Number(raw.size) || PEN_DEFAULT_FONT), 16, 160);
    return { kind: 'text', text, color, size, x: roundUnit(x), y: roundUnit(y) };
  }

  if (raw.kind && raw.kind !== 'ink') return null;
  const color = typeof raw.color === 'string' ? raw.color.toLowerCase() : '';
  if (!SCRATCH_COLOR_VALUES.has(color)) return null;
  const width = clamp(Math.round(Number(raw.width) || SCRATCH_DEFAULT_WIDTH), 1, 10);
  if (!Array.isArray(raw.points)) return null;
  const points = [];
  for (const pt of raw.points) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const x = Number(pt[0]);
    const y = Number(pt[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    points.push([roundUnit(x), roundUnit(y)]);
    if (points.length >= SCRATCH_MAX_POINTS) break;
  }
  if (!points.length) return null;
  return { color, width, points };
}

function normalizeScratchPage(list) {
  if (!Array.isArray(list)) return [];
  const items = [];
  for (const raw of list) {
    const item = normalizeScratchItem(raw);
    if (item) items.push(item);
    if (items.length >= SCRATCH_MAX_ITEMS_PER_PAGE) break;
  }
  return items;
}

function normalizeScratchStore(raw) {
  const store = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return store;
  for (let n = 1; n <= BOOK_PAGES; n += 1) {
    const items = normalizeScratchPage(raw[String(n)]);
    if (items.length) store[String(n)] = items;
  }
  return store;
}

function distPointToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = clamp(t, 0, 1);
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}

function shapeOutlineSegments(item, W, H) {
  const x1 = item.x1 * W;
  const y1 = item.y1 * H;
  const x2 = item.x2 * W;
  const y2 = item.y2 * H;
  const left = Math.min(x1, x2);
  const right = Math.max(x1, x2);
  const top = Math.min(y1, y2);
  const bottom = Math.max(y1, y2);
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const segments = [];
  const addPolygon = (points) => {
    for (let i = 0; i < points.length; i += 1) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      segments.push([a[0], a[1], b[0], b[1]]);
    }
  };

  switch (item.shape) {
    case 'line':
    case 'arrow':
      segments.push([x1, y1, x2, y2]);
      break;
    case 'rect':
      addPolygon([
        [left, top],
        [right, top],
        [right, bottom],
        [left, bottom],
      ]);
      break;
    case 'ellipse': {
      const rx = (right - left) / 2;
      const ry = (bottom - top) / 2;
      const points = [];
      for (let i = 0; i < 40; i += 1) {
        const angle = (Math.PI * 2 * i) / 40;
        points.push([cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)]);
      }
      addPolygon(points);
      break;
    }
    case 'triangle':
      addPolygon([
        [cx, top],
        [right, bottom],
        [left, bottom],
      ]);
      break;
    case 'diamond':
      addPolygon([
        [cx, top],
        [right, cy],
        [cx, bottom],
        [left, cy],
      ]);
      break;
    case 'star': {
      const rx = (right - left) / 2;
      const ry = (bottom - top) / 2;
      const points = [];
      for (let i = 0; i < 10; i += 1) {
        const radius = i % 2 === 0 ? 1 : 0.45;
        const angle = -Math.PI / 2 + (i * Math.PI) / 5;
        points.push([cx + rx * radius * Math.cos(angle), cy + ry * radius * Math.sin(angle)]);
      }
      addPolygon(points);
      break;
    }
    default:
      break;
  }
  return segments;
}

export function renderBook(ctx, { pageParam }) {
  const { state } = ctx;
  const savedPage = clamp(Math.round(Number(state.progress.bookPage) || 1), 1, BOOK_PAGES);
  let initialPage = savedPage;
  if (pageParam !== null && pageParam !== undefined) {
    const parsed = Number.parseInt(pageParam, 10);
    if (Number.isFinite(parsed)) initialPage = clamp(parsed, 1, BOOK_PAGES);
  }

  let page = initialPage;
  let zoom = 1;
  let sideOpen = false;
  let loading = false;
  let retrySerial = 0;

  const inkStore = normalizeInkStore(loadStored(STORAGE.bookInk, {}));
  const undoStacks = new Map();
  let penMode = false;
  let penTool = 'pen';
  let penColor = PEN_DEFAULT_COLOR;
  let penWidth = PEN_DEFAULT_WIDTH;
  let penFontSize = PEN_DEFAULT_FONT;
  let pendingShape = null;
  let pendingSymbol = null;
  let penRecognition = null;
  let penListening = false;
  const savedVoiceSettings = loadStored(STORAGE.voiceSettings, {}) || {};
  let penVoiceLang = ['ar-SA', 'ar-EG', 'ar'].includes(savedVoiceSettings.lang) ? savedVoiceSettings.lang : 'ar-SA';
  let panelCollapsed = false;
  let draftItem = null;
  let drawingPointerId = null;
  let erasing = false;
  let erasePushed = false;
  let lastErasePoint = null;
  let redrawQueued = false;
  let inkDirty = false;
  let inkSaveTimer = 0;
  let storageWarned = false;

  const scratchStore = normalizeScratchStore(loadStored(STORAGE.bookScratch, {}));
  const scratchUndoStacks = new Map();
  let scratchTool = 'pen';
  let scratchColor = SCRATCH_DEFAULT_COLOR;
  let scratchWidth = SCRATCH_DEFAULT_WIDTH;
  let scratchDraft = null;
  let scratchDrawingPointerId = null;
  let scratchErasing = false;
  let scratchErasePushed = false;
  let scratchLastErasePoint = null;
  let scratchRedrawQueued = false;
  let scratchRaf = 0;
  let scratchDirty = false;
  let scratchSaveTimer = 0;
  let scratchStorageWarned = false;
  let scratchCanvasW = 0;
  let scratchCanvasH = 0;
  let scratchDpr = 1;
  let scratchOpen = false;
  let scratchDisposed = false;

  const chapterLessonNav = state.chapters
    .map(
      (chapter) => `
        <div class="side-chapter" style="--ch:${esc(chapter.color)}">
          <div class="side-chapter-title">
            <span class="dot"></span>
            <span>${esc(chapter.subtitle || `الفصل ${chapter.id}`)} · ${esc(chapter.title)}</span>
          </div>
          <div class="side-lesson-list">
            ${chapter.lessons
              .map(
                (lesson) => `
                  <button type="button" class="side-lesson" data-jump-page="${lesson.pages[0]}" data-start="${lesson.pages[0]}" data-end="${lesson.pages[1]}" title="${pagesLabel(lesson.pages)}">
                    <span class="side-lesson-title">${esc(lesson.title)}</span>
                    <span class="side-lesson-pages">ص ${lesson.pages[0]}${lesson.pages[1] > lesson.pages[0] ? `–${lesson.pages[1]}` : ''}</span>
                  </button>`,
              )
              .join('')}
          </div>
        </div>`,
    )
    .join('');

  const thumbsHtml = Array.from({ length: BOOK_PAGES }, (_, index) => {
    const n = index + 1;
    return `
      <button type="button" class="thumb-btn" data-page="${n}" aria-label="الانتقال إلى صفحة ${n}">
        <img src="book/thumbs/${n}.jpg" width="200" height="258" alt="" loading="lazy" decoding="async">
        <span>${n}</span>
      </button>`;
  }).join('');

  const colorsHtml = PEN_COLORS.map(
    (color) => `<button type="button" class="board-color${color.value === PEN_DEFAULT_COLOR ? ' is-active' : ''}" data-pen-color="${color.value}" style="--sw:${color.value}" title="${esc(color.label)}" aria-label="لون ${esc(color.label)}" aria-pressed="${color.value === PEN_DEFAULT_COLOR}"></button>`,
  ).join('');

  const scratchColorsHtml = SCRATCH_COLORS.map(
    (color) => `<button type="button" class="scratch-color${color.value === SCRATCH_DEFAULT_COLOR ? ' is-active' : ''}" data-scratch-color="${color.value}" style="--sw:${color.value}" title="${esc(color.label)}" aria-label="لون ${esc(color.label)}" aria-pressed="${color.value === SCRATCH_DEFAULT_COLOR}"></button>`,
  ).join('');

  const shapesHtml = PEN_SHAPES.map(
    (shape) => `<button type="button" class="board-tool board-shape" data-pen-shape="${shape.name}" title="${esc(shape.label)}" aria-label="${esc(shape.label)}" aria-pressed="false">${shapeIcon(shape.name)}</button>`,
  ).join('');

  const symbolsHtml = PEN_SYMBOLS.map(
    (symbol) => `<button type="button" class="board-symbol" data-pen-symbol="${esc(symbol)}" title="رمز ${esc(symbol)}" aria-label="رمز ${esc(symbol)}" aria-pressed="false">${esc(symbol)}</button>`,
  ).join('');

  const numbersHtml = [...PEN_NUMBERS, ...PEN_NUMBERS_ARABIC]
    .map(
      (num) =>
        `<button type="button" class="board-number" data-pen-number="${esc(num)}" title="رقم ${esc(num)} — اضغط على المسودة أو الكتاب لوضعه" aria-label="رقم ${esc(num)}" aria-pressed="false">${esc(num)}</button>`,
    )
    .join('');

  ctx.viewEl.innerHTML = `
    <div class="book-layout" id="bookLayout">
      <aside class="book-side" id="bookSide" aria-label="فهرس الكتاب">
        <div class="side-head">
          <div class="side-title" title="كتاب العلوم — الصف الثالث المتوسط">${icon('book', 19)} <span>كتاب العلوم</span></div>
          <div class="side-head-actions">
            <button type="button" class="icon-btn side-collapse" data-action="collapse-side" title="تصغير الفهرس إلى مربع" aria-label="تصغير الفهرس إلى مربع">${icon('minimize', 16)}</button>
            <button type="button" class="icon-btn side-close" data-action="close-side" aria-label="إغلاق الفهرس">${icon('x', 20)}</button>
          </div>
        </div>
        <div class="side-tabs" role="tablist" aria-label="طريقة تصفح الفهرس">
          <button type="button" class="side-tab ${lastSideTab === 'lessons' ? 'active' : ''}" data-side-tab="lessons" role="tab" aria-selected="${lastSideTab === 'lessons'}">فهرس الدروس</button>
          <button type="button" class="side-tab ${lastSideTab === 'pages' ? 'active' : ''}" data-side-tab="pages" role="tab" aria-selected="${lastSideTab === 'pages'}">كل الصفحات</button>
        </div>
        <div class="side-body" id="sideBody">
          <div class="side-panel" data-side-panel="lessons" ${lastSideTab === 'lessons' ? '' : 'hidden'}>
            <div class="side-note">${icon('info', 14)} اضغط على أي درس للانتقال إلى أول صفحة فيه.</div>
            ${chapterLessonNav}
          </div>
          <div class="side-panel" data-side-panel="pages" ${lastSideTab === 'pages' ? '' : 'hidden'}>
            <div class="side-note">${icon('book', 14)} ${BOOK_PAGES} صفحة — اضغط على المصغّرة للانتقال.</div>
            <div class="thumb-grid">${thumbsHtml}</div>
          </div>
        </div>
      </aside>

      <button type="button" class="book-side-fab" id="bookSideFab" data-action="expand-side" title="عرض فهرس الدروس" aria-label="عرض فهرس الدروس" aria-expanded="true">${icon('list', 21)}<span>الدروس</span></button>

      <button type="button" class="book-scrim" data-action="close-side" tabindex="-1" aria-label="إغلاق الفهرس"></button>

      <section class="book-main" aria-label="عارض الكتاب المدرسي">
        <div class="book-toolbar">
          <div class="tb-group">
            <button type="button" class="btn btn-secondary btn-sm book-side-toggle" data-action="toggle-side" aria-controls="bookSide" aria-expanded="false">${icon('sidebar', 17)} <span>الفهرس</span></button>
            <button type="button" class="btn btn-secondary btn-sm book-scratch-toggle" data-action="toggle-scratch" aria-controls="bookScratch" aria-expanded="false" title="فتح مسودة الصفحة" aria-label="مسودة الصفحة">${icon('note', 17)} <span class="hide-sm">مسودة</span></button>
            <button type="button" class="icon-btn tb-btn" id="bookPrev" title="الصفحة السابقة (سهم اليمين)" aria-label="الصفحة السابقة">${icon('chevronRight', 20)}</button>
            <form class="page-jump" id="pageJump" novalidate>
              <input id="pageInput" type="number" min="1" max="${BOOK_PAGES}" inputmode="numeric" autocomplete="off" aria-label="رقم الصفحة">
              <span>/ ${BOOK_PAGES}</span>
            </form>
            <button type="button" class="icon-btn tb-btn" id="bookNext" title="الصفحة التالية (سهم اليسار)" aria-label="الصفحة التالية">${icon('chevronLeft', 20)}</button>
          </div>
          <div class="tb-group tb-zoom">
            <button type="button" class="icon-btn tb-btn" id="zoomOut" title="تصغير" aria-label="تصغير">${icon('zoomOut', 19)}</button>
            <button type="button" class="zoom-label" id="zoomLabel" title="إعادة الملاءمة">100%</button>
            <button type="button" class="icon-btn tb-btn" id="zoomIn" title="تكبير" aria-label="تكبير">${icon('zoomIn', 19)}</button>
            <button type="button" class="btn btn-ghost btn-sm" id="zoomFit" title="ملاءمة الصفحة للنافذة">${icon('minimize', 16)} <span class="hide-sm">ملاءمة</span></button>
          </div>
          <div class="tb-group tb-end">
            <button type="button" class="btn btn-secondary btn-sm pen-toggle-btn" id="penToggle" aria-pressed="false" aria-expanded="false" aria-controls="penPanel" title="فتح لوح الرسم والكتابة على الصفحة">${icon('pen', 16)} <span>قلم</span></button>
            <button type="button" class="btn btn-secondary btn-sm pen-toggle-btn pen-highlight-quick" id="penQuickHighlight" aria-pressed="false" title="قلم التظليل: اسحب على النص المهم ليُظلَّل">${icon('marker', 16)} <span>تظليل</span></button>
            <button type="button" class="icon-btn tb-btn" id="bookFullscreen" title="عرض ملء الشاشة" aria-label="عرض ملء الشاشة">${icon('maximize', 19)}</button>
          </div>
        </div>

        <div class="book-viewport">
          <div class="book-stage" id="bookStage" tabindex="0" aria-label="منطقة عرض صفحة الكتاب">
            <div class="book-page-wrap" id="bookPageWrap">
              <div class="book-sheet" id="bookSheet">
                <img id="bookPageImg" alt="" draggable="false">
                <canvas id="bookInk" class="book-ink" width="${INK_BASE_WIDTH}" height="${INK_BASE_HEIGHT}" aria-label="طبقة الرسم والكتابة على صفحة الكتاب"></canvas>
              </div>
            </div>
            <div class="book-loader" id="bookLoader" hidden>
              <div class="spinner"></div>
              <span>جارٍ تحميل الصفحة…</span>
            </div>
            <div class="book-error" id="bookError" hidden>
              <div class="book-error-icon">${icon('info', 30)}</div>
              <h3>تعذّر عرض هذه الصفحة</h3>
              <p>تأكد من أن الخادم المحلي يعمل، ثم أعد المحاولة.</p>
              <button type="button" class="btn btn-primary btn-sm" id="bookRetry">${icon('refresh', 16)} إعادة المحاولة</button>
            </div>
          </div>

          <div class="book-statusbar">
            <span id="bookStatusText"></span>
            <span class="book-hint" id="bookHint">${icon('info', 14)} سهم اليسار: الصفحة التالية · سهم اليمين: السابقة · اسحب على الشاشات اللمسية</span>
          </div>

          <div class="lesson-rules-card" id="lessonRulesCard" hidden>
            <div class="lesson-rules-head">
              <span class="lesson-rules-title" id="lessonRulesTitle">${icon('layers', 15)} قوانين الدرس</span>
              <button type="button" class="lesson-rules-close" id="lessonRulesClose" title="إخفاء قوانين الدرس" aria-label="إخفاء قوانين الدرس">${icon('x', 15)}</button>
            </div>
            <ul class="lesson-rules-list" id="lessonRulesList"></ul>
            <a class="lesson-rules-all" href="#/rules">كل ملخصات العلوم ${icon('arrowLeft', 13)}</a>
          </div>
          <button type="button" class="lesson-rules-fab" id="lessonRulesFab" hidden>${icon('layers', 14)} <span>قوانين الدرس</span></button>


        </div>
      </section>

      <aside class="book-scratch" id="bookScratch" aria-label="مسودة الصفحة">
        <div class="scratch-head">
          <div class="scratch-title">
            <span class="scratch-icon" aria-hidden="true">${icon('note', 17)}</span>
            <div class="scratch-title-text">
              <strong id="scratchTitle">مسودة صفحة 1</strong>
              <small>خطوات الحل والملاحظات</small>
            </div>
          </div>
          <button type="button" class="scratch-close" data-action="close-scratch" aria-label="إغلاق المسودة" title="إغلاق المسودة">${icon('x', 17)}</button>
        </div>
        <div class="scratch-tools">
          <div class="scratch-colors" role="group" aria-label="ألوان قلم المسودة">${scratchColorsHtml}</div>
          <div class="scratch-actions" role="group" aria-label="أدوات المسودة">
            <button type="button" class="scratch-tool is-active" data-scratch-tool="pen" title="قلم" aria-label="قلم" aria-pressed="true">${icon('pen', 15)}</button>
            <button type="button" class="scratch-tool" data-scratch-tool="eraser" title="ممحاة" aria-label="ممحاة" aria-pressed="false">${icon('eraser', 15)}</button>
            <button type="button" class="scratch-tool" id="scratchUndo" title="تراجع" aria-label="تراجع عن آخر إجراء في المسودة" disabled>${icon('undo', 15)}</button>
            <button type="button" class="scratch-tool scratch-clear" id="scratchClear" title="مسح المسودة" aria-label="مسح مسودة الصفحة" disabled>${icon('trash', 15)}</button>
          </div>
          <label class="scratch-width" title="سماكة الخط">
            <span class="scratch-width-label">السماكة</span>
            <input type="range" id="scratchWidth" min="1" max="10" step="1" value="${SCRATCH_DEFAULT_WIDTH}" aria-label="سماكة خط المسودة">
            <output id="scratchWidthVal" for="scratchWidth">${SCRATCH_DEFAULT_WIDTH}</output>
          </label>
        </div>
        <div class="pen-panel" id="penPanel" hidden aria-label="لوح الرسم">
          <div class="board-head">
            <span class="board-brand">${icon('pen', 15)} <span>لوح الرسم</span></span>
            <div class="board-colors" role="group" aria-label="ألوان القلم">${colorsHtml}</div>
            <button type="button" class="board-close board-collapse" id="penCollapse" title="طي اللوحة والرسم على الصفحة" aria-label="طي لوح الرسم" aria-expanded="true">${icon('chevronDown', 16)}</button>
            <button type="button" class="board-close" id="penDone" title="إغلاق لوح الرسم" aria-label="إغلاق لوح الرسم">${icon('x', 16)}</button>
          </div>

          <div class="board-row board-controls">
            <div class="board-actions">
              <button type="button" class="board-chip" id="penUndo" title="تراجع عن آخر إجراء" disabled>${icon('undo', 14)} <span>تراجع</span></button>
              <button type="button" class="board-chip board-clear" id="penClear" title="مسح كل الكتابة في الصفحة" disabled>${icon('trash', 14)} <span>مسح</span></button>
            </div>
            <label class="board-slider board-width-slider" title="سماكة الخط">
              <span class="board-slider-label">السماكة</span>
              <input type="range" id="penWidth" min="1" max="20" step="1" value="${PEN_DEFAULT_WIDTH}" aria-label="سماكة الخط">
              <output id="penWidthVal" for="penWidth">${PEN_DEFAULT_WIDTH}</output>
            </label>
            <div class="board-tools" role="group" aria-label="الأداة">
              <button type="button" class="board-tool is-active" data-pen-tool="pen" title="قلم" aria-label="قلم حر" aria-pressed="true">${icon('pen', 15)}</button>
              <button type="button" class="board-tool" data-pen-tool="pencil" title="قلم رصاص" aria-label="قلم رصاص" aria-pressed="false">${icon('pencil', 15)}</button>
              <button type="button" class="board-tool" data-pen-tool="highlighter" title="قلم تظليل" aria-label="قلم تظليل" aria-pressed="false">${icon('marker', 15)}</button>
              <button type="button" class="board-tool" data-pen-tool="eraser" title="ممحاة" aria-label="ممحاة" aria-pressed="false">${icon('eraser', 15)}</button>
            </div>
          </div>

          <div class="board-shapes-wrap">
            <div class="board-caption"><span>الأشكال</span><small>اختر شكلًا ثم اسحب على الصفحة</small></div>
            <div class="board-shapes" role="group" aria-label="الأشكال">${shapesHtml}</div>
          </div>

          <div class="board-symbols-wrap">
            <div class="board-caption"><span>رموز علمية</span><small>اختر رمزًا ثم اضغط على الصفحة</small></div>
            <div class="board-symbols" role="group" aria-label="رموز علمية">${symbolsHtml}</div>
          </div>

          <div class="board-numbers-wrap">
            <div class="board-caption"><span>الأرقام 0–9</span><small>اختر رقمًا ثم اضغط على المسودة أو الكتاب</small></div>
            <div class="board-numbers" role="group" aria-label="الأرقام من 0 إلى 9">${numbersHtml}</div>
          </div>

          <div class="board-row board-text-row">
            <label class="board-slider board-font-slider" title="حجم الكتابة والرموز">
              <span class="board-slider-label">حجم الخط</span>
              <input type="range" id="penFontSize" min="20" max="120" step="4" value="${PEN_DEFAULT_FONT}" aria-label="حجم الخط">
              <output id="penFontSizeVal" for="penFontSize">${PEN_DEFAULT_FONT}</output>
            </label>
          </div>

          <div class="board-row board-custom-row">
            <input type="text" id="penCustomText" class="board-text-input" maxlength="24" placeholder="اكتب أو تحدث بالعربية هنا…" aria-label="نص مخصص لوضعه على الصفحة أو المسودة" autocomplete="off">
            <button type="button" class="board-chip board-voice" id="penVoiceBtn" title="تحدث بالعربية ليُكتب ما تقوله هنا ثم يبقى جاهزًا للوضع" aria-label="إملاء صوتي بالعربية" aria-pressed="false">${icon('mic', 14)} <span>صوت</span></button>
            <button type="button" class="board-chip board-voice-settings-btn" id="penVoiceSettingsBtn" title="إعدادات الصوت والميكروفون" aria-label="إعدادات الصوت والميكروفون" aria-expanded="false" aria-controls="penVoiceSettings">${icon('settings', 14)}</button>
            <button type="button" class="board-chip board-add-text" id="penAddText" title="اختر النص ثم اضغط على الصفحة أو المسودة لوضعه">${icon('plus', 14)} <span>نص</span></button>
          </div>

          <div class="board-voice-settings" id="penVoiceSettings" hidden>
            <div class="board-caption"><span>إعدادات الصوت</span><small>الميكروفون واللغة</small></div>
            <label class="board-voice-lang-row">
              <span>لغة الإملاء</span>
              <select id="penVoiceLang" class="board-voice-lang-select" aria-label="لغة الإملاء الصوتي">
                <option value="ar-SA">العربية (السعودية)</option>
                <option value="ar-EG">العربية (مصر)</option>
                <option value="ar">العربية (عام)</option>
              </select>
            </label>
            <div class="board-voice-status" id="penVoiceStatus" role="status">حالة الميكروفون: …</div>
            <div class="board-voice-actions">
              <button type="button" class="board-chip board-mic-test" id="penMicTestBtn" title="اطلب إذن الميكروفون واختبر عمله">${icon('mic', 14)} <span>اختبار الميكروفون</span></button>
            </div>
            <p class="board-voice-hint">إذا ظهر خطأ قبل الإذن: اضغط «اختبار الميكروفون» واسمح بالوصول. إذا بقي الخطأ «شبكة» فالمتصفح نفسه يمنع خدمة الصوت (مثل Brave) — استخدم متصفح Chrome ثم تحدث. وإذا رُفض الإذن نهائيًا: افتح إعدادات المتصفح ← الخصوصية والأمان ← إعدادات الموقع ← الميكروفون، اسمح لهذا الموقع، ثم أعد تحميل الصفحة.</p>
          </div>

          <div class="board-foot">اختر رقمًا أو رمزًا أو نصًا (أو تحدث بالعربية بزر «صوت») ثم اضغط الصفحة أو المسودة. يبقى الاختيار مفعّلًا لتكرار الوضع؛ اختر أداة القلم للرسم الحر، والممحاة تمسح العنصر عند لمسه.</div>
        </div>
        <div class="scratch-sheet" id="scratchSheet">
          <canvas id="scratchCanvas" class="scratch-canvas" width="640" height="900" tabindex="0" aria-label="ورقة مسودة صفحة 1"></canvas>
          <div class="scratch-empty" id="scratchEmpty" aria-hidden="true">
            <span class="scratch-empty-icon">${icon('pen', 20)}</span>
            <strong>مسودة هذه الصفحة فارغة</strong>
            <span>اكتب هنا خطوات الحل، طريقة السؤال، أو النقاط المهمة.</span>
          </div>
        </div>
        <div class="scratch-foot"><span id="scratchStatus">تُحفظ تلقائيًا لكل صفحة على هذا الجهاز</span></div>
      </aside>
    </div>`;

  const layoutEl = ctx.viewEl.querySelector('#bookLayout');
  const sideBody = ctx.viewEl.querySelector('#sideBody');
  const stage = ctx.viewEl.querySelector('#bookStage');
  const wrap = ctx.viewEl.querySelector('#bookPageWrap');
  const sheet = ctx.viewEl.querySelector('#bookSheet');
  const img = ctx.viewEl.querySelector('#bookPageImg');
  const inkCanvas = ctx.viewEl.querySelector('#bookInk');
  const inkCtx = inkCanvas.getContext('2d');
  const loader = ctx.viewEl.querySelector('#bookLoader');
  const errorBox = ctx.viewEl.querySelector('#bookError');
  const retryBtn = ctx.viewEl.querySelector('#bookRetry');
  const prevBtn = ctx.viewEl.querySelector('#bookPrev');
  const nextBtn = ctx.viewEl.querySelector('#bookNext');
  const pageForm = ctx.viewEl.querySelector('#pageJump');
  const pageInput = ctx.viewEl.querySelector('#pageInput');
  const zoomLabel = ctx.viewEl.querySelector('#zoomLabel');
  const zoomInBtn = ctx.viewEl.querySelector('#zoomIn');
  const zoomOutBtn = ctx.viewEl.querySelector('#zoomOut');
  const zoomFitBtn = ctx.viewEl.querySelector('#zoomFit');
  const fullscreenBtn = ctx.viewEl.querySelector('#bookFullscreen');
  const statusText = ctx.viewEl.querySelector('#bookStatusText');
  const hintEl = ctx.viewEl.querySelector('#bookHint');
  const penToggle = ctx.viewEl.querySelector('#penToggle');
  const penQuickHighlight = ctx.viewEl.querySelector('#penQuickHighlight');
  const penPanel = ctx.viewEl.querySelector('#penPanel');
  const penCollapseBtn = ctx.viewEl.querySelector('#penCollapse');
  const penDoneBtn = ctx.viewEl.querySelector('#penDone');
  const penUndoBtn = ctx.viewEl.querySelector('#penUndo');
  const penClearBtn = ctx.viewEl.querySelector('#penClear');
  const penWidthInput = ctx.viewEl.querySelector('#penWidth');
  const penWidthVal = ctx.viewEl.querySelector('#penWidthVal');
  const penFontInput = ctx.viewEl.querySelector('#penFontSize');
  const penFontVal = ctx.viewEl.querySelector('#penFontSizeVal');
  const penCustomInput = ctx.viewEl.querySelector('#penCustomText');
  const penAddTextBtn = ctx.viewEl.querySelector('#penAddText');
  const penVoiceBtn = ctx.viewEl.querySelector('#penVoiceBtn');
  const penVoiceSettingsBtn = ctx.viewEl.querySelector('#penVoiceSettingsBtn');
  const penVoiceSettingsPanel = ctx.viewEl.querySelector('#penVoiceSettings');
  const penVoiceLangSelect = ctx.viewEl.querySelector('#penVoiceLang');
  const penVoiceStatus = ctx.viewEl.querySelector('#penVoiceStatus');
  const penMicTestBtn = ctx.viewEl.querySelector('#penMicTestBtn');
  const sideToggle = ctx.viewEl.querySelector('.book-side-toggle');
  const sideFab = ctx.viewEl.querySelector('#bookSideFab');
  const scratchToggle = ctx.viewEl.querySelector('.book-scratch-toggle');
  const scratchPanel = ctx.viewEl.querySelector('#bookScratch');
  const scratchSheet = ctx.viewEl.querySelector('#scratchSheet');
  const scratchCanvas = ctx.viewEl.querySelector('#scratchCanvas');
  const scratchCtx = scratchCanvas.getContext('2d');
  const scratchTitle = ctx.viewEl.querySelector('#scratchTitle');
  const scratchStatus = ctx.viewEl.querySelector('#scratchStatus');
  const scratchUndoBtn = ctx.viewEl.querySelector('#scratchUndo');
  const scratchClearBtn = ctx.viewEl.querySelector('#scratchClear');
  const scratchWidthInput = ctx.viewEl.querySelector('#scratchWidth');
  const scratchWidthVal = ctx.viewEl.querySelector('#scratchWidthVal');
  const penViewport = ctx.viewEl.querySelector('.book-viewport');
  const lessonRulesCard = ctx.viewEl.querySelector('#lessonRulesCard');
  const lessonRulesTitle = ctx.viewEl.querySelector('#lessonRulesTitle');
  const lessonRulesList = ctx.viewEl.querySelector('#lessonRulesList');
  const lessonRulesClose = ctx.viewEl.querySelector('#lessonRulesClose');
  const lessonRulesFab = ctx.viewEl.querySelector('#lessonRulesFab');
  const dismissedRulesPages = new Set();

  // On the first page of every lesson, its rules appear in the empty space of
  // the stage (bottom-start) until the reader hides them for this session.
  function updateLessonRulesCard() {
    if (!lessonRulesCard || !lessonRulesList) return;
    const lesson = currentLessonForPage(page);
    const rules = lesson && Array.isArray(lesson.rules) ? lesson.rules : [];
    const isLessonFirstPage = Boolean(lesson && page === lesson.pages[0] && rules.length);
    if (lessonRulesTitle && lesson) {
      lessonRulesTitle.innerHTML = `${icon('layers', 15)} قوانين درس: ${esc(lesson.title)}`;
    }
    lessonRulesList.innerHTML = rules.map((rule) => `<li>${esc(rule)}</li>`).join('');
    const dismissed = dismissedRulesPages.has(page);
    lessonRulesCard.hidden = !(isLessonFirstPage && !dismissed);
    if (lessonRulesFab) lessonRulesFab.hidden = !(isLessonFirstPage && dismissed);
  }

  lessonRulesClose?.addEventListener('click', () => {
    dismissedRulesPages.add(page);
    updateLessonRulesCard();
  });
  lessonRulesFab?.addEventListener('click', () => {
    dismissedRulesPages.delete(page);
    updateLessonRulesCard();
  });

  // The drawing board docks at the top of the right column (above the lowered
  // lessons panel) on desktop so it never eats into the scratch writing area;
  // on small screens it floats over the book again so it stays reachable while
  // the scratch sheet is a hidden drawer.
  function dockPenPanel() {
    if (!penPanel || !penViewport || !layoutEl) return;
    if (window.matchMedia('(min-width: 981px)').matches) {
      if (penPanel.parentElement !== layoutEl) layoutEl.appendChild(penPanel);
      penPanel.classList.remove('is-floating');
      penPanel.classList.add('is-docked-side');
    } else {
      if (penPanel.parentElement !== penViewport) penViewport.appendChild(penPanel);
      penPanel.classList.remove('is-docked-side');
      penPanel.classList.add('is-floating');
    }
  }

  const defaultHintHtml = hintEl.innerHTML;
  const penHintHtml = `${icon('pen', 14)} لوح الرسم مفعّل: القلم للكتابة، قلم الرصاص للخط الرفيع الباهت، قلم التظليل لتظليل النص، والممحاة تمسح · اختر رقمًا أو رمزًا أو نصًا ثم اضغط الصفحة`;

  const cleanupTasks = [];

  function currentLessonForPage(n) {
    return state.lessons.find((lesson) => n >= lesson.pages[0] && n <= lesson.pages[1]) ?? null;
  }

  /* ----------------------------- ink helpers ----------------------------- */

  function pageKey(n = page) {
    return String(n);
  }

  function getPageItems(n = page) {
    return inkStore[pageKey(n)] || [];
  }

  function updateInkBadges() {
    layoutEl.querySelectorAll('.thumb-btn[data-page]').forEach((button) => {
      const n = button.dataset.page;
      button.classList.toggle('has-ink', Boolean(inkStore[n]?.length));
      button.classList.toggle('has-scratch', Boolean(scratchStore[n]?.length));
    });
  }

  function saveInkNow() {
    if (inkSaveTimer) {
      clearTimeout(inkSaveTimer);
      inkSaveTimer = 0;
    }
    inkDirty = false;
    const ok = saveStored(STORAGE.bookInk, inkStore);
    if (!ok && !storageWarned) {
      storageWarned = true;
      ctx.toast('تعذّر حفظ الكتابة: مساحة التخزين المحلية ممتلئة.', 'warn');
    } else if (ok) {
      storageWarned = false;
    }
    updateInkBadges();
  }

  function scheduleInkSave() {
    inkDirty = true;
    if (inkSaveTimer) clearTimeout(inkSaveTimer);
    inkSaveTimer = setTimeout(() => {
      inkSaveTimer = 0;
      if (inkDirty) saveInkNow();
    }, 220);
  }

  function flushInkSave() {
    if (!inkDirty) return;
    saveInkNow();
  }

  function pushUndo(n = page) {
    const key = pageKey(n);
    const stack = undoStacks.get(key) || [];
    stack.push(JSON.stringify(inkStore[key] || []));
    if (stack.length > PEN_UNDO_LIMIT) stack.shift();
    undoStacks.set(key, stack);
  }

  function recordItem(item) {
    pushUndo();
    const key = pageKey();
    const list = inkStore[key] || (inkStore[key] = []);
    list.push(item);
    saveInkNow();
    requestInkRedraw();
    updatePenUi();
  }

  function undoInk() {
    const key = pageKey();
    const stack = undoStacks.get(key);
    if (!stack || !stack.length) return;
    const snapshot = stack.pop();
    try {
      const items = normalizeInkPage(JSON.parse(snapshot));
      if (items.length) inkStore[key] = items;
      else delete inkStore[key];
    } catch {
      return;
    }
    saveInkNow();
    requestInkRedraw();
    updatePenUi();
  }

  function syncInkCanvasSize() {
    const width = img.naturalWidth || INK_BASE_WIDTH;
    const height = img.naturalHeight || INK_BASE_HEIGHT;
    if (inkCanvas.width !== width || inkCanvas.height !== height) {
      inkCanvas.width = width;
      inkCanvas.height = height;
    }
  }

  function clearInkCanvas() {
    redrawQueued = false;
    inkCtx.clearRect(0, 0, inkCanvas.width, inkCanvas.height);
  }

  function toolStyle(item) {
    return PEN_TOOL_STYLES[item?.tool] || PEN_TOOL_STYLES.pen;
  }

  function inkWidthOf(item) {
    return (item?.width || PEN_DEFAULT_WIDTH) * toolStyle(item).widthScale;
  }

  function applyInkStyle(g, item, scale) {
    const style = toolStyle(item);
    g.globalAlpha = style.alpha;
    g.lineCap = style.cap;
    g.lineJoin = style.join;
    g.strokeStyle = item.color;
    g.fillStyle = item.color;
    g.lineWidth = Math.max(1, (item.width || PEN_DEFAULT_WIDTH) * style.widthScale * scale);
  }

  function drawInkItem(g, item, W, H, scale) {
    if (!item) return;
    g.save();
    if (item.kind === 'ink') {
      applyInkStyle(g, item, scale);
      const pts = item.points;
      if (pts.length === 1) {
        g.beginPath();
        g.arc(pts[0][0] * W, pts[0][1] * H, Math.max(g.lineWidth / 2, 1), 0, Math.PI * 2);
        g.fill();
      } else if (pts.length === 2) {
        g.beginPath();
        g.moveTo(pts[0][0] * W, pts[0][1] * H);
        g.lineTo(pts[1][0] * W, pts[1][1] * H);
        g.stroke();
      } else {
        g.beginPath();
        g.moveTo(pts[0][0] * W, pts[0][1] * H);
        for (let i = 1; i < pts.length - 1; i += 1) {
          const midX = ((pts[i][0] + pts[i + 1][0]) / 2) * W;
          const midY = ((pts[i][1] + pts[i + 1][1]) / 2) * H;
          g.quadraticCurveTo(pts[i][0] * W, pts[i][1] * H, midX, midY);
        }
        const last = pts[pts.length - 1];
        g.lineTo(last[0] * W, last[1] * H);
        g.stroke();
      }
    } else if (item.kind === 'shape') {
      applyInkStyle(g, item, scale);
      const x1 = item.x1 * W;
      const y1 = item.y1 * H;
      const x2 = item.x2 * W;
      const y2 = item.y2 * H;
      const left = Math.min(x1, x2);
      const right = Math.max(x1, x2);
      const top = Math.min(y1, y2);
      const bottom = Math.max(y1, y2);
      const cx = (x1 + x2) / 2;
      const cy = (y1 + y2) / 2;

      switch (item.shape) {
        case 'line':
          g.beginPath();
          g.moveTo(x1, y1);
          g.lineTo(x2, y2);
          g.stroke();
          break;
        case 'arrow': {
          g.beginPath();
          g.moveTo(x1, y1);
          g.lineTo(x2, y2);
          g.stroke();
          const angle = Math.atan2(y2 - y1, x2 - x1);
          const head = Math.max(11 * scale, g.lineWidth * 3.4);
          const spread = Math.PI / 7;
          g.beginPath();
          g.moveTo(x2, y2);
          g.lineTo(x2 - head * Math.cos(angle - spread), y2 - head * Math.sin(angle - spread));
          g.moveTo(x2, y2);
          g.lineTo(x2 - head * Math.cos(angle + spread), y2 - head * Math.sin(angle + spread));
          g.stroke();
          break;
        }
        case 'rect':
          g.strokeRect(left, top, right - left, bottom - top);
          break;
        case 'ellipse': {
          const rx = (right - left) / 2;
          const ry = (bottom - top) / 2;
          if (rx > 0.5 || ry > 0.5) {
            g.beginPath();
            g.ellipse(cx, cy, Math.max(rx, 0.5), Math.max(ry, 0.5), 0, 0, Math.PI * 2);
            g.stroke();
          }
          break;
        }
        case 'triangle':
          g.beginPath();
          g.moveTo(cx, top);
          g.lineTo(right, bottom);
          g.lineTo(left, bottom);
          g.closePath();
          g.stroke();
          break;
        case 'diamond':
          g.beginPath();
          g.moveTo(cx, top);
          g.lineTo(right, cy);
          g.lineTo(cx, bottom);
          g.lineTo(left, cy);
          g.closePath();
          g.stroke();
          break;
        case 'star': {
          const rx = (right - left) / 2;
          const ry = (bottom - top) / 2;
          g.beginPath();
          for (let i = 0; i < 10; i += 1) {
            const radius = i % 2 === 0 ? 1 : 0.45;
            const angle = -Math.PI / 2 + (i * Math.PI) / 5;
            const px = cx + rx * radius * Math.cos(angle);
            const py = cy + ry * radius * Math.sin(angle);
            if (i === 0) g.moveTo(px, py);
            else g.lineTo(px, py);
          }
          g.closePath();
          g.stroke();
          break;
        }
        default:
          break;
      }
    } else if (item.kind === 'text') {
      const fontPx = item.size * scale;
      g.fillStyle = item.color;
      g.font = `700 ${fontPx}px Almarai, "Segoe UI", Tahoma, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.direction = 'rtl';
      g.fillText(item.text, item.x * W, item.y * H);
    }
    g.restore();
  }

  function redrawInk() {
    const W = inkCanvas.width;
    const H = inkCanvas.height;
    if (!W || !H) return;
    inkCtx.clearRect(0, 0, W, H);
    if (!img.classList.contains('is-loaded') || img.dataset.page !== String(page)) return;
    const scale = W / INK_BASE_WIDTH;
    const items = getPageItems();
    for (const item of items) drawInkItem(inkCtx, item, W, H, scale);
    if (draftItem) drawInkItem(inkCtx, draftItem, W, H, scale);
  }

  function requestInkRedraw() {
    if (redrawQueued) return;
    redrawQueued = true;
    requestAnimationFrame(() => {
      if (!redrawQueued) return;
      redrawQueued = false;
      redrawInk();
    });
  }

  /* --------------------------- scratch paper --------------------------- */

  function getScratchItems(n = page) {
    return scratchStore[pageKey(n)] || [];
  }

  function saveScratchNow() {
    if (scratchSaveTimer) {
      clearTimeout(scratchSaveTimer);
      scratchSaveTimer = 0;
    }
    scratchDirty = false;
    const ok = saveStored(STORAGE.bookScratch, scratchStore);
    if (!ok && !scratchStorageWarned) {
      scratchStorageWarned = true;
      ctx.toast('تعذّر حفظ المسودة: مساحة التخزين المحلية ممتلئة.', 'warn');
    } else if (ok) {
      scratchStorageWarned = false;
    }
    updateInkBadges();
  }

  function scheduleScratchSave() {
    scratchDirty = true;
    if (scratchSaveTimer) clearTimeout(scratchSaveTimer);
    scratchSaveTimer = setTimeout(() => {
      scratchSaveTimer = 0;
      if (scratchDirty) saveScratchNow();
    }, 220);
  }

  function flushScratchSave() {
    if (!scratchDirty) return;
    saveScratchNow();
  }

  function pushScratchUndo(n = page) {
    const key = pageKey(n);
    const stack = scratchUndoStacks.get(key) || [];
    stack.push(JSON.stringify(scratchStore[key] || []));
    if (stack.length > SCRATCH_UNDO_LIMIT) stack.shift();
    scratchUndoStacks.set(key, stack);
  }

  function commitScratchItem(item) {
    pushScratchUndo();
    const key = pageKey();
    const list = scratchStore[key] || (scratchStore[key] = []);
    if (list.length >= SCRATCH_MAX_ITEMS_PER_PAGE) {
      list.splice(0, list.length - SCRATCH_MAX_ITEMS_PER_PAGE + 1);
    }
    list.push(item);
    saveScratchNow();
    requestScratchRedraw();
    updateScratchUi();
  }

  function undoScratch() {
    const key = pageKey();
    const stack = scratchUndoStacks.get(key);
    if (!stack || !stack.length) return;
    const snapshot = stack.pop();
    try {
      const items = normalizeScratchPage(JSON.parse(snapshot));
      if (items.length) scratchStore[key] = items;
      else delete scratchStore[key];
    } catch {
      return;
    }
    saveScratchNow();
    requestScratchRedraw();
    updateScratchUi();
  }

  function drawScratchItem(g, item, W, H) {
    if (!item) return;
    if (item.kind === 'text') {
      g.save();
      const fontPx = Math.max(10, (item.size || PEN_DEFAULT_FONT) * (W / INK_BASE_WIDTH));
      g.fillStyle = item.color;
      g.font = `700 ${fontPx}px Almarai, "Segoe UI", Tahoma, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.direction = 'rtl';
      g.fillText(item.text, item.x * W, item.y * H);
      g.restore();
      return;
    }
    const pts = item.points;
    if (!Array.isArray(pts) || !pts.length) return;
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = item.color;
    g.fillStyle = item.color;
    const lineWidth = Math.max(1, ((item.width || SCRATCH_DEFAULT_WIDTH) * W) / SCRATCH_BASE_WIDTH);
    g.lineWidth = lineWidth;
    if (pts.length === 1) {
      g.beginPath();
      g.arc(pts[0][0] * W, pts[0][1] * H, Math.max(lineWidth / 2, 1), 0, Math.PI * 2);
      g.fill();
    } else if (pts.length === 2) {
      g.beginPath();
      g.moveTo(pts[0][0] * W, pts[0][1] * H);
      g.lineTo(pts[1][0] * W, pts[1][1] * H);
      g.stroke();
    } else {
      g.beginPath();
      g.moveTo(pts[0][0] * W, pts[0][1] * H);
      for (let i = 1; i < pts.length - 1; i += 1) {
        const midX = ((pts[i][0] + pts[i + 1][0]) / 2) * W;
        const midY = ((pts[i][1] + pts[i + 1][1]) / 2) * H;
        g.quadraticCurveTo(pts[i][0] * W, pts[i][1] * H, midX, midY);
      }
      const last = pts[pts.length - 1];
      g.lineTo(last[0] * W, last[1] * H);
      g.stroke();
    }
    g.restore();
  }

  function syncScratchCanvasSize() {
    const rect = scratchSheet.getBoundingClientRect();
    const w = Math.floor(rect.width);
    const h = Math.floor(rect.height);
    if (w < 32 || h < 32) return false;
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    const bw = Math.round(w * dpr);
    const bh = Math.round(h * dpr);
    if (scratchCanvas.width !== bw || scratchCanvas.height !== bh) {
      scratchCanvas.width = bw;
      scratchCanvas.height = bh;
    }
    scratchCanvasW = w;
    scratchCanvasH = h;
    scratchDpr = dpr;
    scratchCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return true;
  }

  function redrawScratch() {
    scratchRedrawQueued = false;
    if (scratchDisposed) return;
    if (!syncScratchCanvasSize()) return;
    const W = scratchCanvasW;
    const H = scratchCanvasH;
    scratchCtx.clearRect(0, 0, W, H);
    for (const item of getScratchItems()) drawScratchItem(scratchCtx, item, W, H);
    if (scratchDraft) drawScratchItem(scratchCtx, scratchDraft, W, H);
  }

  function requestScratchRedraw() {
    if (scratchRedrawQueued || scratchDisposed) return;
    scratchRedrawQueued = true;
    scratchRaf = requestAnimationFrame(() => {
      scratchRaf = 0;
      if (!scratchRedrawQueued) return;
      redrawScratch();
    });
  }

  function scratchPointAt(event) {
    const rect = scratchCanvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: 0, y: 0 };
    return {
      x: clamp((event.clientX - rect.left) / rect.width, 0, 1),
      y: clamp((event.clientY - rect.top) / rect.height, 0, 1),
    };
  }

  function scratchItemHitTest(item, point) {
    const W = scratchCanvasW || SCRATCH_BASE_WIDTH;
    const H = scratchCanvasH || SCRATCH_BASE_WIDTH;
    const px = point.x * W;
    const py = point.y * H;
    if (item.kind === 'text') {
      const fontPx = Math.max(10, ((item.size || PEN_DEFAULT_FONT) * W) / INK_BASE_WIDTH);
      scratchCtx.save();
      scratchCtx.font = `700 ${fontPx}px Almarai, "Segoe UI", Tahoma, sans-serif`;
      const textWidth = scratchCtx.measureText(item.text).width;
      scratchCtx.restore();
      const cx = item.x * W;
      const cy = item.y * H;
      return Math.abs(px - cx) <= textWidth / 2 + 10 && Math.abs(py - cy) <= fontPx * 0.55 + 10;
    }
    const lineWidth = Math.max(1, ((item.width || SCRATCH_DEFAULT_WIDTH) * W) / SCRATCH_BASE_WIDTH);
    const tolerance = 8 + lineWidth * 0.9;
    if (item.kind === 'text') {
      const fontPx = Math.max(10, (item.size || PEN_DEFAULT_FONT) * (W / INK_BASE_WIDTH));
      scratchCtx.save();
      scratchCtx.font = `700 ${fontPx}px Almarai, "Segoe UI", Tahoma, sans-serif`;
      const textWidth = scratchCtx.measureText(item.text).width;
      scratchCtx.restore();
      return (
        Math.abs(px - item.x * W) <= textWidth / 2 + 6 &&
        Math.abs(py - item.y * H) <= fontPx * 0.55 + 6
      );
    }
    const pts = item.points;
    if (!Array.isArray(pts) || !pts.length) return false;
    if (pts.length === 1) return Math.hypot(px - pts[0][0] * W, py - pts[0][1] * H) <= tolerance + lineWidth / 2;
    for (let i = 0; i < pts.length - 1; i += 1) {
      if (
        distPointToSegment(
          px,
          py,
          pts[i][0] * W,
          pts[i][1] * H,
          pts[i + 1][0] * W,
          pts[i + 1][1] * H,
        ) <= tolerance
      ) {
        return true;
      }
    }
    return false;
  }

  function eraseScratchAtPoint(point) {
    const key = pageKey();
    const list = scratchStore[key];
    if (!list || !list.length) return;
    const hits = [];
    for (let i = list.length - 1; i >= 0; i -= 1) {
      if (scratchItemHitTest(list[i], point)) hits.push(i);
    }
    if (!hits.length) return;
    if (!scratchErasePushed) {
      pushScratchUndo();
      scratchErasePushed = true;
    }
    for (const index of hits) list.splice(index, 1);
    if (!list.length) delete scratchStore[key];
    scheduleScratchSave();
    requestScratchRedraw();
    updateScratchUi();
  }

  function updateScratchUi() {
    const key = pageKey();
    const items = getScratchItems();
    const hasItems = items.length > 0;
    const stack = scratchUndoStacks.get(key);
    const canUndo = Boolean(stack && stack.length);

    scratchTitle.textContent = `مسودة صفحة ${page}`;
    scratchCanvas.setAttribute('aria-label', `ورقة مسودة صفحة ${page}`);
    scratchPanel.classList.toggle('has-items', hasItems);
    scratchPanel.classList.toggle('scratch-tool-eraser', scratchTool === 'eraser');
    if (!scratchDrawingPointerId) scratchSheet.classList.remove('is-drawing');
    scratchUndoBtn.disabled = !canUndo;
    scratchClearBtn.disabled = !hasItems;
    scratchStatus.textContent =
      hasItems || canUndo
        ? `مسودة الصفحة ${page} · محفوظة لهذه الصفحة فقط وتُحفظ تلقائيًا`
        : 'تُحفظ تلقائيًا لكل صفحة على هذا الجهاز';

    scratchPanel.querySelectorAll('[data-scratch-color]').forEach((button) => {
      const active = button.dataset.scratchColor === scratchColor;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    scratchPanel.querySelectorAll('[data-scratch-tool]').forEach((button) => {
      const active = button.dataset.scratchTool === scratchTool;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    scratchWidthInput.value = String(scratchWidth);
    scratchWidthVal.textContent = String(scratchWidth);
    scratchToggle.classList.toggle('is-active', scratchOpen);
    scratchToggle.setAttribute('aria-expanded', String(scratchOpen));
  }

  function releaseScratchCapture(pointerId) {
    try {
      scratchCanvas.releasePointerCapture(pointerId);
    } catch {
      // Ignore capture release failures.
    }
  }

  function cancelScratchDrawing() {
    if (scratchDrawingPointerId !== null) {
      releaseScratchCapture(scratchDrawingPointerId);
      scratchDrawingPointerId = null;
    }
    scratchDraft = null;
    scratchErasing = false;
    scratchErasePushed = false;
    scratchLastErasePoint = null;
    scratchSheet.classList.remove('is-drawing');
    flushScratchSave();
    requestScratchRedraw();
  }

  function endScratchPointer(event, cancelled) {
    if (scratchDrawingPointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    const wasErasing = scratchErasing;
    scratchDrawingPointerId = null;
    scratchErasing = false;
    releaseScratchCapture(event.pointerId);
    scratchSheet.classList.remove('is-drawing');

    if (wasErasing) {
      const hadChanges = scratchErasePushed;
      scratchErasePushed = false;
      scratchLastErasePoint = null;
      if (hadChanges) {
        flushScratchSave();
        updateScratchUi();
      }
      return;
    }

    if (!scratchDraft) return;
    if (cancelled && scratchDraft.points.length < 2) {
      scratchDraft = null;
      requestScratchRedraw();
      return;
    }
    const item = normalizeScratchItem(scratchDraft);
    scratchDraft = null;
    if (item) commitScratchItem(item);
    else requestScratchRedraw();
  }

  function itemHitTest(item, point) {
    const W = inkCanvas.width || INK_BASE_WIDTH;
    const H = inkCanvas.height || INK_BASE_HEIGHT;
    const px = point.x * W;
    const py = point.y * H;
    const scale = W / INK_BASE_WIDTH;

    if (item.kind === 'ink') {
      const tolerance = (9 + inkWidthOf(item) * 0.9) * scale;
      const pts = item.points;
      if (pts.length === 1) {
        return Math.hypot(px - pts[0][0] * W, py - pts[0][1] * H) <= tolerance + 2 * scale;
      }
      for (let i = 0; i < pts.length - 1; i += 1) {
        if (
          distPointToSegment(
            px,
            py,
            pts[i][0] * W,
            pts[i][1] * H,
            pts[i + 1][0] * W,
            pts[i + 1][1] * H,
          ) <= tolerance
        ) {
          return true;
        }
      }
      return false;
    }

    if (item.kind === 'shape') {
      const tolerance = (11 + (item.width || PEN_DEFAULT_WIDTH) * 0.9) * scale;
      for (const segment of shapeOutlineSegments(item, W, H)) {
        if (distPointToSegment(px, py, segment[0], segment[1], segment[2], segment[3]) <= tolerance) return true;
      }
      return false;
    }

    if (item.kind === 'text') {
      const fontPx = item.size * scale;
      inkCtx.save();
      inkCtx.font = `700 ${fontPx}px Almarai, "Segoe UI", Tahoma, sans-serif`;
      const width = inkCtx.measureText(item.text).width;
      inkCtx.restore();
      const height = fontPx * 0.95;
      const cx = item.x * W;
      const cy = item.y * H;
      return Math.abs(px - cx) <= width / 2 + 5 * scale && Math.abs(py - cy) <= height / 2 + 5 * scale;
    }

    return false;
  }

  function eventPoint(event) {
    const rect = inkCanvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: 0, y: 0 };
    return {
      x: clamp((event.clientX - rect.left) / rect.width, 0, 1),
      y: clamp((event.clientY - rect.top) / rect.height, 0, 1),
    };
  }

  function cancelActiveDrawing() {
    if (drawingPointerId !== null) {
      try {
        inkCanvas.releasePointerCapture(drawingPointerId);
      } catch {
        // Ignore capture release failures.
      }
      drawingPointerId = null;
    }
    draftItem = null;
    erasing = false;
    erasePushed = false;
    lastErasePoint = null;
    flushInkSave();
    requestInkRedraw();
  }

  function eraseAtPoint(point) {
    const key = pageKey();
    const list = inkStore[key];
    if (!list || !list.length) return;
    const hits = [];
    for (let i = list.length - 1; i >= 0; i -= 1) {
      if (itemHitTest(list[i], point)) hits.push(i);
    }
    if (!hits.length) return;
    if (!erasePushed) {
      pushUndo();
      erasePushed = true;
    }
    for (const index of hits) list.splice(index, 1);
    if (!list.length) delete inkStore[key];
    scheduleInkSave();
    requestInkRedraw();
    updatePenUi();
  }

  function updatePenUi() {
    const key = pageKey();
    const items = getPageItems();
    const hasItems = items.length > 0;
    const undoStack = undoStacks.get(key);
    const canUndo = Boolean(undoStack && undoStack.length);

    penToggle.classList.toggle('is-active', penMode);
    penToggle.setAttribute('aria-pressed', String(penMode));
    penToggle.setAttribute('aria-expanded', String(penMode));
    if (penQuickHighlight) {
      const highlightOn = penMode && penTool === 'highlighter';
      penQuickHighlight.classList.toggle('is-active', highlightOn);
      penQuickHighlight.setAttribute('aria-pressed', String(highlightOn));
    }
    penPanel.hidden = !penMode;
    penPanel.classList.toggle('is-collapsed', panelCollapsed);
    const collapseLabel = panelCollapsed ? 'توسيع لوح الرسم' : 'طي اللوحة والرسم على الصفحة';
    penCollapseBtn.title = collapseLabel;
    penCollapseBtn.setAttribute('aria-label', collapseLabel);
    penCollapseBtn.setAttribute('aria-expanded', String(!panelCollapsed));
    layoutEl.classList.toggle('pen-mode', penMode);
    layoutEl.classList.toggle('pen-tool-eraser', penMode && penTool === 'eraser');
    layoutEl.classList.toggle('pen-tool-symbol', penMode && penTool === 'symbol');

    penUndoBtn.disabled = !canUndo;
    penClearBtn.disabled = !hasItems;

    layoutEl.querySelectorAll('[data-pen-tool]').forEach((button) => {
      const isActive = button.dataset.penTool === penTool;
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-pressed', String(isActive));
    });

    layoutEl.querySelectorAll('[data-pen-shape]').forEach((button) => {
      const isActive = penTool === 'shape' && pendingShape === button.dataset.penShape;
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-pressed', String(isActive));
    });

    layoutEl.querySelectorAll('[data-pen-symbol]').forEach((button) => {
      const isActive = penTool === 'symbol' && pendingSymbol === button.dataset.penSymbol;
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-pressed', String(isActive));
    });

    layoutEl.querySelectorAll('[data-pen-number]').forEach((button) => {
      const isActive = penTool === 'symbol' && pendingSymbol === button.dataset.penNumber;
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-pressed', String(isActive));
    });

    layoutEl.querySelectorAll('[data-pen-color]').forEach((button) => {
      const isActive = button.dataset.penColor === penColor;
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-pressed', String(isActive));
    });

    const isCustomPending =
      penTool === 'symbol' &&
      Boolean(pendingSymbol) &&
      !PEN_SYMBOL_SET.has(pendingSymbol) &&
      !PEN_NUMBER_SET.has(pendingSymbol);
    penAddTextBtn.classList.toggle('is-active', isCustomPending);
    penAddTextBtn.setAttribute('aria-pressed', String(isCustomPending));

    penWidthInput.value = String(penWidth);
    penWidthVal.textContent = String(penWidth);
    penFontInput.value = String(penFontSize);
    penFontVal.textContent = String(penFontSize);
    hintEl.innerHTML = penMode ? penHintHtml : defaultHintHtml;
    updateStatusText();
  }

  function selectPenTool(tool) {
    cancelActiveDrawing();
    if (tool === 'eraser' || PEN_TOOL_SET.has(tool)) {
      penTool = tool;
      pendingShape = null;
      pendingSymbol = null;
      // Each tool starts with its own natural colour (still changeable).
      if (tool === 'pencil') penColor = PENCIL_DEFAULT_COLOR;
      else if (tool === 'highlighter') penColor = HIGHLIGHTER_DEFAULT_COLOR;
    }
    updatePenUi();
  }

  function selectShape(shape) {
    if (!PEN_SHAPE_SET.has(shape)) return;
    cancelActiveDrawing();
    penTool = 'shape';
    pendingShape = shape;
    pendingSymbol = null;
    updatePenUi();
  }

  function selectSymbol(symbol) {
    const clean = String(symbol || '').trim().slice(0, 24);
    if (!clean) return;
    cancelActiveDrawing();
    penTool = 'symbol';
    pendingSymbol = clean;
    pendingShape = null;
    updatePenUi();
  }

  function refreshScratchSizeSoon() {
    requestAnimationFrame(() => {
      syncScratchCanvasSize();
      requestScratchRedraw();
    });
  }

  function setPenMode(open) {
    const next = Boolean(open);
    if (next === penMode) {
      if (next) updatePenUi();
      return;
    }
    cancelActiveDrawing();
    penMode = next;
    panelCollapsed = false;
    if (!penMode) {
      penTool = 'pen';
      pendingShape = null;
      pendingSymbol = null;
      stopPenRecognition();
    }
    updatePenUi();
    refreshScratchSizeSoon();
  }

  function togglePanelCollapsed() {
    if (!penMode) return;
    cancelActiveDrawing();
    panelCollapsed = !panelCollapsed;
    updatePenUi();
    refreshScratchSizeSoon();
  }

  function placeText(text, point) {
    const item = normalizeInkItem({
      kind: 'text',
      text,
      color: penColor,
      size: penFontSize,
      x: point.x,
      y: point.y,
    });
    if (item) recordItem(item);
  }

  function placeTextOnScratch(text, point) {
    const item = normalizeScratchItem({
      kind: 'text',
      text,
      color: penColor,
      size: penFontSize,
      x: point.x,
      y: point.y,
    });
    if (!item) return false;
    commitScratchItem(item);
    return true;
  }

  function updateHash() {
    const target = `#/book/${page}`;
    if (location.hash !== target) {
      try {
        history.replaceState(null, '', target);
      } catch {
        // Ignore history failures (e.g. sandboxed contexts).
      }
    }
  }

  function updateSidebarActive() {
    layoutEl.querySelectorAll('.side-lesson').forEach((button) => {
      const start = Number(button.dataset.start);
      const end = Number(button.dataset.end);
      button.classList.toggle('active', page >= start && page <= end);
    });
    const activeThumb = layoutEl.querySelector(`.thumb-btn[data-page="${page}"]`);
    layoutEl.querySelectorAll('.thumb-btn.active').forEach((button) => {
      if (button !== activeThumb) button.classList.remove('active');
    });
    const pagesVisible = !layoutEl.querySelector('[data-side-panel="pages"]')?.hidden;
    const lessonsVisible = !layoutEl.querySelector('[data-side-panel="lessons"]')?.hidden;
    if (pagesVisible && activeThumb) {
      activeThumb.classList.add('active');
      revealInSidebar(activeThumb);
    } else if (lessonsVisible) {
      const activeLesson = layoutEl.querySelector('.side-lesson.active');
      if (activeLesson) revealInSidebar(activeLesson);
    }
  }

  function revealInSidebar(element) {
    if (!sideBody || !element) return;
    const bodyRect = sideBody.getBoundingClientRect();
    const elRect = element.getBoundingClientRect();
    if (!bodyRect.height) return;
    if (elRect.top < bodyRect.top + 8) {
      sideBody.scrollTop -= bodyRect.top + 8 - elRect.top;
    } else if (elRect.bottom > bodyRect.bottom - 8) {
      sideBody.scrollTop += elRect.bottom - (bodyRect.bottom - 8);
    }
  }

  function applyZoom(center = false) {
    if (!img.naturalWidth || !img.naturalHeight) return;
    const availW = Math.max(160, stage.clientWidth - 36);
    const availH = Math.max(160, stage.clientHeight - 36);
    const fitScale = Math.min(availW / img.naturalWidth, availH / img.naturalHeight);
    const displayW = Math.max(80, Math.round(img.naturalWidth * fitScale * zoom));
    const displayH = Math.max(80, Math.round(img.naturalHeight * fitScale * zoom));
    img.style.width = `${displayW}px`;
    img.style.height = `${displayH}px`;
    wrap.style.width = `${Math.max(stage.clientWidth, displayW + 36)}px`;
    wrap.style.height = `${Math.max(stage.clientHeight, displayH + 36)}px`;
    const label = `${Math.round(zoom * 100)}%`;
    zoomLabel.textContent = label;
    zoomLabel.setAttribute('aria-label', `نسبة التكبير ${label}، اضغط للملاءمة`);
    zoomOutBtn.disabled = zoom <= 0.5001;
    zoomInBtn.disabled = zoom >= 2.9999;
    if (zoom <= 1.001) {
      stage.scrollLeft = 0;
      stage.scrollTop = 0;
    } else if (center) {
      stage.scrollLeft = Math.max(0, Math.round((wrap.offsetWidth - stage.clientWidth) / 2));
      stage.scrollTop = 0;
    }
  }

  function setZoom(next, center = true) {
    const clamped = clamp(Math.round(next * 100) / 100, 0.5, 3);
    if (clamped === zoom) return;
    zoom = clamped;
    applyZoom(center);
  }

  function updateStatusText() {
    const lesson = currentLessonForPage(page);
    const base = lesson ? `${lesson.title} · صفحة ${page} من ${BOOK_PAGES}` : `صفحة ${page} من ${BOOK_PAGES}`;
    statusText.textContent = `${base}${getPageItems().length ? ' · عليها كتابة' : ''}`;
  }

  function updateToolbar() {
    pageInput.value = String(page);
    prevBtn.disabled = page <= 1;
    nextBtn.disabled = page >= BOOK_PAGES;
    updateStatusText();
    updateSidebarActive();
  }

  function preloadAdjacent() {
    for (const n of [page + 1, page - 1]) {
      if (n >= 1 && n <= BOOK_PAGES) {
        const preloader = new Image();
        preloader.src = `book/pages/${n}.jpg`;
      }
    }
  }

  function goToPage(target, options = {}) {
    const next = clamp(Math.round(Number(target) || 1), 1, BOOK_PAGES);
    if (next !== page) {
      cancelActiveDrawing();
      cancelScratchDrawing();
    }
    page = next;
    if (options.updateHash !== false) updateHash();
    state.progress.bookPage = page;
    ctx.saveProgress();
    updateToolbar();
    updateLessonRulesCard();
    updatePenUi();
    updateScratchUi();
    requestScratchRedraw();
    preloadAdjacent();

    // Clicking the already displayed page should not reload the image or reset zoom/scroll.
    if (!options.retry && img.dataset.page === String(page) && img.complete && img.naturalWidth > 0) {
      loading = false;
      loader.hidden = true;
      errorBox.hidden = true;
      img.classList.add('is-loaded');
      sheet.classList.add('is-loaded');
      syncInkCanvasSize();
      redrawInk();
      applyZoom(false);
      return;
    }

    loading = true;
    retrySerial += 1;
    const attempt = retrySerial;
    errorBox.hidden = true;
    loader.hidden = false;
    sheet.classList.remove('is-loaded');
    clearInkCanvas();
    img.classList.remove('is-loaded');
    img.dataset.page = '';
    img.alt = `صفحة ${page} من كتاب العلوم للصف الثالث المتوسط`;
    stage.scrollLeft = 0;
    stage.scrollTop = 0;

    const src = options.retry ? `book/pages/${page}.jpg?retry=${Date.now()}` : `book/pages/${page}.jpg`;
    const finishLoad = () => {
      if (attempt !== retrySerial) return;
      loading = false;
      loader.hidden = true;
      errorBox.hidden = true;
      img.dataset.page = String(page);
      img.classList.add('is-loaded');
      sheet.classList.add('is-loaded');
      syncInkCanvasSize();
      applyZoom(false);
      redrawInk();
      if (zoom > 1.001) {
        stage.scrollLeft = Math.max(0, Math.round((wrap.offsetWidth - stage.clientWidth) / 2));
        stage.scrollTop = 0;
      }
    };
    img.onload = finishLoad;
    img.onerror = () => {
      if (attempt !== retrySerial) return;
      loading = false;
      loader.hidden = true;
      errorBox.hidden = false;
      sheet.classList.remove('is-loaded');
      clearInkCanvas();
      img.classList.remove('is-loaded');
    };
    img.src = src;
  }

  function openSide(open) {
    sideOpen = Boolean(open);
    layoutEl.classList.toggle('side-open', sideOpen);
    sideToggle.setAttribute('aria-expanded', String(sideOpen));
    if (sideOpen) {
      scratchOpen = false;
      layoutEl.classList.remove('scratch-open');
      scratchToggle.setAttribute('aria-expanded', 'false');
      scratchToggle.classList.remove('is-active');
    }
  }

  function openScratch(open) {
    scratchOpen = Boolean(open);
    layoutEl.classList.toggle('scratch-open', scratchOpen);
    if (scratchOpen) {
      sideOpen = false;
      layoutEl.classList.remove('side-open');
      sideToggle.setAttribute('aria-expanded', 'false');
    }
    updateScratchUi();
    if (scratchOpen) {
      requestAnimationFrame(() => {
        syncScratchCanvasSize();
        requestScratchRedraw();
      });
    }
  }

  function setSideCollapsed(collapsed) {
    const next = Boolean(collapsed);
    layoutEl.classList.toggle('side-collapsed', next);
    if (next) {
      sideOpen = false;
      layoutEl.classList.remove('side-open');
      sideToggle.setAttribute('aria-expanded', 'false');
    }
    sideFab.setAttribute('aria-expanded', String(!next));
    requestAnimationFrame(() => {
      applyZoom(false);
      if (next) sideFab.focus({ preventScroll: true });
      else layoutEl.querySelector('.side-tab.active')?.focus({ preventScroll: true });
    });
  }

  function setSideTab(tab) {
    lastSideTab = tab === 'pages' ? 'pages' : 'lessons';
    layoutEl.querySelectorAll('[data-side-tab]').forEach((button) => {
      const active = button.dataset.sideTab === lastSideTab;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
    });
    layoutEl.querySelectorAll('[data-side-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.sidePanel !== lastSideTab;
    });
    sideBody.scrollTop = 0;
    updateSidebarActive();
  }

  /* ----------------------------- events ----------------------------- */

  layoutEl.addEventListener('click', (event) => {
    const action = event.target.closest('[data-action]');
    if (action) {
      const name = action.dataset.action;
      if (name === 'toggle-side') {
        openSide(!sideOpen);
        return;
      }
      if (name === 'close-side') {
        openSide(false);
        openScratch(false);
        return;
      }
      if (name === 'collapse-side') {
        setSideCollapsed(true);
        return;
      }
      if (name === 'expand-side') {
        setSideCollapsed(false);
        return;
      }
      if (name === 'toggle-scratch') {
        openScratch(!scratchOpen);
        return;
      }
      if (name === 'close-scratch') {
        openScratch(false);
        return;
      }
    }

    const tabButton = event.target.closest('[data-side-tab]');
    if (tabButton) {
      setSideTab(tabButton.dataset.sideTab);
      return;
    }

    const jumpButton = event.target.closest('[data-jump-page]');
    if (jumpButton) {
      goToPage(Number(jumpButton.dataset.jumpPage));
      if (window.matchMedia('(max-width: 980px)').matches) openSide(false);
      return;
    }

    const thumbButton = event.target.closest('.thumb-btn[data-page]');
    if (thumbButton) {
      goToPage(Number(thumbButton.dataset.page));
      if (window.matchMedia('(max-width: 980px)').matches) openSide(false);
    }
  });

  prevBtn.addEventListener('click', () => goToPage(page - 1));
  nextBtn.addEventListener('click', () => goToPage(page + 1));

  pageForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = Number.parseInt(pageInput.value, 10);
    if (!Number.isFinite(value)) {
      pageInput.value = String(page);
      ctx.toast('أدخل رقم صفحة صحيحًا بين 1 و217.', 'warn');
      pageInput.focus();
      return;
    }
    goToPage(value);
    pageInput.blur();
  });

  pageInput.addEventListener('blur', () => {
    pageInput.value = String(page);
  });

  zoomInBtn.addEventListener('click', () => setZoom(zoom + 0.25));
  zoomOutBtn.addEventListener('click', () => setZoom(zoom - 0.25));
  zoomFitBtn.addEventListener('click', () => setZoom(1));
  zoomLabel.addEventListener('click', () => setZoom(1));

  retryBtn.addEventListener('click', () => goToPage(page, { retry: true }));

  stage.addEventListener(
    'wheel',
    (event) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      if (event.deltaY < 0) setZoom(zoom + 0.25);
      else setZoom(zoom - 0.25);
    },
    { passive: false },
  );

  let pointerStart = null;
  stage.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse') return;
    pointerStart = { x: event.clientX, y: event.clientY, id: event.pointerId };
  });
  const endPointer = (event) => {
    if (!pointerStart || event.pointerId !== pointerStart.id) return;
    const dx = event.clientX - pointerStart.x;
    const dy = event.clientY - pointerStart.y;
    pointerStart = null;
    if (zoom > 1.001) return;
    if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0) goToPage(page + 1);
      else goToPage(page - 1);
    }
  };
  stage.addEventListener('pointerup', endPointer);
  stage.addEventListener('pointercancel', () => {
    pointerStart = null;
  });

  /* ----------------------------- pen board events ----------------------------- */

  penToggle.addEventListener('click', () => {
    setPenMode(!penMode);
  });

  penQuickHighlight?.addEventListener('click', () => {
    if (penMode && penTool === 'highlighter') {
      selectPenTool('pen');
      return;
    }
    if (!penMode) setPenMode(true);
    selectPenTool('highlighter');
    penQuickHighlight.blur();
  });

  penCollapseBtn.addEventListener('click', () => {
    togglePanelCollapsed();
  });

  penDoneBtn.addEventListener('click', () => {
    setPenMode(false);
    penToggle.focus();
  });

  penUndoBtn.addEventListener('click', () => undoInk());

  penClearBtn.addEventListener('click', async () => {
    const key = pageKey();
    if (!inkStore[key]?.length) return;
    const targetPage = page;
    const confirmed = await ctx.confirm({
      title: `مسح كتابة الصفحة ${targetPage}؟`,
      message: '<p>سيتم حذف جميع الخطوط والأشكال والنصوص التي أضفتها على هذه الصفحة فقط.</p><p>يمكنك التراجع مباشرة بعد المسح إذا غيّرت رأيك.</p>',
      confirmText: 'مسح الصفحة',
      cancelText: 'إلغاء',
      danger: true,
    });
    if (!confirmed || page !== targetPage || !inkStore[key]?.length) return;
    pushUndo();
    delete inkStore[key];
    saveInkNow();
    requestInkRedraw();
    updatePenUi();
    ctx.toast('تم مسح كتابة الصفحة.', 'success');
  });

  penWidthInput.addEventListener('input', () => {
    penWidth = clamp(Math.round(Number(penWidthInput.value) || PEN_DEFAULT_WIDTH), 1, 20);
    penWidthVal.textContent = String(penWidth);
  });

  penFontInput.addEventListener('input', () => {
    penFontSize = clamp(Math.round(Number(penFontInput.value) || PEN_DEFAULT_FONT), 20, 120);
    penFontVal.textContent = String(penFontSize);
  });

  penPanel.addEventListener('click', (event) => {
    const colorBtn = event.target.closest('[data-pen-color]');
    if (colorBtn) {
      const value = colorBtn.dataset.penColor;
      if (PEN_COLOR_VALUES.has(value)) penColor = value;
      updatePenUi();
      return;
    }

    const toolBtn = event.target.closest('[data-pen-tool]');
    if (toolBtn) {
      selectPenTool(toolBtn.dataset.penTool);
      return;
    }

    const shapeBtn = event.target.closest('[data-pen-shape]');
    if (shapeBtn) {
      selectShape(shapeBtn.dataset.penShape);
    }
  });

  penPanel.addEventListener('pointerdown', (event) => {
    event.stopPropagation();
  });

  penPanel.addEventListener('click', (event) => {
    const symbolBtn = event.target.closest('[data-pen-symbol], [data-pen-number]');
    if (symbolBtn) {
      selectSymbol(symbolBtn.dataset.penSymbol || symbolBtn.dataset.penNumber);
    }
  });

  function addCustomText() {
    const text = penCustomInput.value.replace(/\s+/g, ' ').trim();
    if (!text) {
      ctx.toast('اكتب النص أولًا ثم اضغط «نص» لوضعه على الصفحة أو المسودة.', 'warn');
      penCustomInput.focus();
      return;
    }
    selectSymbol(text.slice(0, 24));
  }

  penAddTextBtn.addEventListener('click', addCustomText);
  penCustomInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      addCustomText();
    }
  });

  /* --------------------- Arabic voice dictation --------------------- */

  function updatePenVoiceBtn() {
    if (!penVoiceBtn) return;
    penVoiceBtn.classList.toggle('is-active', penListening);
    penVoiceBtn.setAttribute('aria-pressed', String(penListening));
    penVoiceBtn.title = penListening
      ? 'إيقاف الاستماع — قل ما تريد كتابته الآن'
      : 'تحدث بالعربية ليُكتب ما تقوله هنا ثم يبقى جاهزًا للوضع';
  }

  function stopPenRecognition() {
    const rec = penRecognition;
    penRecognition = null;
    penListening = false;
    updatePenVoiceBtn();
    if (rec) {
      try {
        rec.stop();
      } catch {
        // Ignore stop failures; the recognizer is discarded either way.
      }
    }
  }

  function setPenVoiceSettingsOpen(open) {
    if (!penVoiceSettingsPanel || !penVoiceSettingsBtn) return;
    penVoiceSettingsPanel.hidden = !open;
    penVoiceSettingsBtn.setAttribute('aria-expanded', String(Boolean(open)));
    if (open) refreshPenVoiceStatus();
  }

  async function refreshPenVoiceStatus() {
    if (!penVoiceStatus) return;
    let stateText = 'غير معروف';
    try {
      const perm = await navigator.permissions?.query({ name: 'microphone' });
      if (perm?.state === 'granted') stateText = 'مسموح';
      else if (perm?.state === 'denied') stateText = 'محظور — اسمح من إعدادات الموقع ثم أعد تحميل الصفحة';
      else if (perm?.state === 'prompt') stateText = 'لم يُطلب بعد — اضغط «اختبار الميكروفون»';
    } catch {
      // Permission status is best-effort diagnostics only.
    }
    let braveNote = '';
    try {
      if (navigator.brave?.isBrave && (await navigator.brave.isBrave())) {
        braveNote = ' • المتصفح Brave يمنع خدمة الصوت غالبًا — جرّب Chrome';
      }
    } catch {
      // Ignore detection failures.
    }
    penVoiceStatus.textContent = `حالة الميكروفون: ${stateText}${braveNote}`;
  }

  async function testPenMicrophone() {
    if (!navigator.mediaDevices?.getUserMedia) {
      ctx.toast('الميكروفون غير متاح في هذا المتصفح.', 'warn');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      for (const track of stream.getTracks()) track.stop();
      ctx.toast('الميكروفون يعمل. الآن اضغط «صوت» وتحدث بالعربية.', 'success');
    } catch (err) {
      const name = err?.name || '';
      if (name === 'NotAllowedError') {
        ctx.toast('تم رفض إذن الميكروفون. اسمح له من إعدادات الموقع (زر القفل بجانب العنوان) ثم أعد تحميل الصفحة.', 'warn');
      } else if (name === 'NotFoundError' || name === 'OverconstrainedError') {
        ctx.toast('لا يوجد ميكروفون متاح في هذا الجهاز.', 'warn');
      } else {
        ctx.toast('تعذّر فتح الميكروفون. تحقق من الاتصال وحاول مجددًا.', 'warn');
      }
    }
    refreshPenVoiceStatus();
  }

  async function togglePenVoice() {
    if (penListening) {
      stopPenRecognition();
      return;
    }
    const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) {
      ctx.toast('الإملاء الصوتي غير مدعوم في هذا المتصفح. جرّب متصفح كروم.', 'warn');
      setPenVoiceSettingsOpen(true);
      return;
    }
    try {
      if (navigator.brave?.isBrave && (await navigator.brave.isBrave())) {
        ctx.toast('متصفح Brave يمنع خدمة التعرف الصوتي. افتح التطبيق في Chrome للتحدث.', 'warn');
        setPenVoiceSettingsOpen(true);
        return;
      }
    } catch {
      // Ignore detection failures and continue to the recognizer.
    }
    try {
      const perm = await navigator.permissions?.query({ name: 'microphone' });
      if (perm?.state === 'denied') {
        ctx.toast('الميكروفون محظور لهذا الموقع. اسمح به من إعدادات الموقع ثم أعد تحميل الصفحة.', 'warn');
        setPenVoiceSettingsOpen(true);
        return;
      }
    } catch {
      // Permission preflight is best-effort; the recognizer will surface errors.
    }
    const rec = new SpeechRecognitionCtor();
    rec.lang = penVoiceLang;
    rec.interimResults = true;
    rec.continuous = false;
    penRecognition = rec;
    rec.onresult = (event) => {
      let finalText = '';
      let interimText = '';
      for (const result of event.results) {
        const transcript = result?.[0]?.transcript || '';
        if (result.isFinal) finalText += transcript;
        else interimText += transcript;
      }
      const shown = (finalText || interimText).replace(/\s+/g, ' ').trim();
      if (shown) penCustomInput.value = shown.slice(0, 24);
      if (finalText.trim()) {
        selectSymbol(finalText.replace(/\s+/g, ' ').trim().slice(0, 24));
      }
    };
    rec.onerror = (event) => {
      const code = event?.error || '';
      stopPenRecognition();
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        ctx.toast('تم رفض إذن الميكروفون. اسمح له من إعدادات الموقع ثم أعد تحميل الصفحة.', 'warn');
        setPenVoiceSettingsOpen(true);
      } else if (code === 'network') {
        ctx.toast('خطأ شبكة: خدمة الصوت محجوبة في هذا المتصفح (مثل Brave). استخدم Chrome — التفاصيل في إعدادات الصوت.', 'warn');
        setPenVoiceSettingsOpen(true);
      } else if (code === 'audio-capture') {
        ctx.toast('لا يوجد ميكروفون. وصّل ميكروفونًا ثم حاول مجددًا.', 'warn');
        setPenVoiceSettingsOpen(true);
      } else if (code === 'language-not-supported') {
        ctx.toast('لغة الإملاء الحالية غير مدعومة هنا. غيّرها من إعدادات الصوت.', 'warn');
        setPenVoiceSettingsOpen(true);
      } else if (code === 'no-speech') {
        ctx.toast('لم أسمع شيئًا. اضغط «صوت» وتحدث بالعربية.', 'info');
      } else if (code && code !== 'aborted') {
        ctx.toast('تعذّر التعرف على الصوت. حاول مجددًا أو راجع إعدادات الصوت.', 'warn');
        setPenVoiceSettingsOpen(true);
      }
    };
    rec.onend = () => {
      if (penRecognition === rec) {
        penRecognition = null;
        penListening = false;
        updatePenVoiceBtn();
      }
    };
    try {
      rec.start();
      penListening = true;
      updatePenVoiceBtn();
    } catch {
      penRecognition = null;
      penListening = false;
      updatePenVoiceBtn();
      ctx.toast('تعذّر بدء الميكروفون. حاول مجددًا.', 'warn');
    }
  }

  penVoiceBtn?.addEventListener('click', togglePenVoice);
  penVoiceSettingsBtn?.addEventListener('click', () => {
    setPenVoiceSettingsOpen(Boolean(penVoiceSettingsPanel?.hidden));
  });
  if (penVoiceLangSelect) {
    penVoiceLangSelect.value = penVoiceLang;
    penVoiceLangSelect.addEventListener('change', () => {
      penVoiceLang = penVoiceLangSelect.value;
      saveStored(STORAGE.voiceSettings, { lang: penVoiceLang });
      const label = penVoiceLangSelect.options[penVoiceLangSelect.selectedIndex]?.textContent || penVoiceLang;
      ctx.toast(`لغة الإملاء: ${label}`, 'success');
    });
  }
  penMicTestBtn?.addEventListener('click', () => {
    testPenMicrophone();
  });
  cleanupTasks.push(() => stopPenRecognition());

  function releaseInkCapture(pointerId) {
    try {
      inkCanvas.releasePointerCapture(pointerId);
    } catch {
      // Ignore capture release failures.
    }
  }

  function endInkPointer(event, cancelled) {
    if (drawingPointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    const wasErasing = erasing;
    drawingPointerId = null;
    erasing = false;
    releaseInkCapture(event.pointerId);

    if (wasErasing) {
      const hadChanges = erasePushed;
      erasePushed = false;
      lastErasePoint = null;
      if (hadChanges) {
        flushInkSave();
        updatePenUi();
      }
      return;
    }

    if (!draftItem) return;
    if (cancelled && draftItem.kind === 'ink' && draftItem.points.length < 2) {
      draftItem = null;
      requestInkRedraw();
      return;
    }
    const item = normalizeInkItem(draftItem);
    draftItem = null;
    if (item?.kind === 'shape') {
      const dx = (item.x2 - item.x1) * INK_BASE_WIDTH;
      const dy = (item.y2 - item.y1) * INK_BASE_HEIGHT;
      if (Math.hypot(dx, dy) < 5) {
        requestInkRedraw();
        return;
      }
    }
    if (item) recordItem(item);
    else requestInkRedraw();
  }

  inkCanvas.addEventListener('pointerdown', (event) => {
    if (!penMode) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (!img.classList.contains('is-loaded') || img.dataset.page !== String(page)) return;
    event.preventDefault();
    event.stopPropagation();
    if (drawingPointerId !== null) return;

    const point = eventPoint(event);

    if (penTool === 'symbol' && pendingSymbol) {
      // Keep the digit/symbol/text armed so it can be placed again and again;
      // the user switches back with the freehand pen tool when done.
      placeText(pendingSymbol, point);
      return;
    }

    try {
      inkCanvas.setPointerCapture(event.pointerId);
    } catch {
      // Ignore capture failures; pointermove on the canvas still works.
    }
    drawingPointerId = event.pointerId;

    if (penTool === 'eraser') {
      erasing = true;
      erasePushed = false;
      lastErasePoint = point;
      eraseAtPoint(point);
      return;
    }

    if (penTool === 'shape' && pendingShape) {
      draftItem = {
        kind: 'shape',
        shape: pendingShape,
        color: penColor,
        width: penWidth,
        x1: roundUnit(point.x),
        y1: roundUnit(point.y),
        x2: roundUnit(point.x),
        y2: roundUnit(point.y),
      };
      requestInkRedraw();
      return;
    }

    draftItem = {
      kind: 'ink',
      tool: PEN_TOOL_SET.has(penTool) ? penTool : 'pen',
      color: penColor,
      width: penWidth,
      points: [[roundUnit(point.x), roundUnit(point.y)]],
    };
    requestInkRedraw();
  });

  function setPenToolToPen() {
    penTool = 'pen';
    pendingShape = null;
    pendingSymbol = null;
    updatePenUi();
  }

  inkCanvas.addEventListener('pointermove', (event) => {
    if (!penMode || drawingPointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    const point = eventPoint(event);

    if (erasing) {
      if (
        !lastErasePoint ||
        Math.hypot(
          (point.x - lastErasePoint.x) * INK_BASE_WIDTH,
          (point.y - lastErasePoint.y) * INK_BASE_HEIGHT,
        ) > 4
      ) {
        lastErasePoint = point;
        eraseAtPoint(point);
      }
      return;
    }

    if (!draftItem) return;
    if (draftItem.kind === 'ink') {
      const pts = draftItem.points;
      const last = pts[pts.length - 1];
      const dx = (point.x - last[0]) * INK_BASE_WIDTH;
      const dy = (point.y - last[1]) * INK_BASE_HEIGHT;
      if (dx * dx + dy * dy < PEN_MIN_POINT_DIST * PEN_MIN_POINT_DIST) return;
      if (pts.length >= PEN_MAX_POINTS) return;
      pts.push([roundUnit(point.x), roundUnit(point.y)]);
    } else if (draftItem.kind === 'shape') {
      draftItem.x2 = roundUnit(point.x);
      draftItem.y2 = roundUnit(point.y);
    }
    requestInkRedraw();
  });

  inkCanvas.addEventListener('pointerup', (event) => endInkPointer(event, false));
  inkCanvas.addEventListener('pointercancel', (event) => endInkPointer(event, true));
  inkCanvas.addEventListener('lostpointercapture', (event) => {
    if (drawingPointerId === event.pointerId) endInkPointer(event, false);
  });

  /* ------------------------- scratch paper events ------------------------- */

  scratchCanvas.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    if (scratchDrawingPointerId !== null) return;
    if (!syncScratchCanvasSize()) return;
    scratchCanvas.focus({ preventScroll: true });
    const point = scratchPointAt(event);

    if (penMode && penTool === 'symbol' && pendingSymbol) {
      // Stay armed for repeated placement until the user picks another tool.
      placeTextOnScratch(pendingSymbol, point);
      return;
    }

    try {
      scratchCanvas.setPointerCapture(event.pointerId);
    } catch {
      // Ignore capture failures; pointermove on the canvas still works.
    }
    scratchDrawingPointerId = event.pointerId;

    if (scratchTool === 'eraser') {
      scratchErasing = true;
      scratchErasePushed = false;
      scratchLastErasePoint = point;
      eraseScratchAtPoint(point);
      return;
    }

    scratchDraft = {
      color: scratchColor,
      width: scratchWidth,
      points: [[roundUnit(point.x), roundUnit(point.y)]],
    };
    scratchSheet.classList.add('is-drawing');
    requestScratchRedraw();
  });

  scratchCanvas.addEventListener('pointermove', (event) => {
    if (scratchDrawingPointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    const point = scratchPointAt(event);
    const W = scratchCanvasW || SCRATCH_BASE_WIDTH;
    const H = scratchCanvasH || SCRATCH_BASE_WIDTH;

    if (scratchErasing) {
      if (
        !scratchLastErasePoint ||
        Math.hypot((point.x - scratchLastErasePoint.x) * W, (point.y - scratchLastErasePoint.y) * H) > 4
      ) {
        scratchLastErasePoint = point;
        eraseScratchAtPoint(point);
      }
      return;
    }

    if (!scratchDraft) return;
    const pts = scratchDraft.points;
    const last = pts[pts.length - 1];
    const dx = (point.x - last[0]) * W;
    const dy = (point.y - last[1]) * H;
    if (dx * dx + dy * dy < SCRATCH_MIN_POINT_DIST * SCRATCH_MIN_POINT_DIST) return;
    if (pts.length >= SCRATCH_MAX_POINTS) return;
    pts.push([roundUnit(point.x), roundUnit(point.y)]);
    requestScratchRedraw();
  });

  scratchCanvas.addEventListener('pointerup', (event) => endScratchPointer(event, false));
  scratchCanvas.addEventListener('pointercancel', (event) => endScratchPointer(event, true));
  scratchCanvas.addEventListener('lostpointercapture', (event) => {
    if (scratchDrawingPointerId === event.pointerId) endScratchPointer(event, false);
  });

  scratchPanel.addEventListener('click', (event) => {
    const colorBtn = event.target.closest('[data-scratch-color]');
    if (colorBtn) {
      const value = colorBtn.dataset.scratchColor;
      if (SCRATCH_COLOR_VALUES.has(value)) scratchColor = value;
      updateScratchUi();
      return;
    }

    const toolBtn = event.target.closest('[data-scratch-tool]');
    if (toolBtn) {
      const tool = toolBtn.dataset.scratchTool;
      if (tool === 'pen' || tool === 'eraser') {
        cancelScratchDrawing();
        scratchTool = tool;
        updateScratchUi();
      }
    }
  });

  scratchUndoBtn.addEventListener('click', () => undoScratch());

  scratchClearBtn.addEventListener('click', async () => {
    const key = pageKey();
    if (!scratchStore[key]?.length) return;
    const targetPage = page;
    const confirmed = await ctx.confirm({
      title: `مسح مسودة الصفحة ${targetPage}؟`,
      message: '<p>سيتم حذف كل ما كتبته في مسودة هذه الصفحة فقط.</p><p>يمكنك التراجع مباشرة بعد المسح إذا غيّرت رأيك.</p>',
      confirmText: 'مسح المسودة',
      cancelText: 'إلغاء',
      danger: true,
    });
    if (!confirmed || page !== targetPage || !scratchStore[key]?.length) return;
    pushScratchUndo();
    delete scratchStore[key];
    saveScratchNow();
    requestScratchRedraw();
    updateScratchUi();
    ctx.toast('تم مسح مسودة الصفحة.', 'success');
  });

  scratchWidthInput.addEventListener('input', () => {
    scratchWidth = clamp(Math.round(Number(scratchWidthInput.value) || SCRATCH_DEFAULT_WIDTH), 1, 10);
    scratchWidthVal.textContent = String(scratchWidth);
  });

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (layoutEl.requestFullscreen) {
        await layoutEl.requestFullscreen();
      } else {
        ctx.toast('وضع ملء الشاشة غير مدعوم في هذا المتصفح.', 'info');
      }
    } catch {
      ctx.toast('تعذّر تفعيل وضع ملء الشاشة.', 'warn');
    }
  }
  fullscreenBtn.addEventListener('click', toggleFullscreen);

  const onFullscreenChange = () => {
    const isFull = Boolean(document.fullscreenElement);
    fullscreenBtn.innerHTML = icon(isFull ? 'minimize' : 'maximize', 19);
    fullscreenBtn.title = isFull ? 'الخروج من ملء الشاشة' : 'عرض ملء الشاشة';
    fullscreenBtn.setAttribute('aria-label', isFull ? 'الخروج من ملء الشاشة' : 'عرض ملء الشاشة');
    requestAnimationFrame(() => applyZoom(false));
  };
  document.addEventListener('fullscreenchange', onFullscreenChange);
  cleanupTasks.push(() => document.removeEventListener('fullscreenchange', onFullscreenChange));

  const onKeyDown = (event) => {
    const target = event.target;
    const tag = target?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) return;
    if (document.querySelector('.modal-backdrop')) return;

    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === 'z') {
      if (document.activeElement === scratchCanvas && scratchUndoStacks.get(pageKey())?.length) {
        event.preventDefault();
        undoScratch();
        return;
      }
      if (penMode && undoStacks.get(pageKey())?.length) {
        event.preventDefault();
        undoInk();
      }
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goToPage(page + 1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      goToPage(page - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      goToPage(1);
    } else if (event.key === 'End') {
      event.preventDefault();
      goToPage(BOOK_PAGES);
    } else if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      setZoom(zoom + 0.25);
    } else if (event.key === '-' || event.key === '_') {
      event.preventDefault();
      setZoom(zoom - 0.25);
    } else if (event.key === '0') {
      event.preventDefault();
      setZoom(1);
    } else if (event.key === 'Escape') {
      if (scratchOpen) {
        openScratch(false);
        scratchToggle.focus({ preventScroll: true });
      } else if (sideOpen) {
        openSide(false);
      } else if (penMode) {
        setPenMode(false);
        penToggle.focus();
      }
    }
  };
  document.addEventListener('keydown', onKeyDown);
  cleanupTasks.push(() => document.removeEventListener('keydown', onKeyDown));

  let resizeObserver = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => applyZoom(false));
    resizeObserver.observe(stage);
    cleanupTasks.push(() => resizeObserver?.disconnect());
  }
  let scratchResizeObserver = null;
  if (typeof ResizeObserver !== 'undefined') {
    scratchResizeObserver = new ResizeObserver(() => requestScratchRedraw());
    scratchResizeObserver.observe(scratchSheet);
    cleanupTasks.push(() => scratchResizeObserver?.disconnect());
  }
  const onResize = () => {
    dockPenPanel();
    applyZoom(false);
    if (window.innerWidth > 980) {
      if (sideOpen) openSide(false);
      if (scratchOpen) openScratch(false);
    }
    requestScratchRedraw();
  };
  window.addEventListener('resize', onResize);
  cleanupTasks.push(() => window.removeEventListener('resize', onResize));

  /* ----------------------------- initial ----------------------------- */

  dockPenPanel();
  updateInkBadges();
  updatePenUi();
  updateScratchUi();
  setSideTab(lastSideTab);
  goToPage(initialPage);
  if (window.matchMedia('(max-width: 980px)').matches) {
    openSide(false);
    openScratch(false);
  }
  requestAnimationFrame(() => {
    layoutEl.querySelectorAll('[data-side-panel]').forEach((panel) => {
      if (!panel.hidden) updateSidebarActive();
    });
    syncScratchCanvasSize();
    requestScratchRedraw();
  });

  return () => {
    scratchDisposed = true;
    retrySerial += 1;
    cancelActiveDrawing();
    cancelScratchDrawing();
    flushInkSave();
    flushScratchSave();
    if (inkSaveTimer) {
      clearTimeout(inkSaveTimer);
      inkSaveTimer = 0;
    }
    if (scratchSaveTimer) {
      clearTimeout(scratchSaveTimer);
      scratchSaveTimer = 0;
    }
    if (scratchRaf) {
      cancelAnimationFrame(scratchRaf);
      scratchRaf = 0;
    }
    if (loading) loading = false;
    for (const task of cleanupTasks) {
      try {
        task();
      } catch {
        // Ignore cleanup errors.
      }
    }
    img.onload = null;
    img.onerror = null;
  };
}

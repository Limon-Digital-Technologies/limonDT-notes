import "./styles/base.css";
import "./styles/shell.css";
import "./styles/notes.css";
import "./styles/notebooks.css";
import "./styles/drawer.css";
import "./styles/responsive.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/inter/800.css";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { Effect, getCurrentWindow } from "@tauri-apps/api/window";
import { connectAppForUser, fetchConnectedApps } from "./lib/app-connections.js";
import {
  createNoteImageMarker,
  deleteNoteImages,
  extractNoteImageIds,
  legacyImageCropToRect,
  loadNoteImage,
  saveNoteImage,
  splitNoteContent,
} from "./lib/note-images.js";
import { supabase, supabaseConfigError } from "./lib/supabase.js";
import notesLogo from "../assets/notes-logo.png";

function installRuntimeDiagnostics() {
  window.addEventListener("error", (event) => {
    console.error("[Limon Notes] Uncaught error:", event.error || event.message, {
      filename: event.filename,
      line: event.lineno,
      column: event.colno,
    });
  });
  window.addEventListener("unhandledrejection", (event) => {
    console.error("[Limon Notes] Unhandled promise rejection:", event.reason);
  });
  console.info("[Limon Notes] Runtime diagnostics enabled");
}

function renderNoteList() {
  if (state.trashOpen) {
    const trashedNotes = state.notes.filter((note) => note.deletedAt && matchesTrashQuery(note));
    const trashedNotebooks = state.notebooks.filter((notebook) => notebook.deletedAt && matchesTrashQuery(notebook));
    return trashedNotes.length || trashedNotebooks.length
      ? `${trashedNotebooks.length ? `<div class="note-list__section-title">${t("Блокноты")}</div>${trashedNotebooks.map((item) => renderTrashItem(item, "notebook")).join("")}` : ""}
        ${trashedNotes.length ? `<div class="note-list__section-title">${t("Заметки")}</div>${trashedNotes.map((item) => renderTrashItem(item, "note")).join("")}` : ""}`
      : `<div class="note-list-empty"><span>${icon("trash")}</span><strong>${t("Корзина пуста")}</strong></div>`;
  }
  const notes = filteredNotes();
  const notebooks = filteredNotebooks();
  return notes.length || notebooks.length
    ? `${notebooks.length ? `<div class="note-list__section-title">${t("Блокноты")}</div>${notebooks.map(renderNotebookListItem).join("")}` : ""}
      ${notes.length ? `<div class="note-list__section-title">${t("Заметки")}</div>${notes.map(renderNoteListItem).join("")}` : ""}`
    : `<div class="note-list-empty"><span>${icon("note")}</span><strong>${t("Нет подходящих заметок")}</strong></div>`;
}

installRuntimeDiagnostics();

const notesKey = "limon-notes-v1";
const notebooksKey = "limon-notebooks-v1";
const tagsKey = "limon-notes-tags-v1";
const settingsKey = "limon-notes-settings-v1";
const builtInTags = ["Личное", "Обучение", "Работа"];
const root = document.querySelector("#app");
let requestedWindowEffectKey = null;

const translations = {
  en: {
    "Заметки": "Notes", "Поиск заметок": "Search notes", "Создать заметку": "Create note",
    "Все заметки": "All notes", "Личное": "Personal", "Обучение": "Learning", "Работа": "Work",
    "Аккаунт": "Account", "Настройки": "Settings", "Язык интерфейса": "Interface language",
    "Тема приложения": "App theme", "Стиль оформления": "Visual style",
    "Светлая": "Light", "Тёмная": "Dark", "Стандартный": "Standard",
    "Полупрозрачный": "Translucent", "Жидкое стекло": "Liquid glass",
    "Нет заметок": "No notes", "Создайте первую заметку": "Create your first note",
    "Новая заметка": "New note", "Название": "Title", "Тип заметки": "Note type",
    "Текст": "Text", "Список задач": "Checklist", "Текст + задачи": "Text + checklist",
    "Тег": "Tag", "Создать": "Create", "Отмена": "Cancel", "Сохранить": "Save",
    "Содержимое": "Content", "Мини-заметки": "Mini notes", "Добавить ветку": "Add branch",
    "Добавить фото": "Add photo", "Фото": "Photo", "Перекрывать текст": "Overlap text",
    "Не перекрывать текст": "Do not overlap text", "Удалить фото": "Delete photo",
    "Обрезать фото": "Crop photo", "Обрезка фото": "Crop photo", "Масштаб": "Zoom",
    "Сбросить обрезку": "Reset crop", "Потяните маркеры рамки, чтобы обрезать фото.": "Drag the frame handles to crop the photo.",
    "Перетащите рамку, чтобы сместить область.": "Drag the frame to move the crop area.",
    "Изображение": "Image", "Добавьте фото в формате PNG, JPEG, WebP или GIF.": "Add a PNG, JPEG, WebP, or GIF image.",
    "Размер фото не должен превышать 25 МБ.": "Image size must not exceed 25 MB.",
    "Не удалось добавить фото.": "Could not add the image.",
    "Не удалось загрузить фото.": "Could not load the image.",
    "Настройки фото": "Photo options", "Изменить размер": "Resize",
    "Жирный": "Bold", "Курсив": "Italic", "Зачёркнутый": "Strikethrough",
    "Подчёркнутый": "Underline", "Маркированный список": "Bulleted list",
    "Нумерованный список": "Numbered list", "Заголовок": "Heading",
    "Обычный текст": "Normal text", "Размер текста": "Text size",
    "Форматирование текста": "Text formatting", "Цитата": "Quote", "По умолчанию": "Default",
    "Списки": "Lists", "Маркированный": "Bulleted", "Нумерованный": "Numbered",
    "Стиль абзаца": "Paragraph style",
    "Сбросить размер": "Reset size",
    "Сброс": "Reset",
    "Сначала сохраните или отмените изменения.": "Save or cancel your changes first.",
    "Редактировать": "Edit", "Добавить элемент": "Add item", "Удалить элемент": "Remove item",
    "Показать": "Show", "Всегда": "Always", "После всех задач": "After all tasks",
    "После задачи": "After a task", "Нет подходящих заметок": "No matching notes",
    "Удалить заметку": "Delete note", "Аккаунт подключится позже": "Account will be available later",
    "Корзина": "Trash", "Корзина пуста": "Trash is empty", "В корзине": "In trash", "Восстановить": "Restore",
    "Удалить навсегда": "Delete permanently", "Создано": "Created", "Изменено": "Modified",
    "Переместить в корзину": "Move to trash",
    "Удалить навсегда?": "Delete permanently?",
    "Это действие нельзя отменить. Элемент будет удалён без возможности восстановления.": "This action cannot be undone. The item will be permanently deleted.",
    "Выбранный элемент": "Selected item",
    "Добро пожаловать": "Welcome", "Ваш аккаунт": "Your account", "Войти": "Sign in",
    "Регистрация": "Register", "Имя": "Name", "Email": "Email", "Пароль": "Password",
    "Создать аккаунт": "Create account", "Выйти из аккаунта": "Sign out",
    "Подключённые приложения": "Connected apps", "Проверяем аккаунт…": "Checking account…",
    "Подождите…": "Please wait…", "Ссылка для входа придёт на почту": "A confirmation link will be sent by email",
    "Нет подключённых приложений": "No connected apps", "Упоминания приложений": "App mentions",
    "Выберите приложение для упоминания": "Choose an app to mention",
    "Упоминайте приложения Limon прямо в заметках": "Mention Limon apps right in your notes",
    "Приложение экосистемы Limon": "Limon ecosystem app",
    "Войти в Limon ID": "Sign in to Limon ID",
    "Открыть": "Open",
    "Открыть приложение": "Open app",
    "Запуск связанных приложений доступен в настольной версии Notes.": "Opening connected apps is available in the Notes desktop app.",
    "Не удалось открыть приложение. Убедитесь, что оно установлено и уже запускалось на этом устройстве.": "Could not open the app. Make sure it is installed and has been launched on this device.",
    "Блокноты": "Notebooks", "Создать блокнот": "Create notebook", "Новый блокнот": "New notebook",
    "Формат страницы": "Page format", "Пустая": "Blank", "Пустая страница": "Blank page", "В линейку": "Ruled", "В клетку": "Grid",
    "Режим блокнота": "Notebook layout", "Одинарный": "Single page", "Двойной": "Two-page spread",
    "Линии полей": "Margin lines", "Нет": "None", "Только слева": "Left only",
    "Только справа": "Right only", "Слева и справа": "Left and right",
    "Цвет бумаги": "Paper color",
    "Белая": "White", "Кремовая": "Cream", "Интервал строк": "Line spacing",
    "Обычный": "Regular", "Широкий": "Wide", "Блокнот": "Notebook",
    "Лист": "Page", "Предыдущий лист": "Previous page", "Следующий лист": "Next page",
    "Страницы": "Pages", "Новый лист": "New page", "Новый разворот": "New spread",
    "Начать писать": "Start writing", "Готово": "Done",
    "Лист заполнен. Добавьте новую страницу, чтобы продолжить.": "This page is full. Add a new page to continue.",
    "Удалить блокнот": "Delete notebook", "Сначала создайте блокнот": "Create a notebook first",
    "Создать тег": "Create tag", "Название тега": "Tag name", "Цвет кружочка": "Dot color",
    "Новый тег": "New tag", "Создавайте свои теги для заметок и блокнотов": "Create your own tags for notes and notebooks",
    "Тег с таким названием уже существует.": "A tag with this name already exists.",
    "Тег создан.": "Tag created.",
    "Режим просмотра": "Viewing mode", "Режим письма": "Writing mode",
    "Содержимое появится после создания. Чтобы начать писать, откройте блокнот и нажмите на карандаш.": "The notebook starts empty. Open it and select the pencil to begin writing.",
    "Дополнительные варианты создания": "More create options",
    "Пустые листы для письма от руки или текста": "Blank pages for handwriting or typing",
    "Перелистывайте страницы и записывайте идеи": "Turn pages and write down ideas",
    "Войдите в Limon ID, чтобы подключить приложения": "Sign in to Limon ID to connect apps",
    "Нет приложений по этому запросу": "No apps match this query",
    "Нет подключённых приложений для упоминаний": "No connected apps available to mention",
    "Не настроено подключение к Supabase.": "Supabase connection is not configured.",
    "Не удалось синхронизировать приложения. Проверьте применение миграции Supabase.": "Could not sync apps. Apply the Supabase migration.",
    "Укажите имя.": "Enter your name.",
    "Аккаунт создан. Ссылка для входа придёт на почту.": "Account created. A sign-in link will be sent by email.",
    "Неверный email или пароль.": "Incorrect email or password.",
    "Подтвердите email по ссылке из письма.": "Confirm your email using the link we sent.",
    "Аккаунт с таким email уже существует.": "An account with this email already exists.",
    "Пароль должен содержать не менее 6 символов.": "Password must be at least 6 characters.",
    "Проверьте правильность email.": "Check the email address.",
    "Не удалось связаться с Limon ID. Проверьте подключение.": "Could not connect to Limon ID. Check your connection.",
    "Не удалось выполнить запрос. Попробуйте ещё раз.": "Request failed. Please try again.",
  },
};

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

function readJson(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

function readCustomTags() {
  const saved = readJson(tagsKey, []);
  if (!Array.isArray(saved)) return [];
  const names = new Set(builtInTags.map((tag) => tag.toLocaleLowerCase()));
  return saved.reduce((tags, item) => {
    const name = typeof item?.name === "string" ? item.name.trim() : "";
    const color = typeof item?.color === "string" ? item.color : "";
    const key = name.toLocaleLowerCase();
    if (!name || name.length > 32 || names.has(key) || !/^#[\da-f]{6}$/i.test(color)) return tags;
    names.add(key);
    tags.push({ name, color: color.toLowerCase() });
    return tags;
  }, []);
}

function readSettings() {
  const saved = readJson(settingsKey, {});
  return {
    language: saved.language === "en" ? "en" : "ru",
    theme: saved.theme === "dark" ? "dark" : "light",
    appearance: ["standard", "translucent", "liquid-glass"].includes(saved.appearance)
      ? saved.appearance : "standard",
  };
}

const state = {
  notes: readJson(notesKey, []),
  notebooks: readJson(notebooksKey, []),
  customTags: readCustomTags(),
  settings: readSettings(),
  query: "",
  filterTag: "all",
  trashOpen: false,
  pendingDelete: null,
  selectedId: null,
  selectedNotebookId: null,
  editorOpen: false,
  inlineEditorOpen: false,
  notebookEditorOpen: false,
  tagEditorOpen: false,
  createMenuOpen: false,
  notebookWriteMode: false,
  notebookPageIndex: 0,
  notebookFlipDirection: null,
  notebookDrag: null,
  notebookDraft: freshNotebookDraft(),
  accountOpen: false,
  settingsOpen: false,
  accountReady: false,
  accountUser: null,
  accountAuthMode: "sign-in",
  accountAuthBusy: false,
  accountAuthMessage: null,
  accountConnectedApps: [],
  mentionContext: null,
  mentionCandidates: [],
  mentionActiveIndex: 0,
  selectedNoteImageId: null,
  noteImageMenuOpen: false,
  noteImageResize: null,
  noteImageMove: null,
  noteImageCrop: null,
  noteImageCropDrag: null,
  draggedNoteImage: null,
  noteImageInsertionRange: null,
  pendingNoteImageIds: new Set(),
  noteImageUrls: new Map(),
  richTextSelection: null,
  draft: freshDraft(),
};

function freshNotebookDraft() {
  return {
    title: "",
    tag: "Личное",
    format: "ruled",
    layout: "single",
    margin: "both",
    paper: "white",
    lineSpacing: "regular",
  };
}

function freshDraft() {
  return {
    id: null,
    title: "",
    type: "text",
    tag: "Личное",
    content: "",
    tasks: [],
    branches: [],
    mentions: [],
  };
}

function t(value) {
  return state.settings.language === "en" ? (translations.en[value] || value) : value;
}

function saveNotes() {
  localStorage.setItem(notesKey, JSON.stringify(state.notes));
}

function saveNotebooks() {
  localStorage.setItem(notebooksKey, JSON.stringify(state.notebooks));
}

function saveItemCollection(type) {
  if (type === "note") saveNotes();
  else saveNotebooks();
}

function collectionFor(type) {
  return type === "note" ? state.notes : state.notebooks;
}

function moveItemToTrash(type, id) {
  const item = collectionFor(type).find((entry) => entry.id === id);
  if (!item) return;
  item.deletedAt = Date.now();
  saveItemCollection(type);
  if (type === "note" && state.selectedId === id) state.selectedId = null;
  if (type === "notebook" && state.selectedNotebookId === id) {
    state.selectedNotebookId = null;
    state.notebookWriteMode = false;
    state.notebookFlipDirection = null;
    state.notebookDrag = null;
  }
}

function restoreItemFromTrash(type, id) {
  const item = collectionFor(type).find((entry) => entry.id === id);
  if (!item) return;
  delete item.deletedAt;
  saveItemCollection(type);
}

function permanentlyDeleteItem(type, id) {
  const collection = collectionFor(type);
  const deletedItem = collection.find((item) => item.id === id);
  const nextCollection = collection.filter((item) => item.id !== id);
  if (nextCollection.length === collection.length) return;
  if (type === "note") state.notes = nextCollection;
  else state.notebooks = nextCollection;
  saveItemCollection(type);
  if (type === "note" && deletedItem) {
    void deleteUnreferencedNoteImages(extractNoteImageIds(deletedItem.content));
  }
}

function saveCustomTags() {
  localStorage.setItem(tagsKey, JSON.stringify(state.customTags));
}

function allTags() {
  return [...builtInTags, ...state.customTags.map((tag) => tag.name)];
}

function saveSettings() {
  localStorage.setItem(settingsKey, JSON.stringify(state.settings));
  document.body.className = `theme-${state.settings.theme} appearance-${state.settings.appearance} language-${state.settings.language}`;
  document.documentElement.lang = state.settings.language;
  applyNativeWindowEffects();
}

function applyNativeWindowEffects() {
  if (!isTauri() || !navigator.userAgent.includes("Windows")) return;
  const { appearance, theme } = state.settings;
  const key = `${appearance}:${theme}`;
  if (key === requestedWindowEffectKey) return;
  requestedWindowEffectKey = key;

  const window = getCurrentWindow();
  const effect = appearance === "standard"
    ? window.clearEffects()
    : window.setEffects({
      effects: [Effect.Acrylic],
      color: theme === "dark"
        ? [20, 28, 42, appearance === "liquid-glass" ? 150 : 190]
        : [232, 238, 250, appearance === "liquid-glass" ? 125 : 175],
    });
  effect.catch((error) => {
    console.error("[Limon Notes] Failed to apply native window transparency:", error);
  });
}

function formatDate(timestamp) {
  return new Intl.DateTimeFormat(state.settings.language === "en" ? "en-US" : "ru-RU", {
    day: "numeric", month: "short",
  }).format(new Date(timestamp));
}

function formatDateTime(timestamp) {
  const date = Number.isFinite(Number(timestamp)) && Number(timestamp) > 0
    ? new Date(Number(timestamp))
    : new Date();
  return new Intl.DateTimeFormat(state.settings.language === "en" ? "en-US" : "ru-RU", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function itemDates(item) {
  const updatedAt = item.updatedAt || item.createdAt || Date.now();
  return {
    createdAt: item.createdAt || updatedAt,
    updatedAt,
  };
}

function selectedNote() {
  return state.notes.find((note) => note.id === state.selectedId) || null;
}

function selectedNotebook() {
  return state.notebooks.find((notebook) => notebook.id === state.selectedNotebookId) || null;
}

function notebookLayout(notebook) {
  return notebook.layout === "double" ? "double" : "single";
}

function notebookLastPageIndex(notebook) {
  const pageCount = notebook.pages?.length || 1;
  const step = notebookLayout(notebook) === "double" ? 2 : 1;
  return Math.floor((pageCount - 1) / step) * step;
}

function notebookMargin(notebook) {
  if (["none", "left", "right", "both"].includes(notebook.margin)) return notebook.margin;
  return notebook.redMargin ? "both" : "none";
}

function notebookSheetMargin(notebook, side) {
  const margin = notebookMargin(notebook);
  if (notebookLayout(notebook) !== "double") return margin;
  if (side === "left") return margin === "left" || margin === "both" ? "left" : "none";
  if (side === "right") return margin === "right" || margin === "both" ? "right" : "none";
  return "none";
}

function icon(name) {
  const icons = {
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"></circle><path d="m16 16 4 4"></path></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"></path></svg>',
    user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.5"></circle><path d="M5.5 20a6.5 6.5 0 0 1 13 0"></path></svg>',
    note: '<svg viewBox="0 0 24 24"><path d="M6 3h9l3 3v15H6z"></path><path d="M15 3v4h4M9 12h6M9 16h6"></path></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"></path></svg>',
    restore: '<svg viewBox="0 0 24 24"><path d="M4 11a8 8 0 1 1 2.3 5.7M4 5v6h6"></path><path d="M12 8v4l3 2"></path></svg>',
    book: '<svg viewBox="0 0 24 24"><path d="M5 4.5A2.5 2.5 0 0 1 7.5 2H20v17H7.5A2.5 2.5 0 0 0 5 21.5z"></path><path d="M5 4.5v17M9 6h7M9 10h7"></path></svg>',
    chevron: '<svg viewBox="0 0 24 24"><path d="m7 10 5 5 5-5"></path></svg>',
    pencil: '<svg viewBox="0 0 24 24"><path d="m15 5 4 4M4 20l4.2-.8L19 8.4a2.1 2.1 0 0 0-3-3L5.2 16.2z"></path><path d="M13 21h7"></path></svg>',
    pageLeft: '<svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"></path></svg>',
    pageRight: '<svg viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"></path></svg>',
    settings: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"></circle><path d="M19 12a7 7 0 0 0-.1-1l2-1.5-2-3.4-2.4 1a7 7 0 0 0-1.7-1L14.5 3h-5l-.3 3a7 7 0 0 0-1.7 1l-2.4-1-2 3.4 2 1.5a7 7 0 0 0 0 2l-2 1.5 2 3.4 2.4-1a7 7 0 0 0 1.7 1l.3 3h5l.3-3a7 7 0 0 0 1.7-1l2.4 1 2-3.4-2-1.5c.1-.3.1-.6.1-1z"></path></svg>',
  };
  return icons[name] || "";
}

function render() {
  saveSettings();
  root.querySelector("[data-image-crop-dialog]")?.remove();
  for (const mentionMenu of root.querySelectorAll("[data-mention-menu]")) {
    if (mentionMenu.parentElement === root) mentionMenu.remove();
  }
  const shellExists = Boolean(root.querySelector(".app-shell"));
  const editorWasOpen = Boolean(root.querySelector(".editor-panel.is-open"));
  const editorShouldBeOpen = state.editorOpen || state.notebookEditorOpen || state.tagEditorOpen;
  if (!shellExists) {
    root.innerHTML = `
    <main class="app-shell">
      <header class="topbar">
        <div class="brand">
          <div class="brand__logo" aria-hidden="true"><img src="${notesLogo}" alt=""></div>
          <div class="brand__copy"><strong>Limon <span>Notes</span></strong><small>${t("Заметки")}</small></div>
        </div>
        <button class="account-trigger" type="button" data-account-open aria-label="${t("Аккаунт")}">${icon("user")}</button>
      </header>
      <section class="notes-workspace">
        ${renderSidebar()}
        ${renderMain()}
      </section>
      ${renderAccountDrawer()}
    </main>
    <div class="delete-confirmation-host"></div>`;
  } else {
    root.querySelector(".notes-sidebar").outerHTML = renderSidebar();
    root.querySelector(".note-canvas").outerHTML = renderMain();
    if (editorWasOpen && editorShouldBeOpen) {
      root.querySelector(".editor-panel")?.classList.add("is-open");
    }
    updateAccountDrawer();
  }
  updateDeleteConfirmation();
  if (state.noteImageCrop) {
    root.insertAdjacentHTML("beforeend", renderImageCropDialog());
    const cropImage = root.querySelector("[data-image-crop-stage] img");
    cropImage?.addEventListener("load", updateImageCropPreview, { once: true });
    updateImageCropPreview();
  }
  void hydrateNoteImages(root);
  requestAnimationFrame(() => {
    const editor = root.querySelector(".editor-panel");
    if (editorShouldBeOpen && !editorWasOpen) editor?.classList.add("is-open");
    if (state.mentionContext && (state.editorOpen || state.inlineEditorOpen)) renderMentionMenu();
  });
}

function updateDeleteConfirmation() {
  const host = root.querySelector(".delete-confirmation-host");
  if (!host) return;
  const pending = state.pendingDelete;
  if (!pending) {
    host.replaceChildren();
    delete host.dataset.deleteKey;
    return;
  }
  const key = `${pending.type}:${pending.id}`;
  if (host.dataset.deleteKey === key) return;
  const items = pending.type === "note" ? state.notes : state.notebooks;
  const item = items.find((entry) => entry.id === pending.id);
  host.innerHTML = `
    <div class="delete-confirmation-overlay" data-delete-overlay>
      <button class="delete-confirmation-scrim" type="button" data-cancel-delete aria-label="${t("Отмена")}"></button>
      <section class="delete-confirmation" role="alertdialog" aria-modal="true" aria-labelledby="delete-confirmation-title" aria-describedby="delete-confirmation-description">
        <div class="delete-confirmation__icon">${icon("trash")}</div>
        <h2 id="delete-confirmation-title">${t("Удалить навсегда?")}</h2>
        <p class="delete-confirmation__item">${escapeHtml(item?.title || t("Выбранный элемент"))}</p>
        <p id="delete-confirmation-description">${t("Это действие нельзя отменить. Элемент будет удалён без возможности восстановления.")}</p>
        <div class="delete-confirmation__actions">
          <button type="button" class="delete-confirmation__cancel" data-cancel-delete>${t("Отмена")}</button>
          <button type="button" class="delete-confirmation__confirm" data-confirm-delete>${t("Удалить навсегда")}</button>
        </div>
      </section>
    </div>`;
  host.dataset.deleteKey = key;
  requestAnimationFrame(() => host.querySelector(".delete-confirmation__cancel")?.focus());
}

function dismissDeleteConfirmation() {
  const pending = state.pendingDelete;
  state.pendingDelete = null;
  render();
  if (!pending) return;
  const dataKey = pending.type === "note" ? "permanentlyDeleteNote" : "permanentlyDeleteNotebook";
  root.querySelectorAll(`[data-permanently-delete-${pending.type}]`)
    .forEach((button) => {
      if (button.dataset[dataKey] === pending.id) button.focus();
    });
}

function updateAccountDrawer() {
  const overlay = root.querySelector(".account-overlay");
  const drawer = overlay?.querySelector(".account-drawer");
  if (!overlay || !drawer) return;
  const focusedSetting = root.querySelector("[data-setting]:focus")?.dataset.setting;
  const template = document.createElement("template");
  template.innerHTML = renderAccountDrawer().trim();
  const nextDrawer = template.content.querySelector(".account-drawer");
  if (nextDrawer) drawer.innerHTML = nextDrawer.innerHTML;
  overlay.classList.toggle("is-open", state.accountOpen);
  overlay.setAttribute("aria-hidden", String(!state.accountOpen));
  drawer.setAttribute("aria-modal", String(state.accountOpen));
  if (focusedSetting) root.querySelector(`[data-setting="${focusedSetting}"]`)?.focus();
}

function closeEditor() {
  const editor = root.querySelector(".editor-panel");
  discardPendingNoteImages();
  state.editorOpen = false;
  state.inlineEditorOpen = false;
  state.mentionContext = null;
  state.mentionCandidates = [];
  const mentionMenu = root.querySelector("[data-mention-menu]");
  if (mentionMenu) mentionMenu.hidden = true;
  if (!editor?.classList.contains("is-open")) {
    render();
    return;
  }
  editor.classList.remove("is-open");
  window.setTimeout(() => {
    if (!state.editorOpen) render();
  }, 500);
}

function closeNotebookEditor() {
  const editor = root.querySelector(".editor-panel");
  state.notebookEditorOpen = false;
  if (!editor?.classList.contains("is-open")) {
    render();
    return;
  }
  editor.classList.remove("is-open");
  window.setTimeout(() => {
    if (!state.notebookEditorOpen) render();
  }, 500);
}

function openNotebookEditor() {
  state.createMenuOpen = false;
  state.trashOpen = false;
  state.editorOpen = false;
  state.tagEditorOpen = false;
  state.notebookEditorOpen = true;
  state.notebookDraft = freshNotebookDraft();
  render();
}

function openTagEditor() {
  state.createMenuOpen = false;
  state.trashOpen = false;
  state.editorOpen = false;
  state.notebookEditorOpen = false;
  state.tagEditorOpen = true;
  render();
}

function closeTagEditor() {
  state.tagEditorOpen = false;
  render();
}

function updateNotebookFlip(direction) {
  const notebook = selectedNotebook();
  if (!notebook || state.notebookFlipDirection) return;
  const step = notebookLayout(notebook) === "double" ? 2 : 1;
  const lastIndex = notebookLastPageIndex(notebook);
  const currentIndex = Math.min(lastIndex, Math.floor(Math.max(0, state.notebookPageIndex) / step) * step);
  const nextIndex = direction === "next"
    ? Math.min(lastIndex, currentIndex + step)
    : Math.max(0, currentIndex - step);
  if (nextIndex === currentIndex) return;
  if (step === 2) {
    const side = direction === "next" ? "right" : "left";
    const sheet = root.querySelector(`[data-notebook-side="${side}"]`);
    if (!sheet) return;
    const turn = { notebookId: notebook.id, direction, nextIndex, sheet };
    state.notebookDrag = turn;
    state.notebookFlipDirection = direction;
    sheet.classList.add("is-settling");
    sheet.style.setProperty("--turn-angle", direction === "next" ? "-180deg" : "180deg");
    window.setTimeout(() => completeNotebookTurn(turn), 540);
    return;
  }
  state.notebookPageIndex = nextIndex;
  state.notebookFlipDirection = direction;
  render();
  window.setTimeout(() => {
    state.notebookFlipDirection = null;
    root.querySelectorAll("[data-notebook-page]").forEach((page) => page.classList.remove(`is-turning-${direction}`));
  }, 460);
}

function completeNotebookTurn(turn) {
  if (state.notebookDrag !== turn) return;
  const notebook = selectedNotebook();
  if (notebook?.id === turn.notebookId) {
    state.notebookPageIndex = Math.min(notebookLastPageIndex(notebook), Math.max(0, turn.nextIndex));
  }
  state.notebookDrag = null;
  state.notebookFlipDirection = null;
  render();
}

function settleNotebookDrag(drag, shouldTurn) {
  if (state.notebookDrag !== drag) return;
  drag.sheet.classList.remove("is-dragging");
  drag.sheet.classList.add("is-settling");
  if (shouldTurn) {
    const notebook = selectedNotebook();
    if (!notebook || notebook.id !== drag.notebookId) {
      state.notebookDrag = null;
      state.notebookFlipDirection = null;
      render();
      return;
    }
    state.notebookFlipDirection = drag.direction;
    drag.sheet.style.setProperty("--turn-angle", drag.direction === "next" ? "-180deg" : "180deg");
    window.setTimeout(() => completeNotebookTurn(drag), 540);
    return;
  }
  drag.sheet.style.setProperty("--turn-angle", "0deg");
  window.setTimeout(() => {
    if (state.notebookDrag !== drag) return;
    drag.sheet.classList.remove("is-settling");
    drag.sheet.style.removeProperty("--turn-angle");
    state.notebookDrag = null;
    render();
  }, 460);
}

function syncDraftFromForm() {
  const form = root.querySelector("#note-editor-form");
  if (!form) return;
  const fields = new FormData(form);
  state.draft.title = String(fields.get("title") || "");
  state.draft.type = String(fields.get("type") || state.draft.type);
  state.draft.tag = String(fields.get("tag") || state.draft.tag);
  const contentEditor = form.querySelector("[data-note-content]");
  if (contentEditor) {
    state.draft.content = serializeEditorContent(contentEditor);
    state.draft.mentions = collectEditorMentions(contentEditor);
  }

  const taskInputs = [...form.querySelectorAll("[data-task-draft]")];
  if (taskInputs.length) {
    state.draft.tasks = taskInputs.map((input, index) => ({
      text: input.value,
      done: state.draft.tasks[index]?.done || false,
    }));
  }

  for (const field of form.querySelectorAll("[data-branch-field]")) {
    const branch = state.draft.branches[Number(field.dataset.branchField)];
    if (!branch) continue;
    const key = field.dataset.field;
    if (key === "tasks") {
      branch.tasks = field.value.split("|").map((text) => ({ text: text.trim(), done: false })).filter((task) => task.text);
    } else {
      branch[key] = key === "taskIndex" ? Number(field.value) : field.value;
    }
  }
}

function renderSidebar() {
  const tags = ["all", ...allTags()];
  const allItems = [...state.notes, ...state.notebooks].filter((item) => !item.deletedAt);
  const trashCount = [...state.notes, ...state.notebooks].filter((item) => item.deletedAt).length;
  const counts = allItems.reduce((result, item) => {
    result.set(item.tag, (result.get(item.tag) || 0) + 1);
    return result;
  }, new Map());
  const tagLabel = (tag) => tag === "all" ? t("Все заметки") : t(tag);
  return `
    <aside class="notes-sidebar">
      <div class="create-actions">
        <button class="create-note-button" type="button" data-create-note>${icon("plus")}<span>${t("Создать заметку")}</span></button>
        <button class="create-options-trigger ${state.createMenuOpen ? "is-open" : ""}" type="button" data-create-options aria-label="${t("Дополнительные варианты создания")}" aria-expanded="${state.createMenuOpen}">${icon("chevron")}</button>
        <div class="create-options ${state.createMenuOpen ? "is-open" : ""}" ${state.createMenuOpen ? "" : "hidden"}>
          <button type="button" data-create-notebook>${icon("book")}<span><strong>${t("Создать блокнот")}</strong><small>${t("Пустые листы для письма от руки или текста")}</small></span></button>
          <button type="button" data-create-tag>${icon("plus")}<span><strong>${t("Создать тег")}</strong><small>${t("Создавайте свои теги для заметок и блокнотов")}</small></span></button>
        </div>
      </div>
      <label class="note-search">
        ${icon("search")}
        <input type="search" data-note-search value="${escapeHtml(state.query)}" placeholder="${t("Поиск заметок")}" />
      </label>
      ${state.trashOpen ? "" : `<nav class="tag-filters" aria-label="${t("Тег")}">
        ${tags.map((tag) => `
          <button type="button" data-tag-filter="${escapeHtml(tag)}" class="${state.filterTag === tag ? "is-active" : ""}">
            <span>${tag === "all" ? '<span class="tag-dot tag-dot--all"></span>' : renderTagDot(tag)}${escapeHtml(tagLabel(tag))}</span>
            <small>${tag === "all" ? allItems.length : (counts.get(tag) || 0)}</small>
          </button>`).join("")}
      </nav>`}
      <button type="button" class="trash-toggle ${state.trashOpen ? "is-active" : ""}" data-trash-toggle aria-pressed="${state.trashOpen}">
        ${icon("trash")}<span>${t("Корзина")}</span><small>${trashCount}</small>
      </button>
      <div class="note-list">
        ${renderNoteList()}
      </div>
    </aside>`;
}

function filteredNotes() {
  return state.notes.filter((note) => {
    if (note.deletedAt) return false;
    const tagMatches = state.filterTag === "all" || note.tag === state.filterTag;
    const queryMatches = !state.query || `${note.title} ${note.content}`.toLowerCase().includes(state.query.toLowerCase());
    return tagMatches && queryMatches;
  }).sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
}

function filteredNotebooks() {
  return state.notebooks.filter((notebook) => {
    if (notebook.deletedAt) return false;
    const tagMatches = state.filterTag === "all" || notebook.tag === state.filterTag;
    const queryMatches = !state.query || `${notebook.title} ${notebook.pages?.map((page) => page.content).join(" ") || ""}`.toLowerCase().includes(state.query.toLowerCase());
    return tagMatches && queryMatches;
  }).sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
}

function matchesTrashQuery(item) {
  return !state.query || `${item.title} ${item.content || ""} ${item.pages?.map((page) => page.content).join(" ") || ""}`
    .toLowerCase().includes(state.query.toLowerCase());
}

function renderTrashItem(item, type) {
  return `
    <article class="note-list-item trash-item">
      <div class="note-list-item__open">
        <span class="note-list-item__top"><strong>${escapeHtml(item.title)}</strong></span>
        <span class="note-list-item__preview">${t("В корзине")} · ${formatDateTime(item.deletedAt)}</span>
      </div>
      <div class="trash-item__actions">
        <button type="button" data-restore-${type}="${escapeHtml(item.id)}">${icon("restore")}<span>${t("Восстановить")}</span></button>
        <button type="button" data-permanently-delete-${type}="${escapeHtml(item.id)}" aria-label="${t("Удалить навсегда")}" title="${t("Удалить навсегда")}">${icon("trash")}</button>
      </div>
    </article>`;
}

function renderNotebookListItem(notebook) {
  const selected = notebook.id === state.selectedNotebookId;
  return `
    <article class="note-list-item notebook-list-item ${selected ? "is-selected" : ""}">
      <button type="button" class="note-list-item__open" data-notebook-id="${escapeHtml(notebook.id)}" aria-pressed="${selected}">
        <span class="note-list-item__top"><span class="notebook-list-icon notebook-list-icon--${escapeHtml(notebook.format)}">${icon("book")}</span><strong>${escapeHtml(notebook.title)}</strong></span>
        <span class="note-list-item__preview">${t(notebook.format === "grid" ? "В клетку" : notebook.format === "ruled" ? "В линейку" : "Пустая")} · ${notebook.pages?.length || 1} ${t("Лист").toLocaleLowerCase()}</span>
        <span class="note-list-item__meta"><span class="note-list-item__tag note-tag--${tagClass(notebook.tag)}"${tagStyle(notebook.tag)}>${escapeHtml(t(notebook.tag))}</span><small title="${t("Изменено")}: ${formatDateTime(itemDates(notebook).updatedAt)}">${formatDate(itemDates(notebook).updatedAt)}</small></span>
      </button>
      <button type="button" class="note-delete" data-delete-notebook="${escapeHtml(notebook.id)}" aria-label="${t("Переместить в корзину")}" title="${t("Переместить в корзину")}">${icon("trash")}</button>
    </article>`;
}

function renderNoteListItem(note) {
  const selected = note.id === state.selectedId;
  const preview = note.content
    ? renderNotePreview(note)
    : escapeHtml(note.tasks?.map((task) => task.text).join(" · ") || "");
  return `
    <article class="note-list-item ${selected ? "is-selected" : ""}">
      <button type="button" class="note-list-item__open" data-note-id="${note.id}" aria-pressed="${selected}">
        <span class="note-list-item__top"><strong>${escapeHtml(note.title)}</strong></span>
        <span class="note-list-item__preview">${preview}</span>
        <span class="note-list-item__meta"><span class="note-list-item__tag note-tag--${tagClass(note.tag)}"${tagStyle(note.tag)}>${escapeHtml(t(note.tag))}</span><small title="${t("Изменено")}: ${formatDateTime(itemDates(note).updatedAt)}">${formatDate(itemDates(note).updatedAt)}</small></span>
      </button>
      <button type="button" class="note-delete" data-delete-note="${note.id}" aria-label="${t("Переместить в корзину")}" title="${t("Переместить в корзину")}">${icon("trash")}</button>
    </article>`;
}

function renderMain() {
  const notebook = selectedNotebook();
  const note = selectedNote();
  return `
    <section class="note-canvas">
      ${state.inlineEditorOpen ? renderInlineNoteEditor() : notebook ? renderNotebookDetail(notebook) : note ? renderNoteDetail(note) : `
        <div class="canvas-empty">
          <div class="canvas-empty__art">${icon("note")}</div>
          <strong>${t("Нет заметок")}</strong>
          <span>${t("Создайте первую заметку")}</span>
        </div>`}
      ${state.tagEditorOpen ? renderTagEditor() : state.notebookEditorOpen ? renderNotebookEditor() : state.editorOpen ? renderEditor() : ""}
    </section>`;
}

function renderInlineNoteEditor() {
  const draft = state.draft;
  return `
    <article class="note-inline-editor">
      <form id="note-editor-form" class="note-inline-editor__form">
        <div class="note-inline-editor__scroll">
          <header class="note-inline-editor__header">
            <input class="note-inline-editor__title" name="title" maxlength="80" value="${escapeHtml(draft.title)}" placeholder="${t("Название")}" aria-label="${t("Название")}" required>
            <div class="note-inline-editor__controls">
              <label>${t("Тег")}<select name="tag">
                ${allTags().map((tag) => `<option value="${escapeHtml(tag)}" ${draft.tag === tag ? "selected" : ""}>${escapeHtml(t(tag))}</option>`).join("")}
              </select></label>
              <label>${t("Тип заметки")}<select name="type">
                ${["text", "checklist", "mixed"].map((type) => `<option value="${type}" ${draft.type === type ? "selected" : ""}>${type === "text" ? t("Текст") : type === "checklist" ? t("Список задач") : t("Текст + задачи")}</option>`).join("")}
              </select></label>
              <button type="button" class="note-inline-editor__cancel" data-editor-close>${t("Отмена")}</button>
            </div>
          </header>
          <div class="mention-field note-inline-editor__content">
            <label>${t("Содержимое")}</label>
            <div class="note-image-tools">
              <button type="button" class="note-image-add" data-add-note-image aria-label="${t("Добавить фото")}">${icon("plus")} ${t("Добавить фото")}</button>
              <input type="file" data-note-image-input accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden>
            </div>
            <div class="note-content-editor" data-note-content contenteditable="true" role="textbox" aria-multiline="true" aria-label="${t("Содержимое")}" data-placeholder="${t("Содержимое")}">${renderEditableContent(draft)}</div>
            <div class="mention-menu" data-mention-menu hidden></div>
          </div>
          ${draft.type !== "text" ? `
            <section class="task-editor">
              <div class="section-heading"><span>${t("Список задач")}</span><button type="button" data-add-task>${icon("plus")} ${t("Добавить элемент")}</button></div>
              <div data-task-list>
                ${draft.tasks.map((task, index) => `
                  <div class="task-row"><input type="text" data-task-draft="${index}" value="${escapeHtml(task.text)}" placeholder="${t("Содержимое")}"><button type="button" data-remove-task="${index}" aria-label="${t("Удалить элемент")}">${icon("trash")}</button></div>`).join("")}
              </div>
            </section>` : ""}
          <details class="note-inline-editor__branches" ${draft.branches.length ? "open" : ""}>
            <summary>${t("Мини-заметки")} · ${draft.branches.length}</summary>
            <section class="branches-editor">
              <div class="section-heading"><span>${t("Мини-заметки")}</span><button type="button" data-add-branch>${icon("plus")} ${t("Добавить ветку")}</button></div>
              ${draft.branches.map((branch, index) => renderBranchEditor(branch, index, draft.tasks)).join("")}
            </section>
          </details>
        </div>
        <div class="note-inline-editor__actions">
          <button type="button" class="button button--secondary" data-editor-close>${t("Отмена")}</button>
          <button type="submit" class="button button--primary">${t("Сохранить")}</button>
        </div>
      </form>
    </article>`;
}

function renderNoteDetail(note) {
  const dates = itemDates(note);
  return `
    <article class="note-detail">
      <header class="note-detail__header">
        <div><span class="note-tag note-tag--${tagClass(note.tag)}"${tagStyle(note.tag)}>${escapeHtml(t(note.tag))}</span><h1>${escapeHtml(note.title)}</h1>${renderItemDates(dates)}</div>
        <button type="button" class="detail-edit" data-edit-note="${note.id}">${t("Редактировать")}</button>
      </header>
      ${note.content ? `<div class="note-detail__text">${renderNoteContent(note)}</div>` : ""}
      ${note.type !== "text" && note.tasks?.length ? `<div class="checklist">
        ${note.tasks.map((task, index) => `
          <label class="checklist-item ${task.done ? "is-done" : ""}">
            <input type="checkbox" data-task-note="${note.id}" data-task-index="${index}" ${task.done ? "checked" : ""}>
            <span>${escapeHtml(task.text)}</span>
          </label>`).join("")}
      </div>` : ""}
      ${note.branches?.length ? `<div class="branches">${note.branches.map((branch) => renderBranch(note, branch)).join("")}</div>` : ""}
    </article>`;
}

function renderItemDates(dates) {
  return `<div class="item-dates"><span><small>${t("Создано")}</small><time>${formatDateTime(dates.createdAt)}</time></span><span><small>${t("Изменено")}</small><time>${formatDateTime(dates.updatedAt)}</time></span></div>`;
}

function renderNotebookEditor() {
  const draft = state.notebookDraft;
  return `
    <aside class="editor-panel" aria-hidden="${!state.notebookEditorOpen}">
      <header class="editor-header">
        <div><span class="eyebrow">LIMON NOTES</span><h2>${t("Новый блокнот")}</h2></div>
        <button type="button" class="editor-close" data-notebook-editor-close aria-label="${t("Отмена")}"><span></span></button>
      </header>
      <form id="notebook-editor-form" class="editor-form">
        <label>${t("Название")}<input name="title" maxlength="80" value="${escapeHtml(draft.title)}" placeholder="${t("Название")}" required></label>
        <div class="editor-grid">
          <label>${t("Формат страницы")}<select name="format">
            <option value="blank" ${draft.format === "blank" ? "selected" : ""}>${t("Пустая страница")}</option>
            <option value="ruled" ${draft.format === "ruled" ? "selected" : ""}>${t("В линейку")}</option>
            <option value="grid" ${draft.format === "grid" ? "selected" : ""}>${t("В клетку")}</option>
          </select></label>
          <label>${t("Тег")}<select name="tag">
            ${allTags().map((tag) => `<option value="${escapeHtml(tag)}" ${draft.tag === tag ? "selected" : ""}>${escapeHtml(t(tag))}</option>`).join("")}
          </select></label>
        </div>
        <div class="editor-grid">
          <label>${t("Цвет бумаги")}<select name="paper">
            <option value="white" ${draft.paper === "white" ? "selected" : ""}>${t("Белая")}</option>
            <option value="cream" ${draft.paper === "cream" ? "selected" : ""}>${t("Кремовая")}</option>
          </select></label>
          <label>${t("Интервал строк")}<select name="lineSpacing">
            <option value="regular" ${draft.lineSpacing === "regular" ? "selected" : ""}>${t("Обычный")}</option>
            <option value="wide" ${draft.lineSpacing === "wide" ? "selected" : ""}>${t("Широкий")}</option>
          </select></label>
        </div>
        <div class="editor-grid">
          <label>${t("Режим блокнота")}<select name="layout">
            <option value="single" ${draft.layout === "single" ? "selected" : ""}>${t("Одинарный")}</option>
            <option value="double" ${draft.layout === "double" ? "selected" : ""}>${t("Двойной")}</option>
          </select></label>
          <label>${t("Линии полей")}<select name="margin">
            <option value="none" ${draft.margin === "none" ? "selected" : ""}>${t("Нет")}</option>
            <option value="left" ${draft.margin === "left" ? "selected" : ""}>${t("Только слева")}</option>
            <option value="right" ${draft.margin === "right" ? "selected" : ""}>${t("Только справа")}</option>
            <option value="both" ${draft.margin === "both" ? "selected" : ""}>${t("Слева и справа")}</option>
          </select></label>
        </div>
        <div class="notebook-setup-preview notebook-paper--${draft.format} notebook-paper--${draft.paper} notebook-margin--${draft.margin} notebook-spacing--${draft.lineSpacing} notebook-setup-preview--${draft.layout}" aria-hidden="true"><span></span><span></span></div>
        <p class="notebook-setup-hint">${t("Содержимое появится после создания. Чтобы начать писать, откройте блокнот и нажмите на карандаш.")}</p>
        <div class="editor-actions"><button type="button" class="button button--secondary" data-notebook-editor-close>${t("Отмена")}</button><button type="submit" class="button button--primary">${t("Создать")}</button></div>
      </form>
    </aside>`;
}

function renderTagEditor() {
  const defaultColor = "#8b72e8";
  return `
    <aside class="editor-panel" aria-hidden="${!state.tagEditorOpen}">
      <header class="editor-header">
        <div><span class="eyebrow">LIMON NOTES</span><h2>${t("Создать тег")}</h2></div>
        <button type="button" class="editor-close" data-tag-editor-close aria-label="${t("Отмена")}"><span></span></button>
      </header>
      <form id="tag-editor-form" class="editor-form">
        <label>${t("Название тега")}<input name="name" maxlength="32" placeholder="${t("Название тега")}" required></label>
        <label>${t("Цвет кружочка")}
          <span class="tag-color-control">
            <input type="color" name="color" value="${defaultColor}" aria-label="${t("Цвет кружочка")}">
            <span class="tag-color-preview"><i data-tag-preview-dot style="--custom-tag-color:${defaultColor}"></i><span data-tag-preview-label>${t("Новый тег")}</span></span>
          </span>
        </label>
        <p class="notebook-setup-hint">${t("Создавайте свои теги для заметок и блокнотов")}</p>
        <div class="editor-actions"><button type="button" class="button button--secondary" data-tag-editor-close>${t("Отмена")}</button><button type="submit" class="button button--primary">${t("Создать")}</button></div>
      </form>
    </aside>`;
}

function renderNotebookSheet(notebook, page, pageIndex, side, backPage = null, underlay = false) {
  const layout = notebookLayout(notebook);
  const margin = notebookSheetMargin(notebook, side);
  const pageClasses = [
    "notebook-paper",
    `notebook-paper--${escapeHtml(notebook.format || "ruled")}`,
    `notebook-paper--${escapeHtml(notebook.paper || "white")}`,
    `notebook-spacing--${escapeHtml(notebook.lineSpacing || "regular")}`,
    `notebook-margin--${margin}`,
    `notebook-sheet--${underlay ? `underlay-${side}` : side}`,
    underlay ? "notebook-paper--underlay" : "",
    layout === "single" && state.notebookFlipDirection ? `is-turning-${state.notebookFlipDirection}` : "",
  ].filter(Boolean).join(" ");
  const pageContent = !underlay && state.notebookWriteMode
    ? `<div class="notebook-paper__writing" data-notebook-content data-notebook-page-index="${pageIndex}" contenteditable="true" role="textbox" aria-multiline="true" aria-label="${t("Содержимое")}" data-placeholder="${t("Пустая страница")}">${escapeHtml(page.content || "")}</div>`
    : `<div class="notebook-paper__text">${escapeHtml(page.content || "")}</div>`;
  const backMarkup = backPage ? `
    <div class="notebook-paper__back notebook-paper--${escapeHtml(notebook.format || "ruled")} notebook-paper--${escapeHtml(notebook.paper || "white")} notebook-spacing--${escapeHtml(notebook.lineSpacing || "regular")}" aria-hidden="true">
      <div class="notebook-paper__content"><div class="notebook-paper__text">${escapeHtml(backPage.content || "")}</div></div>
    </div>` : "";
  const pageAttributes = underlay
    ? ""
    : `data-notebook-page data-notebook-page-index="${pageIndex}" data-notebook-side="${side}"`;
  const lastPageIndex = notebookLastPageIndex(notebook);
  const canTurn = !underlay && layout === "double" &&
    (side === "right" ? pageIndex + 1 <= lastPageIndex : pageIndex > 0);
  const corner = underlay ? "" : `<span class="notebook-paper__turn-corner ${canTurn ? "is-available" : ""}" aria-hidden="true"></span>`;
  return `<div class="${pageClasses}" ${pageAttributes}><div class="notebook-paper__content">${pageContent}</div>${backMarkup}${corner}</div>`;
}

function renderNotebookDetail(notebook) {
  const layout = notebookLayout(notebook);
  const dates = itemDates(notebook);
  const pages = notebook.pages?.length ? notebook.pages : [{ content: "" }];
  const doublePage = layout === "double";
  const step = doublePage ? 2 : 1;
  const pageIndex = Math.min(notebookLastPageIndex(notebook), Math.floor(Math.max(0, state.notebookPageIndex) / step) * step);
  const rightPageIndex = pageIndex + 1;
  const pageEnd = doublePage ? Math.min(rightPageIndex + 1, pages.length) : pageIndex + 1;
  const currentPage = pages[pageIndex] || { content: "" };
  const nextPage = pages[rightPageIndex] || { content: "" };
  const nextSpreadBack = doublePage ? pages[pageIndex + 2] : null;
  const nextSpreadRight = doublePage ? pages[pageIndex + 3] : null;
  const previousSpreadLeft = doublePage && pageIndex >= 2 ? pages[pageIndex - 2] : null;
  const previousSpreadBack = doublePage && pageIndex >= 1 ? pages[pageIndex - 1] : null;
  return `
    <article class="notebook-detail">
      <header class="note-detail__header notebook-detail__header">
        <div>
          <span class="note-tag note-tag--${tagClass(notebook.tag)}"${tagStyle(notebook.tag)}>${escapeHtml(t(notebook.tag))}</span>
          <h1>${escapeHtml(notebook.title)}</h1>
          <span class="notebook-detail__subtitle">${t("Перелистывайте страницы и записывайте идеи")}</span>
          ${renderItemDates(dates)}
        </div>
        <button type="button" class="notebook-write-toggle ${state.notebookWriteMode ? "is-writing" : ""}" data-notebook-write-toggle aria-label="${t(state.notebookWriteMode ? "Готово" : "Начать писать")}" title="${t(state.notebookWriteMode ? "Готово" : "Начать писать")}">
          ${state.notebookWriteMode ? t("Готово") : icon("pencil")}
        </button>
      </header>
      <div class="notebook-viewer">
        <div class="notebook-book notebook-book--${layout}">
          ${doublePage && previousSpreadLeft ? renderNotebookSheet(notebook, previousSpreadLeft, pageIndex - 2, "left", null, true) : ""}
          ${doublePage && nextSpreadRight ? renderNotebookSheet(notebook, nextSpreadRight, pageIndex + 3, "right", null, true) : ""}
          ${renderNotebookSheet(notebook, currentPage, pageIndex, doublePage ? "left" : "single", previousSpreadBack)}
          ${doublePage ? renderNotebookSheet(notebook, nextPage, rightPageIndex, "right", nextSpreadBack) : ""}
        </div>
        <footer class="notebook-controls">
          <button type="button" class="notebook-page-button" data-notebook-prev ${pageIndex === 0 ? "disabled" : ""} aria-label="${t("Предыдущий лист")}">${icon("pageLeft")}</button>
          <span>${doublePage ? `${t("Страницы")} ` : `${t("Лист")} `}<strong>${pageIndex + 1}${doublePage ? `–${pageEnd}` : ""}</strong> / ${pages.length}</span>
          ${state.notebookWriteMode ? `<button type="button" class="notebook-new-page" data-notebook-new-page>${icon("plus")} ${t(doublePage ? "Новый разворот" : "Новый лист")}</button>` : ""}
          <button type="button" class="notebook-page-button" data-notebook-next ${pageIndex >= notebookLastPageIndex(notebook) ? "disabled" : ""} aria-label="${t("Следующий лист")}">${icon("pageRight")}</button>
        </footer>
      </div>
    </article>`;
}

function renderNoteContent(note) {
  return renderNoteText(note.content, note.mentions || [], false, true);
}

function renderNoteImage(image, editable) {
  const imagePosition = image.overlap
    ? `left:${image.x}%;top:${image.y}%;`
    : "";
  const imageClasses = [
    "note-image",
    editable ? "note-image--editable" : "note-image--view",
    image.overlap ? "note-image--overlap" : "",
    image.crop?.active ? "note-image--cropped" : "",
    editable && state.selectedNoteImageId === image.id ? "is-selected" : "",
  ].filter(Boolean).join(" ");
  const crop = image.crop?.active ? image.crop : null;
  const controls = editable ? [
    `<button type="button" class="note-image__menu-trigger" data-image-menu aria-label="${t("Настройки фото")}" title="${t("Настройки фото")}">⋯</button>`,
    `<span class="note-image__menu" data-image-menu-content ${state.selectedNoteImageId === image.id && state.noteImageMenuOpen ? "" : "hidden"}><button type="button" data-image-toggle-overlap>${t(image.overlap ? "Не перекрывать текст" : "Перекрывать текст")}</button><button type="button" data-image-crop>${t("Обрезать фото")}</button><button type="button" data-image-delete>${t("Удалить фото")}</button></span>`,
    `<span class="note-image__resize" data-image-resize role="button" tabindex="-1" aria-label="${t("Изменить размер")}" title="${t("Изменить размер")}"></span>`,
  ].join("") : "";
  return `<span class="${imageClasses}" data-note-image data-image-id="${escapeHtml(image.id)}" data-image-width="${image.width}" data-image-overlap="${image.overlap ? "true" : "false"}" data-image-x="${image.x}" data-image-y="${image.y}" data-image-crop-active="${crop ? "true" : "false"}" data-image-crop-mode="${crop?.mode || ""}" data-image-crop-x="${crop?.x ?? 0}" data-image-crop-y="${crop?.y ?? 0}" data-image-crop-width="${crop?.width ?? 100}" data-image-crop-height="${crop?.height ?? 100}" data-image-crop-zoom="${crop?.zoom ?? 100}" data-image-crop-aspect="${crop?.aspect ?? ""}" ${editable ? 'contenteditable="false" draggable="true"' : ""} style="width:${image.width}%;${imagePosition}"><img data-note-image-src="${escapeHtml(image.id)}" alt="${t("Изображение")}" draggable="false">${controls}</span>`;
}

function imageCropRectangle(image, crop) {
  const aspect = Math.min(100, Math.max(0.01, Number(crop.aspect) || image.naturalWidth / image.naturalHeight));
  if (!Number.isFinite(aspect)) return null;
  if (crop.mode !== "rect") return legacyImageCropToRect(crop, aspect);
  const x = Math.min(99, Math.max(0, Number(crop.x) || 0));
  const y = Math.min(99, Math.max(0, Number(crop.y) || 0));
  const width = Math.min(100 - x, Math.max(1, Number(crop.width) || 100));
  const height = Math.min(100 - y, Math.max(1, Number(crop.height) || 100));
  return { ...crop, x, y, width, height, aspect };
}

function applyImageCropLayout(wrapper, image, crop) {
  if (!wrapper || !image || !crop?.active) return;
  const rect = imageCropRectangle(image, crop);
  if (!rect) return;
  const aspect = image.naturalWidth / image.naturalHeight;
  const frameAspect = aspect * rect.width / rect.height;
  const frameWidth = wrapper.getBoundingClientRect().width;
  if (!Number.isFinite(frameAspect) || frameAspect <= 0 || !frameWidth) return;
  const frameHeight = frameWidth / frameAspect;
  const imageWidth = frameWidth * 100 / rect.width;
  const imageHeight = frameHeight * 100 / rect.height;
  wrapper.dataset.imageCropMode = "rect";
  wrapper.dataset.imageCropAspect = String(aspect);
  wrapper.dataset.imageCropX = String(rect.x);
  wrapper.dataset.imageCropY = String(rect.y);
  wrapper.dataset.imageCropWidth = String(rect.width);
  wrapper.dataset.imageCropHeight = String(rect.height);
  wrapper.style.aspectRatio = `${frameAspect}`;
  wrapper.style.height = `${frameHeight}px`;
  image.style.position = "absolute";
  image.style.width = `${imageWidth}px`;
  image.style.height = `${imageHeight}px`;
  image.style.left = `${-frameWidth * rect.x / rect.width}px`;
  image.style.top = `${-frameHeight * rect.y / rect.height}px`;
  image.style.maxWidth = "none";
  image.style.maxHeight = "none";
  image.style.objectFit = "fill";
  image.style.borderRadius = "0";
}

async function hydrateNoteImages(container) {
  const imageElements = container.querySelectorAll("[data-note-image-src]:not([src])");
  await Promise.all([...imageElements].map(async (element) => {
    const id = element.dataset.noteImageSrc;
    try {
      let url = state.noteImageUrls.get(id);
      if (!url) {
        const blob = await loadNoteImage(id);
        if (!blob) throw new Error(`Image "${id}" is missing from local storage.`);
        url = URL.createObjectURL(blob);
        state.noteImageUrls.set(id, url);
      }
      if (element.isConnected) {
        element.src = url;
        const wrapper = element.closest("[data-note-image]");
        if (element.complete && element.naturalWidth) {
          applyImageCropLayout(wrapper, element, wrapper?.dataset.imageCropActive === "true" ? {
            active: true,
            mode: wrapper.dataset.imageCropMode,
            x: Number(wrapper.dataset.imageCropX),
            y: Number(wrapper.dataset.imageCropY),
            width: Number(wrapper.dataset.imageCropWidth),
            height: Number(wrapper.dataset.imageCropHeight),
            zoom: Number(wrapper.dataset.imageCropZoom),
            aspect: Number(wrapper.dataset.imageCropAspect),
          } : null);
        } else if (wrapper?.dataset.imageCropActive === "true") {
          element.addEventListener("load", () => applyImageCropLayout(wrapper, element, {
            active: true,
            mode: wrapper.dataset.imageCropMode,
            x: Number(wrapper.dataset.imageCropX),
            y: Number(wrapper.dataset.imageCropY),
            width: Number(wrapper.dataset.imageCropWidth),
            height: Number(wrapper.dataset.imageCropHeight),
            zoom: Number(wrapper.dataset.imageCropZoom),
            aspect: Number(wrapper.dataset.imageCropAspect),
          }), { once: true });
        }
      }
    } catch (error) {
      console.error(`[Limon Notes] Failed to load note image "${id}":`, error);
      if (element.isConnected) element.alt = t("Не удалось загрузить фото.");
    }
  }));
}

function showToast(message) {
  document.querySelector(".mention-toast")?.remove();
  const toast = document.createElement("div");
  toast.className = "mention-toast";
  toast.setAttribute("role", "status");
  toast.textContent = message;
  document.body.append(toast);
  requestAnimationFrame(() => toast.classList.add("is-visible"));
  window.setTimeout(() => {
    toast.classList.remove("is-visible");
    window.setTimeout(() => toast.remove(), 220);
  }, 3600);
}

function noteImageInsertionRange(editor) {
  const selection = window.getSelection();
  if (selection?.rangeCount && editor.contains(selection.anchorNode)) return selection.getRangeAt(0).cloneRange();
  const savedRange = state.noteImageInsertionRange;
  if (savedRange && editor.contains(savedRange.commonAncestorContainer)) return savedRange.cloneRange();
  const range = document.createRange();
  range.selectNodeContents(editor);
  range.collapse(false);
  return range;
}

function captureNoteImageInsertionPoint() {
  const editor = root.querySelector("[data-note-content]");
  if (editor) state.noteImageInsertionRange = noteImageInsertionRange(editor);
}

async function prepareNoteImage(file) {
  const supportedTypes = ["image/png", "image/jpeg", "image/webp", "image/gif"];
  if (!supportedTypes.includes(file.type)) throw new Error(t("Добавьте фото в формате PNG, JPEG, WebP или GIF."));
  if (file.size > 25 * 1024 * 1024) throw new Error(t("Размер фото не должен превышать 25 МБ."));
  if (file.type === "image/gif") return file;

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not prepare the image canvas.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const compressed = await new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not encode the image."));
    }, "image/webp", 0.84);
  });
  if (compressed.size > 25 * 1024 * 1024) throw new Error(t("Размер фото не должен превышать 25 МБ."));
  return compressed;
}

async function insertNoteImageFiles(files) {
  const editor = root.querySelector("[data-note-content]");
  if (!editor) return;
  let range = noteImageInsertionRange(editor);

  for (const file of files) {
    try {
      const blob = await prepareNoteImage(file);
      const id = globalThis.crypto?.randomUUID?.() || `image-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      await saveNoteImage(id, blob);
      state.pendingNoteImageIds.add(id);
      const image = { id, width: 42, overlap: false, x: 0, y: 0 };
      const template = document.createElement("template");
      template.innerHTML = renderNoteImage(image, true);
      const wrapper = template.content.firstElementChild;
      if (!wrapper) throw new Error("Could not create the image element.");
      wrapper.classList.add("is-selected");

      range.deleteContents();
      range.insertNode(wrapper);
      range = document.createRange();
      range.setStartAfter(wrapper);
      range.collapse(true);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      state.noteImageInsertionRange = range.cloneRange();
      state.selectedNoteImageId = id;
      state.noteImageMenuOpen = false;
      await hydrateNoteImages(wrapper);
      editor.focus();
      syncDraftFromForm();
    } catch (error) {
      console.error("[Limon Notes] Failed to insert note image:", error);
      const message = error instanceof Error ? error.message : "";
      const supportedTypesMessage = t("Добавьте фото в формате PNG, JPEG, WebP или GIF.");
      const sizeMessage = t("Размер фото не должен превышать 25 МБ.");
      showToast(message === supportedTypesMessage || message === sizeMessage ? message : t("Не удалось добавить фото."));
    }
  }
}

function imageReferencesInNotes() {
  return new Set(state.notes.flatMap((note) => extractNoteImageIds(note.content)));
}

async function deleteUnreferencedNoteImages(imageIds) {
  const referencedIds = imageReferencesInNotes();
  const unusedIds = [...new Set(imageIds)].filter((id) => !referencedIds.has(id));
  if (!unusedIds.length) return;
  try {
    await deleteNoteImages(unusedIds);
    for (const id of unusedIds) {
      const url = state.noteImageUrls.get(id);
      if (url) URL.revokeObjectURL(url);
      state.noteImageUrls.delete(id);
    }
  } catch (error) {
    console.error("[Limon Notes] Failed to remove unused note images:", error);
  }
}

function discardPendingNoteImages() {
  const pendingIds = [...state.pendingNoteImageIds];
  state.pendingNoteImageIds.clear();
  void deleteUnreferencedNoteImages(pendingIds);
}

async function openMentionedApp(appId) {
  if (!isTauri()) {
    showToast(t("Запуск связанных приложений доступен в настольной версии Notes."));
    return;
  }
  try {
    await invoke("open_ecosystem_app", { appId });
  } catch (error) {
    console.error(`[Limon Notes] Failed to open connected app "${appId}":`, error);
    showToast(t("Не удалось открыть приложение. Убедитесь, что оно установлено и уже запускалось на этом устройстве."));
  }
}

function renderNotePreview(note) {
  const content = note.content?.startsWith("[[limon-rich:1]]")
    ? extractRichText(note.content.slice("[[limon-rich:1]]".length))
    : note.content;
  return splitNoteContent(content).map((part) => {
    if (part.type === "image") return ` [${t("Фото")}] `;
    let content = escapeHtml(part.value).replace(/\r\n/g, " ").replace(/\n/g, " ");
    for (const mention of note.mentions || []) {
      if (!mention?.name) continue;
      content = content.split(escapeHtml(`@${mention.name}`)).join(renderMentionChip(mention, false, true));
    }
    return content;
  }).join("");
}

function renderMentionChip(mention, editable = false, compact = false, interactive = false) {
  const app = state.accountConnectedApps.find((item) => item.id === mention.id);
  const color = ["blue", "purple", "orange", "green"].includes(app?.color) ? app.color : "blue";
  const iconText = app?.icon_text || mention.name.trim().split(/\s+/).slice(0, 2).map((part) => [...part][0]).join("").toLocaleUpperCase();
  const editorAttributes = editable
    ? `contenteditable="false" data-mention-chip data-mention-id="${escapeHtml(mention.id)}" data-mention-name="${escapeHtml(mention.name)}"`
    : "";
  const classes = ["mention-chip"];
  if (editable) classes.push("mention-chip--editor");
  if (compact) classes.push("mention-chip--preview");
  const tagName = interactive && mention.id !== "notes" ? "button" : "span";
  const interactiveAttributes = tagName === "button" ? `type="button" data-open-mentioned-app="${escapeHtml(mention.id)}" aria-label="${escapeHtml(`${t("Открыть")} ${mention.name}`)}" title="${escapeHtml(t("Открыть приложение"))}"` : "";
  if (tagName === "button") classes.push("mention-chip--link");
  return `<${tagName} class="${classes.join(" ")}" ${editorAttributes} ${interactiveAttributes}><span class="mention-chip__icon mention-chip__icon--${color}">${escapeHtml(iconText)}</span><span class="mention-chip__name">${escapeHtml(mention.name)}</span></${tagName}>`;
}

function renderEditableContent(draft) {
  return renderNoteText(draft.content, draft.mentions || [], true, false);
}

function serializeEditorContent(editor) {
  const serialize = (node) => {
    if (node.nodeType === Node.TEXT_NODE) return node.nodeValue || "";
    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    if (node.matches("[data-mention-chip]")) return `@${node.dataset.mentionName || node.textContent}`;
    if (node.matches("[data-note-image]")) {
      return createNoteImageMarker({
        id: node.dataset.imageId,
        width: node.dataset.imageWidth,
        overlap: node.dataset.imageOverlap === "true",
        x: node.dataset.imageX,
        y: node.dataset.imageY,
        crop: node.dataset.imageCropActive !== "true" ? null : node.dataset.imageCropMode === "rect" ? {
          active: true,
          mode: "rect",
          x: node.dataset.imageCropX,
          y: node.dataset.imageCropY,
          width: node.dataset.imageCropWidth,
          height: node.dataset.imageCropHeight,
          aspect: node.dataset.imageCropAspect,
        } : {
          active: true,
          x: node.dataset.imageCropX,
          y: node.dataset.imageCropY,
          zoom: node.dataset.imageCropZoom,
          aspect: node.dataset.imageCropAspect,
        },
      });
    }
    if (node.tagName === "BR") return "<br>";
    const content = [...node.childNodes].map(serialize).join("");
    const tagNames = {
      B: "strong", STRONG: "strong", I: "em", EM: "em",
      S: "s", STRIKE: "s", DEL: "s", U: "u",
      UL: "ul", OL: "ol", LI: "li", P: "p", DIV: "div",
      H1: "h1", H2: "h2", H3: "h3", BLOCKQUOTE: "blockquote",
      CODE: "code", PRE: "pre",
    };
    if (node.tagName === "FONT") {
      const size = fontSizeFromLegacyValue(node.getAttribute("size"));
      return `<span style="font-size:${size}px">${content}</span>`;
    }
    if (node.tagName === "SPAN") {
      const size = sanitizeFontSize(node.style.fontSize);
      return size ? `<span style="font-size:${size}px">${content}</span>` : content;
    }
    const tagName = tagNames[node.tagName];
    return tagName ? `<${tagName}>${content}</${tagName}>` : content;
  };
  const hasFormatting = editor.querySelector("b, strong, i, em, s, strike, del, u, ul, ol, li, p, h1, h2, h3, blockquote, code, pre, font, span[style]");
  if (hasFormatting) return `[[limon-rich:1]]${serialize(editor)}`;
  const serializePlain = (node) => {
    if (node.nodeType === Node.TEXT_NODE) return node.nodeValue || "";
    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    if (node.matches("[data-mention-chip]")) return `@${node.dataset.mentionName || node.textContent}`;
    if (node.matches("[data-note-image]")) {
      return createNoteImageMarker({
        id: node.dataset.imageId,
        width: node.dataset.imageWidth,
        overlap: node.dataset.imageOverlap === "true",
        x: node.dataset.imageX,
        y: node.dataset.imageY,
        crop: node.dataset.imageCropActive !== "true" ? null : {
          active: true,
          mode: node.dataset.imageCropMode,
          x: node.dataset.imageCropX,
          y: node.dataset.imageCropY,
          width: node.dataset.imageCropWidth,
          height: node.dataset.imageCropHeight,
          aspect: node.dataset.imageCropAspect,
        },
      });
    }
    if (node.tagName === "BR") return "\n";
    const content = [...node.childNodes].map(serializePlain).join("");
    if (node !== editor && ["DIV", "P"].includes(node.tagName) && !content.endsWith("\n")) return `${content}\n`;
    return content;
  };
  return serializePlain(editor).replace(/\n+$/, "");
}

function sanitizeFontSize(value) {
  const size = Number.parseFloat(String(value || ""));
  return Number.isFinite(size) ? Math.min(72, Math.max(8, Math.round(size))) : 0;
}

function fontSizeFromLegacyValue(value) {
  const sizes = { 1: 10, 2: 12, 3: 14, 4: 16, 5: 24, 6: 32, 7: 48 };
  return sizes[value] || 14;
}

function extractRichText(html) {
  const template = document.createElement("template");
  template.innerHTML = html;
  const extract = (node) => {
    if (node.nodeType === Node.TEXT_NODE) return node.nodeValue || "";
    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    if (node.tagName === "BR") return "\n";
    const text = [...node.childNodes].map(extract).join("");
    return ["DIV", "P", "LI", "H1", "H2", "H3"].includes(node.tagName) ? `${text}\n` : text;
  };
  return extract(template.content).replace(/\n+$/, "");
}

function renderNoteText(value, mentions, editable, interactive) {
  const richContent = String(value || "").startsWith("[[limon-rich:1]]");
  if (!richContent) {
    return splitNoteContent(value).map((part) => {
      if (part.type === "image") return renderNoteImage(part.image, editable);
      return renderNoteTextRun(part.value, mentions, editable, interactive);
    }).join("");
  }
  const template = document.createElement("template");
  template.innerHTML = String(value).slice("[[limon-rich:1]]".length);
  const renderNode = (node) => {
    if (node.nodeType === Node.TEXT_NODE) return splitNoteContent(node.nodeValue).map((part) => (
      part.type === "image"
        ? renderNoteImage(part.image, editable)
        : renderNoteTextRun(part.value, mentions, editable, interactive)
    )).join("");
    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    if (node.tagName === "BR") return "<br>";
    if (["SCRIPT", "STYLE", "IFRAME", "OBJECT", "SVG", "MATH"].includes(node.tagName)) return "";
    const content = [...node.childNodes].map(renderNode).join("");
    if (node.tagName === "FONT") return `<span style="font-size:${fontSizeFromLegacyValue(node.getAttribute("size"))}px">${content}</span>`;
    if (node.tagName === "SPAN") {
      const size = sanitizeFontSize(node.style.fontSize);
      return size ? `<span style="font-size:${size}px">${content}</span>` : content;
    }
    const tags = {
      B: "strong", STRONG: "strong", I: "em", EM: "em",
      S: "s", STRIKE: "s", DEL: "s", U: "u",
      UL: "ul", OL: "ol", LI: "li", P: "p", DIV: "div",
      H1: "h1", H2: "h2", H3: "h3", BLOCKQUOTE: "blockquote",
      CODE: "code", PRE: "pre",
    };
    const tag = tags[node.tagName];
    return tag ? `<${tag}>${content}</${tag}>` : content;
  };
  return [...template.content.childNodes].map(renderNode).join("");
}

function renderNoteTextRun(value, mentions, editable, interactive) {
  let content = escapeHtml(value).replace(/\r\n/g, "\n").replace(/\n/g, "<br>");
  for (const mention of [...mentions].filter((item) => item?.name).sort((a, b) => b.name.length - a.name.length)) {
    const token = escapeHtml(`@${mention.name}`);
    content = content.split(token).join(renderMentionChip(mention, editable, false, interactive));
  }
  return content;
}

function collectEditorMentions(editor) {
  const mentions = new Map();
  for (const chip of editor.querySelectorAll("[data-mention-chip]")) {
    const { mentionId, mentionName } = chip.dataset;
    if (mentionId && mentionName) mentions.set(mentionId, { id: mentionId, name: mentionName });
  }
  return [...mentions.values()];
}

function shouldShowBranch(note, branch) {
  if (branch.show === "always") return true;
  if (branch.show === "after-all") return note.tasks?.length > 0 && note.tasks.every((task) => task.done);
  if (branch.show === "after-task") {
    const task = note.tasks?.[Number(branch.taskIndex)];
    return Boolean(task?.done);
  }
  return true;
}

function renderBranch(note, branch) {
  if (!shouldShowBranch(note, branch)) return "";
  return `
    <section class="mini-note">
      <h3>${escapeHtml(branch.title)}</h3>
      ${branch.type === "checklist" ? `<div class="checklist mini-checklist">${(branch.tasks || []).map((task) => `<label class="checklist-item ${task.done ? "is-done" : ""}"><input type="checkbox" ${task.done ? "checked" : ""}><span>${escapeHtml(task.text)}</span></label>`).join("")}</div>` : `<p>${escapeHtml(branch.content).replace(/\n/g, "<br>")}</p>`}
    </section>`;
}

function tagClass(tag) {
  if (tag === "Личное") return "personal";
  if (tag === "Обучение") return "learning";
  if (tag === "Работа") return "work";
  return state.customTags.some((item) => item.name === tag) ? "custom" : "work";
}

function tagStyle(tag) {
  const customTag = state.customTags.find((item) => item.name === tag);
  return customTag ? ` style="--custom-tag-color:${customTag.color}"` : "";
}

function renderTagDot(tag) {
  const classes = { "Личное": "personal", "Обучение": "learning", "Работа": "work" };
  const customTag = state.customTags.find((item) => item.name === tag);
  return customTag
    ? `<span class="tag-dot tag-dot--custom"${tagStyle(tag)}></span>`
    : `<span class="tag-dot tag-dot--${classes[tag] || "work"}"></span>`;
}

function renderEditor() {
  const draft = state.draft;
  return `
    <aside class="editor-panel" aria-hidden="${!state.editorOpen}">
      <header class="editor-header">
        <div><span class="eyebrow">LIMON NOTES</span><h2>${draft.id ? t("Сохранить") : t("Новая заметка")}</h2></div>
        <button type="button" class="editor-close" data-editor-close aria-label="${t("Отмена")}"><span></span></button>
      </header>
      <form id="note-editor-form" class="editor-form">
        <label>${t("Название")}<input name="title" maxlength="80" value="${escapeHtml(draft.title)}" placeholder="${t("Название")}" required></label>
        <div class="editor-grid">
          <label>${t("Тип заметки")}<select name="type">
            ${["text", "checklist", "mixed"].map((type) => `<option value="${type}" ${draft.type === type ? "selected" : ""}>${type === "text" ? t("Текст") : type === "checklist" ? t("Список задач") : t("Текст + задачи")}</option>`).join("")}
          </select></label>
          <label>${t("Тег")}<select name="tag">
            ${allTags().map((tag) => `<option value="${escapeHtml(tag)}" ${draft.tag === tag ? "selected" : ""}>${escapeHtml(t(tag))}</option>`).join("")}
          </select></label>
        </div>
        <div class="mention-field">
          <label>${t("Содержимое")}</label>
          <div class="note-image-tools">
            <button type="button" class="note-image-add" data-add-note-image aria-label="${t("Добавить фото")}">${icon("plus")} ${t("Добавить фото")}</button>
            <input type="file" data-note-image-input accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden>
          </div>
          <div class="note-content-editor" data-note-content contenteditable="true" role="textbox" aria-multiline="true" aria-label="${t("Содержимое")}" data-placeholder="${t("Содержимое")}">${renderEditableContent(draft)}</div>
          <div class="mention-menu" data-mention-menu hidden></div>
        </div>
        ${draft.type !== "text" ? `
          <section class="task-editor">
            <div class="section-heading"><span>${t("Список задач")}</span><button type="button" data-add-task>${icon("plus")} ${t("Добавить элемент")}</button></div>
            <div data-task-list>
              ${draft.tasks.map((task, index) => `
                <div class="task-row"><input type="text" data-task-draft="${index}" value="${escapeHtml(task.text)}" placeholder="${t("Содержимое")}"><button type="button" data-remove-task="${index}" aria-label="${t("Удалить элемент")}">${icon("trash")}</button></div>`).join("")}
            </div>
          </section>` : ""}
        <section class="branches-editor">
          <div class="section-heading"><span>${t("Мини-заметки")}</span><button type="button" data-add-branch>${icon("plus")} ${t("Добавить ветку")}</button></div>
          ${draft.branches.map((branch, index) => renderBranchEditor(branch, index, draft.tasks)).join("")}
        </section>
        <div class="editor-actions"><button type="button" class="button button--secondary" data-editor-close>${t("Отмена")}</button><button type="submit" class="button button--primary">${draft.id ? t("Сохранить") : t("Создать")}</button></div>
      </form>
    </aside>`;
}

function renderBranchEditor(branch, index, tasks) {
  return `
    <article class="branch-editor">
      <div class="branch-editor__head"><input type="text" data-branch-field="${index}" data-field="title" value="${escapeHtml(branch.title)}" placeholder="${t("Название")}">
        <button type="button" data-remove-branch="${index}" aria-label="${t("Удалить заметку")}">${icon("trash")}</button></div>
      <div class="editor-grid">
        <select data-branch-field="${index}" data-field="type"><option value="text" ${branch.type === "text" ? "selected" : ""}>${t("Текст")}</option><option value="checklist" ${branch.type === "checklist" ? "selected" : ""}>${t("Список задач")}</option></select>
        <select data-branch-field="${index}" data-field="show"><option value="always" ${branch.show === "always" ? "selected" : ""}>${t("Всегда")}</option><option value="after-all" ${branch.show === "after-all" ? "selected" : ""}>${t("После всех задач")}</option><option value="after-task" ${branch.show === "after-task" ? "selected" : ""}>${t("После задачи")}</option></select>
      </div>
      ${branch.show === "after-task" ? `<select data-branch-field="${index}" data-field="taskIndex">${tasks.map((task, taskIndex) => `<option value="${taskIndex}" ${Number(branch.taskIndex) === taskIndex ? "selected" : ""}>${escapeHtml(task.text || `${taskIndex + 1}`)}</option>`).join("")}</select>` : ""}
      ${branch.type === "text" ? `<textarea rows="3" data-branch-field="${index}" data-field="content" placeholder="${t("Содержимое")}">${escapeHtml(branch.content)}</textarea>` : `<input type="text" data-branch-field="${index}" data-field="tasks" value="${escapeHtml((branch.tasks || []).map((task) => task.text).join("|"))}" placeholder="${t("Список задач")} · |">`}
    </article>`;
}

function renderAccountDrawer() {
  const accountContent = !state.accountReady
    ? `<div class="account-loading"><span class="account-loading__spinner"></span><p>${t("Проверяем аккаунт…")}</p></div>`
    : state.accountUser
      ? `<div class="account-profile">
          <span class="account-avatar">${escapeHtml(state.accountUser.initials)}</span>
          <div><strong>${escapeHtml(state.accountUser.name)}</strong><span>${escapeHtml(state.accountUser.email)}</span></div>
        </div>
        <section class="connected-apps">
          <span class="eyebrow">${t("Подключённые приложения")}</span>
          ${state.accountConnectedApps.length
            ? `<div class="connected-apps__list">${state.accountConnectedApps.map(renderConnectedApp).join("")}</div>`
            : `<p class="connected-apps__empty">${t("Нет подключённых приложений")}</p>`}
        </section>
        ${renderAccountAuthMessage()}
        <button class="button button--secondary account-sign-out" type="button" data-auth-action="sign-out">${t("Выйти из аккаунта")}</button>`
      : `<div class="account-mode-switch" role="tablist">
          <button type="button" role="tab" aria-selected="${state.accountAuthMode === "sign-in"}" class="${state.accountAuthMode === "sign-in" ? "is-selected" : ""}" data-auth-mode="sign-in">${t("Войти")}</button>
          <button type="button" role="tab" aria-selected="${state.accountAuthMode === "sign-up"}" class="${state.accountAuthMode === "sign-up" ? "is-selected" : ""}" data-auth-mode="sign-up">${t("Регистрация")}</button>
        </div>
        ${renderAccountAuthMessage()}
        <form class="account-auth-form" id="account-auth-form">
          ${state.accountAuthMode === "sign-up" ? `<label>${t("Имя")}<input name="name" type="text" maxlength="80" autocomplete="name" required></label>` : ""}
          <label>${t("Email")}<input name="email" type="email" maxlength="254" autocomplete="email" required></label>
          <label>${t("Пароль")}<input name="password" type="password" minlength="6" autocomplete="${state.accountAuthMode === "sign-up" ? "new-password" : "current-password"}" required></label>
          <button class="button button--primary account-auth-submit" type="submit" ${state.accountAuthBusy ? "disabled" : ""}>${state.accountAuthBusy ? t("Подождите…") : state.accountAuthMode === "sign-up" ? t("Создать аккаунт") : t("Войти")}</button>
        </form>`;
  return `
    <div class="account-overlay ${state.accountOpen ? "is-open" : ""}" aria-hidden="${!state.accountOpen}">
      <button class="account-scrim" type="button" data-account-close></button>
      <aside class="account-drawer" role="dialog" aria-modal="${state.accountOpen}">
        <header class="account-drawer__heading">
          <div><span class="account-avatar">${state.accountUser ? escapeHtml(state.accountUser.initials) : icon("user")}</span><div><span class="eyebrow">LIMON ID</span><h2>${state.accountUser ? t("Ваш аккаунт") : t("Добро пожаловать")}</h2></div></div>
          <button type="button" class="account-drawer__close" data-account-close><span></span></button>
        </header>
        ${accountContent}
        <section class="account-settings">
          <button type="button" class="account-settings__toggle" data-settings-toggle aria-expanded="${state.settingsOpen}">
            <span>${icon("settings")} ${t("Настройки")}</span><span class="account-settings__chevron">⌄</span>
          </button>
          <div class="account-settings__fields ${state.settingsOpen ? "is-expanded" : ""}">
            <label>${t("Язык интерфейса")}<select data-setting="language"><option value="ru" ${state.settings.language === "ru" ? "selected" : ""}>Русский</option><option value="en" ${state.settings.language === "en" ? "selected" : ""}>English</option></select></label>
            <label>${t("Тема приложения")}<select data-setting="theme"><option value="light" ${state.settings.theme === "light" ? "selected" : ""}>${t("Светлая")}</option><option value="dark" ${state.settings.theme === "dark" ? "selected" : ""}>${t("Тёмная")}</option></select></label>
            <label>${t("Стиль оформления")}<select data-setting="appearance"><option value="standard" ${state.settings.appearance === "standard" ? "selected" : ""}>${t("Стандартный")}</option><option value="translucent" ${state.settings.appearance === "translucent" ? "selected" : ""}>${t("Полупрозрачный")}</option><option value="liquid-glass" ${state.settings.appearance === "liquid-glass" ? "selected" : ""}>${t("Жидкое стекло")}</option></select></label>
          </div>
        </section>
      </aside>
    </div>`;
}

function renderConnectedApp(app) {
  const color = ["blue", "purple", "orange", "green"].includes(app.color) ? app.color : "blue";
  return `<div class="connected-app">
    <span class="connected-app__icon connected-app__icon--${color}">${escapeHtml(app.icon_text)}</span>
    <span><strong>${escapeHtml(app.name)}</strong><small>Limon</small></span>
  </div>`;
}

function renderImageCropDialog() {
  const crop = state.noteImageCrop;
  if (!crop) return "";
  return `<div class="image-crop-dialog" data-image-crop-dialog>
    <button class="image-crop-dialog__scrim" type="button" data-image-crop-cancel aria-label="${t("Отмена")}"></button>
    <section class="image-crop-dialog__panel" role="dialog" aria-modal="true" aria-labelledby="image-crop-title">
      <header class="image-crop-dialog__header"><div><span class="eyebrow">${t("Фото")}</span><h2 id="image-crop-title">${t("Обрезка фото")}</h2></div><button type="button" class="image-crop-dialog__close" data-image-crop-cancel aria-label="${t("Отмена")}">×</button></header>
      <div class="image-crop-stage" data-image-crop-stage>
        <div class="image-crop-media" data-image-crop-media>
        <img src="${escapeHtml(crop.src)}" alt="${t("Изображение")}" draggable="false">
          <div class="image-crop-box" data-image-crop-box ${crop.draft.active ? "" : "hidden"} style="left:${crop.draft.x}%;top:${crop.draft.y}%;width:${crop.draft.width}%;height:${crop.draft.height}%">
            <span class="image-crop-box__handle image-crop-box__handle--n" data-image-crop-handle="n" aria-hidden="true"></span>
            <span class="image-crop-box__handle image-crop-box__handle--ne" data-image-crop-handle="ne" aria-hidden="true"></span>
            <span class="image-crop-box__handle image-crop-box__handle--e" data-image-crop-handle="e" aria-hidden="true"></span>
            <span class="image-crop-box__handle image-crop-box__handle--se" data-image-crop-handle="se" aria-hidden="true"></span>
            <span class="image-crop-box__handle image-crop-box__handle--s" data-image-crop-handle="s" aria-hidden="true"></span>
            <span class="image-crop-box__handle image-crop-box__handle--sw" data-image-crop-handle="sw" aria-hidden="true"></span>
            <span class="image-crop-box__handle image-crop-box__handle--w" data-image-crop-handle="w" aria-hidden="true"></span>
            <span class="image-crop-box__handle image-crop-box__handle--nw" data-image-crop-handle="nw" aria-hidden="true"></span>
          </div>
        </div>
      </div>
      <p class="image-crop-help">${t("Потяните маркеры рамки, чтобы обрезать фото.")} ${t("Перетащите рамку, чтобы сместить область.")}</p>
      <footer class="image-crop-dialog__actions"><button type="button" data-image-crop-reset>${t("Сбросить обрезку")}</button><span></span><button type="button" data-image-crop-cancel>${t("Отмена")}</button><button type="button" class="button button--primary" data-image-crop-save>${t("Сохранить")}</button></footer>
    </section>
  </div>`;
}

function updateImageCropPreview() {
  const crop = state.noteImageCrop;
  const stage = root.querySelector("[data-image-crop-stage]");
  const media = root.querySelector("[data-image-crop-media]");
  const image = media?.querySelector("img");
  const box = root.querySelector("[data-image-crop-box]");
  if (!crop || !stage || !media || !image || !box || !image.naturalWidth || !image.naturalHeight) return;
  const scale = Math.min(
    Math.max(1, stage.clientWidth - 16) / image.naturalWidth,
    Math.max(1, stage.clientHeight - 16) / image.naturalHeight,
  );
  media.style.width = `${image.naturalWidth * scale}px`;
  media.style.height = `${image.naturalHeight * scale}px`;
  box.hidden = !crop.draft.active;
  box.style.left = `${crop.draft.x}%`;
  box.style.top = `${crop.draft.y}%`;
  box.style.width = `${crop.draft.width}%`;
  box.style.height = `${crop.draft.height}%`;
}

function renderAccountAuthMessage() {
  if (!state.accountAuthMessage) return "";
  const type = state.accountAuthMessage.type === "error" ? "error" : "success";
  return `<div class="account-auth-notice account-auth-notice--${type}" role="${type === "error" ? "alert" : "status"}">${escapeHtml(t(state.accountAuthMessage.text))}</div>`;
}

function accountProfile(user) {
  const email = user.email || "";
  const name = user.user_metadata?.full_name?.trim() || user.user_metadata?.name?.trim() || email.split("@")[0] || "Limon ID";
  const initials = [...name].slice(0, 2).join("").toLocaleUpperCase(state.settings.language === "ru" ? "ru-RU" : "en-US");
  return { id: user.id, name, email, initials };
}

let authRevision = 0;

async function handleAuthSession(session) {
  state.accountReady = true;
  state.accountUser = session?.user ? accountProfile(session.user) : null;
  state.accountAuthMessage = null;
  const revision = ++authRevision;
  if (!state.accountUser) {
    state.accountConnectedApps = [];
    render();
    return;
  }

  const userId = state.accountUser.id;
  render();
  try {
    await connectAppForUser(supabase, userId, "notes");
    const apps = await fetchConnectedApps(supabase, userId);
    if (revision !== authRevision || state.accountUser?.id !== userId) return;
    state.accountConnectedApps = apps;
    render();
  } catch (error) {
    console.error("[Limon Notes] Failed to sync connected apps:", error);
    if (revision !== authRevision || state.accountUser?.id !== userId) return;
    state.accountConnectedApps = [];
    state.accountAuthMessage = {
      type: "error",
      text: "Не удалось синхронизировать приложения. Проверьте применение миграции Supabase.",
    };
    render();
  }
}

function accountAuthError(error) {
  const message = error?.message || "";
  if (/invalid login credentials/i.test(message)) return "Неверный email или пароль.";
  if (/email not confirmed/i.test(message)) return "Подтвердите email по ссылке из письма.";
  if (/user already registered/i.test(message)) return "Аккаунт с таким email уже существует.";
  if (/password should be at least|weak_password/i.test(message)) return "Пароль должен содержать не менее 6 символов.";
  if (/invalid email/i.test(message)) return "Проверьте правильность email.";
  if (/failed to fetch|networkerror|network request failed/i.test(message)) return "Не удалось связаться с Limon ID. Проверьте подключение.";
  return message || "Не удалось выполнить запрос. Попробуйте ещё раз.";
}

async function submitAccountAuth(form) {
  if (!supabase || state.accountAuthBusy) return;
  const formData = new FormData(form);
  const email = String(formData.get("email") || "").trim();
  const password = String(formData.get("password") || "");
  const name = String(formData.get("name") || "").trim();
  const signUp = state.accountAuthMode === "sign-up";
  if (signUp && !name) {
    state.accountAuthMessage = { type: "error", text: "Укажите имя." };
    render();
    return;
  }

  state.accountAuthBusy = true;
  state.accountAuthMessage = null;
  render();
  try {
    const result = signUp
      ? await supabase.auth.signUp({ email, password, options: { data: { full_name: name } } })
      : await supabase.auth.signInWithPassword({ email, password });
    if (result.error) throw result.error;
    if (signUp && !result.data.session) {
      state.accountAuthMode = "sign-in";
      state.accountAuthMessage = {
        type: "success",
        text: "Аккаунт создан. Ссылка для входа придёт на почту.",
      };
    } else if (result.data.session) {
      await handleAuthSession(result.data.session);
    }
  } catch (error) {
    console.error("[Limon Notes] Limon ID authentication failed:", error);
    state.accountAuthMessage = { type: "error", text: accountAuthError(error) };
  } finally {
    state.accountAuthBusy = false;
    render();
  }
}

async function signOutAccount() {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) {
    console.error("[Limon Notes] Failed to sign out:", error);
    state.accountAuthMessage = { type: "error", text: accountAuthError(error) };
    render();
    return;
  }
  await handleAuthSession(null);
}

function findMentionContext(editor) {
  const selection = window.getSelection();
  if (!selection || !selection.isCollapsed || !selection.anchorNode || !editor.contains(selection.anchorNode)) return null;
  const node = selection.anchorNode;
  if (node.nodeType !== Node.TEXT_NODE) return null;
  const cursor = selection.anchorOffset;
  const beforeCursor = node.textContent.slice(0, cursor);
  const match = beforeCursor.match(/(?:^|[\s([{])@([^\s@]*)$/u);
  if (!match) return null;
  const atOffset = match[0].lastIndexOf("@");
  return {
    node,
    start: match.index + atOffset,
    end: cursor,
    query: match[1],
  };
}

function updateMentionMenu(editor) {
  const menu = root.querySelector("[data-mention-menu]");
  const context = findMentionContext(editor);
  if (!menu || !context) {
    state.mentionContext = null;
    state.mentionCandidates = [];
    if (menu) menu.hidden = true;
    return;
  }
  state.mentionContext = context;
  state.mentionCandidates = state.accountConnectedApps
    .filter((app) => app.id !== "notes")
    .filter((app) => app.name.toLocaleLowerCase().includes(context.query.toLocaleLowerCase()));
  state.mentionActiveIndex = 0;
  renderMentionMenu();
}

function positionMentionMenu(menu) {
  const textarea = root.querySelector("[data-note-content]");
  if (!menu || !textarea || menu.hidden) return;
  const rect = textarea.getBoundingClientRect();
  const margin = 12;
  const gap = 8;
  const width = Math.min(rect.width, 360, window.innerWidth - margin * 2);
  const left = Math.max(margin, Math.min(rect.right - width, window.innerWidth - width - margin));
  const roomBelow = Math.max(0, window.innerHeight - rect.bottom - gap - margin);
  const roomAbove = Math.max(0, rect.top - gap - margin);
  const menuHeight = Math.min(menu.scrollHeight, 280);
  const openAbove = roomBelow < menuHeight && roomAbove >= menuHeight;
  const availableHeight = openAbove ? roomAbove : roomBelow;
  const maxHeight = Math.max(80, Math.min(280, availableHeight));
  const top = openAbove
    ? Math.max(margin, rect.top - gap - Math.min(menuHeight, maxHeight))
    : Math.min(rect.bottom + gap, window.innerHeight - margin - maxHeight);

  menu.style.position = "fixed";
  menu.style.left = `${left}px`;
  menu.style.right = "auto";
  menu.style.top = `${top}px`;
  menu.style.width = `${width}px`;
  menu.style.maxHeight = `${maxHeight}px`;
}

function renderMentionMenu() {
  const menu = root.querySelector("[data-mention-menu]");
  if (!menu || !state.mentionContext) return;
  menu.hidden = false;
  menu.innerHTML = `
    <div class="mention-menu__header">
      <span class="mention-menu__at-icon" aria-hidden="true">@</span>
      <div class="mention-menu__title">
        <strong class="mention-menu__heading">${t("Упоминания приложений")}</strong>
        <span>${t(state.accountUser ? "Выберите приложение для упоминания" : "Упоминайте приложения Limon прямо в заметках")}</span>
      </div>
      <kbd class="mention-menu__escape">ESC</kbd>
    </div>
    ${state.mentionCandidates.length
      ? state.mentionCandidates.map((app, index) => {
        const color = ["blue", "purple", "orange", "green"].includes(app.color) ? app.color : "blue";
        return `<button type="button" class="mention-option ${index === state.mentionActiveIndex ? "is-active" : ""}" data-mention-app-id="${escapeHtml(app.id)}">
          <span class="mention-option__icon mention-option__icon--${color}">${escapeHtml(app.icon_text)}</span>
          <span class="mention-option__copy"><strong>${escapeHtml(app.name)}</strong><small>${t("Приложение экосистемы Limon")}</small></span>
          <kbd>↵</kbd>
        </button>`;
      }).join("")
      : `<div class="mention-menu__empty-state">
          <span class="mention-menu__empty-icon" aria-hidden="true">@</span>
          <p class="mention-menu__empty">${!state.accountUser
            ? t("Войдите в Limon ID, чтобы подключить приложения")
            : state.accountConnectedApps.some((app) => app.id !== "notes")
              ? t("Нет приложений по этому запросу")
              : t("Нет подключённых приложений для упоминаний")}</p>
          ${!state.accountUser ? `<button type="button" class="mention-menu__login" data-mention-login>${t("Войти в Limon ID")}</button>` : ""}
        </div>`}`;
  root.appendChild(menu);
  positionMentionMenu(menu);
}

window.addEventListener("resize", () => {
  if (state.mentionContext) positionMentionMenu(root.querySelector("[data-mention-menu]"));
  for (const wrapper of root.querySelectorAll("[data-image-crop-active='true']")) {
    const image = wrapper.querySelector("img");
    if (image?.naturalWidth && image.naturalHeight) {
      applyImageCropLayout(wrapper, image, {
        active: true,
        mode: wrapper.dataset.imageCropMode,
        x: Number(wrapper.dataset.imageCropX),
        y: Number(wrapper.dataset.imageCropY),
        width: Number(wrapper.dataset.imageCropWidth),
        height: Number(wrapper.dataset.imageCropHeight),
        aspect: Number(wrapper.dataset.imageCropAspect),
      });
    }
  }
});
root.addEventListener("scroll", () => {
  if (state.mentionContext) positionMentionMenu(root.querySelector("[data-mention-menu]"));
}, true);

function insertAppMention(appId) {
  const app = state.mentionCandidates.find((candidate) => candidate.id === appId);
  const editor = root.querySelector("[data-note-content]");
  const context = state.mentionContext;
  if (!app || !editor || !context?.node?.isConnected || !editor.contains(context.node)) return;
  const range = document.createRange();
  range.setStart(context.node, context.start);
  range.setEnd(context.node, context.end);
  range.deleteContents();
  const template = document.createElement("template");
  template.innerHTML = renderMentionChip(app, true);
  const chip = template.content.firstElementChild;
  if (!chip) return;
  range.insertNode(chip);
  const spacer = document.createTextNode(" ");
  chip.after(spacer);
  const caret = document.createRange();
  caret.setStart(spacer, spacer.length);
  caret.collapse(true);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(caret);
  editor.focus();
  if (!state.draft.mentions.some((mention) => mention.id === app.id)) {
    state.draft.mentions.push({ id: app.id, name: app.name });
  }
  syncDraftFromForm();
  state.mentionContext = null;
  root.querySelector("[data-mention-menu]").hidden = true;
}

function openEditor(note = null) {
  discardPendingNoteImages();
  state.createMenuOpen = false;
  state.trashOpen = false;
  state.notebookEditorOpen = false;
  state.tagEditorOpen = false;
  state.selectedNotebookId = null;
  state.editorOpen = !note;
  state.inlineEditorOpen = Boolean(note);
  state.selectedNoteImageId = null;
  state.noteImageMenuOpen = false;
  state.draft = note ? {
    id: note.id,
    title: note.title,
    type: note.type,
    tag: note.tag,
    content: note.content || "",
    tasks: note.tasks?.map((task) => ({ ...task })) || [],
    branches: note.branches?.map((branch) => ({ ...branch, tasks: branch.tasks?.map((task) => ({ ...task })) || [] })) || [],
    mentions: note.mentions?.map((mention) => ({ ...mention })) || [],
  } : freshDraft();
  render();
}

root.addEventListener("pointerdown", (event) => {
  const notebook = selectedNotebook();
  const sheet = event.target.closest("[data-notebook-page][data-notebook-side]");
  if (!notebook || notebookLayout(notebook) !== "double" || state.notebookWriteMode ||
      state.notebookFlipDirection || state.notebookDrag || !sheet || event.button !== 0) return;

  const side = sheet.dataset.notebookSide;
  if (side !== "left" && side !== "right") return;
  const direction = side === "right" ? "next" : "previous";
  const lastPageIndex = notebookLastPageIndex(notebook);
  const currentIndex = Math.min(lastPageIndex, Math.floor(Math.max(0, state.notebookPageIndex) / 2) * 2);
  if (direction === "next" && currentIndex >= lastPageIndex) return;
  if (direction === "previous" && currentIndex <= 0) return;

  const bounds = sheet.getBoundingClientRect();
  const edgeDistance = side === "right" ? bounds.right - event.clientX : event.clientX - bounds.left;
  if (edgeDistance > Math.min(64, Math.max(28, bounds.width * .16))) return;
  event.preventDefault();
  sheet.setPointerCapture(event.pointerId);
  sheet.classList.add("is-dragging");
  state.notebookDrag = {
    notebookId: notebook.id,
    direction,
    nextIndex: Math.min(lastPageIndex, Math.max(0, currentIndex + (direction === "next" ? 2 : -2))),
    pointerId: event.pointerId,
    sheet,
    width: bounds.width,
    startX: event.clientX,
    startY: event.clientY,
    previousX: event.clientX,
    previousTime: performance.now(),
    progress: 0,
    velocity: 0,
  };
});

root.addEventListener("pointermove", (event) => {
  const drag = state.notebookDrag;
  if (!drag || drag.pointerId !== event.pointerId) return;
  const distanceX = drag.direction === "next" ? drag.startX - event.clientX : event.clientX - drag.startX;
  const distanceY = Math.abs(event.clientY - drag.startY);
  if (distanceX < 0 || distanceY > Math.abs(distanceX) * 1.2) return;
  const now = performance.now();
  const stepX = drag.direction === "next" ? drag.previousX - event.clientX : event.clientX - drag.previousX;
  drag.velocity = stepX / Math.max(1, now - drag.previousTime);
  drag.previousX = event.clientX;
  drag.previousTime = now;
  drag.progress = Math.min(1, distanceX / Math.max(1, drag.width));
  const angle = (drag.direction === "next" ? -1 : 1) * 180 * drag.progress;
  drag.sheet.style.setProperty("--turn-angle", `${angle}deg`);
  event.preventDefault();
});

root.addEventListener("pointerup", (event) => {
  const drag = state.notebookDrag;
  if (!drag || drag.pointerId !== event.pointerId) return;
  const shouldTurn = drag.progress >= .34 || (drag.progress >= .1 && drag.velocity > .65);
  settleNotebookDrag(drag, shouldTurn);
});

root.addEventListener("pointercancel", (event) => {
  const drag = state.notebookDrag;
  if (drag && drag.pointerId === event.pointerId) settleNotebookDrag(drag, false);
});

function openNoteImageCrop(image) {
  const imageElement = image.querySelector("img");
  if (!imageElement?.src) {
    showToast(t("Не удалось загрузить фото."));
    return;
  }
  syncDraftFromForm();
  const active = image.dataset.imageCropActive === "true";
  const aspect = Number(image.dataset.imageCropAspect) || imageElement.naturalWidth / imageElement.naturalHeight;
  const existingCrop = active && image.dataset.imageCropMode === "rect"
    ? {
      active: true,
      mode: "rect",
      x: Number(image.dataset.imageCropX),
      y: Number(image.dataset.imageCropY),
      width: Number(image.dataset.imageCropWidth),
      height: Number(image.dataset.imageCropHeight),
      aspect,
    }
    : active ? legacyImageCropToRect({
      x: Number(image.dataset.imageCropX),
      y: Number(image.dataset.imageCropY),
      zoom: Number(image.dataset.imageCropZoom),
    }, aspect) : null;
  state.noteImageCrop = {
    id: image.dataset.imageId,
    src: imageElement.currentSrc || imageElement.src,
    draft: existingCrop || {
      active: true,
      mode: "rect",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      aspect: Number(image.dataset.imageCropAspect) || aspect,
    },
  };
  state.noteImageMenuOpen = false;
  render();
}

function closeNoteImageCrop() {
  state.noteImageCrop = null;
  state.noteImageCropDrag = null;
  root.querySelector("[data-image-crop-dialog]")?.remove();
}

function saveNoteImageCrop() {
  const crop = state.noteImageCrop;
  if (!crop) return;
  const image = [...root.querySelectorAll("[data-note-image]")]
    .find((element) => element.dataset.imageId === crop.id);
  if (!image) {
    closeNoteImageCrop();
    showToast(t("Не удалось загрузить фото."));
    return;
  }
  image.dataset.imageCropActive = String(crop.draft.active);
  image.dataset.imageCropMode = "rect";
  image.dataset.imageCropX = String(crop.draft.x);
  image.dataset.imageCropY = String(crop.draft.y);
  image.dataset.imageCropWidth = String(crop.draft.width);
  image.dataset.imageCropHeight = String(crop.draft.height);
  image.dataset.imageCropAspect = String(crop.draft.aspect);
  image.classList.toggle("note-image--cropped", crop.draft.active);
  const imageElement = image.querySelector("img");
  if (crop.draft.active) applyImageCropLayout(image, imageElement, crop.draft);
  else {
    image.style.removeProperty("aspect-ratio");
    image.style.removeProperty("height");
    ["position", "left", "top", "width", "height", "max-width", "max-height", "object-fit", "border-radius", "transform"]
      .forEach((property) => imageElement?.style.removeProperty(property));
  }
  closeNoteImageCrop();
  syncDraftFromForm();
}

function closeRichTextMenu() {
  document.querySelector("[data-rich-text-menu]")?.remove();
  state.richTextSelection = null;
}

function restoreRichTextSelection() {
  const saved = state.richTextSelection;
  if (!saved?.editor.isConnected) return false;
  saved.editor.focus();
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(saved.range);
  return Boolean(selection);
}

function keepRichTextMenuInViewport(menu) {
  const bounds = menu.getBoundingClientRect();
  const top = Math.max(8, Math.min(bounds.top, window.innerHeight - bounds.height - 8));
  const left = Math.max(8, Math.min(bounds.left, window.innerWidth - bounds.width - 8));
  menu.style.top = `${top}px`;
  menu.style.left = `${left}px`;
}

function openRichTextMenu(event, editor, range) {
  closeRichTextMenu();
  state.richTextSelection = { editor, range: range.cloneRange() };
  const menu = document.createElement("div");
  menu.className = "rich-text-menu";
  menu.dataset.richTextMenu = "";
  menu.setAttribute("role", "menu");
  menu.setAttribute("aria-label", t("Форматирование текста"));
  menu.innerHTML = `
    <div class="rich-text-menu__format">
      <div class="rich-text-menu__row">
        <button type="button" role="menuitem" data-rich-command="bold" aria-label="${t("Жирный")}" title="${t("Жирный")}"><strong>B</strong></button>
        <button type="button" role="menuitem" data-rich-command="italic" aria-label="${t("Курсив")}" title="${t("Курсив")}"><em>I</em></button>
        <button type="button" role="menuitem" data-rich-command="strikeThrough" aria-label="${t("Зачёркнутый")}" title="${t("Зачёркнутый")}"><s>S</s></button>
        <button type="button" role="menuitem" data-rich-command="underline" aria-label="${t("Подчёркнутый")}" title="${t("Подчёркнутый")}"><u>U</u></button>
      </div>
    </div>
    <div class="rich-text-menu__group">
      <span class="rich-text-menu__label">${t("Списки")}</span>
      <div class="rich-text-menu__row rich-text-menu__lists">
        <button type="button" role="menuitem" data-rich-command="insertUnorderedList" aria-label="${t("Маркированный список")}" title="${t("Маркированный список")}"><b>•</b>${t("Маркированный")}</button>
        <button type="button" role="menuitem" data-rich-command="insertOrderedList" aria-label="${t("Нумерованный список")}" title="${t("Нумерованный список")}"><b>1.</b>${t("Нумерованный")}</button>
      </div>
    </div>
    <div class="rich-text-menu__group">
      <span class="rich-text-menu__label">${t("Стиль абзаца")}</span>
      <div class="rich-text-menu__row rich-text-menu__blocks">
        <button type="button" data-rich-block="p" aria-label="${t("Обычный текст")}" title="${t("Обычный текст")}">¶</button>
        <button type="button" data-rich-block="h2" aria-label="H2" title="H2">H2</button>
        <button type="button" data-rich-block="h3" aria-label="H3" title="H3">H3</button>
        <button type="button" data-rich-block="blockquote" aria-label="${t("Цитата")}" title="${t("Цитата")}">“</button>
      </div>
    </div>
    <div class="rich-text-menu__group">
      <button class="rich-text-menu__size-toggle" type="button" data-rich-size-toggle aria-expanded="false">${t("Размер текста")}<span>⌄</span></button>
      <div class="rich-text-menu__sizes" data-rich-sizes hidden>
        ${[10, 12, 14, 16, 24, 32, 48].map((size) => `<button type="button" data-rich-font-size="${size}">${size}px</button>`).join("")}
        <button type="button" data-rich-font-size="default" title="${t("Сбросить размер")}">${t("Сброс")}</button>
      </div>
    </div>`;
  const menuWidth = Math.min(280, Math.max(0, window.innerWidth - 16));
  const left = Math.max(8, Math.min(event.clientX, window.innerWidth - menuWidth - 8));
  const top = Math.max(8, Math.min(event.clientY, window.innerHeight - 300));
  menu.style.width = `${menuWidth}px`;
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
  document.body.appendChild(menu);
  menu.addEventListener("mousedown", (menuEvent) => {
    if (menuEvent.target.closest("button")) menuEvent.preventDefault();
  });
  menu.addEventListener("click", (menuEvent) => {
    const button = menuEvent.target.closest("[data-rich-command]");
    if (button && restoreRichTextSelection()) {
      menuEvent.preventDefault();
      document.execCommand(button.dataset.richCommand, false);
      syncDraftFromForm();
      closeRichTextMenu();
      return;
    }
    const blockButton = menuEvent.target.closest("[data-rich-block]");
    if (blockButton && restoreRichTextSelection()) {
      menuEvent.preventDefault();
      document.execCommand("formatBlock", false, `<${blockButton.dataset.richBlock}>`);
      syncDraftFromForm();
      closeRichTextMenu();
      return;
    }
    const sizeToggle = menuEvent.target.closest("[data-rich-size-toggle]");
    if (sizeToggle) {
      const sizes = menu.querySelector("[data-rich-sizes]");
      sizes.hidden = !sizes.hidden;
      sizeToggle.setAttribute("aria-expanded", String(!sizes.hidden));
      keepRichTextMenuInViewport(menu);
      return;
    }
    const sizeButton = menuEvent.target.closest("[data-rich-font-size]");
    if (!sizeButton || !restoreRichTextSelection()) return;
    menuEvent.preventDefault();
    for (const font of editor.querySelectorAll("font[size]")) {
      const span = document.createElement("span");
      span.style.fontSize = `${fontSizeFromLegacyValue(font.getAttribute("size"))}px`;
      span.innerHTML = font.innerHTML;
      font.replaceWith(span);
    }
    const commandSizes = { 10: 1, 12: 2, 14: 3, 16: 4, 24: 5, 32: 6, 48: 7, default: 3 };
    const requestedSize = sizeButton.dataset.richFontSize === "default" ? 11 : Number(sizeButton.dataset.richFontSize);
    document.execCommand("fontSize", false, String(commandSizes[sizeButton.dataset.richFontSize]));
    for (const font of editor.querySelectorAll("font[size]")) {
      const span = document.createElement("span");
      span.style.fontSize = `${requestedSize}px`;
      span.innerHTML = font.innerHTML;
      font.replaceWith(span);
    }
    syncDraftFromForm();
    closeRichTextMenu();
  });
}

root.addEventListener("contextmenu", (event) => {
  const editor = event.target.closest("[data-note-content]");
  const selection = window.getSelection();
  if (!editor || !selection || selection.isCollapsed || !selection.toString().trim() || !selection.rangeCount) {
    closeRichTextMenu();
    return;
  }
  const range = selection.getRangeAt(0);
  if (!editor.contains(range.commonAncestorContainer) ||
      [...editor.querySelectorAll("[data-note-image], [data-mention-chip]")].some((item) => range.intersectsNode(item))) {
    closeRichTextMenu();
    return;
  }
  event.preventDefault();
  openRichTextMenu(event, editor, range);
});

document.addEventListener("pointerdown", (event) => {
  if (!event.target.closest("[data-rich-text-menu]")) closeRichTextMenu();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && document.querySelector("[data-rich-text-menu]")) closeRichTextMenu();
});

root.addEventListener("click", (event) => {
  const target = event.target;
  if (target.closest("[data-image-crop-cancel]")) {
    closeNoteImageCrop();
    return;
  }
  if (target.closest("[data-image-crop-reset]")) {
    if (state.noteImageCrop) {
      state.noteImageCrop.draft = {
        active: false,
        mode: "rect",
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        aspect: state.noteImageCrop.draft.aspect,
      };
      updateImageCropPreview();
    }
    return;
  }
  if (target.closest("[data-image-crop-save]")) {
    saveNoteImageCrop();
    return;
  }
  const navigationWhileEditing = target.closest(
    "[data-note-id], [data-notebook-id], [data-delete-note], [data-delete-notebook], [data-trash-toggle], [data-tag-filter], [data-create-note], [data-create-notebook], [data-create-tag]",
  );
  if (state.inlineEditorOpen && navigationWhileEditing) {
    showToast(t("Сначала сохраните или отмените изменения."));
    return;
  }
  const imageMenuTrigger = target.closest("[data-image-menu]");
  if (imageMenuTrigger) {
    event.preventDefault();
    const image = imageMenuTrigger.closest("[data-note-image]");
    if (!image) return;
    state.selectedNoteImageId = image.dataset.imageId;
    state.noteImageMenuOpen = !state.noteImageMenuOpen;
    root.querySelectorAll("[data-note-image]").forEach((item) => {
      item.classList.toggle("is-selected", item === image);
      const menu = item.querySelector("[data-image-menu-content]");
      if (menu) menu.hidden = item !== image || !state.noteImageMenuOpen;
    });
    return;
  }
  const cropButton = target.closest("[data-image-crop]");
  if (cropButton) {
    event.preventDefault();
    const image = cropButton.closest("[data-note-image]");
    if (image) openNoteImageCrop(image);
    return;
  }
  const overlapToggle = target.closest("[data-image-toggle-overlap]");
  if (overlapToggle) {
    event.preventDefault();
    const image = overlapToggle.closest("[data-note-image]");
    const editor = image?.closest("[data-note-content]");
    if (!image || !editor) return;
    const enableOverlap = image.dataset.imageOverlap !== "true";
    if (enableOverlap) {
      const imageBounds = image.getBoundingClientRect();
      const editorBounds = editor.getBoundingClientRect();
      const maxX = Math.max(0, 100 - imageBounds.width / editorBounds.width * 100);
      const maxY = Math.max(0, 100 - imageBounds.height / editorBounds.height * 100);
      image.dataset.imageX = String(Math.round(Math.min(maxX, Math.max(0, (imageBounds.left - editorBounds.left) / editorBounds.width * 100))));
      image.dataset.imageY = String(Math.round(Math.min(maxY, Math.max(0, (imageBounds.top - editorBounds.top) / editorBounds.height * 100))));
      image.style.left = `${image.dataset.imageX}%`;
      image.style.top = `${image.dataset.imageY}%`;
    } else {
      image.style.removeProperty("left");
      image.style.removeProperty("top");
      image.dataset.imageX = "0";
      image.dataset.imageY = "0";
    }
    image.dataset.imageOverlap = String(enableOverlap);
    image.classList.toggle("note-image--overlap", enableOverlap);
    overlapToggle.textContent = t(enableOverlap ? "Не перекрывать текст" : "Перекрывать текст");
    state.noteImageMenuOpen = false;
    image.querySelector("[data-image-menu-content]").hidden = true;
    syncDraftFromForm();
    return;
  }
  const deleteImageButton = target.closest("[data-image-delete]");
  if (deleteImageButton) {
    event.preventDefault();
    const image = deleteImageButton.closest("[data-note-image]");
    if (!image) return;
    image.remove();
    state.selectedNoteImageId = null;
    state.noteImageMenuOpen = false;
    syncDraftFromForm();
    return;
  }
  const addImageButton = target.closest("[data-add-note-image]");
  if (addImageButton) {
    event.preventDefault();
    captureNoteImageInsertionPoint();
    root.querySelector("[data-note-image-input]")?.click();
    return;
  }
  const imageInput = target.closest("[data-note-image-input]");
  if (imageInput) return;
  const imageWrapper = target.closest("[data-note-image]");
  if (imageWrapper?.closest("[data-note-content]")) {
    state.selectedNoteImageId = imageWrapper.dataset.imageId;
    state.noteImageMenuOpen = false;
    root.querySelectorAll("[data-note-image]").forEach((item) => {
      item.classList.toggle("is-selected", item === imageWrapper);
      const menu = item.querySelector("[data-image-menu-content]");
      if (menu) menu.hidden = true;
    });
    return;
  }
  if (target.closest("[data-note-content]")) {
    state.selectedNoteImageId = null;
    state.noteImageMenuOpen = false;
    root.querySelectorAll("[data-note-image]").forEach((item) => {
      item.classList.remove("is-selected");
      const menu = item.querySelector("[data-image-menu-content]");
      if (menu) menu.hidden = true;
    });
  }
  const createOptions = target.closest("[data-create-options]");
  if (createOptions) {
    state.createMenuOpen = !state.createMenuOpen;
    render();
    return;
  }
  if (state.createMenuOpen && !target.closest(".create-actions")) {
    state.createMenuOpen = false;
    const menu = root.querySelector(".create-options");
    const trigger = root.querySelector("[data-create-options]");
    menu?.classList.remove("is-open");
    if (menu) menu.hidden = true;
    trigger?.classList.remove("is-open");
    trigger?.setAttribute("aria-expanded", "false");
  }
  const mentionedApp = target.closest("[data-open-mentioned-app]");
  if (mentionedApp) {
    void openMentionedApp(mentionedApp.dataset.openMentionedApp);
    return;
  }
  const mentionLogin = target.closest("[data-mention-login]");
  if (mentionLogin) {
    state.mentionContext = null;
    state.mentionCandidates = [];
    root.querySelector("[data-mention-menu]").hidden = true;
    state.accountOpen = true;
    render();
    return;
  }
  const mentionOption = target.closest("[data-mention-app-id]");
  if (mentionOption) {
    insertAppMention(mentionOption.dataset.mentionAppId);
    return;
  }
  const authMode = target.closest("[data-auth-mode]");
  if (authMode) {
    state.accountAuthMode = authMode.dataset.authMode;
    state.accountAuthMessage = null;
    render();
    return;
  }
  if (target.closest("[data-auth-action='sign-out']")) {
    void signOutAccount();
    return;
  }
  const deleteButton = target.closest("[data-delete-note]");
  if (deleteButton) {
    event.stopPropagation();
    moveItemToTrash("note", deleteButton.dataset.deleteNote);
    render();
    return;
  }
  const deleteNotebook = target.closest("[data-delete-notebook]");
  if (deleteNotebook) {
    event.stopPropagation();
    moveItemToTrash("notebook", deleteNotebook.dataset.deleteNotebook);
    render();
    return;
  }
  const noteItem = target.closest("[data-note-id]");
  if (noteItem) {
    state.selectedId = noteItem.dataset.noteId;
    state.selectedNotebookId = null;
    state.notebookWriteMode = false;
    state.notebookPageIndex = 0;
    state.notebookFlipDirection = null;
    state.notebookDrag = null;
    render();
    return;
  }
  const notebookItem = target.closest("[data-notebook-id]");
  if (notebookItem) {
    state.selectedId = null;
    state.selectedNotebookId = notebookItem.dataset.notebookId;
    state.notebookWriteMode = false;
    state.notebookPageIndex = 0;
    state.notebookFlipDirection = null;
    state.notebookDrag = null;
    state.editorOpen = false;
    state.notebookEditorOpen = false;
    render();
    return;
  }
  if (target.closest("[data-create-note]")) { openEditor(); return; }
  if (target.closest("[data-create-notebook]")) { openNotebookEditor(); return; }
  if (target.closest("[data-create-tag]")) { openTagEditor(); return; }
  if (target.closest("[data-notebook-editor-close]")) { closeNotebookEditor(); return; }
  if (target.closest("[data-tag-editor-close]")) { closeTagEditor(); return; }
  if (target.closest("[data-editor-close]")) { closeEditor(); return; }
  if (target.closest("[data-account-open]")) { state.accountOpen = true; render(); return; }
  if (target.closest("[data-account-close]")) { state.accountOpen = false; render(); return; }
  if (target.closest("[data-settings-toggle]")) { state.settingsOpen = !state.settingsOpen; render(); return; }
  const tagFilter = target.closest("[data-tag-filter]");
  if (tagFilter) { state.filterTag = tagFilter.dataset.tagFilter; state.trashOpen = false; render(); return; }
  if (target.closest("[data-trash-toggle]")) {
    state.trashOpen = !state.trashOpen;
    state.filterTag = "all";
    state.selectedId = null;
    state.selectedNotebookId = null;
    state.notebookWriteMode = false;
    state.notebookDrag = null;
    state.notebookFlipDirection = null;
    render();
    return;
  }
  const restoreNote = target.closest("[data-restore-note]");
  if (restoreNote) {
    restoreItemFromTrash("note", restoreNote.dataset.restoreNote);
    render();
    return;
  }
  const restoreNotebook = target.closest("[data-restore-notebook]");
  if (restoreNotebook) {
    restoreItemFromTrash("notebook", restoreNotebook.dataset.restoreNotebook);
    render();
    return;
  }
  const permanentlyDeleteNote = target.closest("[data-permanently-delete-note]");
  if (permanentlyDeleteNote) {
    state.pendingDelete = { type: "note", id: permanentlyDeleteNote.dataset.permanentlyDeleteNote };
    render();
    return;
  }
  const permanentlyDeleteNotebook = target.closest("[data-permanently-delete-notebook]");
  if (permanentlyDeleteNotebook) {
    state.pendingDelete = { type: "notebook", id: permanentlyDeleteNotebook.dataset.permanentlyDeleteNotebook };
    render();
    return;
  }
  if (target.closest("[data-cancel-delete]")) {
    dismissDeleteConfirmation();
    return;
  }
  if (target.closest("[data-confirm-delete]")) {
    const pending = state.pendingDelete;
    if (!pending) return;
    permanentlyDeleteItem(pending.type, pending.id);
    state.pendingDelete = null;
    render();
    return;
  }
  const editButton = target.closest("[data-edit-note]");
  if (editButton) { openEditor(selectedNote()); return; }
  if (target.closest("[data-notebook-write-toggle]")) {
    state.notebookWriteMode = !state.notebookWriteMode;
    render();
    if (state.notebookWriteMode) {
      const editors = root.querySelectorAll("[data-notebook-content]");
      editors[editors.length - 1]?.focus();
    }
    return;
  }
  if (target.closest("[data-notebook-prev]")) { updateNotebookFlip("previous"); return; }
  if (target.closest("[data-notebook-next]")) { updateNotebookFlip("next"); return; }
  if (target.closest("[data-notebook-new-page]")) {
    const notebook = selectedNotebook();
    if (!notebook || state.notebookFlipDirection) return;
    const now = Date.now();
    const layout = notebookLayout(notebook);
    const pageStep = layout === "double" ? 2 : 1;
    if (!Array.isArray(notebook.pages)) notebook.pages = [];
    if (!notebook.pages.length) notebook.pages.push({ id: `page-${now}`, content: "" });
    if (layout === "double" && notebook.pages.length % 2) {
      notebook.pages.push({ id: `page-${now}-fill`, content: "" });
    }
    const firstNewPage = notebook.pages.length;
    for (let index = 0; index < pageStep; index += 1) {
      notebook.pages.push({ id: globalThis.crypto?.randomUUID?.() || `page-${now}-${index}`, content: "" });
    }
    notebook.updatedAt = now;
    state.notebookPageIndex = Math.max(0, firstNewPage - pageStep);
    saveNotebooks();
    render();
    updateNotebookFlip("next");
    return;
  }
  const removeTask = target.closest("[data-remove-task]");
  if (removeTask) {
    syncDraftFromForm();
    const taskIndex = Number(removeTask.dataset.removeTask);
    state.draft.tasks.splice(taskIndex, 1);
    state.draft.branches.forEach((branch) => {
      if (branch.show !== "after-task") return;
      if (branch.taskIndex === taskIndex) branch.taskIndex = Math.max(0, taskIndex - 1);
      else if (branch.taskIndex > taskIndex) branch.taskIndex -= 1;
    });
    render();
    return;
  }
  const addBranch = target.closest("[data-add-branch]");
  if (addBranch) {
    syncDraftFromForm();
    state.draft.branches.push({ title: "", type: "text", show: "always", taskIndex: 0, content: "", tasks: [] });
    render();
    return;
  }
  const removeBranch = target.closest("[data-remove-branch]");
  if (removeBranch) {
    syncDraftFromForm();
    state.draft.branches.splice(Number(removeBranch.dataset.removeBranch), 1);
    render();
    return;
  }
  if (target.closest("[data-add-task]")) {
    syncDraftFromForm();
    state.draft.tasks.push({ text: "", done: false });
    render();
  }
});

function caretRangeAtPoint(x, y) {
  if (document.caretRangeFromPoint) return document.caretRangeFromPoint(x, y);
  const caret = document.caretPositionFromPoint?.(x, y);
  if (!caret) return null;
  const range = document.createRange();
  range.setStart(caret.offsetNode, caret.offset);
  range.collapse(true);
  return range;
}

root.addEventListener("change", (event) => {
  if (!event.target.matches("[data-note-image-input]")) return;
  const files = [...event.target.files];
  event.target.value = "";
  void insertNoteImageFiles(files);
});

root.addEventListener("paste", (event) => {
  const editor = event.target.closest("[data-note-content]");
  if (!editor) return;
  const files = [...(event.clipboardData?.items || [])]
    .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
    .map((item) => item.getAsFile())
    .filter(Boolean);
  if (!files.length) return;
  event.preventDefault();
  void insertNoteImageFiles(files);
});

root.addEventListener("dragstart", (event) => {
  const image = event.target.closest("[data-note-image]");
  if (!image?.closest("[data-note-content]") || !event.dataTransfer) return;
  state.draggedNoteImage = image;
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData("text/plain", image.dataset.imageId);
  image.classList.add("is-dragging");
});

root.addEventListener("dragend", () => {
  state.draggedNoteImage?.classList.remove("is-dragging");
  state.draggedNoteImage = null;
});

root.addEventListener("dragover", (event) => {
  const editor = event.target.closest("[data-note-content]");
  if (!editor) return;
  if (state.draggedNoteImage) {
    event.preventDefault();
    const range = caretRangeAtPoint(event.clientX, event.clientY);
    if (range && editor.contains(range.startContainer)) {
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
    return;
  }
  if ([...(event.dataTransfer?.items || [])].some((item) => item.kind === "file" && item.type.startsWith("image/"))) {
    event.preventDefault();
  }
});

root.addEventListener("drop", (event) => {
  const editor = event.target.closest("[data-note-content]");
  if (!editor) return;
  if (state.draggedNoteImage) {
    event.preventDefault();
    const image = state.draggedNoteImage;
    let range = caretRangeAtPoint(event.clientX, event.clientY);
    if (!range || !editor.contains(range.startContainer) || image.contains(range.startContainer)) {
      range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
    }
    range.insertNode(image);
    image.classList.remove("is-dragging");
    const selection = window.getSelection();
    range = document.createRange();
    range.setStartAfter(image);
    range.collapse(true);
    selection?.removeAllRanges();
    selection?.addRange(range);
    state.draggedNoteImage = null;
    state.noteImageInsertionRange = range.cloneRange();
    syncDraftFromForm();
    return;
  }
  const files = [...(event.dataTransfer?.files || [])].filter((file) => file.type.startsWith("image/"));
  if (files.length) {
    event.preventDefault();
    void insertNoteImageFiles(files);
  }
});

root.addEventListener("pointerdown", (event) => {
  const cropBox = event.target.closest("[data-image-crop-box]");
  if (cropBox && state.noteImageCrop && event.button === 0) {
    event.preventDefault();
    const media = cropBox.closest("[data-image-crop-media]");
    const bounds = media.getBoundingClientRect();
    state.noteImageCropDrag = {
      pointerId: event.pointerId,
      box: cropBox,
      mode: event.target.closest("[data-image-crop-handle]")?.dataset.imageCropHandle || "move",
      bounds,
      startX: event.clientX,
      startY: event.clientY,
      startCrop: { ...state.noteImageCrop.draft },
    };
    cropBox.setPointerCapture?.(event.pointerId);
    return;
  }
  const resizeHandle = event.target.closest("[data-image-resize]");
  const image = resizeHandle?.closest("[data-note-image]") || event.target.closest("[data-note-image]");
  const editor = image?.closest("[data-note-content]");
  if (!image || !editor || event.button !== 0) return;

  if (resizeHandle) {
    event.preventDefault();
    const editorWidth = Math.max(1, editor.clientWidth);
    state.noteImageResize = {
      pointerId: event.pointerId,
      image,
      editorWidth,
      startX: event.clientX,
      startWidth: image.getBoundingClientRect().width,
    };
    resizeHandle.setPointerCapture?.(event.pointerId);
    return;
  }

  if (image.dataset.imageOverlap === "true" && !event.target.closest("[data-image-menu], [data-image-menu-content]")) {
    event.preventDefault();
    const editorBounds = editor.getBoundingClientRect();
    const imageBounds = image.getBoundingClientRect();
    state.noteImageMove = {
      pointerId: event.pointerId,
      image,
      editor,
      editorBounds,
      startX: event.clientX,
      startY: event.clientY,
      imageX: Number(image.dataset.imageX) || 0,
      imageY: Number(image.dataset.imageY) || 0,
      imageHeightPercent: imageBounds.height / Math.max(1, editorBounds.height) * 100,
    };
    image.setPointerCapture?.(event.pointerId);
  }
});

root.addEventListener("pointermove", (event) => {
  const cropDrag = state.noteImageCropDrag;
  if (cropDrag?.pointerId === event.pointerId && state.noteImageCrop) {
    const { startCrop, mode, bounds } = cropDrag;
    const deltaX = (event.clientX - cropDrag.startX) / Math.max(1, bounds.width) * 100;
    const deltaY = (event.clientY - cropDrag.startY) / Math.max(1, bounds.height) * 100;
    const minimum = 2;
    let { x, y, width, height } = startCrop;
    if (mode === "move") {
      x = Math.min(100 - width, Math.max(0, startCrop.x + deltaX));
      y = Math.min(100 - height, Math.max(0, startCrop.y + deltaY));
    } else {
      if (mode.includes("w")) {
        const right = startCrop.x + startCrop.width;
        x = Math.min(right - minimum, Math.max(0, startCrop.x + deltaX));
        width = right - x;
      } else if (mode.includes("e")) {
        width = Math.min(100 - startCrop.x, Math.max(minimum, startCrop.width + deltaX));
      }
      if (mode.includes("n")) {
        const bottom = startCrop.y + startCrop.height;
        y = Math.min(bottom - minimum, Math.max(0, startCrop.y + deltaY));
        height = bottom - y;
      } else if (mode.includes("s")) {
        height = Math.min(100 - startCrop.y, Math.max(minimum, startCrop.height + deltaY));
      }
    }
    state.noteImageCrop.draft = {
      ...startCrop,
      active: true,
      x,
      y,
      width,
      height,
    };
    updateImageCropPreview();
    event.preventDefault();
    return;
  }
  const resize = state.noteImageResize;
  if (resize?.pointerId === event.pointerId) {
    const width = Math.min(100, Math.max(10, (resize.startWidth + event.clientX - resize.startX) / resize.editorWidth * 100));
    resize.image.dataset.imageWidth = String(Math.round(width));
    resize.image.style.width = `${width}%`;
    if (resize.image.dataset.imageCropActive === "true") {
      applyImageCropLayout(resize.image, resize.image.querySelector("img"), {
        active: true,
        mode: resize.image.dataset.imageCropMode,
        x: Number(resize.image.dataset.imageCropX),
        y: Number(resize.image.dataset.imageCropY),
        width: Number(resize.image.dataset.imageCropWidth),
        height: Number(resize.image.dataset.imageCropHeight),
        aspect: Number(resize.image.dataset.imageCropAspect),
      });
    }
    return;
  }
  const move = state.noteImageMove;
  if (move?.pointerId !== event.pointerId) return;
  const editorBounds = move.editorBounds;
  const maxX = Math.max(0, 100 - Number(move.image.dataset.imageWidth));
  const maxY = Math.max(0, 100 - move.imageHeightPercent);
  move.image.dataset.imageX = String(Math.round(Math.min(maxX, Math.max(0, move.imageX + (event.clientX - move.startX) / editorBounds.width * 100))));
  move.image.dataset.imageY = String(Math.round(Math.min(maxY, Math.max(0, move.imageY + (event.clientY - move.startY) / editorBounds.height * 100))));
  move.image.style.left = `${move.image.dataset.imageX}%`;
  move.image.style.top = `${move.image.dataset.imageY}%`;
});

function finishNoteImagePointer(event) {
  if (state.noteImageCropDrag?.pointerId === event.pointerId) state.noteImageCropDrag = null;
  if (state.noteImageResize?.pointerId === event.pointerId) {
    state.noteImageResize = null;
    syncDraftFromForm();
  }
  if (state.noteImageMove?.pointerId === event.pointerId) {
    state.noteImageMove = null;
    syncDraftFromForm();
  }
}

root.addEventListener("pointerup", finishNoteImagePointer);
root.addEventListener("pointercancel", finishNoteImagePointer);

root.addEventListener("input", (event) => {
  if (event.target.closest("#note-editor-form")) syncDraftFromForm();
  const tagName = event.target.closest('#tag-editor-form [name="name"]');
  if (tagName) {
    const preview = root.querySelector("[data-tag-preview-label]");
    if (preview) preview.textContent = tagName.value.trim() || t("Новый тег");
  }
  const tagColor = event.target.closest('#tag-editor-form [name="color"]');
  if (tagColor) root.querySelector("[data-tag-preview-dot]")?.style.setProperty("--custom-tag-color", tagColor.value);
  const notebookContent = event.target.closest("[data-notebook-content]");
  if (notebookContent) {
    const notebook = selectedNotebook();
    const pageIndex = Number(notebookContent.dataset.notebookPageIndex);
    if (notebook && Number.isInteger(pageIndex) && pageIndex >= 0) {
      if (!Array.isArray(notebook.pages)) notebook.pages = [];
      while (notebook.pages.length <= pageIndex) notebook.pages.push({ id: `page-${Date.now()}-${notebook.pages.length}`, content: "" });
    }
    const page = notebook?.pages?.[pageIndex];
    if (notebook && page) {
      const content = notebookContent.innerText.replace(/\r\n/g, "\n").replace(/\n+$/, "");
      const previousContent = (page.content || "").replace(/\r\n/g, "\n").replace(/\n+$/, "");
      if (!event.isComposing && content.length >= previousContent.length &&
          notebookContent.scrollHeight > notebookContent.clientHeight + 1) {
        notebookContent.textContent = previousContent;
        notebookContent.scrollTop = 0;
        notebookContent.focus();
        const range = document.createRange();
        range.selectNodeContents(notebookContent);
        range.collapse(false);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        showToast(t("Лист заполнен. Добавьте новую страницу, чтобы продолжить."));
        return;
      }
      page.content = content;
      notebook.updatedAt = Date.now();
      saveNotebooks();
      const listItem = root.querySelector(`[data-notebook-id="${CSS.escape(notebook.id)}"]`);
      const preview = listItem?.querySelector(".note-list-item__preview");
      if (preview) preview.textContent = `${t(notebook.format === "grid" ? "В клетку" : notebook.format === "ruled" ? "В линейку" : "Пустая")} · ${notebook.pages.length} ${t("Лист").toLocaleLowerCase()}`;
    }
  }
  const notebookTitle = event.target.closest('#notebook-editor-form [name="title"]');
  if (notebookTitle) state.notebookDraft.title = notebookTitle.value;
  const noteContent = event.target.closest("[data-note-content]");
  if (noteContent) updateMentionMenu(noteContent);
  if (event.target.matches("[data-note-search]")) {
    state.query = event.target.value;
    root.querySelector(".note-list").innerHTML = renderNoteList();
  }
  const branchField = event.target.closest("[data-branch-field]");
  if (branchField) {
    const branch = state.draft.branches[Number(branchField.dataset.branchField)];
    branch[branchField.dataset.field] = branchField.dataset.field === "taskIndex" ? Number(branchField.value) : branchField.value;
    if (branchField.dataset.field === "tasks") {
      branch.tasks = branchField.value.split("|").map((text) => ({ text: text.trim(), done: false })).filter((task) => task.text);
    }
  }
});

root.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && state.pendingDelete) {
    dismissDeleteConfirmation();
    return;
  }
  if (event.key === "Tab" && state.pendingDelete) {
    const dialog = root.querySelector(".delete-confirmation");
    const buttons = [...(dialog?.querySelectorAll("button:not(:disabled)") || [])];
    if (buttons.length) {
      const currentIndex = buttons.indexOf(document.activeElement);
      if (event.shiftKey && currentIndex <= 0) {
        event.preventDefault();
        buttons[buttons.length - 1].focus();
      } else if (!event.shiftKey && (currentIndex < 0 || currentIndex === buttons.length - 1)) {
        event.preventDefault();
        buttons[0].focus();
      }
    }
    return;
  }
  if (event.key === "Escape" && state.tagEditorOpen) {
    closeTagEditor();
    return;
  }
  if (event.key === "Escape" && state.createMenuOpen) {
    state.createMenuOpen = false;
    const menu = root.querySelector(".create-options");
    const trigger = root.querySelector("[data-create-options]");
    menu?.classList.remove("is-open");
    if (menu) menu.hidden = true;
    trigger?.classList.remove("is-open");
    trigger?.setAttribute("aria-expanded", "false");
    return;
  }
  if (!event.target.matches("[data-note-content]") || !state.mentionContext) return;
  const menu = root.querySelector("[data-mention-menu]");
  if (!menu || menu.hidden) return;
  if (event.key === "ArrowDown" && state.mentionCandidates.length) {
    event.preventDefault();
    state.mentionActiveIndex = (state.mentionActiveIndex + 1) % state.mentionCandidates.length;
    renderMentionMenu();
  } else if (event.key === "ArrowUp" && state.mentionCandidates.length) {
    event.preventDefault();
    state.mentionActiveIndex = (state.mentionActiveIndex - 1 + state.mentionCandidates.length) % state.mentionCandidates.length;
    renderMentionMenu();
  } else if (event.key === "Enter" && state.mentionCandidates.length) {
    event.preventDefault();
    insertAppMention(state.mentionCandidates[state.mentionActiveIndex].id);
  } else if (event.key === "Escape") {
    state.mentionContext = null;
    menu.hidden = true;
  }
});

root.addEventListener("change", (event) => {
  if (event.target.closest("#note-editor-form")) syncDraftFromForm();
  if (event.target.closest("#notebook-editor-form")) {
    const form = root.querySelector("#notebook-editor-form");
    const fields = new FormData(form);
    state.notebookDraft = {
      title: String(fields.get("title") || ""),
      tag: String(fields.get("tag") || "Личное"),
      format: String(fields.get("format") || "ruled"),
      layout: String(fields.get("layout") || "single"),
      margin: String(fields.get("margin") || "both"),
      paper: String(fields.get("paper") || "white"),
      lineSpacing: String(fields.get("lineSpacing") || "regular"),
    };
    const preview = root.querySelector(".notebook-setup-preview");
    if (preview) {
      preview.className = `notebook-setup-preview notebook-paper--${state.notebookDraft.format} notebook-paper--${state.notebookDraft.paper} notebook-margin--${state.notebookDraft.margin} notebook-spacing--${state.notebookDraft.lineSpacing} notebook-setup-preview--${state.notebookDraft.layout}`;
    }
  }
  if (event.target.matches('#note-editor-form [name="type"]')) {
    state.draft.type = event.target.value;
    render();
    return;
  }
  if (event.target.matches("[data-setting]")) {
    state.settings[event.target.dataset.setting] = event.target.value;
    saveSettings();
    render();
    return;
  }
  const taskNote = event.target.closest("[data-task-note]");
  if (taskNote) {
    const note = state.notes.find((item) => item.id === taskNote.dataset.taskNote);
    if (note) {
      note.tasks[Number(taskNote.dataset.taskIndex)].done = taskNote.checked;
      note.updatedAt = Date.now();
      saveNotes();
      render();
    }
  }
  const branchField = event.target.closest("[data-branch-field]");
  if (branchField) {
    const branch = state.draft.branches[Number(branchField.dataset.branchField)];
    branch[branchField.dataset.field] = branchField.dataset.field === "taskIndex" ? Number(branchField.value) : branchField.value;
    if (branchField.dataset.field === "type" || branchField.dataset.field === "show") render();
  }
});

root.addEventListener("submit", (event) => {
  if (event.target.matches("#account-auth-form")) {
    event.preventDefault();
    void submitAccountAuth(event.target);
    return;
  }
  if (event.target.matches("#tag-editor-form")) {
    event.preventDefault();
    const fields = new FormData(event.target);
    const name = String(fields.get("name") || "").trim();
    const color = String(fields.get("color") || "").toLowerCase();
    if (!name || name.length > 32 || !/^#[\da-f]{6}$/.test(color)) return;
    if (allTags().some((tag) => tag.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      showToast(t("Тег с таким названием уже существует."));
      event.target.elements.name.focus();
      return;
    }
    state.customTags.push({ name, color });
    saveCustomTags();
    state.tagEditorOpen = false;
    render();
    showToast(t("Тег создан."));
    return;
  }
  if (event.target.matches("#notebook-editor-form")) {
    event.preventDefault();
    const fields = new FormData(event.target);
    const title = String(fields.get("title") || "").trim();
    if (!title) return;
    const now = Date.now();
    const layout = String(fields.get("layout") || "single");
    const notebook = {
      id: globalThis.crypto?.randomUUID?.() || `notebook-${now}`,
      title,
      tag: String(fields.get("tag") || "Личное"),
      format: String(fields.get("format") || "ruled"),
      layout,
      margin: String(fields.get("margin") || "both"),
      paper: String(fields.get("paper") || "white"),
      lineSpacing: String(fields.get("lineSpacing") || "regular"),
      pages: Array.from({ length: layout === "double" ? 2 : 1 }, (_, index) => ({
        id: globalThis.crypto?.randomUUID?.() || `page-${now}-${index}`,
        content: "",
      })),
      createdAt: now,
      updatedAt: now,
    };
    state.notebooks.unshift(notebook);
    state.selectedNotebookId = notebook.id;
    state.selectedId = null;
    state.notebookPageIndex = 0;
    state.notebookFlipDirection = null;
    state.notebookDrag = null;
    state.notebookWriteMode = false;
    state.notebookDraft = freshNotebookDraft();
    saveNotebooks();
    closeNotebookEditor();
    return;
  }
  if (!event.target.matches("#note-editor-form")) return;
  event.preventDefault();
  syncDraftFromForm();
  const form = new FormData(event.target);
  const title = String(form.get("title") || "").trim();
  if (!title) return;
  const draftTasks = state.draft.tasks.map((task) => ({ text: task.text.trim(), done: task.done })).filter((task) => task.text);
  const now = Date.now();
  const existingNote = state.notes.find((item) => item.id === state.draft.id);
  const note = {
    id: state.draft.id || (globalThis.crypto?.randomUUID?.() || `note-${now}`),
    title,
    type: String(form.get("type")),
    tag: String(form.get("tag")),
    content: state.draft.content.trim(),
    tasks: draftTasks,
    branches: state.draft.branches.filter((branch) => branch.title.trim() || branch.content.trim() || branch.tasks?.length),
    mentions: state.draft.mentions.map((mention) => ({ ...mention })),
    createdAt: existingNote?.createdAt || now,
    updatedAt: now,
  };
  const existingIndex = state.notes.findIndex((item) => item.id === note.id);
  if (existingIndex >= 0) state.notes[existingIndex] = note;
  else state.notes.unshift(note);
  const imageIdsToCheck = [
    ...extractNoteImageIds(existingNote?.content),
    ...state.pendingNoteImageIds,
  ];
  state.selectedId = note.id;
  state.draft = freshDraft();
  saveNotes();
  state.pendingNoteImageIds.clear();
  void deleteUnreferencedNoteImages(imageIdsToCheck);
  closeEditor();
});

try {
  saveSettings();
  render();
  console.info("[Limon Notes] Application initialized");
} catch (error) {
  console.error("[Limon Notes] Application startup failed:", error);
  root.innerHTML = `
    <main style="display:grid;width:100%;height:100%;place-items:center;font-family:Inter,'Segoe UI',sans-serif;color:#30394c;background:#f3f5fa">
      <section style="max-width:480px;padding:24px;border:1px solid #e1e6ef;border-radius:16px;background:white;box-shadow:0 16px 40px rgba(35,47,83,.10)">
        <strong>Limon Notes не запустилось</strong>
        <p style="font-size:12px;line-height:1.6">Подробности доступны в консоли DevTools (F12).</p>
        <pre style="overflow:auto;padding:12px;border-radius:10px;background:#f7f8fc;color:#a52e42;font-size:11px">${escapeHtml(error?.stack || error?.message || String(error))}</pre>
      </section>
    </main>`;
}

if (isTauri()) {
  void invoke("get_storage_warning")
    .then((warning) => {
      if (!warning) return;
      console.error("[Limon Notes] Shared storage migration failed:", warning);
      showToast(t("Не удалось перенести данные в общее хранилище: ") + warning);
    })
    .catch((error) => console.error("[Limon Notes] Could not read storage status:", error));
}

if (supabaseConfigError || !supabase) {
  state.accountReady = true;
  state.accountAuthMessage = { type: "error", text: "Не настроено подключение к Supabase." };
  render();
} else {
  supabase.auth.onAuthStateChange((_event, session) => {
    window.setTimeout(() => {
      void handleAuthSession(session);
    }, 0);
  });
}

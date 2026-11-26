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
  const nextCollection = collection.filter((item) => item.id !== id);
  if (nextCollection.length === collection.length) return;
  if (type === "note") state.notes = nextCollection;
  else state.notebooks = nextCollection;
  saveItemCollection(type);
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
  requestAnimationFrame(() => {
    const editor = root.querySelector(".editor-panel");
    if (editorShouldBeOpen && !editorWasOpen) editor?.classList.add("is-open");
    if (state.mentionContext && state.editorOpen) renderMentionMenu();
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
  state.editorOpen = false;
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
      ${notebook ? renderNotebookDetail(notebook) : note ? renderNoteDetail(note) : `
        <div class="canvas-empty">
          <div class="canvas-empty__art">${icon("note")}</div>
          <strong>${t("Нет заметок")}</strong>
          <span>${t("Создайте первую заметку")}</span>
        </div>`}
      ${state.tagEditorOpen ? renderTagEditor() : state.notebookEditorOpen ? renderNotebookEditor() : state.editorOpen ? renderEditor() : ""}
    </section>`;
}

function renderNoteDetail(note) {
  const dates = itemDates(note);
  return `
    <article class="note-detail">
      <header class="note-detail__header">
        <div><span class="note-tag note-tag--${tagClass(note.tag)}"${tagStyle(note.tag)}>${escapeHtml(t(note.tag))}</span><h1>${escapeHtml(note.title)}</h1>${renderItemDates(dates)}</div>
        <button type="button" class="detail-edit" data-edit-note="${note.id}">${t("Редактировать")}</button>
      </header>
      ${note.type !== "checklist" && note.content ? `<div class="note-detail__text">${renderNoteContent(note)}</div>` : ""}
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
  let content = escapeHtml(note.content || "");
  for (const mention of note.mentions || []) {
    if (!mention?.name) continue;
    const token = escapeHtml(`@${mention.name}`);
    content = content.split(token).join(renderMentionChip(mention, false, false, true));
  }
  return content.replace(/\n/g, "<br>");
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
  let content = escapeHtml(note.content || "").replace(/\r\n/g, " ").replace(/\n/g, " ");
  for (const mention of note.mentions || []) {
    if (!mention?.name) continue;
    content = content.split(escapeHtml(`@${mention.name}`)).join(renderMentionChip(mention, false, true));
  }
  return content;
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
  let content = escapeHtml(draft.content || "").replace(/\r\n/g, "\n");
  const mentions = [...(draft.mentions || [])].filter((mention) => mention?.name).sort((a, b) => b.name.length - a.name.length);
  for (const mention of mentions) {
    const token = escapeHtml(`@${mention.name}`);
    content = content.split(token).join(renderMentionChip(mention, true));
  }
  return content.replace(/\n/g, "<br>");
}

function serializeEditorContent(editor) {
  const serialize = (node) => {
    if (node.nodeType === Node.TEXT_NODE) return node.nodeValue || "";
    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    if (node.matches("[data-mention-chip]")) return `@${node.dataset.mentionName || node.textContent}`;
    if (node.tagName === "BR") return "\n";
    const content = [...node.childNodes].map(serialize).join("");
    if (node !== editor && ["DIV", "P"].includes(node.tagName) && !content.endsWith("\n")) return `${content}\n`;
    return content;
  };
  return serialize(editor).replace(/\n+$/, "");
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
        ${draft.type !== "checklist" ? `
          <div class="mention-field">
            <label>${t("Содержимое")}<div class="note-content-editor" data-note-content contenteditable="true" role="textbox" aria-multiline="true" aria-label="${t("Содержимое")}" data-placeholder="${t("Содержимое")}">${renderEditableContent(draft)}</div></label>
            <div class="mention-menu" data-mention-menu hidden></div>
          </div>` : ""}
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
  state.createMenuOpen = false;
  state.trashOpen = false;
  state.notebookEditorOpen = false;
  state.tagEditorOpen = false;
  state.selectedNotebookId = null;
  state.editorOpen = true;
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

root.addEventListener("click", (event) => {
  const target = event.target;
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
  const note = {
    id: state.draft.id || (globalThis.crypto?.randomUUID?.() || `note-${now}`),
    title,
    type: String(form.get("type")),
    tag: String(form.get("tag")),
    content: state.draft.content.trim(),
    tasks: draftTasks,
    branches: state.draft.branches.filter((branch) => branch.title.trim() || branch.content.trim() || branch.tasks?.length),
    mentions: state.draft.mentions.map((mention) => ({ ...mention })),
    createdAt: state.draft.id ? (state.notes.find((item) => item.id === state.draft.id)?.createdAt || now) : now,
    updatedAt: now,
  };
  const existingIndex = state.notes.findIndex((item) => item.id === note.id);
  if (existingIndex >= 0) state.notes[existingIndex] = note;
  else state.notes.unshift(note);
  state.selectedId = note.id;
  state.draft = freshDraft();
  saveNotes();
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

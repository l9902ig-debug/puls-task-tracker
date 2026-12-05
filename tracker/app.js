(function () {
  const L = window.TaskLogic;
  const STORAGE_KEY = "pulse:workspace";
  const SESSION_KEY = "pulse:user";
  const THEME_KEY = "pulse:theme";
  const STATUS_ORDER = ["todo", "doing", "review", "done"];

  const params = new URLSearchParams(window.location.search);
  const app = document.getElementById("app");
  const taskDialog = document.getElementById("task-dialog");
  const projectDialog = document.getElementById("project-dialog");
  const userDialog = document.getElementById("user-dialog");
  const profileDialog = document.getElementById("profile-dialog");
  const confirmDialog = document.getElementById("confirm-dialog");
  const jsonInput = document.getElementById("import-json");
  const csvInput = document.getElementById("import-csv");
  const toastEl = document.getElementById("toast");

  let state = null;
  let sessionUserId = null;
  let view = "my";
  let filters = { q: "", projectId: "", status: "", assigneeId: "", priority: "", overdueOnly: false };
  let confirmHandler = null;
  let toastTimer = null;

  const ICONS = {
    my: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11.5l2 2 4-4.5"/><circle cx="12" cy="12" r="9"/></svg>',
    board: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="5.5" height="16" rx="1.4"/><rect x="10.5" y="4" width="5.5" height="10" rx="1.4"/><rect x="18" y="4" width="3.5" height="13" rx="1.4"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6h13M8 12h13M8 18h13"/><path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>',
    projects: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7.5A2.5 2.5 0 015.5 5H9l2 2.5h7.5A2.5 2.5 0 0121 10v7a2.5 2.5 0 01-2.5 2.5h-13A2.5 2.5 0 013 17V7.5z"/></svg>',
    team: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.1 2.8-5 5.5-5s4.9 1.9 5.5 5"/><path d="M16 5.2a3 3 0 010 5.6M17.5 14.4c1.8.6 3 2.2 3.4 4.6"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M18.5 5.5l-1.4 1.4M6.9 17.1l-1.4 1.4"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8.3 8.3 0 019.5 4a8.5 8.5 0 107.4 10.9c.4-.1.9-.2 1.3-.2z"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5"/><path d="M4.5 19.5h15"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M7.5 8.5L12 4l4.5 4.5"/><path d="M4.5 19.5h15"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
  };

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });
  }

  function plural(count, one, few, many) {
    const abs = Math.abs(count) % 100;
    const last = abs % 10;
    if (abs > 10 && abs < 20) return many;
    if (last > 1 && last < 5) return few;
    if (last === 1) return one;
    return many;
  }

  function userById(id) {
    return state.users.find(function (user) { return user.id === id; });
  }

  function projectById(id) {
    return state.projects.find(function (project) { return project.id === id; });
  }

  function currentUser() {
    return userById(sessionUserId);
  }

  function today() {
    return L.todayISO();
  }

  function initials(name) {
    return String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(function (part) {
      return part.charAt(0).toUpperCase();
    }).join("");
  }

  function avatar(user, size) {
    if (!user) return "";
    return '<span class="avatar ' + (size || "") + '" style="background:' + esc(user.color || "#3556E8") + '" title="' + esc(user.name) + '">' + esc(initials(user.name)) + "</span>";
  }

  function statusLabel(key) {
    return L.statusByKey(key).label;
  }

  function statusPill(key) {
    return '<span class="status-pill ' + key + '">' + esc(statusLabel(key)) + "</span>";
  }

  function priorityDot(key) {
    return '<span class="meta-dot" style="background:' + L.priorityByKey(key).color + '" title="Приоритет: ' + esc(L.priorityByKey(key).label) + '"></span>';
  }

  function fullDate(value) {
    if (!value) return "";
    const date = value.length > 10 ? new Date(value) : L.parseISODate(value);
    if (isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short" }).format(date);
  }

  function fullStamp(value) {
    if (!value) return "";
    const date = new Date(value);
    if (isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat("ru-RU", {
      day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"
    }).format(date);
  }

  function longDate(value) {
    const text = new Intl.DateTimeFormat("ru-RU", {
      weekday: "long", day: "numeric", month: "long"
    }).format(L.parseISODate(value));
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function dueText(task) {
    if (!task.dueDate) return "Без срока";
    if (task.status === "done") return fullDate(task.dueDate);
    const diff = L.daysBetween(today(), task.dueDate);
    if (diff < 0) return "Просрочено";
    if (diff === 0) return "Сегодня";
    if (diff === 1) return "Завтра";
    if (diff <= 7) return "Через " + diff + " " + plural(diff, "день", "дня", "дней");
    return fullDate(task.dueDate);
  }

  function dueClass(task) {
    if (task.status === "done" || !task.dueDate) return "";
    const diff = L.daysBetween(today(), task.dueDate);
    if (diff < 0) return "is-overdue";
    if (diff === 0) return "is-today";
    return "";
  }

  function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.projects) && Array.isArray(parsed.tasks)) {
          return parsed;
        }
      }
    } catch (error) {}
    return null;
  }

  function themeInit() {
    const saved = localStorage.getItem(THEME_KEY);
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const theme = params.get("theme") || saved || (prefersDark ? "dark" : "light");
    document.documentElement.dataset.theme = theme;
    updateMetaColor(theme);
  }

  function updateMetaColor(theme) {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#11141b" : "#ffffff");
  }

  function toggleTheme() {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem(THEME_KEY, next);
    updateMetaColor(next);
    render();
  }

  function showToast(text) {
    toastEl.textContent = text;
    toastEl.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove("is-visible");
    }, 2800);
  }

  function visibleUsersForFilters(user) {
    if (L.isAdmin(user) || L.isManager(user)) {
      return state.users.filter(function (item) { return item.active !== false; });
    }
    return [user];
  }

  function creatableProjects(user) {
    return L.visibleProjects(user, state).filter(function (project) {
      return L.canCreateTask(user, project);
    });
  }

  function activeProjects(user) {
    return L.visibleProjects(user, state).filter(function (project) { return !project.archived; });
  }

  function myOpenTasks(user) {
    return L.visibleTasks(user, state).filter(function (task) {
      return task.assigneeId === user.id && task.status !== "done";
    });
  }

  function taskRow(task, options) {
    const project = projectById(task.projectId);
    const mine = options && options.user ? task.assigneeId === options.user.id : false;
    const priority = L.priorityByKey(task.priority);
    const showPriority = task.priority === "high" || task.priority === "critical";
    const meta = [];
    if (project) {
      meta.push('<span class="meta-dot" style="background:' + esc(project.color) + '"></span>' + esc(project.name));
    }
    if (showPriority) {
      meta.push('<span style="color:' + esc(priority.color) + '">' + esc(priority.label) + "</span>");
    }
    const assignee = userById(task.assigneeId);
    if (assignee && !mine && options && options.showAssignee) {
      meta.push(avatar(assignee, "sm") + esc(assignee.name.split(" ")[0]));
    }
    return '<div class="task-row ' + (task.status === "done" ? "is-done" : "") + '" data-action="open-task" data-id="' + esc(task.id) + '" role="button" tabindex="0">' +
      '<button class="check" data-action="toggle-done" data-id="' + esc(task.id) + '" type="button" aria-label="' + (task.status === "done" ? "Вернуть в работу" : "Отметить готовой") + '">' + ICONS.check + "</button>" +
      '<div class="task-main">' +
        '<div class="task-title">' + esc(task.title) + "</div>" +
        '<div class="task-meta">' + meta.join("") + "</div>" +
      "</div>" +
      '<div class="task-side">' +
        '<span class="due ' + dueClass(task) + '" title="' + esc(task.dueDate || "Без срока") + '">' + esc(dueText(task)) + "</span>" +
        statusPill(task.status) +
      "</div>" +
    "</div>";
  }

  /* ---------- Вход ---------- */

  function renderLogin() {
    const notes = {
      admin: "Видит все проекты и задачи, управляет командой",
      manager: "Ведёт свои проекты, ставит задачи и проверяет",
      employee: "Видит свои задачи и отмечает готовность"
    };
    const accounts = state.users.filter(function (user) { return user.active !== false; }).map(function (user) {
      return '<button class="account" data-action="login" data-id="' + esc(user.id) + '" type="button">' +
        avatar(user, "lg") +
        '<span class="account-main">' +
          '<span class="account-name">' + esc(user.name) + "</span>" +
          '<span class="account-note">' + esc(L.roleByKey(user.role).label) + " · " + esc(notes[user.role] || "") + "</span>" +
        "</span>" +
        '<span style="color:var(--muted);display:flex">' + ICONS.arrow + "</span>" +
      "</button>";
    }).join("");

    app.innerHTML = '<div class="login"><div class="login-card">' +
      '<div class="login-intro">' +
        '<img class="login-logo" src="assets/logo.svg" alt="">' +
        '<h1>Пульс</h1>' +
        '<p class="lead">Задачи команды в одном месте. Проекты, исполнители и сроки без путаницы в чатах.</p>' +
        '<ul class="login-list">' +
          "<li>" + ICONS.check + "Доска и список задач с фильтрами</li>" +
          "<li>" + ICONS.check + "Свои задачи у каждого, доступ по роли</li>" +
          "<li>" + ICONS.check + "Сроки, приоритеты и история изменений</li>" +
          "<li>" + ICONS.check + "Отчёты по проектам и загрузке команды</li>" +
        "</ul>" +
        '<div class="login-note">Учебный демо-проект. Паролей нет: выбери, от чьего имени войти, и посмотри, что видит каждая роль.</div>' +
      "</div>" +
      '<div class="login-side">' +
        "<h2>Войти в систему</h2>" +
        '<p class="sub">Выбери сотрудника для демонстрации</p>' +
        accounts +
        '<button class="btn btn-ghost" data-action="theme" type="button" style="justify-content:center;margin-top:4px">' + ICONS.sun + 'Сменить тему</button>' +
      "</div>" +
    "</div></div>";
  }

  /* ---------- Каркас ---------- */

  function render() {
    const user = currentUser();
    if (!user) {
      renderLogin();
      return;
    }
    if (view === "team" && !L.canManageUsers(user)) view = "my";
    const tabs = buildTabs(user);
    const content = view === "board" ? renderBoard(user)
      : view === "list" ? renderList(user)
      : view === "projects" ? renderProjects(user)
      : view === "team" ? renderTeam(user)
      : renderMy(user);
    const canCreate = creatableProjects(user).length > 0;
    app.innerHTML =
      '<header class="topbar">' +
        '<div class="topbar-inner">' +
          '<button class="brand" data-action="home" type="button" style="border:0;background:transparent;padding:0">' +
            '<img src="assets/logo.svg" alt="">' +
            '<span class="brand-text"><span class="brand-name">Пульс</span><span class="brand-sub">задачи команды</span></span>' +
          "</button>" +
          '<div class="topbar-actions">' +
            '<button class="icon-btn" data-action="theme" type="button" aria-label="Сменить тему">' + (document.documentElement.dataset.theme === "dark" ? ICONS.moon : ICONS.sun) + "</button>" +
            (canCreate ? '<button class="btn btn-primary btn-add" data-action="new-task" type="button">' + ICONS.plus + '<span class="btn-label">Задача</span></button>' : "") +
            '<button class="user-chip" data-action="profile" type="button">' +
              avatar(user) +
              '<span class="user-chip-text"><b>' + esc(user.name.split(" ")[0]) + "</b><small>" + esc(L.roleByKey(user.role).short) + "</small></span>" +
            "</button>" +
          "</div>" +
        "</div>" +
        '<nav class="tabs" aria-label="Разделы">' + tabs + "</nav>" +
      "</header>" +
      '<main class="page">' + content + "</main>";
    bindBoardDnd();
  }

  function tabButton(user, key, label, count) {
    return '<button class="tab ' + (view === key ? "is-active" : "") + '" data-action="tab" data-view="' + key + '" type="button">' +
      ICONS[key] + "<span>" + esc(label) + "</span>" +
      (count ? '<span class="tab-count">' + count + "</span>" : "") +
    "</button>";
  }

  function buildTabs(user) {
    const open = myOpenTasks(user);
    const myCount = open.length;
    const overdue = open.filter(function (task) { return L.isOverdue(task, today()); }).length;
    const boardCount = L.visibleTasks(user, state).filter(function (task) { return task.status !== "done"; }).length;
    return tabButton(user, "my", "Мои", myCount)
      + tabButton(user, "board", "Доска", boardCount)
      + tabButton(user, "list", "Список", 0)
      + tabButton(user, "projects", "Проекты", activeProjects(user).length)
      + (L.canManageUsers(user) ? tabButton(user, "team", "Команда", 0) : "");
  }

  function pageHead(title, sub, actions) {
    return '<div class="page-head"><div><h1 class="page-title">' + esc(title) + '</h1><p class="page-sub">' + esc(sub) + "</p></div>" +
      (actions ? '<div class="page-actions">' + actions + "</div>" : "") + "</div>";
  }

  /* ---------- Мои задачи ---------- */

  function renderMy(user) {
    const all = L.visibleTasks(user, state);
    const mine = all.filter(function (task) { return task.assigneeId === user.id; });
    const open = mine.filter(function (task) { return task.status !== "done"; });
    const stats = L.taskStats(mine, today());
    const buckets = [
      { key: "overdue", label: "Просрочено", dot: "alert" },
      { key: "today", label: "Сегодня", dot: "today" },
      { key: "tomorrow", label: "Завтра", dot: "" },
      { key: "soon", label: "На этой неделе", dot: "" },
      { key: "later", label: "Позже", dot: "" },
      { key: "none", label: "Без срока", dot: "" }
    ];
    let body = "";
    if (!mine.length) {
      const canCreate = creatableProjects(user).length > 0;
      body = '<div class="empty"><h3>Пока тихо</h3><p>Тебе ещё не поставили задачи. Когда появится первая, она окажется здесь.</p>' +
        (canCreate ? '<button class="btn btn-primary" data-action="new-task" type="button">' + ICONS.plus + "Добавить задачу</button>" : "") +
        "</div>";
    } else {
      buckets.forEach(function (bucket) {
        const items = L.sortTasks(open.filter(function (task) { return L.dueBucket(task, today()) === bucket.key; }), today());
        if (!items.length) return;
        body += '<section class="group">' +
          '<div class="group-head"><span class="group-dot ' + bucket.dot + '"></span>' +
            '<span class="group-title">' + bucket.label + '</span><span class="group-count">' + items.length + "</span></div>" +
          items.map(function (task) { return taskRow(task, { user: user }); }).join("") +
        "</section>";
      });
      const done = mine.filter(function (task) { return task.status === "done"; })
        .sort(function (a, b) { return (b.updatedAt || "") < (a.updatedAt || "") ? -1 : 1; })
        .slice(0, 4);
      if (done.length) {
        body += '<section class="group">' +
          '<div class="group-head"><span class="group-dot done"></span><span class="group-title">Готово недавно</span>' +
            '<span class="group-count">' + done.length + "</span></div>" +
          done.map(function (task) { return taskRow(task, { user: user }); }).join("") +
        "</section>";
      }
      if (!open.length) {
        body += '<div class="empty" style="margin-top:6px"><h3>Всё закрыто</h3><p>Открытых задач нет. Хороший день, чтобы разобрать что-то из планов.</p></div>';
      }
    }
    return pageHead("Привет, " + user.name.split(" ")[0], longDate(today()) + " · " + open.length + " " + plural(open.length, "открытая задача", "открытые задачи", "открытых задач") + " у тебя") +
      '<div class="stat-row">' +
        '<div class="stat ' + (stats.overdue ? "is-alert" : "") + '"><div class="stat-label">Просрочено</div><div class="stat-value">' + stats.overdue + "</div></div>" +
        '<div class="stat"><div class="stat-label">Сегодня</div><div class="stat-value">' + stats.dueToday + "</div></div>" +
        '<div class="stat"><div class="stat-label">В работе</div><div class="stat-value">' + stats.doing + "</div></div>" +
        '<div class="stat is-good"><div class="stat-label">Готово за неделю</div><div class="stat-value">' + stats.doneWeek + "</div></div>" +
      "</div>" + body;
  }

  /* ---------- Доска ---------- */

  function renderBoard(user) {
    const projects = activeProjects(user);
    const allTasks = L.visibleTasks(user, state);
    const filtered = filters.projectId ? allTasks.filter(function (task) { return task.projectId === filters.projectId; }) : allTasks;
    const chips = '<div class="filters">' +
      '<button class="btn ' + (filters.projectId ? "btn-ghost" : "btn-primary") + ' btn-sm" data-action="board-project" data-id="" type="button">Все проекты</button>' +
      projects.map(function (project) {
        return '<button class="btn ' + (filters.projectId === project.id ? "btn-primary" : "btn-ghost") + ' btn-sm" data-action="board-project" data-id="' + esc(project.id) + '" type="button">' +
          '<span class="meta-dot" style="background:' + esc(project.color) + '"></span>' + esc(project.name) + "</button>";
      }).join("") +
    "</div>";
    const board = '<div class="board-wrap"><div class="board">' + STATUS_ORDER.map(function (key) {
      const items = L.sortTasks(filtered.filter(function (task) { return task.status === key; }), today());
      const canAdd = creatableProjects(user).length > 0 && (filters.projectId || projects.length > 0);
      return '<section class="column" data-status="' + key + '">' +
        '<div class="column-head"><span class="meta-dot" style="background:' + L.statusByKey(key).color + '"></span>' +
          '<span class="column-title">' + statusLabel(key) + '</span><span class="column-count">' + items.length + "</span>" +
          (canAdd ? '<button class="column-add" data-action="new-task" data-status="' + key + '" data-project="' + esc(filters.projectId || (projects[0] && projects[0].id) || "") + '" type="button" aria-label="Добавить задачу">+</button>' : "") +
        "</div>" +
        (items.length ? items.map(function (task) { return taskCard(task, user); }).join("") : '<div class="column-empty">Пусто</div>') +
      "</section>";
    }).join("") + "</div></div>";
    return pageHead("Доска задач", "Перетащи карточку в другую колонку или открой её и смени статус") + chips + board;
  }

  function taskCard(task, user) {
    const project = projectById(task.projectId);
    const assignee = userById(task.assigneeId);
    const canDrag = L.canMoveTask(user, task, state);
    return '<article class="task-card" data-action="open-task" data-id="' + esc(task.id) + '" data-priority="' + esc(task.priority) + '"' +
      (canDrag ? ' draggable="true"' : "") + ' tabindex="0" role="button">' +
      '<div class="card-title">' + esc(task.title) + "</div>" +
      (project ? '<div class="card-project"><span class="meta-dot" style="background:' + esc(project.color) + '"></span>' + esc(project.name) + "</div>" : "") +
      '<div class="card-foot">' +
        '<span class="due ' + dueClass(task) + '">' + esc(dueText(task)) + "</span>" +
        (assignee ? avatar(assignee, "sm") : "") +
      "</div>" +
    "</article>";
  }

  function bindBoardDnd() {
    if (view !== "board") return;
    document.querySelectorAll(".task-card[draggable='true']").forEach(function (card) {
      card.addEventListener("dragstart", function (event) {
        event.dataTransfer.setData("text/plain", card.dataset.id);
        event.dataTransfer.effectAllowed = "move";
        card.classList.add("is-dragging");
      });
      card.addEventListener("dragend", function () {
        card.classList.remove("is-dragging");
      });
    });
    document.querySelectorAll(".column").forEach(function (column) {
      column.addEventListener("dragover", function (event) {
        event.preventDefault();
        column.classList.add("drop-target");
      });
      column.addEventListener("dragleave", function () {
        column.classList.remove("drop-target");
      });
      column.addEventListener("drop", function (event) {
        event.preventDefault();
        column.classList.remove("drop-target");
        const id = event.dataTransfer.getData("text/plain");
        moveTask(id, column.dataset.status);
      });
    });
  }

  function moveTask(taskId, status) {
    const user = currentUser();
    const task = state.tasks.find(function (item) { return item.id === taskId; });
    if (!task || !status || task.status === status) return;
    if (!L.canMoveTask(user, task, state)) {
      showToast("Недостаточно прав, чтобы менять эту задачу");
      return;
    }
    const next = L.changeStatus(task, status, user);
    state.tasks = state.tasks.map(function (item) { return item.id === task.id ? next : item; });
    save();
    render();
    showToast("Статус: " + statusLabel(status));
  }

  /* ---------- Список ---------- */

  function renderList(user) {
    const users = visibleUsersForFilters(user);
    const projects = L.visibleProjects(user, state);
    const selectProject = '<select class="select" data-role="filter" data-key="projectId">' +
      '<option value="">Все проекты</option>' +
      projects.map(function (project) {
        return '<option value="' + esc(project.id) + '"' + (filters.projectId === project.id ? " selected" : "") + ">" + esc(project.name) + "</option>";
      }).join("") + "</select>";
    const selectStatus = '<select class="select" data-role="filter" data-key="status"><option value="">Любой статус</option>' +
      STATUS_ORDER.map(function (key) {
        return '<option value="' + key + '"' + (filters.status === key ? " selected" : "") + ">" + statusLabel(key) + "</option>";
      }).join("") + "</select>";
    const selectPriority = '<select class="select" data-role="filter" data-key="priority"><option value="">Любой приоритет</option>' +
      L.PRIORITIES.map(function (item) {
        return '<option value="' + item.key + '"' + (filters.priority === item.key ? " selected" : "") + ">" + item.label + "</option>";
      }).join("") + "</select>";
    const selectAssignee = '<select class="select" data-role="filter" data-key="assigneeId"><option value="">Все исполнители</option>' +
      users.map(function (item) {
        return '<option value="' + esc(item.id) + '"' + (filters.assigneeId === item.id ? " selected" : "") + ">" + esc(item.name) + "</option>";
      }).join("") + "</select>";
    const toolbar = '<div class="filters">' +
      '<input class="input search" data-role="search" type="search" placeholder="Поиск по названию и описанию" value="' + esc(filters.q) + '">' +
      selectProject + selectStatus + selectAssignee + selectPriority +
      '<label class="toggle"><input type="checkbox" data-role="filter" data-key="overdueOnly"' + (filters.overdueOnly ? " checked" : "") + ">Только просроченные</label>" +
      '<button class="btn btn-ghost btn-sm" data-action="export-csv" type="button">' + ICONS.download + "CSV</button>" +
      '<button class="btn btn-ghost btn-sm" data-action="import-csv" type="button">' + ICONS.upload + "Импорт</button>" +
    "</div>";
    return pageHead("Все задачи", "Фильтры, поиск и выгрузка в таблицу") + toolbar +
      '<div id="list-body">' + listRows(user) + "</div>";
  }

  function filteredListTasks(user) {
    const visible = L.searchTasks(L.visibleTasks(user, state), filters.q);
    return L.sortTasks(L.filterTasks(visible, filters, today()), today());
  }

  function listRows(user) {
    const tasks = filteredListTasks(user);
    if (!tasks.length) {
      return '<div class="empty"><h3>Ничего не нашлось</h3><p>Попробуй убрать фильтры или изменить запрос.</p></div>';
    }
    return '<p class="result-line">Найдено ' + tasks.length + " " + plural(tasks.length, "задача", "задачи", "задач") + "</p>" +
      '<div class="list-head"><span>Задача</span><span>Проект</span><span>Статус</span><span>Ответственный</span><span>Дедлайн</span></div>' +
      tasks.map(function (task) {
        const project = projectById(task.projectId);
        const assignee = userById(task.assigneeId);
        return '<div class="list-row" data-action="open-task" data-id="' + esc(task.id) + '" tabindex="0" role="button">' +
          '<div class="list-title">' + priorityDot(task.priority) + esc(task.title) + "</div>" +
          '<div class="list-cell"><span class="meta-dot" style="background:' + esc(project ? project.color : "#999") + '"></span><span>' + esc(project ? project.name : "—") + "</span></div>" +
          '<div class="list-cell">' + statusPill(task.status) + "</div>" +
          '<div class="list-cell">' + (assignee ? avatar(assignee, "sm") + "<span>" + esc(assignee.name.split(" ")[0]) + "</span>" : "—") + "</div>" +
          '<div class="list-cell"><span class="due ' + dueClass(task) + '">' + esc(dueText(task)) + "</span></div>" +
        "</div>";
      }).join("");
  }

  function updateList() {
    const user = currentUser();
    const body = document.getElementById("list-body");
    if (!body) return;
    const tasks = filteredListTasks(user);
    if (!tasks.length) {
      body.innerHTML = '<div class="empty"><h3>Ничего не нашлось</h3><p>Попробуй убрать фильтры или изменить запрос.</p></div>';
      return;
    }
    const result = '<p class="result-line">Найдено ' + tasks.length + " " + plural(tasks.length, "задача", "задачи", "задач") + "</p>";
    const rows = tasks.map(function (task) {
      const project = projectById(task.projectId);
      const assignee = userById(task.assigneeId);
      return '<div class="list-row" data-action="open-task" data-id="' + esc(task.id) + '" tabindex="0" role="button">' +
        '<div class="list-title">' + priorityDot(task.priority) + esc(task.title) + "</div>" +
        '<div class="list-cell"><span class="meta-dot" style="background:' + esc(project ? project.color : "#999") + '"></span><span>' + esc(project ? project.name : "—") + "</span></div>" +
        '<div class="list-cell">' + statusPill(task.status) + "</div>" +
        '<div class="list-cell">' + (assignee ? avatar(assignee, "sm") + "<span>" + esc(assignee.name.split(" ")[0]) + "</span>" : "—") + "</div>" +
        '<div class="list-cell"><span class="due ' + dueClass(task) + '">' + esc(dueText(task)) + "</span></div>" +
      "</div>";
    }).join("");
    body.innerHTML = result + '<div class="list-head"><span>Задача</span><span>Проект</span><span>Статус</span><span>Ответственный</span><span>Дедлайн</span></div>' + rows;
  }

  /* ---------- Проекты ---------- */

  function renderProjects(user) {
    const projects = activeProjects(user);
    const visibleTasks = L.visibleTasks(user, state);
    const canCreate = L.canCreateProject(user);
    const cards = projects.map(function (project) {
      const stats = L.projectStats(project, visibleTasks);
      const members = (project.memberIds || []).map(userById).filter(Boolean);
      const overdue = visibleTasks.filter(function (task) {
        return task.projectId === project.id && L.isOverdue(task, today());
      }).length;
      return '<article class="project-card" data-action="open-project" data-id="' + esc(project.id) + '" tabindex="0" role="button" style="border-top-color:' + esc(project.color) + '">' +
        '<div class="project-top"><div class="project-name">' + esc(project.name) + "</div>" +
          (overdue ? '<span class="status-pill" style="color:var(--danger);background:var(--danger-soft)">' + overdue + " " + plural(overdue, "просрочена", "просрочены", "просрочено") + "</span>" : "") + "</div>" +
        '<p class="project-desc">' + esc(project.description || "Без описания") + "</p>" +
        '<div class="project-members">' + members.map(function (member) { return avatar(member, "sm"); }).join("") + "</div>" +
        '<div class="progress"><div class="progress-fill" style="width:' + stats.percent + "%;background:" + esc(project.color) + '"></div></div>' +
        '<div class="project-foot"><span><b>' + stats.done + "</b> из " + stats.total + " " + plural(stats.total, "задачи", "задач", "задач") + " готово</span><span>" + stats.percent + "%</span></div>" +
      "</article>";
    }).join("");
    const body = projects.length ? '<div class="project-grid">' + cards + "</div>"
      : '<div class="empty"><h3>Проектов пока нет</h3><p>Создай первый проект, добавь участников и задачи.</p>' +
        (canCreate ? '<button class="btn btn-primary" data-action="new-project" type="button">' + ICONS.plus + "Новый проект</button>" : "") + "</div>";
    return pageHead("Проекты", canCreate ? "Проекты, участники и прогресс" : "Проекты, в которых ты участвуешь",
      canCreate ? '<button class="btn btn-primary" data-action="new-project" type="button">' + ICONS.plus + "Новый проект</button>" : "") + body;
  }

  /* ---------- Команда ---------- */

  function renderTeam(user) {
    const loads = L.workload(state.users, state.tasks, today());
    const rows = state.users.slice().sort(function (a, b) {
      const order = { admin: 0, manager: 1, employee: 2 };
      return (order[a.role] || 3) - (order[b.role] || 3);
    }).map(function (member) {
      const load = loads.find(function (item) { return item.userId === member.id; });
      return '<div class="member-row">' +
        avatar(member, "lg") +
        '<div class="member-main"><div class="member-name">' + esc(member.name) +
          '<span class="role-badge ' + member.role + '">' + esc(L.roleByKey(member.role).label) + "</span>" +
          (member.id === user.id ? '<span class="role-badge">это ты</span>' : "") +
        "</div><div class=\"member-note\">" + esc(member.position || "") + (member.email ? " · " + esc(member.email) : "") + "</div></div>" +
        '<div class="member-stats">' +
          '<div class="member-stat"><b>' + (load ? load.open : 0) + "</b><small>в работе</small></div>" +
          '<div class="member-stat ' + (load && load.overdue ? "alert" : "") + '"><b>' + (load ? load.overdue : 0) + "</b><small>просрочено</small></div>" +
        "</div>" +
        '<select class="select" data-role="role" data-id="' + esc(member.id) + '">' +
          Object.keys(L.ROLES).map(function (key) {
            return '<option value="' + key + '"' + (member.role === key ? " selected" : "") + ">" + L.ROLES[key].label + "</option>";
          }).join("") +
        "</select>" +
        '<button class="btn btn-ghost btn-sm" data-action="edit-user" data-id="' + esc(member.id) + '" type="button">Изменить</button>' +
      "</div>";
    }).join("");
    return pageHead("Команда", "Роли и загрузка сотрудников",
      '<button class="btn btn-primary" data-action="new-user" type="button">' + ICONS.plus + "Сотрудник</button>") + rows;
  }

  /* ---------- Диалог задачи ---------- */

  function optionList(list, selected, labelFn) {
    return list.map(function (item) {
      return '<option value="' + esc(item.id || item.key) + '"' + ((item.id || item.key) === selected ? " selected" : "") + ">" + esc(labelFn(item)) + "</option>";
    }).join("");
  }

  function openTask(taskId, opts) {
    const user = currentUser();
    const options = opts || {};
    const task = taskId ? state.tasks.find(function (item) { return item.id === taskId; }) : null;
    if (task && !L.canViewTask(user, task, state)) {
      showToast("Нет доступа к этой задаче");
      return;
    }
    const editable = task ? L.canEditTask(user, task, state) : true;
    const projects = task ? [projectById(task.projectId)].filter(Boolean) : creatableProjects(user);
    if (!projects.length) {
      showToast("Сначала нужен проект, где ты участник");
      return;
    }
    const selectedProject = projectById(task ? task.projectId : (options.projectId || filters.projectId || projects[0].id)) || projects[0];
    const canAssign = L.canAssignTask(user, selectedProject);
    const members = (selectedProject.memberIds || []).map(userById).filter(function (member) { return member && member.active !== false; });
    const fallbackAssignee = members.some(function (member) { return member.id === user.id; })
      ? user.id
      : (members[0] ? members[0].id : user.id);
    const values = task || {
      title: "", description: "", status: options.status || "todo", priority: "normal",
      assigneeId: fallbackAssignee, dueDate: ""
    };
    const projectOptions = optionList(projects, selectedProject.id, function (item) { return item.name; });
    const assigneeOptions = optionList(members, values.assigneeId, function (item) { return item.name; });
    const statusOptions = optionList(L.STATUSES, values.status, function (item) { return item.label; });
    const priorityOptions = optionList(L.PRIORITIES, values.priority, function (item) { return item.label; });
    const history = task && task.history && task.history.length ? renderHistory(task) : "";
    const readonlyAttr = editable ? "" : " disabled";
    const created = task ? userById(task.createdBy) : null;

    taskDialog.innerHTML = '<form class="sheet-form" id="task-form">' +
      '<div class="sheet-head"><div><h2>' + (task ? "Задача" : "Новая задача") + "</h2>" +
        (task ? '<p>' + (created ? "Создал(а): " + esc(created.name) + " · " : "") + "изменена " + esc(fullStamp(task.updatedAt)) + "</p>" : "<p>Опиши, что сделать и к какому сроку</p>") +
      "</div><button class=\"close-x\" data-action=\"close\" type=\"button\" aria-label=\"Закрыть\">×</button></div>" +
      '<label class="field"><span>Название</span><input class="input" name="title" maxlength="140" required value="' + esc(values.title) + '"' + readonlyAttr + ' placeholder="Что нужно сделать"></label>' +
      '<div class="field-row">' +
        '<label class="field"><span>Проект</span><select class="select" name="projectId"' + (task ? " disabled" : "") + ">" + projectOptions + "</select></label>" +
        '<label class="field"><span>Приоритет</span><select class="select" name="priority"' + readonlyAttr + ">" + priorityOptions + "</select></label>" +
      "</div>" +
      '<div class="field-row">' +
        '<label class="field"><span>Статус</span><select class="select" name="status"' + readonlyAttr + ">" + statusOptions + "</select></label>" +
        '<label class="field"><span>Дедлайн</span><input class="input" name="dueDate" type="date" value="' + esc(values.dueDate || "") + '"' + readonlyAttr + "></label>" +
      "</div>" +
      '<label class="field"><span>Ответственный</span><select class="select" name="assigneeId"' + (canAssign ? "" : " disabled") + ">" + assigneeOptions + "</select>" +
        (canAssign ? "" : '<span class="hint">Назначать другого может менеджер проекта</span>') + "</label>" +
      '<label class="field"><span>Описание</span><textarea class="textarea" name="description"' + readonlyAttr + ' placeholder="Подробности, ссылки, критерии готовности">' + esc(values.description || "") + "</textarea></label>" +
      history +
      '<div class="sheet-actions">' +
        (task && L.canDeleteTask(user, task, state) ? '<button class="btn btn-danger btn-sm" data-action="delete-task" data-id="' + esc(task.id) + '" type="button">Удалить</button>' : "") +
        '<span class="spacer"></span>' +
        '<button class="btn btn-ghost" data-action="close" type="button">Отмена</button>' +
        '<button class="btn btn-primary" type="submit">' + (task ? "Сохранить" : "Создать задачу") + "</button>" +
      "</div>" +
    "</form>";

    const form = taskDialog.querySelector("form");
    const projectSelect = form.querySelector('[name="projectId"]');
    const assigneeSelect = form.querySelector('[name="assigneeId"]');
    projectSelect.addEventListener("change", function () {
      const project = projectById(projectSelect.value);
      const list = ((project && project.memberIds) || []).map(userById).filter(Boolean);
      assigneeSelect.innerHTML = optionList(list, list[0] ? list[0].id : user.id, function (item) { return item.name; });
    });
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (!editable) {
        taskDialog.close();
        return;
      }
      const data = new FormData(form);
      const input = {
        projectId: task ? task.projectId : String(data.get("projectId") || ""),
        title: String(data.get("title") || ""),
        description: String(data.get("description") || ""),
        status: String(data.get("status") || "todo"),
        priority: String(data.get("priority") || "normal"),
        assigneeId: String(data.get("assigneeId") || user.id),
        dueDate: String(data.get("dueDate") || "")
      };
      if (!task) {
        const errors = L.validateTask(input);
        if (errors.length) {
          showToast(errors[0]);
          return;
        }
        state.tasks.push(L.createTask(input, user));
        save();
        taskDialog.close();
        showToast("Задача создана");
        render();
        return;
      }
      const patch = { title: input.title.trim(), description: input.description, status: input.status, priority: input.priority, dueDate: input.dueDate };
      if (L.canAssignTask(user, selectedProject)) patch.assigneeId = input.assigneeId;
      if (!patch.title) {
        showToast("Нужно название задачи");
        return;
      }
      const next = L.updateTask(task, patch, user);
      state.tasks = state.tasks.map(function (item) { return item.id === task.id ? next : item; });
      save();
      taskDialog.close();
      showToast("Изменения сохранены");
      render();
    });
    taskDialog.showModal();
  }

  function renderHistory(task) {
    const rows = task.history.slice(-6).reverse().map(function (event) {
      const by = userById(event.by);
      let text = "";
      if (event.action === "created") text = "создал(а) задачу";
      else if (event.action === "status") text = "статус: " + statusLabel(event.from) + " → " + statusLabel(event.to);
      else if (event.action === "assignee") {
        const from = userById(event.from);
        const to = userById(event.to);
        text = "ответственный: " + (from ? from.name.split(" ")[0] : "—") + " → " + (to ? to.name.split(" ")[0] : "—");
      } else text = "изменил(а) задачу";
      return '<div class="history-row"><time>' + esc(fullStamp(event.at)) + "</time><span><b>" + esc(by ? by.name.split(" ")[0] : "Кто-то") + "</b> " + esc(text) + "</span></div>";
    }).join("");
    return '<div class="history"><div class="history-title">История</div>' + rows + "</div>";
  }

  /* ---------- Диалог проекта ---------- */

  function openProject(projectId) {
    const user = currentUser();
    const project = projectId ? projectById(projectId) : null;
    if (project && !L.canManageProject(user, project)) {
      filters.projectId = project.id;
      view = "list";
      render();
      return;
    }
    if (!project && !L.canCreateProject(user)) {
      showToast("Создавать проекты может менеджер или администратор");
      return;
    }
    const members = state.users.filter(function (member) { return member.active !== false; });
    const memberIds = project ? project.memberIds : [user.id];
    const color = project ? project.color : L.PROJECT_COLORS[state.projects.length % L.PROJECT_COLORS.length];
    projectDialog.innerHTML = '<form class="sheet-form" id="project-form">' +
      '<div class="sheet-head"><div><h2>' + (project ? "Проект" : "Новый проект") + "</h2><p>" +
        (project ? "Участники видят задачи проекта" : "Название, участники и цвет") + "</p></div>" +
        '<button class="close-x" data-action="close" type="button" aria-label="Закрыть">×</button></div>' +
      '<label class="field"><span>Название</span><input class="input" name="name" maxlength="60" required value="' + esc(project ? project.name : "") + '" placeholder="Например, Запуск сайта"></label>' +
      '<label class="field"><span>Описание</span><textarea class="textarea" name="description" placeholder="Что за проект и какой результат">' + esc(project ? project.description : "") + "</textarea></label>" +
      '<div class="field"><span>Цвет</span><div class="chips">' +
        L.PROJECT_COLORS.map(function (item) {
          return '<button class="color-chip ' + (item === color ? "is-active" : "") + '" data-action="pick-color" data-color="' + item + '" type="button" style="background:' + item + '" aria-label="Цвет ' + item + '"></button>';
        }).join("") +
      '</div><input type="hidden" name="color" value="' + esc(color) + '"></div>' +
      '<div class="field"><span>Участники</span><div class="check-list">' +
        members.map(function (member) {
          return '<label class="check-item"><input type="checkbox" name="members" value="' + esc(member.id) + '"' + (memberIds.indexOf(member.id) !== -1 ? " checked" : "") + ">" + esc(member.name) + "</label>";
        }).join("") +
      "</div></div>" +
      '<div class="sheet-actions">' +
        (project ? '<button class="btn btn-danger btn-sm" data-action="archive-project" data-id="' + esc(project.id) + '" type="button">В архив</button>' : "") +
        '<span class="spacer"></span>' +
        '<button class="btn btn-ghost" data-action="close" type="button">Отмена</button>' +
        '<button class="btn btn-primary" type="submit">' + (project ? "Сохранить" : "Создать проект") + "</button>" +
      "</div>" +
    "</form>";
    projectDialog.querySelectorAll(".color-chip").forEach(function (chip) {
      chip.addEventListener("click", function () {
        projectDialog.querySelectorAll(".color-chip").forEach(function (item) { item.classList.remove("is-active"); });
        chip.classList.add("is-active");
        projectDialog.querySelector('[name="color"]').value = chip.dataset.color;
      });
    });
    const form = projectDialog.querySelector("form");
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      const data = new FormData(form);
      const name = String(data.get("name") || "").trim();
      if (!name) {
        showToast("Нужно название проекта");
        return;
      }
      const ids = data.getAll("members").map(String);
      if (ids.indexOf(user.id) === -1 && !L.isAdmin(user)) ids.push(user.id);
      if (project) {
        project.name = name;
        project.description = String(data.get("description") || "").trim();
        project.color = String(data.get("color") || project.color);
        project.memberIds = ids;
        showToast("Проект сохранён");
      } else {
        state.projects.push({
          id: L.makeId("p"),
          name: name,
          description: String(data.get("description") || "").trim(),
          color: String(data.get("color") || color),
          memberIds: ids,
          createdAt: today(),
          archived: false
        });
        showToast("Проект создан");
      }
      save();
      projectDialog.close();
      render();
    });
    projectDialog.showModal();
  }

  function archiveProject(projectId) {
    const project = projectById(projectId);
    if (!project) return;
    confirmation("Убрать проект в архив?", "«" + project.name + "» скроется из списков. Задачи и история останутся на месте.", "В архив", function () {
      project.archived = true;
      save();
      projectDialog.close();
      render();
      showToast("Проект в архиве");
    });
  }

  /* ---------- Диалог сотрудника ---------- */

  function openUser(userId) {
    const user = currentUser();
    if (!L.canManageUsers(user)) {
      showToast("Управлять командой может администратор");
      return;
    }
    const member = userId ? userById(userId) : null;
    const roleOptions = Object.keys(L.ROLES).map(function (key) {
      return '<option value="' + key + '"' + (member && member.role === key ? " selected" : (member ? "" : (key === "employee" ? " selected" : ""))) + ">" + L.ROLES[key].label + "</option>";
    }).join("");
    userDialog.innerHTML = '<form class="sheet-form" id="user-form">' +
      '<div class="sheet-head"><div><h2>' + (member ? "Сотрудник" : "Новый сотрудник") + "</h2><p>Доступ и роль в команде</p></div>" +
        '<button class="close-x" data-action="close" type="button" aria-label="Закрыть">×</button></div>' +
      '<label class="field"><span>Имя</span><input class="input" name="name" maxlength="60" required value="' + esc(member ? member.name : "") + '" placeholder="Имя и фамилия"></label>' +
      '<label class="field"><span>Должность</span><input class="input" name="position" maxlength="60" value="' + esc(member ? member.position : "") + '" placeholder="Например, дизайнер"></label>' +
      '<label class="field"><span>Почта</span><input class="input" name="email" type="email" maxlength="80" value="' + esc(member ? member.email : "") + '" placeholder="name@company.ru"></label>' +
      '<label class="field"><span>Роль</span><select class="select" name="role">' + roleOptions + "</select></label>" +
      '<div class="sheet-actions"><span class="spacer"></span>' +
        '<button class="btn btn-ghost" data-action="close" type="button">Отмена</button>' +
        '<button class="btn btn-primary" type="submit">' + (member ? "Сохранить" : "Добавить") + "</button>" +
      "</div>" +
    "</form>";
    const form = userDialog.querySelector("form");
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      const data = new FormData(form);
      const name = String(data.get("name") || "").trim();
      const role = String(data.get("role") || "employee");
      if (!name) {
        showToast("Нужно имя");
        return;
      }
      if (member) {
        if (member.role === "admin" && role !== "admin" && state.users.filter(function (item) { return item.role === "admin"; }).length === 1) {
          showToast("Нельзя убрать последнего администратора");
          return;
        }
        member.name = name;
        member.position = String(data.get("position") || "").trim();
        member.email = String(data.get("email") || "").trim();
        member.role = role;
        showToast("Сотрудник сохранён");
      } else {
        state.users.push({
          id: L.makeId("u"),
          name: name,
          role: role,
          position: String(data.get("position") || "").trim(),
          email: String(data.get("email") || "").trim(),
          color: L.PROJECT_COLORS[state.users.length % L.PROJECT_COLORS.length],
          active: true
        });
        showToast("Сотрудник добавлен");
      }
      save();
      userDialog.close();
      render();
    });
    userDialog.showModal();
  }

  function changeRole(userId, role) {
    const admin = currentUser();
    if (!L.canManageUsers(admin)) return;
    const member = userById(userId);
    if (!member || member.role === role) return;
    if (member.role === "admin" && role !== "admin" && state.users.filter(function (item) { return item.role === "admin"; }).length === 1) {
      showToast("Нельзя убрать последнего администратора");
      render();
      return;
    }
    member.role = role;
    save();
    showToast("Роль: " + L.roleByKey(role).label);
    render();
  }

  /* ---------- Профиль ---------- */

  function openProfile() {
    const user = currentUser();
    const others = state.users.filter(function (item) { return item.id !== user.id && item.active !== false; });
    profileDialog.innerHTML = '<div class="sheet-form">' +
      '<div class="sheet-head"><div><h2>Профиль</h2><p>Демо-режим: можно переключать роли</p></div>' +
        '<button class="close-x" data-action="close" type="button" aria-label="Закрыть">×</button></div>' +
      '<div class="member-row" style="margin:0">' + avatar(user, "lg") +
        '<div class="member-main"><div class="member-name">' + esc(user.name) + '<span class="role-badge ' + user.role + '">' + esc(L.roleByKey(user.role).label) + "</span></div>" +
        '<div class="member-note">' + esc(user.position || "") + (user.email ? " · " + esc(user.email) : "") + "</div></div></div>" +
      (others.length ? '<div class="field"><span>Войти как</span><div class="chips">' +
        others.map(function (item) {
          return '<button class="btn btn-ghost btn-sm" data-action="switch-user" data-id="' + esc(item.id) + '" type="button">' + esc(item.name.split(" ")[0]) + " · " + esc(L.roleByKey(item.role).short) + "</button>";
        }).join("") + "</div></div>" : "") +
      '<div class="field"><span>Данные</span><div class="chips">' +
        '<button class="btn btn-ghost btn-sm" data-action="export-json" type="button">' + ICONS.download + "Резервная копия</button>" +
        '<button class="btn btn-ghost btn-sm" data-action="import-json" type="button">' + ICONS.upload + "Загрузить копию</button>" +
        '<button class="btn btn-ghost btn-sm" data-action="export-csv" type="button">' + ICONS.download + "Задачи в CSV</button>" +
      "</div></div>" +
      '<div class="sheet-actions"><span class="spacer"></span>' +
        '<button class="btn btn-ghost" data-action="reset-demo" type="button">Вернуть демо-данные</button>' +
        '<button class="btn btn-primary" data-action="logout" type="button">Выйти</button>' +
      "</div>" +
    "</div>";
    profileDialog.showModal();
  }

  /* ---------- Подтверждение ---------- */

  function confirmation(title, text, label, handler) {
    confirmHandler = handler;
    confirmDialog.innerHTML = '<div class="sheet-form">' +
      '<div class="sheet-head"><div><h2>' + esc(title) + "</h2><p>" + esc(text) + "</p></div></div>" +
      '<div class="sheet-actions"><span class="spacer"></span>' +
        '<button class="btn btn-ghost" data-action="confirm-no" type="button">Отмена</button>' +
        '<button class="btn btn-danger" data-action="confirm-yes" type="button">' + esc(label) + "</button>" +
      "</div>" +
    "</div>";
    confirmDialog.showModal();
  }

  /* ---------- Файлы ---------- */

  function download(name, text, type) {
    const blob = new Blob([text], { type: type || "text/plain;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    document.body.appendChild(link);
    link.click();
    setTimeout(function () {
      URL.revokeObjectURL(link.href);
      link.remove();
    }, 400);
  }

  function exportJson() {
    download("pulse-backup-" + today() + ".json", JSON.stringify(state, null, 2), "application/json");
    showToast("Копия сохранена");
  }

  function exportCsv() {
    const user = currentUser();
    const tasks = L.sortTasks(L.visibleTasks(user, state), today());
    download("pulse-tasks-" + today() + ".csv", L.toCsv(tasks, state), "text/csv;charset=utf-8");
    showToast("Задачи выгружены в CSV");
  }

  function importJsonFile(file) {
    const reader = new FileReader();
    reader.onload = function () {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || !Array.isArray(parsed.users) || !Array.isArray(parsed.projects) || !Array.isArray(parsed.tasks)) {
          throw new Error("Не тот формат файла");
        }
        state = parsed;
        save();
        if (!userById(sessionUserId)) sessionUserId = state.users[0] ? state.users[0].id : null;
        if (sessionUserId) sessionStorage.setItem(SESSION_KEY, sessionUserId);
        render();
        showToast("Копия загружена");
      } catch (error) {
        showToast("Не получилось прочитать файл: " + error.message);
      }
    };
    reader.readAsText(file);
  }

  function importCsvFile(file) {
    const reader = new FileReader();
    reader.onload = function () {
      try {
        const user = currentUser();
        const rows = L.parseCsv(String(reader.result));
        const projects = creatableProjects(user);
        let added = 0;
        let skipped = 0;
        rows.forEach(function (row) {
          let project = null;
          if (row.projectName) {
            project = projects.find(function (item) {
              return item.name.toLowerCase() === row.projectName.toLowerCase();
            }) || null;
          } else if (filters.projectId) {
            project = projectById(filters.projectId);
          } else if (projects.length === 1) {
            project = projects[0];
          }
          if (!project) {
            skipped++;
            return;
          }
          let assigneeId = user.id;
          if (row.assigneeName) {
            const found = state.users.find(function (item) {
              return item.name.toLowerCase() === row.assigneeName.toLowerCase();
            });
            if (found && L.canAssignTask(user, project) && (project.memberIds || []).indexOf(found.id) !== -1) assigneeId = found.id;
          }
          if ((project.memberIds || []).indexOf(assigneeId) === -1) assigneeId = project.memberIds[0] || user.id;
          state.tasks.push(L.createTask({
            projectId: project.id,
            title: row.title,
            description: row.description,
            status: row.status,
            priority: row.priority,
            assigneeId: assigneeId,
            dueDate: L.isoOrEmpty(row.dueDate)
          }, user));
          added++;
        });
        save();
        render();
        showToast("Добавлено " + added + ", пропущено " + skipped + ". Проект не найден или нет доступа.");
      } catch (error) {
        showToast(error.message || "Не получилось прочитать CSV");
      }
    };
    reader.readAsText(file);
  }

  /* ---------- Действия ---------- */

  function onAction(event) {
    const target = event.target.closest("[data-action]");
    if (!target) return;
    const action = target.dataset.action;
    const id = target.dataset.id;
    if (action === "login") {
      sessionUserId = id;
      sessionStorage.setItem(SESSION_KEY, id);
      view = "my";
      render();
      return;
    }
    if (action === "logout") {
      sessionStorage.removeItem(SESSION_KEY);
      sessionUserId = null;
      profileDialog.close();
      render();
      return;
    }
    if (action === "switch-user") {
      sessionUserId = id;
      sessionStorage.setItem(SESSION_KEY, id);
      profileDialog.close();
      view = "my";
      render();
      return;
    }
    if (action === "theme") {
      toggleTheme();
      return;
    }
    if (action === "home") {
      view = "my";
      render();
      return;
    }
    if (action === "tab") {
      view = target.dataset.view;
      render();
      window.scrollTo({ top: 0 });
      return;
    }
    if (action === "board-project") {
      filters.projectId = id || "";
      render();
      return;
    }
    if (action === "profile") {
      openProfile();
      return;
    }
    if (action === "new-task") {
      openTask(null, { status: target.dataset.status || "todo", projectId: target.dataset.project || "" });
      return;
    }
    if (action === "open-task") {
      openTask(id);
      return;
    }
    if (action === "toggle-done") {
      event.stopPropagation();
      const task = state.tasks.find(function (item) { return item.id === id; });
      if (!task) return;
      const user = currentUser();
      if (!L.canMoveTask(user, task, state)) {
        showToast("Недостаточно прав");
        return;
      }
      const next = L.changeStatus(task, task.status === "done" ? "todo" : "done", user);
      state.tasks = state.tasks.map(function (item) { return item.id === id ? next : item; });
      save();
      render();
      showToast(task.status === "done" ? "Задача вернулась в работу" : "Готово");
      return;
    }
    if (action === "new-project") {
      openProject(null);
      return;
    }
    if (action === "open-project") {
      openProject(id);
      return;
    }
    if (action === "pick-color") {
      return;
    }
    if (action === "archive-project") {
      archiveProject(id);
      return;
    }
    if (action === "new-user") {
      openUser(null);
      return;
    }
    if (action === "edit-user") {
      openUser(id);
      return;
    }
    if (action === "delete-task") {
      const task = state.tasks.find(function (item) { return item.id === id; });
      if (!task) return;
      confirmation("Удалить задачу?", "«" + task.title + "» исчезнет вместе с историей. Вернуть её будет нельзя.", "Удалить", function () {
        state.tasks = state.tasks.filter(function (item) { return item.id !== id; });
        save();
        taskDialog.close();
        render();
        showToast("Задача удалена");
      });
      return;
    }
    if (action === "close") {
      if (target.closest("dialog")) target.closest("dialog").close();
      return;
    }
    if (action === "confirm-yes") {
      const handler = confirmHandler;
      confirmHandler = null;
      confirmDialog.close();
      if (handler) handler();
      return;
    }
    if (action === "confirm-no") {
      confirmHandler = null;
      confirmDialog.close();
      return;
    }
    if (action === "export-json") {
      exportJson();
      return;
    }
    if (action === "export-csv") {
      exportCsv();
      return;
    }
    if (action === "import-json") {
      profileDialog.close();
      jsonInput.click();
      return;
    }
    if (action === "import-csv") {
      profileDialog.close();
      csvInput.click();
      return;
    }
    if (action === "reset-demo") {
      confirmation("Вернуть демо-данные?", "Все текущие задачи и правки заменятся примером. Свои данные сохрани резервной копией.", "Вернуть демо", function () {
        state = L.buildDemoData(today());
        save();
        profileDialog.close();
        render();
        showToast("Демо-данные восстановлены");
      });
      return;
    }
  }

  document.addEventListener("click", onAction);

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Enter" && event.key !== " ") return;
    const target = event.target;
    if (target.matches('[role="button"][tabindex="0"]')) {
      event.preventDefault();
      target.click();
    }
  });

  document.addEventListener("input", function (event) {
    const role = event.target.dataset.role;
    if (role === "search") {
      filters.q = event.target.value;
      updateList();
    }
  });

  document.addEventListener("change", function (event) {
    const role = event.target.dataset.role;
    if (role === "filter") {
      const key = event.target.dataset.key;
      filters[key] = event.target.type === "checkbox" ? event.target.checked : event.target.value;
      updateList();
    }
    if (role === "role") {
      changeRole(event.target.dataset.id, event.target.value);
    }
  });

  jsonInput.addEventListener("change", function () {
    if (jsonInput.files && jsonInput.files[0]) importJsonFile(jsonInput.files[0]);
    jsonInput.value = "";
  });

  csvInput.addEventListener("change", function () {
    if (csvInput.files && csvInput.files[0]) importCsvFile(csvInput.files[0]);
    csvInput.value = "";
  });

  function init() {
    themeInit();
    const savedView = params.get("view");
    if (["my", "board", "list", "projects", "team"].indexOf(savedView) !== -1) view = savedView;
    if (params.get("reset") === "1") {
      localStorage.removeItem(STORAGE_KEY);
      sessionStorage.removeItem(SESSION_KEY);
    }
    state = load();
    if (!state) {
      state = L.buildDemoData(today());
      save();
    }
    const asUser = params.get("as");
    if (asUser && userById(asUser)) {
      sessionUserId = asUser;
      sessionStorage.setItem(SESSION_KEY, asUser);
    } else {
      sessionUserId = sessionStorage.getItem(SESSION_KEY);
    }
    if (sessionUserId && !userById(sessionUserId)) sessionUserId = null;
    render();
  }

  init();
})();

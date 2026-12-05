(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.TaskLogic = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const ROLES = {
    admin: { key: "admin", label: "Администратор", short: "Админ" },
    manager: { key: "manager", label: "Менеджер", short: "Менеджер" },
    employee: { key: "employee", label: "Сотрудник", short: "Сотрудник" }
  };

  const STATUSES = [
    { key: "todo", label: "К выполнению", color: "#7A8699" },
    { key: "doing", label: "В работе", color: "#3556E8" },
    { key: "review", label: "На проверке", color: "#C08014" },
    { key: "done", label: "Готово", color: "#2F9E6E" }
  ];

  const PRIORITIES = [
    { key: "low", label: "Низкий", weight: 1, color: "#8A93A5" },
    { key: "normal", label: "Обычный", weight: 2, color: "#3556E8" },
    { key: "high", label: "Высокий", weight: 3, color: "#D9822B" },
    { key: "critical", label: "Срочный", weight: 4, color: "#D64545" }
  ];

  const PROJECT_COLORS = ["#3556E8", "#7B5BE8", "#2F9E6E", "#C08014", "#D64545", "#0E8FA8"];

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function isoDate(date) {
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
  }

  function parseISODate(value) {
    const parts = String(value).split("-").map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function todayISO() {
    return isoDate(new Date());
  }

  function addDays(value, count) {
    const date = parseISODate(value);
    date.setDate(date.getDate() + count);
    return isoDate(date);
  }

  function daysBetween(from, to) {
    if (!from || !to) return null;
    const a = parseISODate(from);
    const b = parseISODate(to);
    return Math.round((b - a) / 86400000);
  }

  function nowISO() {
    const date = new Date();
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()) +
      "T" + pad(date.getHours()) + ":" + pad(date.getMinutes());
  }

  function makeId(prefix) {
    return String(prefix || "id") + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
  }

  function statusByKey(key) {
    return STATUSES.find(function (item) { return item.key === key; }) || STATUSES[0];
  }

  function priorityByKey(key) {
    return PRIORITIES.find(function (item) { return item.key === key; }) || PRIORITIES[1];
  }

  function roleByKey(key) {
    return ROLES[key] || ROLES.employee;
  }

  function isAdmin(user) {
    return !!user && user.role === "admin";
  }

  function isManager(user) {
    return !!user && user.role === "manager";
  }

  function isProjectMember(user, project) {
    if (!user || !project) return false;
    return (project.memberIds || []).indexOf(user.id) !== -1;
  }

  function canManageUsers(user) {
    return isAdmin(user);
  }

  function canCreateProject(user) {
    return isAdmin(user) || isManager(user);
  }

  function canSeeProject(user, project) {
    if (!user || !project) return false;
    if (isAdmin(user)) return true;
    return isProjectMember(user, project);
  }

  function canManageProject(user, project) {
    if (!user || !project) return false;
    if (isAdmin(user)) return true;
    return isManager(user) && isProjectMember(user, project);
  }

  function canCreateTask(user, project) {
    if (!user || !project || project.archived) return false;
    if (isAdmin(user)) return true;
    return isProjectMember(user, project);
  }

  function canAssignTask(user, project) {
    return canManageProject(user, project);
  }

  function managedProjectIds(user, projects) {
    return (projects || []).filter(function (project) {
      return canManageProject(user, project);
    }).map(function (project) { return project.id; });
  }

  function canViewTask(user, task, data) {
    if (!user || !task) return false;
    if (isAdmin(user)) return true;
    if (task.assigneeId === user.id || task.createdBy === user.id) return true;
    const project = (data.projects || []).find(function (item) { return item.id === task.projectId; });
    if (!project) return false;
    return isManager(user) && isProjectMember(user, project);
  }

  function canEditTask(user, task, data) {
    if (!user || !task) return false;
    if (isAdmin(user)) return true;
    const project = (data.projects || []).find(function (item) { return item.id === task.projectId; });
    if (canManageProject(user, project)) return true;
    return task.assigneeId === user.id || task.createdBy === user.id;
  }

  function canDeleteTask(user, task, data) {
    if (!user || !task) return false;
    if (isAdmin(user)) return true;
    const project = (data.projects || []).find(function (item) { return item.id === task.projectId; });
    if (canManageProject(user, project)) return true;
    return task.createdBy === user.id && task.status !== "done";
  }

  function canMoveTask(user, task, data) {
    return canEditTask(user, task, data);
  }

  function visibleProjects(user, data) {
    return (data.projects || []).filter(function (project) {
      return canSeeProject(user, project);
    });
  }

  function visibleTasks(user, data) {
    return (data.tasks || []).filter(function (task) {
      return canViewTask(user, task, data);
    });
  }

  function searchTasks(tasks, query) {
    const text = String(query || "").trim().toLowerCase();
    if (!text) return tasks.slice();
    return tasks.filter(function (task) {
      return (task.title + " " + (task.description || "")).toLowerCase().indexOf(text) !== -1;
    });
  }

  function isOverdue(task, today) {
    return !!task && task.status !== "done" && !!task.dueDate && task.dueDate < today;
  }

  function filterTasks(tasks, filters, today) {
    const f = filters || {};
    return tasks.filter(function (task) {
      if (f.projectId && task.projectId !== f.projectId) return false;
      if (f.projectIds && f.projectIds.indexOf(task.projectId) === -1) return false;
      if (f.status && task.status !== f.status) return false;
      if (f.assigneeId && task.assigneeId !== f.assigneeId) return false;
      if (f.priority && task.priority !== f.priority) return false;
      if (f.mineUserId && task.assigneeId !== f.mineUserId) return false;
      if (f.overdueOnly && !isOverdue(task, today)) return false;
      if (f.openOnly && task.status === "done") return false;
      return true;
    });
  }

  function priorityWeight(key) {
    return priorityByKey(key).weight;
  }

  function sortTasks(tasks, today) {
    return tasks.slice().sort(function (a, b) {
      const aDone = a.status === "done" ? 1 : 0;
      const bDone = b.status === "done" ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      const aOver = isOverdue(a, today) ? 0 : 1;
      const bOver = isOverdue(b, today) ? 0 : 1;
      if (aOver !== bOver) return aOver - bOver;
      const aDue = a.dueDate || "9999-12-31";
      const bDue = b.dueDate || "9999-12-31";
      if (aDue !== bDue) return aDue < bDue ? -1 : 1;
      const diff = priorityWeight(b.priority) - priorityWeight(a.priority);
      if (diff !== 0) return diff;
      return (a.createdAt || "") < (b.createdAt || "") ? -1 : 1;
    });
  }

  function dueBucket(task, today) {
    if (!task || task.status === "done") return "done";
    if (!task.dueDate) return "none";
    const diff = daysBetween(today, task.dueDate);
    if (diff < 0) return "overdue";
    if (diff === 0) return "today";
    if (diff === 1) return "tomorrow";
    if (diff <= 7) return "soon";
    return "later";
  }

  function taskStats(tasks, today) {
    const stats = { total: tasks.length, todo: 0, doing: 0, review: 0, done: 0, overdue: 0, dueToday: 0, open: 0, doneWeek: 0 };
    const weekAgo = addDays(today, -6);
    tasks.forEach(function (task) {
      if (stats[task.status] != null) stats[task.status]++;
      if (task.status !== "done") {
        stats.open++;
        if (isOverdue(task, today)) stats.overdue++;
        if (task.dueDate === today) stats.dueToday++;
      } else if ((task.updatedAt || "").slice(0, 10) >= weekAgo) {
        stats.doneWeek++;
      }
    });
    stats.percent = stats.total ? Math.round(stats.done / stats.total * 100) : 0;
    return stats;
  }

  function projectStats(project, tasks) {
    const own = tasks.filter(function (task) { return task.projectId === project.id; });
    const done = own.filter(function (task) { return task.status === "done"; }).length;
    return {
      total: own.length,
      done: done,
      open: own.length - done,
      percent: own.length ? Math.round(done / own.length * 100) : 0
    };
  }

  function workload(users, tasks, today) {
    return users.map(function (user) {
      const own = tasks.filter(function (task) { return task.assigneeId === user.id && task.status !== "done"; });
      return {
        userId: user.id,
        open: own.length,
        overdue: own.filter(function (task) { return isOverdue(task, today); }).length,
        doing: own.filter(function (task) { return task.status === "doing"; }).length
      };
    });
  }

  function validateTask(input) {
    const errors = [];
    if (!input || !String(input.title || "").trim()) errors.push("Нужно название задачи");
    if (String(input.title || "").trim().length > 140) errors.push("Название длиннее 140 знаков");
    if (!input || !input.projectId) errors.push("Выбери проект");
    if (input && input.dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(input.dueDate)) errors.push("Дата в виде 2026-12-31");
    return errors;
  }

  function createTask(input, user, now) {
    const stamp = now || nowISO();
    return {
      id: makeId("t"),
      projectId: input.projectId,
      title: String(input.title || "").trim(),
      description: String(input.description || "").trim(),
      status: input.status || "todo",
      priority: input.priority || "normal",
      assigneeId: input.assigneeId || user.id,
      createdBy: user.id,
      dueDate: input.dueDate || "",
      createdAt: stamp,
      updatedAt: stamp,
      history: [{ at: stamp, by: user.id, action: "created", from: "", to: input.status || "todo" }]
    };
  }

  function updateTask(task, patch, user, now) {
    const stamp = now || nowISO();
    const next = Object.assign({}, task, patch, { updatedAt: stamp });
    if (patch.status && patch.status !== task.status) {
      next.history = (task.history || []).concat([{
        at: stamp, by: user.id, action: "status", from: task.status, to: patch.status
      }]);
    }
    if (patch.assigneeId && patch.assigneeId !== task.assigneeId) {
      next.history = (next.history || []).concat([{
        at: stamp, by: user.id, action: "assignee", from: task.assigneeId, to: patch.assigneeId
      }]);
    }
    return next;
  }

  function changeStatus(task, status, user, now) {
    if (!status || status === task.status) return task;
    return updateTask(task, { status: status }, user, now);
  }

  function escapeCell(value) {
    const text = value == null ? "" : String(value);
    if (/[",;\n\r]/.test(text)) return '"' + text.replace(/"/g, '""') + '"';
    return text;
  }

  function detectDelimiter(line) {
    const semicolons = (line.match(/;/g) || []).length;
    const commas = (line.match(/,/g) || []).length;
    return semicolons > commas ? ";" : ",";
  }

  function splitCsvLine(line, delimiter) {
    const cells = [];
    let current = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (quoted) {
        if (char === '"') {
          if (line[i + 1] === '"') {
            current += '"';
            i++;
          } else {
            quoted = false;
          }
        } else {
          current += char;
        }
      } else if (char === '"') {
        quoted = true;
      } else if (char === delimiter) {
        cells.push(current);
        current = "";
      } else {
        current += char;
      }
    }
    cells.push(current);
    return cells;
  }

  const CSV_HEADER = ["Проект", "Задача", "Статус", "Приоритет", "Ответственный", "Дедлайн", "Описание"];

  function toCsv(tasks, data) {
    const users = data.users || [];
    const projects = data.projects || [];
    const rows = [CSV_HEADER.map(escapeCell).join(",")];
    tasks.forEach(function (task) {
      const project = projects.find(function (item) { return item.id === task.projectId; });
      const user = users.find(function (item) { return item.id === task.assigneeId; });
      const cells = [
        project ? project.name : "",
        task.title,
        statusByKey(task.status).label,
        priorityByKey(task.priority).label,
        user ? user.name : "",
        task.dueDate || "",
        task.description || ""
      ];
      rows.push(cells.map(escapeCell).join(","));
    });
    return rows.join("\r\n");
  }

  function findKeyByLabel(list, value) {
    const text = String(value || "").trim().toLowerCase();
    const byLabel = list.find(function (item) { return item.label.toLowerCase() === text; });
    if (byLabel) return byLabel.key;
    const byKey = list.find(function (item) { return item.key === text; });
    return byKey ? byKey.key : "";
  }

  function parseCsv(text) {
    const clean = String(text).replace(/^\uFEFF/, "");
    const lines = clean.split(/\r?\n/).filter(function (line) { return line.trim() !== ""; });
    if (!lines.length) throw new Error("Файл пустой");
    const delimiter = detectDelimiter(lines[0]);
    const cells = lines.map(function (line) { return splitCsvLine(line, delimiter); });
    const header = cells[0].map(function (value) { return value.trim().toLowerCase(); });
    const index = {
      project: header.indexOf("проект"),
      title: header.indexOf("задача"),
      status: header.indexOf("статус"),
      priority: header.indexOf("приоритет"),
      assignee: header.indexOf("ответственный"),
      due: header.indexOf("дедлайн"),
      description: header.indexOf("описание")
    };
    if (index.title === -1) throw new Error("Не нашёл столбец «Задача». Скачай образец и заполни его");
    const rows = [];
    for (let r = 1; r < cells.length; r++) {
      const row = cells[r];
      const title = (row[index.title] || "").trim();
      if (!title) continue;
      rows.push({
        projectName: index.project !== -1 ? (row[index.project] || "").trim() : "",
        title: title,
        status: findKeyByLabel(STATUSES, index.status !== -1 ? row[index.status] : "") || "todo",
        priority: findKeyByLabel(PRIORITIES, index.priority !== -1 ? row[index.priority] : "") || "normal",
        assigneeName: index.assignee !== -1 ? (row[index.assignee] || "").trim() : "",
        dueDate: index.due !== -1 ? (row[index.due] || "").trim() : "",
        description: index.description !== -1 ? (row[index.description] || "").trim() : ""
      });
    }
    if (!rows.length) throw new Error("В файле нет ни одной задачи");
    return rows;
  }

  function isoOrEmpty(value) {
    return /^\d{4}-\d{2}-\d{2}$/.test(String(value || "")) ? value : "";
  }

  function buildDemoData(today) {
    const day = today || todayISO();
    const users = [
      { id: "u-admin", name: "Анна Соколова", role: "admin", position: "Руководитель студии", email: "anna@pulse.team", color: "#3556E8", active: true },
      { id: "u-manager", name: "Игорь Лебедев", role: "manager", position: "Менеджер проектов", email: "igor@pulse.team", color: "#7B5BE8", active: true },
      { id: "u-employee", name: "Марина Орлова", role: "employee", position: "Дизайнер", email: "marina@pulse.team", color: "#2F9E6E", active: true },
      { id: "u-employee-2", name: "Павел Ким", role: "employee", position: "Разработчик", email: "pavel@pulse.team", color: "#C08014", active: true }
    ];
    const projects = [
      { id: "p-site", name: "Запуск сайта", description: "Новая версия сайта студии: тексты, дизайн, публикация", color: "#3556E8", memberIds: ["u-admin", "u-manager", "u-employee", "u-employee-2"], createdAt: addDays(day, -30), archived: false },
      { id: "p-app", name: "Мобильное приложение", description: "Приложение для клиентов: заявки, чат и личный кабинет", color: "#7B5BE8", memberIds: ["u-admin", "u-manager", "u-employee", "u-employee-2"], createdAt: addDays(day, -18), archived: false },
      { id: "p-support", name: "Поддержка клиентов", description: "Плановые обращения, регламенты и обучение команды", color: "#2F9E6E", memberIds: ["u-admin", "u-employee"], createdAt: addDays(day, -60), archived: false }
    ];
    function task(id, projectId, title, description, status, priority, assigneeId, dueDate, createdBy, history) {
      return {
        id: id,
        projectId: projectId,
        title: title,
        description: description,
        status: status,
        priority: priority,
        assigneeId: assigneeId,
        createdBy: createdBy || "u-manager",
        dueDate: dueDate,
        createdAt: addDays(day, -10) + "T10:00",
        updatedAt: status === "done" ? addDays(day, -1) + "T16:20" : addDays(day, -2) + "T11:30",
        history: history || []
      };
    }
    const tasks = [
      task("t-1", "p-site", "Согласовать тексты главной страницы", "Проверить заголовок, оффер и блок с услугами. Правки от клиента в комментариях.", "review", "high", "u-employee", addDays(day, -1), "u-manager", [
        { at: addDays(day, -4) + "T12:00", by: "u-manager", action: "created", from: "", to: "todo" },
        { at: addDays(day, -2) + "T15:10", by: "u-employee", action: "status", from: "todo", to: "doing" },
        { at: addDays(day, -1) + "T17:40", by: "u-employee", action: "status", from: "doing", to: "review" }
      ]),
      task("t-2", "p-site", "Собрать прототип в Figma", "Пять экранов: главная, услуги, кейсы, о нас, контакты.", "doing", "normal", "u-employee", addDays(day, 2)),
      task("t-3", "p-site", "Перенести старые кейсы", "Десять кейсов из архива: обложки, тексты и ссылки на проекты.", "todo", "low", "u-employee", addDays(day, 9)),
      task("t-4", "p-site", "Настроить домен и SSL", "Перенести домен на новый хостинг, проверить сертификат и редиректы.", "done", "high", "u-employee-2", addDays(day, -3), "u-manager", [
        { at: addDays(day, -6) + "T09:40", by: "u-manager", action: "created", from: "", to: "todo" },
        { at: addDays(day, -3) + "T14:10", by: "u-employee-2", action: "status", from: "todo", to: "done" }
      ]),
      task("t-5", "p-app", "Экран заявки: макет", "Форма заявки, выбор услуги, экран спасибо. Мобильная версия.", "doing", "high", "u-employee", addDays(day, 1)),
      task("t-6", "p-app", "API для списка заявок", "Эндпоинты списка и карточки, пагинация и фильтры по статусу.", "todo", "high", "u-employee-2", addDays(day, -2)),
      task("t-7", "p-app", "Пуш-уведомления о статусе", "Клиент получает уведомление, когда заявка меняет статус.", "todo", "normal", "u-employee-2", addDays(day, 7)),
      task("t-8", "p-app", "Тестовые аккаунты для приёмки", "Подготовить демо-доступы и сценарий проверки для клиента.", "review", "normal", "u-manager", addDays(day, 0)),
      task("t-9", "p-support", "Регламент ответа на обращение", "Шаблоны ответов, сроки и правила передачи сложных случаев.", "todo", "normal", "u-employee", addDays(day, 3), "u-admin"),
      task("t-10", "p-support", "Обучение новой сотрудницы", "Два занятия по CRM и скриптам, проверка на тестовых заявках.", "doing", "normal", "u-admin", addDays(day, 4), "u-admin"),
      task("t-11", "p-support", "Разобрать очередь обращений", "Снять старые заявки старше недели, закрыть или передать менеджеру.", "todo", "critical", "u-employee", addDays(day, -4), "u-admin"),
      task("t-12", "p-support", "Собрать отзывы за месяц", "Пять отзывов, скриншоты и ссылки для страницы кейсов.", "done", "low", "u-employee", addDays(day, -5), "u-admin", [
        { at: addDays(day, -9) + "T10:20", by: "u-admin", action: "created", from: "", to: "todo" },
        { at: addDays(day, -5) + "T16:00", by: "u-employee", action: "status", from: "todo", to: "done" }
      ]),
      task("t-13", "p-site", "Проверить сайт на телефоне", "Пройти все экраны на телефоне, записать замечания.", "todo", "normal", "u-employee-2", addDays(day, 6)),
      task("t-14", "p-site", "Согласовать график смен", "Составить график на две недели и отправить команде.", "done", "normal", "u-manager", addDays(day, -2), "u-admin", [
        { at: addDays(day, -7) + "T09:00", by: "u-admin", action: "created", from: "", to: "todo" },
        { at: addDays(day, -2) + "T12:20", by: "u-manager", action: "status", from: "todo", to: "done" }
      ])
    ];
    return { version: 1, users: users, projects: projects, tasks: tasks };
  }

  return {
    ROLES: ROLES,
    STATUSES: STATUSES,
    PRIORITIES: PRIORITIES,
    PROJECT_COLORS: PROJECT_COLORS,
    CSV_HEADER: CSV_HEADER,
    isoDate: isoDate,
    parseISODate: parseISODate,
    todayISO: todayISO,
    addDays: addDays,
    daysBetween: daysBetween,
    nowISO: nowISO,
    makeId: makeId,
    statusByKey: statusByKey,
    priorityByKey: priorityByKey,
    roleByKey: roleByKey,
    isAdmin: isAdmin,
    isManager: isManager,
    isProjectMember: isProjectMember,
    canManageUsers: canManageUsers,
    canCreateProject: canCreateProject,
    canSeeProject: canSeeProject,
    canManageProject: canManageProject,
    canCreateTask: canCreateTask,
    canAssignTask: canAssignTask,
    managedProjectIds: managedProjectIds,
    canViewTask: canViewTask,
    canEditTask: canEditTask,
    canDeleteTask: canDeleteTask,
    canMoveTask: canMoveTask,
    visibleProjects: visibleProjects,
    visibleTasks: visibleTasks,
    searchTasks: searchTasks,
    isOverdue: isOverdue,
    filterTasks: filterTasks,
    sortTasks: sortTasks,
    dueBucket: dueBucket,
    taskStats: taskStats,
    projectStats: projectStats,
    workload: workload,
    validateTask: validateTask,
    createTask: createTask,
    updateTask: updateTask,
    changeStatus: changeStatus,
    toCsv: toCsv,
    parseCsv: parseCsv,
    isoOrEmpty: isoOrEmpty,
    buildDemoData: buildDemoData
  };
});

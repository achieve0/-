const PROJECTS_KEY = "anchor-business-projects";
const TASKS_KEY = "anchor-business-tasks";
const SUPABASE_SYNC_KEY = "anchor-business-supabase-synced";
const SUPABASE_URL = "https://dfxezvpexaxmeqcnnpwu.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_7eOD0bIQw9roiaDwieSiRg_tgmF_dm_";
const AUTH_SESSION_KEY = "anchor-business-auth-session";
const authListeners = [];
let authSession = loadSession();
function loadSession() { try { return JSON.parse(localStorage.getItem(AUTH_SESSION_KEY)) || null; } catch { return null; } }
function saveSession(session) { authSession = session || null; if (session) localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session)); else localStorage.removeItem(AUTH_SESSION_KEY); }
async function apiRequest(path, options = {}) {
  try {
    const headers = { apikey: SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json", ...(options.headers || {}) };
    if (authSession?.access_token) headers.Authorization = `Bearer ${authSession.access_token}`;
    const response = await fetch(`${SUPABASE_URL}${path}`, { ...options, headers });
    const text = await response.text();
    let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (!response.ok) return { data: null, error: { message: data?.message || data?.error_description || "요청을 처리하지 못했습니다.", status: response.status } };
    return { data, error: null };
  } catch (error) { return { data: null, error: { message: "인터넷 연결을 확인해 주세요.", detail: error } }; }
}
function notifyAuth(event, session) { authListeners.forEach((listener) => listener(event, session)); }
const supabaseClient = {
  from(table) {
    return {
      select: async () => apiRequest(`/rest/v1/${table}?select=*&owner_id=eq.${encodeURIComponent(currentUser.id)}&order=created_at.asc`),
      insert: async (rows) => apiRequest(`/rest/v1/${table}`, { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(rows) }),
      update: (values) => ({ eq: (column, value) => ({ eq: async (secondColumn, secondValue) => apiRequest(`/rest/v1/${table}?${column}=eq.${encodeURIComponent(value)}&${secondColumn}=eq.${encodeURIComponent(secondValue)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(values) }), then: (resolve, reject) => apiRequest(`/rest/v1/${table}?${column}=eq.${encodeURIComponent(value)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(values) }).then(resolve, reject) }) }),
      delete: () => ({ eq: (column, value) => ({ eq: async (secondColumn, secondValue) => apiRequest(`/rest/v1/${table}?${column}=eq.${encodeURIComponent(value)}&${secondColumn}=eq.${encodeURIComponent(secondValue)}` , { method: "DELETE", headers: { Prefer: "return=minimal" } }), then: (resolve, reject) => apiRequest(`/rest/v1/${table}?${column}=eq.${encodeURIComponent(value)}`, { method: "DELETE", headers: { Prefer: "return=minimal" } }).then(resolve, reject) }) }),
    };
  },
  auth: {
    getSession: async () => ({ data: { session: authSession }, error: null }),
    onAuthStateChange: (listener) => { authListeners.push(listener); return { data: { subscription: { unsubscribe: () => {} } } }; },
    signInWithPassword: async ({ email, password }) => { const result = await apiRequest("/auth/v1/token?grant_type=password", { method: "POST", body: JSON.stringify({ email, password }) }); if (!result.error) { saveSession(result.data); notifyAuth("SIGNED_IN", authSession); } return result; },
    signUp: async ({ email, password }) => { const result = await apiRequest("/auth/v1/signup", { method: "POST", body: JSON.stringify({ email, password }) }); if (!result.error && result.data?.access_token) { saveSession(result.data); notifyAuth("SIGNED_IN", authSession); } return result; },
    signOut: async () => { const result = authSession ? await apiRequest("/auth/v1/logout", { method: "POST" }) : { error: null }; saveSession(null); notifyAuth("SIGNED_OUT", null); return result; },
  },
};
let currentUser = null;

const state = {
  projects: loadList(PROJECTS_KEY), tasks: loadList(TASKS_KEY),
  editingProjectId: null, editingTaskId: null, taskProjectId: null,
  calendarMonth: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  selectedDate: null,
};

const elements = {
  authCard: document.querySelector(".auth-card"), authTitle: document.querySelector("#authTitle"), authStatus: document.querySelector("#authStatus"), authForm: document.querySelector("#authForm"), authEmail: document.querySelector("#authEmail"), authPassword: document.querySelector("#authPassword"), signUpButton: document.querySelector("#signUpButton"), logoutButton: document.querySelector("#logoutButton"),
  newProjectButton: document.querySelector("#newProjectButton"), emptyNewButton: document.querySelector("#emptyNewButton"),
  projectCount: document.querySelector("#projectCount"), taskCount: document.querySelector("#taskCount"),
  projectList: document.querySelector("#projectList"), emptyState: document.querySelector("#emptyState"),
  projectModal: document.querySelector("#projectModal"), modalTitle: document.querySelector("#modalTitle"), projectForm: document.querySelector("#projectForm"),
  projectName: document.querySelector("#projectName"), projectDescription: document.querySelector("#projectDescription"), nameError: document.querySelector("#nameError"), descriptionError: document.querySelector("#descriptionError"), characterCount: document.querySelector("#characterCount"), saveButton: document.querySelector("#saveButton"), searchInput: document.querySelector("#searchInput"),
  taskModal: document.querySelector("#taskModal"), taskModalTitle: document.querySelector("#taskModalTitle"), taskProjectName: document.querySelector("#taskProjectName"), taskForm: document.querySelector("#taskForm"), taskTitle: document.querySelector("#taskTitle"), taskAssignee: document.querySelector("#taskAssignee"), taskDueDate: document.querySelector("#taskDueDate"), taskStatus: document.querySelector("#taskStatus"), taskTitleError: document.querySelector("#taskTitleError"), saveTaskButton: document.querySelector("#saveTaskButton"), toast: document.querySelector("#toast"),
  calendar: document.querySelector("#calendar"), calendarMonthLabel: document.querySelector("#calendarMonthLabel"), selectedDateLabel: document.querySelector("#selectedDateLabel"), selectedDateTasks: document.querySelector("#selectedDateTasks"),
};

const shibaRunner = document.querySelector(".shiba-runner");
let shibaTimer = null;
function shibaTarget() {
  const size = shibaRunner.getBoundingClientRect();
  const maxLeft = Math.max(12, window.innerWidth - size.width - 12);
  const maxTop = Math.max(12, window.innerHeight - size.height - 12);
  return { left: 12 + Math.random() * (maxLeft - 12), top: 12 + Math.random() * (maxTop - 12) };
}
function shibaWait(min = 1000, max = 2600) { return min + Math.random() * (max - min); }
function moveShiba() {
  if (!shibaRunner || document.hidden) return;
  const currentLeft = Number.parseFloat(shibaRunner.style.left) || 12;
  const target = shibaTarget();
  shibaRunner.style.setProperty("--shiba-direction", target.left >= currentLeft ? "1" : "-1");
  const travelTime = 3200 + Math.random() * 3200;
  shibaRunner.style.transitionDuration = `${(travelTime / 1000).toFixed(1)}s, ${(1.5 + Math.random() * 1.2).toFixed(1)}s, .35s`;
  shibaRunner.classList.remove("is-idle", "is-playing");
  shibaRunner.classList.add("is-visible", "is-walking");
  requestAnimationFrame(() => {
    shibaRunner.style.left = `${target.left}px`;
    shibaRunner.style.top = `${target.top}px`;
  });
  window.clearTimeout(shibaTimer);
  shibaTimer = window.setTimeout(() => {
    shibaRunner.classList.remove("is-walking");
    shibaRunner.classList.add(Math.random() > .55 ? "is-playing" : "is-idle");
    shibaTimer = window.setTimeout(() => {
      shibaRunner.classList.remove("is-playing", "is-idle");
      moveShiba();
    }, shibaWait(1800, 4800));
  }, travelTime);
}
function startShibaPet() {
  if (!shibaRunner) return;
  shibaRunner.style.left = "-190px";
  shibaRunner.style.top = `${Math.max(12, window.innerHeight * .5)}px`;
  shibaRunner.style.setProperty("--shiba-direction", "1");
  shibaRunner.classList.add("is-visible", "is-walking");
  window.setTimeout(moveShiba, 250);
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) moveShiba(); });
startShibaPet();

function loadList(key) {
  try { const value = JSON.parse(localStorage.getItem(key)); return Array.isArray(value) ? value : []; } catch { return []; }
}
function createId() { return typeof crypto?.randomUUID === "function" ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`; }
function saveData() { localStorage.setItem(PROJECTS_KEY, JSON.stringify(state.projects)); localStorage.setItem(TASKS_KEY, JSON.stringify(state.tasks)); }
function mapProject(row) { return { id: row.id, name: row.name, description: row.description || "", createdAt: row.created_at, updatedAt: row.updated_at }; }
function mapTask(row) { return { id: row.id, projectId: row.project_id, title: row.title, assignee: row.assignee || "", dueDate: row.due_date || "", status: row.status }; }
async function loadData() {
  if (!currentUser) { state.projects = []; state.tasks = []; return; }
  const fetchRemoteData = () => Promise.all([
    apiRequest(`/rest/v1/projects?select=*&owner_id=eq.${encodeURIComponent(currentUser.id)}&order=created_at.desc`),
    apiRequest(`/rest/v1/tasks?select=*&owner_id=eq.${encodeURIComponent(currentUser.id)}&order=created_at.asc`),
  ]).then(([projectsResult, tasksResult]) => {
    if (projectsResult.error) throw projectsResult.error;
    if (tasksResult.error) throw tasksResult.error;
    return { projects: projectsResult.data, tasks: tasksResult.data };
  });
  const cachedProjects = loadList(PROJECTS_KEY);
  const cachedTasks = loadList(TASKS_KEY);
  let remote = await fetchRemoteData();
  const remoteProjectIds = new Set(remote.projects.map((project) => project.id));
  const missingProjects = cachedProjects.filter((project) => !remoteProjectIds.has(project.id));
  if (missingProjects.length) {
    const projectsToInsert = missingProjects.map((project) => ({ id: project.id, owner_id: currentUser.id, name: project.name, description: project.description || "", created_at: project.createdAt || new Date().toISOString() }));
    const projectInsert = await supabaseClient.from("projects").insert(projectsToInsert);
    if (projectInsert.error) throw projectInsert.error;
    const tasksToInsert = cachedTasks.filter((task) => missingProjects.some((project) => project.id === task.projectId)).map((task) => ({ id: task.id, owner_id: currentUser.id, project_id: task.projectId, title: task.title, assignee: task.assignee || null, due_date: task.dueDate || null, status: task.status || "todo" }));
    if (tasksToInsert.length) {
      const taskInsert = await supabaseClient.from("tasks").insert(tasksToInsert);
      if (taskInsert.error) throw taskInsert.error;
    }
    remote = await fetchRemoteData();
    showToast("기존 프로젝트를 Supabase와 함께 표시합니다.");
  }
  const projectMap = new Map(remote.projects.map((project) => [project.id, mapProject(project)]));
  cachedProjects.forEach((project) => { if (!projectMap.has(project.id)) projectMap.set(project.id, project); });
  const taskMap = new Map(remote.tasks.map((task) => [task.id, mapTask(task)]));
  cachedTasks.forEach((task) => { if (!taskMap.has(task.id)) taskMap.set(task.id, task); });
  state.projects = [...projectMap.values()];
  state.tasks = [...taskMap.values()];
  localStorage.setItem(SUPABASE_SYNC_KEY, "true");
  saveData();
}
function showDataError(error) { console.error(error); showToast("Supabase 연결을 확인해 주세요."); }
function authErrorMessage(error, action) {
  const message = String(error?.message || "").toLowerCase();
  if (message.includes("email not confirmed")) return "가입 확인 메일을 먼저 인증해 주세요.";
  if (error?.status === 400 || message.includes("invalid login credentials")) return "이메일 또는 비밀번호를 확인해 주세요.";
  if (error?.status === 422) return action === "signup" ? "이미 사용 중이거나 사용할 수 없는 이메일입니다." : "입력 내용을 확인해 주세요.";
  if (message.includes("fetch") || message.includes("인터넷")) return "인터넷 연결 또는 Supabase 주소를 확인해 주세요.";
  return `${action === "signup" ? "계정 만들기" : "로그인"}에 실패했습니다. 잠시 후 다시 시도해 주세요.`;
}
function renderAuth() {
  const loggedIn = Boolean(currentUser);
  elements.authCard.classList.toggle("is-logged-in", loggedIn);
  elements.authTitle.textContent = loggedIn ? `${currentUser.email} 계정으로 로그인되어 있습니다.` : "로그인하면 프로젝트를 안전하게 관리할 수 있습니다.";
  elements.authStatus.textContent = loggedIn ? "등록한 프로젝트와 할 일이 Supabase에 자동으로 저장됩니다." : "이메일과 비밀번호로 계정을 만들거나 로그인해 주세요.";
  elements.authEmail.required = !loggedIn;
  elements.authPassword.required = !loggedIn;
  elements.newProjectButton.disabled = !loggedIn;
  elements.emptyNewButton.disabled = !loggedIn;
}
async function refreshAfterAuth() {
  renderAuth();
  if (!currentUser) { state.projects = []; state.tasks = []; render(); return; }
  try { await loadData(); render(); } catch (error) { showDataError(error); }
}
function formatDate(dateString) {
  if (!dateString) return "마감일 미정";
  return new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "long", day: "numeric" }).format(new Date(`${dateString}T00:00:00`));
}
function statusLabel(status) { return { todo: "할 일", "in-progress": "진행 중", done: "완료" }[status] || "할 일"; }
function escapeHtml(value = "") { return String(value).replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#039;", '"': "&quot;" }[character])); }

function render() {
  const keyword = elements.searchInput.value.trim().toLowerCase();
  const filteredProjects = state.projects.filter((project) => `${project.name} ${project.description}`.toLowerCase().includes(keyword));
  elements.projectCount.textContent = state.projects.length;
  elements.taskCount.textContent = state.tasks.length;
  elements.emptyState.hidden = state.projects.length > 0;
  elements.projectList.innerHTML = filteredProjects.map(renderProjectCard).join("");
  if (state.projects.length > 0 && filteredProjects.length === 0) elements.projectList.innerHTML = `<div class="empty-state"><h3>검색 결과가 없습니다.</h3><p>다른 검색어를 입력해 보세요.</p></div>`;
  renderCalendar();
}

function toDateKey(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function renderCalendar() {
  const year = state.calendarMonth.getFullYear();
  const month = state.calendarMonth.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const previousMonthDays = new Date(year, month, 0).getDate();
  const cells = [];
  elements.calendarMonthLabel.textContent = `${year}년 ${month + 1}월`;
  ["일", "월", "화", "수", "목", "금", "토"].forEach((day) => { cells.push(`<div class="calendar-weekday">${day}</div>`); });
  for (let index = 0; index < 42; index += 1) {
    const dayNumber = index - firstDay + 1;
    const isPrevious = dayNumber < 1;
    const isNext = dayNumber > daysInMonth;
    const actualDay = isPrevious ? previousMonthDays + dayNumber : isNext ? dayNumber - daysInMonth : dayNumber;
    const actualDate = isPrevious ? new Date(year, month - 1, actualDay) : isNext ? new Date(year, month + 1, actualDay) : new Date(year, month, actualDay);
    const dateKey = toDateKey(actualDate.getFullYear(), actualDate.getMonth(), actualDate.getDate());
    const dateTasks = state.tasks.filter((task) => task.dueDate === dateKey);
    const selected = state.selectedDate === dateKey ? "is-selected" : "";
    const outside = isPrevious || isNext ? "is-outside" : "";
    cells.push(`<button class="calendar-day ${outside} ${selected}" data-date="${dateKey}"><span>${actualDay}</span>${dateTasks.length ? `<b>${dateTasks.length}</b><small>${escapeHtml(dateTasks[0].title)}</small>` : ""}</button>`);
  }
  elements.calendar.innerHTML = cells.join("");
  renderSelectedDate();
}

function renderSelectedDate() {
  if (!state.selectedDate) { elements.selectedDateLabel.textContent = "날짜를 선택해 주세요"; elements.selectedDateTasks.innerHTML = `<p class="no-task">달력에서 날짜를 선택해 주세요.</p>`; return; }
  const selected = new Date(`${state.selectedDate}T00:00:00`);
  elements.selectedDateLabel.textContent = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "long" }).format(selected);
  const tasks = state.tasks.filter((task) => task.dueDate === state.selectedDate);
  elements.selectedDateTasks.innerHTML = tasks.length ? tasks.map((task) => `<div class="selected-task"><strong>${escapeHtml(task.title)}</strong><span>${escapeHtml(getProjectName(task.projectId))} · ${escapeHtml(task.assignee || "담당자 미정")} · ${statusLabel(task.status)}</span></div>`).join("") : `<p class="no-task">이 날짜에 마감인 할 일이 없습니다.</p>`;
}

function getProjectName(projectId) { return state.projects.find((project) => project.id === projectId)?.name || "프로젝트 없음"; }

function renderProjectCard(project) {
  const tasks = state.tasks.filter((task) => task.projectId === project.id);
  const columns = ["todo", "in-progress", "done"].map((status) => `
    <div class="task-column" data-status="${status}" data-project-id="${project.id}">
      <div class="task-column-title"><span>${statusLabel(status)}</span><b>${tasks.filter((task) => task.status === status).length}</b></div>
      <div class="task-column-list">${tasks.filter((task) => task.status === status).map(renderTask).join("") || `<p class="no-task">없음</p>`}</div>
    </div>`).join("");
  return `<article class="project-card">
    <div class="project-card-main"><h3>${escapeHtml(project.name)}</h3><p class="project-description">${escapeHtml(project.description)}</p><p class="project-date">등록일 ${formatDate(project.createdAt?.slice(0, 10))}</p><div class="card-actions"><button class="card-action" data-action="edit-project" data-id="${project.id}">수정</button><button class="card-action delete" data-action="delete-project" data-id="${project.id}">삭제</button></div></div>
    <div class="task-panel"><div class="task-panel-header"><div><strong>할 일 보드</strong><span>${tasks.length}개</span></div><button class="task-add-button" data-action="add-task" data-id="${project.id}">+ 추가</button></div><div class="task-board">${columns}</div></div>
  </article>`;
}
function renderTask(task) {
  return `<div class="task-item ${task.status === "done" ? "is-done" : ""}" draggable="true" data-task-id="${task.id}"><div class="task-item-info"><strong>${escapeHtml(task.title)}</strong><span>${escapeHtml(task.assignee || "담당자 미정")} · ${formatDate(task.dueDate)}</span></div><div class="task-status-buttons">${["todo", "in-progress", "done"].map((status) => `<button class="status-button ${task.status === status ? "active" : ""}" data-action="move-task" data-id="${task.id}" data-status="${status}">${statusLabel(status)}</button>`).join("")}</div><div class="task-item-actions"><button class="task-link" data-action="edit-task" data-id="${task.id}">수정</button><button class="task-link delete" data-action="delete-task" data-id="${task.id}">삭제</button></div></div>`;
}

function openProjectModal(project = null) {
  state.editingProjectId = project?.id || null; elements.modalTitle.textContent = project ? "프로젝트 수정" : "프로젝트 등록"; elements.saveButton.textContent = project ? "수정 저장" : "등록하기"; elements.projectName.value = project?.name || ""; elements.projectDescription.value = project?.description || ""; clearProjectErrors(); updateCharacterCount(); elements.projectModal.hidden = false; elements.projectName.focus();
}
function closeProjectModal() { elements.projectModal.hidden = true; state.editingProjectId = null; elements.projectForm.reset(); clearProjectErrors(); }
function openTaskModal(project, task = null) {
  state.taskProjectId = project.id; state.editingTaskId = task?.id || null; elements.taskModalTitle.textContent = task ? "할 일 수정" : "할 일 등록"; elements.taskProjectName.textContent = project.name; elements.saveTaskButton.textContent = task ? "수정 저장" : "등록하기"; elements.taskTitle.value = task?.title || ""; elements.taskAssignee.value = task?.assignee || ""; elements.taskDueDate.value = task?.dueDate || ""; elements.taskStatus.value = task?.status || "todo"; elements.taskTitleError.textContent = ""; elements.taskModal.hidden = false; elements.taskTitle.focus();
}
function closeTaskModal() { elements.taskModal.hidden = true; state.taskProjectId = null; state.editingTaskId = null; elements.taskForm.reset(); elements.taskTitleError.textContent = ""; }
function clearProjectErrors() { elements.nameError.textContent = ""; elements.descriptionError.textContent = ""; }
function showToast(message) { elements.toast.textContent = message; elements.toast.classList.add("show"); window.setTimeout(() => elements.toast.classList.remove("show"), 2200); }

elements.projectForm.addEventListener("submit", async (event) => {
  event.preventDefault(); const name = elements.projectName.value.trim(); const description = elements.projectDescription.value.trim(); clearProjectErrors();
  if (!name || !description) { if (!name) elements.nameError.textContent = "프로젝트 이름을 입력해 주세요."; if (!description) elements.descriptionError.textContent = "프로젝트 설명을 입력해 주세요."; return; }
  const isEditing = Boolean(state.editingProjectId);
  if (!currentUser) { showToast("먼저 로그인해 주세요."); return; }
  const result = isEditing
    ? await supabaseClient.from("projects").update({ name, description }).eq("id", state.editingProjectId).eq("owner_id", currentUser.id)
    : await supabaseClient.from("projects").insert({ owner_id: currentUser.id, name, description });
  if (result.error) { showDataError(result.error); return; }
  try { await loadData(); render(); closeProjectModal(); showToast(isEditing ? "프로젝트가 수정되었습니다." : "프로젝트가 등록되었습니다."); }
  catch (error) { showDataError(error); }
});

elements.taskForm.addEventListener("submit", async (event) => {
  event.preventDefault(); const title = elements.taskTitle.value.trim(); if (!title) { elements.taskTitleError.textContent = "할 일 이름을 입력해 주세요."; return; }
  if (!currentUser) { showToast("먼저 로그인해 주세요."); return; }
  const taskData = { title, assignee: elements.taskAssignee.value.trim(), dueDate: elements.taskDueDate.value, status: elements.taskStatus.value };
  const payload = { title: taskData.title, assignee: taskData.assignee || null, due_date: taskData.dueDate || null, status: taskData.status };
  const isEditing = Boolean(state.editingTaskId);
  const result = isEditing
    ? await supabaseClient.from("tasks").update(payload).eq("id", state.editingTaskId)
    : await supabaseClient.from("tasks").insert({ owner_id: currentUser.id, project_id: state.taskProjectId, ...payload });
  if (result.error) { showDataError(result.error); return; }
  try { await loadData(); render(); closeTaskModal(); showToast(isEditing ? "할 일이 수정되었습니다." : "할 일이 등록되었습니다."); }
  catch (error) { showDataError(error); }
});

elements.projectList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]"); if (!button) return; const action = button.dataset.action; const id = button.dataset.id;
  if (action === "add-task") { const project = state.projects.find((item) => item.id === id); if (project) openTaskModal(project); return; }
  if (action === "edit-project") { const project = state.projects.find((item) => item.id === id); if (project) openProjectModal(project); return; }
  if (action === "delete-project") { const project = state.projects.find((item) => item.id === id); if (project && window.confirm(`'${project.name}' 프로젝트를 삭제할까요?`)) { supabaseClient.from("projects").delete().eq("id", id).eq("owner_id", currentUser.id).then(async (result) => { if (result.error) { showDataError(result.error); return; } try { await loadData(); render(); showToast("프로젝트와 해당 할 일이 삭제되었습니다."); } catch (error) { showDataError(error); } }); } return; }
  const task = state.tasks.find((item) => item.id === id); if (!task) return;
  if (action === "edit-task") { const project = state.projects.find((item) => item.id === task.projectId); if (project) openTaskModal(project, task); }
  if (action === "move-task") updateTaskStatus(task.id, button.dataset.status);
  if (action === "delete-task" && window.confirm(`'${task.title}' 할 일을 삭제할까요?`)) { supabaseClient.from("tasks").delete().eq("id", id).eq("owner_id", currentUser.id).then(async (result) => { if (result.error) { showDataError(result.error); return; } try { await loadData(); render(); showToast("할 일이 삭제되었습니다."); } catch (error) { showDataError(error); } }); }
});

elements.calendar.addEventListener("click", (event) => {
  const day = event.target.closest(".calendar-day");
  if (!day) return;
  state.selectedDate = day.dataset.date;
  const selected = new Date(`${state.selectedDate}T00:00:00`);
  state.calendarMonth = new Date(selected.getFullYear(), selected.getMonth(), 1);
  renderCalendar();
});

document.querySelector("#previousMonthButton").addEventListener("click", () => { state.calendarMonth = new Date(state.calendarMonth.getFullYear(), state.calendarMonth.getMonth() - 1, 1); renderCalendar(); });
document.querySelector("#nextMonthButton").addEventListener("click", () => { state.calendarMonth = new Date(state.calendarMonth.getFullYear(), state.calendarMonth.getMonth() + 1, 1); renderCalendar(); });

async function updateTaskStatus(taskId, status) {
  const task = state.tasks.find((item) => item.id === taskId);
  if (!task || task.status === status) return;
  if (!currentUser) { showToast("먼저 로그인해 주세요."); return; }
  const result = await supabaseClient.from("tasks").update({ status }).eq("id", taskId).eq("owner_id", currentUser.id);
  if (result.error) { showDataError(result.error); return; }
  try { await loadData(); render(); showToast(`상태가 '${statusLabel(status)}'(으)로 변경되었습니다.`); }
  catch (error) { showDataError(error); }
}

elements.projectList.addEventListener("dragstart", (event) => {
  const task = event.target.closest(".task-item");
  if (task) event.dataTransfer.setData("text/plain", task.dataset.taskId);
});
elements.projectList.addEventListener("dragover", (event) => {
  const column = event.target.closest(".task-column");
  if (column) { event.preventDefault(); column.classList.add("is-drag-over"); }
});
elements.projectList.addEventListener("dragleave", (event) => {
  const column = event.target.closest(".task-column");
  if (column && !column.contains(event.relatedTarget)) column.classList.remove("is-drag-over");
});
elements.projectList.addEventListener("drop", (event) => {
  const column = event.target.closest(".task-column");
  if (!column) return;
  event.preventDefault();
  column.classList.remove("is-drag-over");
  updateTaskStatus(event.dataTransfer.getData("text/plain"), column.dataset.status);
});

document.querySelector("#newProjectButton").addEventListener("click", () => openProjectModal());
document.querySelector("#emptyNewButton").addEventListener("click", () => openProjectModal());
document.querySelector("#closeModalButton").addEventListener("click", closeProjectModal); document.querySelector("#cancelButton").addEventListener("click", closeProjectModal);
document.querySelector("#closeTaskModalButton").addEventListener("click", closeTaskModal); document.querySelector("#cancelTaskButton").addEventListener("click", closeTaskModal);
elements.searchInput.addEventListener("input", render); elements.projectDescription.addEventListener("input", updateCharacterCount);

elements.authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = elements.authEmail.value.trim();
  const password = elements.authPassword.value;
  const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
  if (error) { const message = authErrorMessage(error, "signin"); elements.authStatus.textContent = message; showToast(message); return; }
  elements.authForm.reset();
  showToast("로그인되었습니다.");
});
elements.signUpButton.addEventListener("click", async () => {
  const email = elements.authEmail.value.trim();
  const password = elements.authPassword.value;
  if (!email || !password) { showToast("이메일과 비밀번호를 입력해 주세요."); return; }
  const { data, error } = await supabaseClient.auth.signUp({ email, password });
  if (error) { const message = authErrorMessage(error, "signup"); elements.authStatus.textContent = message; showToast(message); return; }
  elements.authForm.reset();
  showToast(data.session ? "계정이 만들어지고 로그인되었습니다." : "가입 확인 메일을 확인해 주세요.");
});
elements.logoutButton.addEventListener("click", async () => {
  const { error } = await supabaseClient.auth.signOut();
  if (error) { showDataError(error); return; }
  showToast("로그아웃되었습니다.");
});
supabaseClient.auth.onAuthStateChange((_event, session) => {
  currentUser = session?.user || null;
  refreshAfterAuth();
});
elements.projectModal.addEventListener("click", (event) => { if (event.target === elements.projectModal) closeProjectModal(); }); elements.taskModal.addEventListener("click", (event) => { if (event.target === elements.taskModal) closeTaskModal(); });
document.addEventListener("keydown", (event) => { if (event.key !== "Escape") return; if (!elements.projectModal.hidden) closeProjectModal(); if (!elements.taskModal.hidden) closeTaskModal(); });
function updateCharacterCount() { elements.characterCount.textContent = `${elements.projectDescription.value.length} / 500`; }
renderAuth();
supabaseClient.auth.getSession().then(({ data }) => {
  currentUser = data.session?.user || null;
  return refreshAfterAuth();
}).catch(showDataError);

const CATEGORIES = Object.freeze(["E-Commerce", "Performance", "Socials", "Operations", "Technology"]);
const MANAGER_CATEGORIES = Object.freeze([...CATEGORIES, "Founders Office"]);
const COMPLETED_TASK_TEAMS = Object.freeze(["content", "design", "influencer_ugc", "operations", "socials", "tech"]);
const TEAM_TASK_KEYS = new Set(COMPLETED_TASK_TEAMS);
const GLA_TASK_ADMIN_ID = "7c78167a-0f1d-493a-abdc-d103eacfbb2d";
const TASK_SELECT = "id,created_at,updated_at,task_giver_id,assigned_to,approver_id,assignment_membership_id,category,task_name,task_link,submission_deadline,original_deadline_at,time_needed_minutes,original_time_needed_minutes,status,submitted_at,completed_at,cancelled_at,version,legacy_review_required";
const USER_SELECT = "id,employee_name,is_active,designation,email,gla_task_role,gla_task_categories,gla_task_display_name";

function isHttpUrl(value, required = false) {
  if (!value) return !required;
  if (String(value).length > 2048) return false;
  try {
    const url = new URL(String(value));
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
}

function displayName(user) {
  return user?.gla_task_display_name || user?.employee_name || "Unknown";
}

function approverDisplayName(user) {
  return user?.id === GLA_TASK_ADMIN_ID ? "Anshul Choukhany" : displayName(user);
}

function taskName(row, users) {
  return {
    ...row,
    task_giver_name: displayName(users.get(row.task_giver_id)),
    assigned_to_name: displayName(users.get(row.assigned_to)),
    approver_name: approverDisplayName(users.get(row.approver_id))
  };
}

async function getUser(supabase, id, authenticatedUser = null) {
  let data = authenticatedUser?.id === id ? authenticatedUser : null;
  if (!data) {
    const { data: loaded, error } = await supabase.from("employee_users").select(USER_SELECT).eq("id", id).eq("is_active", true).maybeSingle();
    if (error) throw error;
    data = loaded;
  }
  if (!data) throw Object.assign(new Error("Active employee account required"), { status: 401 });
  if (data.is_active !== true) throw Object.assign(new Error("Active employee account required"), { status: 401 });
  if (!["EMPLOYEE", "MANAGER", "ADMIN"].includes(data.gla_task_role)) {
    throw Object.assign(new Error("GlaTask access must be granted by an Admin"), { status: 403 });
  }
  if (["tech", "technology"].includes(String(data.designation || "").trim().toLowerCase()) && data.gla_task_role !== "ADMIN") {
    throw Object.assign(new Error("Tech-designated accounts must have the GlaTask Admin role"), { status: 403 });
  }
  data.gla_task_categories = Array.isArray(data.gla_task_categories) ? data.gla_task_categories.filter(item => MANAGER_CATEGORIES.includes(item)) : [];
  return data;
}

function requestUser(supabase, userId, authenticatedUser) {
  return authenticatedUser?.id === userId ? Promise.resolve(authenticatedUser) : getUser(supabase, userId);
}

async function trackPendingRead(perf, operation, read) {
  if (!perf) return read();
  const pendingOperations = perf.pendingServiceOperations ||= [];
  pendingOperations.push(operation);
  const started = process.hrtime.bigint();
  let outcome = "success";
  try {
    return await read();
  } catch (error) {
    outcome = `error_${error?.code || error?.status || "unknown"}`;
    throw error;
  } finally {
    const elapsedMs = Number(process.hrtime.bigint() - started) / 1e6;
    const pendingIndex = pendingOperations.lastIndexOf(operation);
    if (pendingIndex >= 0) pendingOperations.splice(pendingIndex, 1);
    if (perf.disconnectObserved && pendingOperations.length === 0 && !perf.downstreamCompletionLogged && perf.pendingServiceOperationsAtResponseEnd?.length) {
      perf.downstreamCompletionLogged = true;
      console.info(JSON.stringify({
        type: "glatask-pending-reads-drained-after-client-close",
        trace: perf.trace,
        operation,
        elapsed_ms: elapsedMs,
        outcome,
        response_close_to_drain_ms: perf.disconnectedAt ? Number(process.hrtime.bigint() - perf.disconnectedAt) / 1e6 : null,
        pending_operation_names_at_close: perf.pendingServiceOperationsAtResponseEnd
      }));
    }
  }
}

async function timeRead(perf, operation, read) {
  if (!perf) return read();
  const started = process.hrtime.bigint();
  const span = {
    operation,
    parent: perf.route,
    start_offset_ms: Number(started - perf.started) / 1e6,
    attempts: 1,
    outcome: "success"
  };
  let rowCount = null;
  try {
    const result = await trackPendingRead(perf, operation, read);
    if (Array.isArray(result)) rowCount = result.length;
    else if (result && typeof result === "object") rowCount = 1;
    return result;
  } catch (error) {
    span.outcome = `error_${error?.code || error?.status || "unknown"}`;
    throw error;
  } finally {
    span.elapsed_ms = Number(process.hrtime.bigint() - started) / 1e6;
    span.row_count = rowCount;
    perf.serviceSpans ||= [];
    perf.serviceSpans.push(span);
  }
}

async function getRows(supabase, table, query) {
  const pageSize = 500;
  const rows = [];
  const pagedQuery = query.order("id", { ascending: true });
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await pagedQuery.range(offset, offset + pageSize - 1);
    if (error) throw error;
    const page = data || [];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

async function getPage(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

async function getRowsByIds(supabase, table, columns, key, ids, order = null) {
  const uniqueIds = [...new Set(ids.filter(Boolean))];
  const groups = [];
  for (let index = 0; index < uniqueIds.length; index += 200) groups.push(uniqueIds.slice(index, index + 200));
  const pages = await Promise.all(groups.map(group => {
    let query = supabase.from(table).select(columns).in(key, group);
    if (order) query = query.order(order.column, { ascending: order.ascending });
    return getRows(supabase, table, query);
  }));
  return pages.flat();
}

async function getMemberships(supabase, column, id) {
  try {
    return await getRows(supabase, "gla_task_manager_memberships", supabase.from("gla_task_manager_memberships")
      .select("id,manager_id,employee_id,team_key,source_division,source_team,category,is_active,can_assign_tasks")
      .eq(column, id).eq("is_active", true));
  } catch (error) {
    if (["42703", "PGRST204"].includes(error?.code) && /can_assign_tasks/i.test(error.message || "")) {
      throw Object.assign(new Error("GlaTask membership schema is missing can_assign_tasks. Assignment access is unavailable until the reviewed Supabase schema is installed."), { status: 503, cause: error });
    }
    throw error;
  }
}

// Shared, request-local projection used by Context, Team Tasks and Workload.
// Assignment permissions remain a separate projection from team visibility.
function projectRoster(user, memberships, people = []) {
  const functionalMemberships = memberships.filter(row => row.team_key !== "assign_allowlist" && CATEGORIES.includes(row.category));
  const incoming = memberships.filter(row => row.employee_id === user.id);
  const outgoing = memberships.filter(row => row.manager_id === user.id);
  const ownFunctional = functionalMemberships.filter(row => row.employee_id === user.id);
  const peerGroups = new Set(ownFunctional.map(row => `${row.manager_id}:${row.category}`));
  const scopedMemberships = user.gla_task_role === "ADMIN" ? functionalMemberships
    : user.gla_task_role === "MANAGER" ? functionalMemberships.filter(row => row.manager_id === user.id && user.gla_task_categories.includes(row.category))
      : functionalMemberships.filter(row => peerGroups.has(`${row.manager_id}:${row.category}`));
  const teamMemberIds = new Set(scopedMemberships.map(row => row.employee_id));
  const employeeFilterIds = user.gla_task_role === "ADMIN" ? new Set(people.map(row => row.id))
    : user.gla_task_role === "MANAGER" ? new Set([...teamMemberIds].filter(id => id !== user.id))
      : new Set([user.id, ...teamMemberIds]);
  const taskVisibleIds = user.gla_task_role === "ADMIN" ? new Set(people.map(row => row.id)) : new Set([user.id, ...teamMemberIds]);
  const teamPeopleIds = new Set(user.gla_task_role === "ADMIN" ? people.map(row => row.id) : [user.id, ...teamMemberIds]);
  if (user.gla_task_role === "EMPLOYEE") {
    for (const link of ownFunctional) {
      const manager = people.find(row => row.id === link.manager_id);
      if (manager?.gla_task_role === "MANAGER" && manager.gla_task_categories?.includes(link.category)) teamPeopleIds.add(manager.id);
    }
  }
  const categories = user.gla_task_role === "ADMIN" ? [...CATEGORIES]
    : user.gla_task_role === "MANAGER" ? user.gla_task_categories.filter(category => CATEGORIES.includes(category))
      : [...new Set(ownFunctional.map(row => row.category))];
  const categoryEmployeeIds = Object.fromEntries(MANAGER_CATEGORIES.map(category => [category, new Set(
    scopedMemberships.filter(row => row.category === category).map(row => row.employee_id)
  )]));
  if (user.gla_task_role === "EMPLOYEE") for (const link of ownFunctional) categoryEmployeeIds[link.category].add(user.id);
  if (user.gla_task_role === "ADMIN") for (const person of people) {
    if (person.gla_task_role === "MANAGER") for (const category of person.gla_task_categories || []) {
      if (categoryEmployeeIds[category]) categoryEmployeeIds[category].add(person.id);
    }
  }
  const teamKeysByEmployee = new Map();
  for (const link of scopedMemberships) if (TEAM_TASK_KEYS.has(link.team_key)) {
    if (!teamKeysByEmployee.has(link.employee_id)) teamKeysByEmployee.set(link.employee_id, new Set());
    teamKeysByEmployee.get(link.employee_id).add(link.team_key);
  }
  const teamPeople = people.filter(person => teamPeopleIds.has(person.id)).map(person => ({
    id: person.id,
    name: displayName(person),
    role: person.gla_task_role,
    designation: String(person.designation || "").trim(),
    teamKeys: [...(teamKeysByEmployee.get(person.id) || [])],
    categories: person.gla_task_role === "MANAGER"
      ? [...new Set((person.gla_task_categories || []).filter(category => MANAGER_CATEGORIES.includes(category)))]
      : [...new Set(scopedMemberships.filter(link => link.employee_id === person.id).map(link => link.category))]
  }));
  const categoryPeople = Object.fromEntries(CATEGORIES.map(category => [category,
    people.filter(person => categoryEmployeeIds[category].has(person.id)).map(person => ({ id: person.id, name: displayName(person) }))
      .sort((a, b) => a.name.localeCompare(b.name))
  ]));
  const assignmentPeople = user.gla_task_role === "ADMIN" ? people
    : user.gla_task_role === "MANAGER" ? people.filter(person => teamMemberIds.has(person.id) || outgoing.some(link => link.employee_id === person.id && link.can_assign_tasks === true && user.gla_task_categories.includes(link.category)))
      : [user];
  if (!assignmentPeople.some(person => person.id === user.id)) assignmentPeople.unshift(user);
  const recipients = assignmentPeople.map(person => ({ id: person.id, name: displayName(person) }));
  const recipientCategories = Object.fromEntries(recipients.map(({ id }) => [id, user.gla_task_role === "ADMIN" ? [...CATEGORIES]
    : user.gla_task_role === "MANAGER" ? id === user.id ? [...categories] : [...new Set(outgoing.filter(link => link.employee_id === id).map(link => link.category).filter(category => CATEGORIES.includes(category)))]
      : id === user.id ? categories : []]));
  const assignableCategories = Object.fromEntries(recipients.map(({ id }) => [id, user.gla_task_role === "ADMIN"
    ? user.id === GLA_TASK_ADMIN_ID || id === user.id || outgoing.some(link => link.employee_id === id && link.can_assign_tasks === true) ? [...CATEGORIES] : []
    : user.gla_task_role === "MANAGER" ? [...new Set(outgoing.filter(link => link.employee_id === id && link.can_assign_tasks === true && user.gla_task_categories.includes(link.category)).map(link => link.category))]
      : id === user.id ? categories : []]));
  return { functionalMemberships, scopedMemberships, incoming, outgoing, peerGroups, teamMemberIds, taskVisibleIds,
    employeeFilterIds, categoryEmployeeIds, categories, teamKeysByEmployee, teamPeople, categoryPeople,
    recipients, recipientCategories, assignableCategories };
}

async function getTasks(supabase, filter = {}) {
  let query = supabase.from("gla_tasks").select(TASK_SELECT).order("created_at", { ascending: false });
  if (filter.assignedTo) query = query.eq("assigned_to", filter.assignedTo);
  if (filter.giver) query = query.eq("task_giver_id", filter.giver);
  if (filter.approver) query = query.eq("approver_id", filter.approver);
  if (filter.category) query = query.eq("category", filter.category);
  if (filter.status) query = query.eq("status", filter.status);
  if (filter.person) query = query.eq("assigned_to", filter.person);
  if (filter.deadlineFrom) query = query.gte("submission_deadline", filter.deadlineFrom);
  if (filter.deadlineTo) query = query.lte("submission_deadline", filter.deadlineTo);
  return getRows(supabase, "gla_tasks", query);
}

async function getUsersForTasks(supabase, tasks) {
  const ids = [...new Set(tasks.flatMap(row => [row.task_giver_id, row.assigned_to, row.approver_id]).filter(Boolean))];
  if (!ids.length) return new Map();
  const users = await getRowsByIds(supabase, "employee_users", USER_SELECT, "id", ids);
  return new Map(users.map(user => [user.id, user]));
}

async function getFirstSubmissions(supabase, tasks) {
  if (!tasks.length) return new Map();
  const rows = await getRowsByIds(supabase, "gla_task_submissions", "task_id,version,submitted_at,deadline_at_submission", "task_id", tasks.map(row => row.id), { column: "version", ascending: true });
  const first = new Map();
  for (const row of rows) if (!first.has(row.task_id)) first.set(row.task_id, row);
  return first;
}

function submissionOnTime(task, submission) {
  const submittedAt = Date.parse(submission?.submitted_at || "");
  const deadlineAt = Date.parse(submission?.deadline_at_submission || task.original_deadline_at || task.submission_deadline || "");
  return Number.isFinite(submittedAt) && Number.isFinite(deadlineAt) ? submittedAt <= deadlineAt : null;
}

function sortByDeadline(tasks, now = Date.now()) {
  return [...tasks].sort((a, b) => {
    const overdue = row => !["waiting_approval", "completed", "cancelled"].includes(row.status) && Date.parse(row.submission_deadline || "") < now;
    const overdueDiff = Number(overdue(b)) - Number(overdue(a));
    if (overdueDiff) return overdueDiff;
    const aDeadline = Date.parse(a.submission_deadline || ""), bDeadline = Date.parse(b.submission_deadline || "");
    if (Number.isFinite(aDeadline) && Number.isFinite(bDeadline) && aDeadline !== bDeadline) return aDeadline - bDeadline;
    if (Number.isFinite(aDeadline) !== Number.isFinite(bDeadline)) return Number.isFinite(aDeadline) ? -1 : 1;
    return (Number(b.time_needed_minutes) || 0) - (Number(a.time_needed_minutes) || 0);
  });
}

function sortMyTasks(tasks, now = Date.now()) {
  const istDay = value => {
    const timestamp = Date.parse(value || "");
    return Number.isFinite(timestamp) ? new Date(timestamp + 330 * 60 * 1000).toISOString().slice(0, 10) : null;
  };
  return [...tasks].sort((a, b) => {
    const overdue = row => !["waiting_approval", "completed", "cancelled"].includes(row.status) && Date.parse(row.submission_deadline || "") < now;
    const overdueDiff = Number(overdue(b)) - Number(overdue(a));
    if (overdueDiff) return overdueDiff;
    const aDay = istDay(a.submission_deadline), bDay = istDay(b.submission_deadline);
    if (aDay !== bDay) {
      if (!aDay) return 1;
      if (!bDay) return -1;
      return aDay.localeCompare(bDay);
    }
    return (Number(b.time_needed_minutes) || 0) - (Number(a.time_needed_minutes) || 0);
  });
}

async function getContext(supabase, userId, authenticatedUser = null, perf = null) {
  const [user, activeMemberships, people] = await Promise.all([
    requestUser(supabase, userId, authenticatedUser),
    timeRead(perf, "context_active_memberships_read", () => getMemberships(supabase, "is_active", true)),
    timeRead(perf, "context_people_read", () => getRows(supabase, "employee_users", supabase.from("employee_users").select("id,employee_name,gla_task_display_name,gla_task_role,gla_task_categories,designation").eq("is_active", true).in("gla_task_role", ["EMPLOYEE", "MANAGER", "ADMIN"]).order("employee_name")))
  ]);
  const roster = projectRoster(user, activeMemberships, people);
  const { functionalMemberships, outgoing, incoming, categories, teamKeysByEmployee,
    categoryPeople, recipients, recipientCategories, assignableCategories, teamPeople } = roster;
  const approverUsers = people.filter(row => ["MANAGER", "ADMIN"].includes(row.gla_task_role));
  const reviewerIdsByRecipientCategory = {};
  for (const membership of functionalMemberships) {
    const manager = approverUsers.find(row => row.id === membership.manager_id);
    if (manager?.gla_task_categories?.includes(membership.category)) {
      const byCategory = reviewerIdsByRecipientCategory[membership.employee_id] ||= {};
      const reviewerIds = byCategory[membership.category] ||= [];
      if (!reviewerIds.includes(membership.manager_id)) reviewerIds.push(membership.manager_id);
    }
  }
  const managers = approverUsers.filter(person => person.gla_task_role === "MANAGER");
  const eligibleApprovers = user.gla_task_role === "ADMIN" ? managers : managers.filter(manager => {
    if (!categories.some(category => manager.gla_task_categories.includes(category))) return false;
    return user.gla_task_role !== "EMPLOYEE" || incoming.some(link =>
      link.manager_id === manager.id && categories.includes(link.category) && manager.gla_task_categories.includes(link.category)
    );
  });
  if (user.gla_task_role === "MANAGER") {
    const admin = approverUsers.find(person => person.id === GLA_TASK_ADMIN_ID && person.gla_task_role === "ADMIN");
    if (admin) eligibleApprovers.push(admin);
  }
  return {
    user: { id: user.id, name: displayName(user), role: user.gla_task_role, techDesignated: ["tech", "technology"].includes(String(user.designation || "").trim().toLowerCase()) },
    categories,
    recipients,
    recipientCategories,
    assignableCategories,
    teamPeople,
    recipientRoles: Object.fromEntries(people.map(row => [row.id, row.gla_task_role])),
    people: people.map(row => ({
      id: row.id, name: displayName(row), designation: String(row.designation || "").trim(),
      teamKeys: [...(teamKeysByEmployee.get(row.id) || [])]
    })),
    primaryReviewerAvailable: approverUsers.some(person => person.id === GLA_TASK_ADMIN_ID && person.gla_task_role === "ADMIN"),
    categoryPeople,
    reviewerIdsByRecipientCategory,
    approvers: [...new Map(eligibleApprovers.map(row => [row.id, { id: row.id, name: approverDisplayName(row) }])).values()],
    approverCategories: Object.fromEntries([...new Map(eligibleApprovers.map(row => [row.id, ["ADMIN", "MANAGER"].includes(row.gla_task_role) ? row.gla_task_categories : []])).entries()]),
    defaultCategory: categories.length === 1 ? categories[0] : null
  };
}

async function write(supabase, actorId, action, payload) {
  const { data, error } = await supabase.rpc("gla_task_write", {
    p_actor_id: actorId,
    p_action: action,
    p_payload: payload || {}
  });
  if (error) throw error;
  return data;
}

async function myTasks(supabase, userId, filter = {}, perf = null) {
  const tasks = await timeRead(perf, "my_tasks_rows_read", () => getTasks(supabase, { assignedTo: userId, category: filter.category, status: filter.status }));
  const [users, sessions, firstSubmissions, reworkFeedback] = await Promise.all([
    timeRead(perf, "my_tasks_people_read", () => getUsersForTasks(supabase, tasks)),
    timeRead(perf, "my_tasks_running_session_read", () => tasks.length ? getRows(supabase, "gla_task_time_sessions", supabase.from("gla_task_time_sessions").select("task_id").eq("worker_id", userId).is("ended_at", null)) : []),
    timeRead(perf, "my_tasks_submission_read", () => getFirstSubmissions(supabase, tasks)),
    timeRead(perf, "my_tasks_review_feedback_read", async () => {
      const needsChanges = tasks.filter(row => row.status === "needs_changes");
      const rows = needsChanges.length ? await getRowsByIds(supabase, "gla_task_submissions", "task_id,version,decision,feedback", "task_id", needsChanges.map(row => row.id), { column: "version", ascending: false }) : [];
      const latest = new Map();
      for (const row of rows) if (!latest.has(row.task_id)) latest.set(row.task_id, row.decision === "changes_requested" ? row.feedback : null);
      return latest;
    })
  ]);
  const running = new Set(sessions.map(row => row.task_id));
  return sortMyTasks(tasks.map(row => ({
    ...taskName(row, users),
    timer_running: running.has(row.id),
    submission_on_time: submissionOnTime(row, firstSubmissions.get(row.id)),
    rework_feedback: reworkFeedback.get(row.id) || null
  })));
}

async function assignedByMe(supabase, userId, authenticatedUser = null, perf = null) {
  const user = await requestUser(supabase, userId, authenticatedUser);
  if (!["MANAGER", "ADMIN"].includes(user.gla_task_role)) return [];
  const tasks = await timeRead(perf, "assigned_by_me_tasks_read", () => getTasks(supabase, { giver: userId }));
  const [users, firstSubmissions, sessions] = await Promise.all([
    timeRead(perf, "assigned_by_me_people_read", () => getUsersForTasks(supabase, tasks)),
    timeRead(perf, "assigned_by_me_submission_read", () => getFirstSubmissions(supabase, tasks)),
    timeRead(perf, "assigned_by_me_sessions_read", () => tasks.length ? getRowsByIds(supabase, "gla_task_time_sessions", "task_id,worker_id,started_at,ended_at", "task_id", tasks.map(task => task.id)) : [])
  ]);
  const sessionUsers = [...new Set(sessions.map(row => row.worker_id).filter(id => id && !users.has(id)))];
  if (sessionUsers.length) {
    const workers = await timeRead(perf, "assigned_by_me_session_workers_read", () => getRowsByIds(supabase, "employee_users", USER_SELECT, "id", sessionUsers));
    for (const worker of workers) users.set(worker.id, worker);
  }
  const actualByTask = new Map();
  for (const session of sessions) {
    const seconds = Math.max(0, ((session.ended_at ? Date.parse(session.ended_at) : Date.now()) - Date.parse(session.started_at)) / 1000);
    actualByTask.set(session.task_id, (actualByTask.get(session.task_id) || 0) + seconds);
  }
  return sortByDeadline(tasks.map(task => ({
    ...taskName(task, users),
    submission_on_time: submissionOnTime(task, firstSubmissions.get(task.id)),
    actual_seconds: Math.round(actualByTask.get(task.id) || 0),
    timer_visible: true
  })));
}

async function completedTasks(supabase, userId, filters = {}) {
  const viewer = await requestUser(supabase, userId);
  const page = Math.max(1, Math.min(100000, Number.parseInt(filters.page, 10) || 1));
  if (filters.person && !/^[0-9a-f-]{36}$/i.test(filters.person)) throw Object.assign(new Error("Invalid person filter"), { status: 400 });
  if (filters.team && !COMPLETED_TASK_TEAMS.includes(String(filters.team))) throw Object.assign(new Error("Invalid team filter"), { status: 400 });
  if (filters.category && !CATEGORIES.includes(String(filters.category))) throw Object.assign(new Error("Invalid category filter"), { status: 400 });
  const dateOnly = value => {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return false;
    const [year, month, day] = String(value).split("-").map(Number);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
  };
  for (const value of [filters.from, filters.to]) if (value && !dateOnly(value)) throw Object.assign(new Error("Dates must use YYYY-MM-DD"), { status: 400 });
  if (filters.from && filters.to && filters.from > filters.to) throw Object.assign(new Error("From date must be on or before To date"), { status: 400 });

  const readTasks = assignedTo => {
    let query = supabase.from("gla_tasks").select(TASK_SELECT).eq("status", "completed").eq("assigned_to", assignedTo)
      .order("created_at", { ascending: false });
    return getRows(supabase, "gla_tasks", query);
  };
  const reads = [readTasks(userId)];
  if (viewer.gla_task_role !== "EMPLOYEE") {
    let giverQuery = supabase.from("gla_tasks").select(TASK_SELECT).eq("status", "completed").eq("task_giver_id", userId)
      .order("created_at", { ascending: false });
    reads.push(getRows(supabase, "gla_tasks", giverQuery));
  }
  const tasks = [...new Map((await Promise.all(reads)).flat().map(row => [row.id, row])).values()];
  const taskIds = tasks.map(row => row.id);
  const membershipIds = [...new Set(tasks.map(row => row.assignment_membership_id).filter(Boolean))];
  const [users, submissions, sessions, memberships] = await Promise.all([
    getUsersForTasks(supabase, tasks),
    taskIds.length ? getRowsByIds(supabase, "gla_task_submissions", "task_id,version,submitted_at,decision", "task_id", taskIds, { column: "version", ascending: false }) : [],
    taskIds.length ? getRowsByIds(supabase, "gla_task_time_sessions", "task_id,started_at,ended_at", "task_id", taskIds) : [],
    membershipIds.length ? getRowsByIds(supabase, "gla_task_manager_memberships", "id,team_key", "id", membershipIds) : []
  ]);
  const taskById = new Map(tasks.map(row => [row.id, row]));
  const finalSubmissions = new Map();
  for (const submission of submissions) {
    const task = taskById.get(submission.task_id);
    const successful = submission.decision === "approved" || (task?.task_giver_id === task?.assigned_to && submission.decision == null);
    if (successful && !finalSubmissions.has(submission.task_id)) finalSubmissions.set(submission.task_id, submission);
  }
  const actualByTask = new Map();
  for (const session of sessions) if (session.ended_at) {
    const seconds = Math.max(0, (Date.parse(session.ended_at) - Date.parse(session.started_at)) / 1000);
    actualByTask.set(session.task_id, (actualByTask.get(session.task_id) || 0) + seconds);
  }
  const membershipTeams = new Map(memberships.map(row => [row.id, row.team_key]));
  const dateInIST = value => {
    if (!value) return null;
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(new Date(value));
    const part = type => parts.find(row => row.type === type)?.value;
    return `${part("year")}-${part("month")}-${part("day")}`;
  };
  const normalizedQuery = String(filters.q || "").trim().slice(0, 100).replace(/^#/, "").toLowerCase();
  const base = tasks.filter(row => !filters.category || row.category === filters.category).map(row => {
    const person = finalSubmissions.get(row.id);
    const actualSeconds = Math.round(actualByTask.get(row.id) || 0);
    const team = membershipTeams.get(row.assignment_membership_id);
    return {
      ...taskName(row, users),
      team_key: COMPLETED_TASK_TEAMS.includes(team) ? team : null,
      submitted_at: person?.submitted_at || null,
      actual_seconds: actualSeconds,
      productivity_percent: Number(row.original_time_needed_minutes) > 0 && actualSeconds > 0
        ? Number(row.original_time_needed_minutes) * 60 / actualSeconds * 100 : null
    };
  });
  const teams = [...new Set(base.map(row => row.team_key).filter(Boolean))]
    .map(value => ({ value, name: ({ content: "Content", design: "Design", influencer_ugc: "Influencer/UGC", operations: "Operations", socials: "Socials", tech: "Tech" })[value] }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const scoped = base.filter(row => {
    if (filters.team && row.team_key !== filters.team) return false;
    if ((filters.from || filters.to) && !row.submitted_at) return false;
    const submissionDay = dateInIST(row.submitted_at);
    if (filters.from && submissionDay < filters.from) return false;
    if (filters.to && submissionDay > filters.to) return false;
    if (normalizedQuery && !String(row.task_name || "").toLowerCase().includes(normalizedQuery) && !row.id.toLowerCase().includes(normalizedQuery)) return false;
    return true;
  });
  const people = [...new Map(scoped.map(row => [row.assigned_to, { id: row.assigned_to, name: row.assigned_to_name }])).values()]
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) || a.id.localeCompare(b.id));
  const filtered = scoped.filter(row => !filters.person || row.assigned_to === filters.person);
  filtered.sort((a, b) => {
    const aTime = Date.parse(a.submitted_at || ""), bTime = Date.parse(b.submitted_at || "");
    if (Number.isFinite(aTime) && Number.isFinite(bTime) && aTime !== bTime) return bTime - aTime;
    if (Number.isFinite(aTime) !== Number.isFinite(bTime)) return Number.isFinite(bTime) - Number.isFinite(aTime);
    return b.id.localeCompare(a.id);
  });
  const total = filtered.length;
  const estimatedSeconds = filtered.filter(row => Number(row.original_time_needed_minutes) > 0 && row.actual_seconds > 0)
    .reduce((sum, row) => sum + Number(row.original_time_needed_minutes) * 60, 0);
  const productiveActualSeconds = filtered.filter(row => Number(row.original_time_needed_minutes) > 0 && row.actual_seconds > 0)
    .reduce((sum, row) => sum + row.actual_seconds, 0);
  const rows = filtered.slice((page - 1) * 20, page * 20);
  return {
    rows,
    summary: {
      completed_count: total,
      estimated_seconds: estimatedSeconds,
      actual_seconds: filtered.reduce((sum, row) => sum + (row.actual_seconds > 0 ? row.actual_seconds : 0), 0),
      productivity_percent: productiveActualSeconds ? estimatedSeconds / productiveActualSeconds * 100 : null
    },
    people,
    teams,
    categories: CATEGORIES,
    page,
    pageSize: 20,
    total,
    hasMore: page * 20 < total
  };
}

async function teamOverview(supabase, userId, filters = {}, authenticatedUser = null, perf = null) {
  const viewer = await timeRead(perf, "team_tasks_user_read", () => requestUser(supabase, userId, authenticatedUser));
  if (filters.category && !CATEGORIES.includes(filters.category)) throw Object.assign(new Error("Invalid category filter"), { status: 400 });
  if (filters.status && !["not_started", "in_progress", "waiting_approval", "needs_changes", "completed", "cancelled"].includes(filters.status)) throw Object.assign(new Error("Invalid status filter"), { status: 400 });
  if (filters.person && !/^[0-9a-f-]{36}$/i.test(filters.person)) throw Object.assign(new Error("Invalid person filter"), { status: 400 });
  const applyFilters = query => {
    if (filters.category) query = query.eq("category", filters.category);
    if (filters.person) query = query.eq("assigned_to", filters.person);
    if (filters.giver) query = query.eq("task_giver_id", filters.giver);
    if (filters.status) query = query.eq("status", filters.status);
    if (filters.deadlineFrom) query = query.gte("submission_deadline", filters.deadlineFrom);
    if (filters.deadlineTo) query = query.lte("submission_deadline", filters.deadlineTo);
    return query;
  };
  let tasks;
  if (viewer.gla_task_role === "ADMIN") {
    tasks = await timeRead(perf, "team_tasks_rows_read", () => getTasks(supabase, filters));
  } else {
    const membershipRead = timeRead(perf, "team_tasks_memberships_read", () => getMemberships(supabase, "is_active", true));
    const giverQuery = applyFilters(supabase.from("gla_tasks").select(TASK_SELECT)
      .eq("task_giver_id", userId).order("created_at", { ascending: false }));
    const giverTasksRead = timeRead(perf, "team_tasks_giver_rows_read", () => getRows(supabase, "gla_tasks", giverQuery));
    const memberships = (await membershipRead).filter(link => link.team_key !== "assign_allowlist" && CATEGORIES.includes(link.category));
    const roster = projectRoster(viewer, memberships);
    const visibleAssignments = new Set(), visibleEmployeeIds = new Set(), visibleCategories = new Set();
    for (const link of roster.scopedMemberships) {
      visibleAssignments.add(`${link.employee_id}:${link.category}`);
      visibleEmployeeIds.add(link.employee_id);
      visibleCategories.add(link.category);
    }
    for (const category of roster.categories) {
      if (viewer.gla_task_role === "MANAGER" || roster.scopedMemberships.some(link => link.employee_id === userId && link.category === category)) {
        visibleAssignments.add(`${userId}:${category}`);
        visibleEmployeeIds.add(userId);
        visibleCategories.add(category);
      }
    }
    let teamTasksRead = Promise.resolve([]);
    if (visibleEmployeeIds.size && visibleCategories.size) {
      const teamQuery = applyFilters(supabase.from("gla_tasks").select(TASK_SELECT)
        .in("assigned_to", [...visibleEmployeeIds]).in("category", [...visibleCategories]).order("created_at", { ascending: false }));
      teamTasksRead = timeRead(perf, "team_tasks_team_rows_read", () => getRows(supabase, "gla_tasks", teamQuery));
    }
    const [teamTasks, giverTasks] = await Promise.all([teamTasksRead, giverTasksRead]);
    const queriedTasks = [...teamTasks, ...giverTasks];
    tasks = [...new Map(queriedTasks.map(task => [task.id, task])).values()].filter(task =>
      task.task_giver_id === userId || visibleAssignments.has(`${task.assigned_to}:${task.category}`)
    );
  }
  const [users, firstSubmissions] = await Promise.all([
    timeRead(perf, "team_tasks_people_read", () => getUsersForTasks(supabase, tasks)),
    timeRead(perf, "team_tasks_submission_read", () => getFirstSubmissions(supabase, tasks))
  ]);
  return sortByDeadline(tasks.map(row => {
    const named = taskName(row, users);
    const canSeeDetails = viewer.gla_task_role === "ADMIN" || [row.task_giver_id, row.assigned_to, row.approver_id].includes(userId);
    return {
      id: named.id,
      assigned_to: row.assigned_to,
      created_at: named.created_at,
      category: named.category,
      task_name: named.task_name,
      task_giver_name: named.task_giver_name,
      assigned_to_name: named.assigned_to_name,
      status: named.status,
      submission_deadline: named.submission_deadline,
      submission_on_time: submissionOnTime(named, firstSubmissions.get(named.id)),
      time_needed_minutes: named.time_needed_minutes,
      can_open_details: viewer.gla_task_role === "ADMIN" || [row.task_giver_id, row.assigned_to, row.approver_id].includes(userId),
      task_link_private: !canSeeDetails,
      ...(canSeeDetails ? { task_link: named.task_link } : {})
    };
  }));
}

async function taskDetail(supabase, userId, taskId, authenticatedUser = null) {
  const viewer = await requestUser(supabase, userId, authenticatedUser);
  const { data: task, error } = await supabase.from("gla_tasks").select(TASK_SELECT).eq("id", taskId).maybeSingle();
  if (error) throw error;
  if (!task) throw Object.assign(new Error("Task not found"), { status: 404 });
  if (viewer.gla_task_role !== "ADMIN" && ![task.task_giver_id, task.assigned_to, task.approver_id].includes(userId)) throw Object.assign(new Error("Task participant access required"), { status: 403 });
  const [baseUsers, sessions, submissions, events] = await Promise.all([
    getUsersForTasks(supabase, [task]),
    getRows(supabase, "gla_task_time_sessions", supabase.from("gla_task_time_sessions").select("id,worker_id,started_at,ended_at,correction_reason,corrected_by").eq("task_id", taskId).order("started_at")),
    getRows(supabase, "gla_task_submissions", supabase.from("gla_task_submissions").select("id,version,execution_link,proof_text,proof_links,attachment_path,attachment_name,attachment_content_type,attachment_size,deadline_at_submission,submitted_by,submitted_at,decision,reviewed_by,reviewed_at,feedback").eq("task_id", taskId).order("version")),
    getRows(supabase, "gla_task_events", supabase.from("gla_task_events").select("id,actor_id,event_type,reason,details,created_at").eq("task_id", taskId).order("created_at"))
  ]);
  const relatedIds = [...new Set([
    ...sessions.flatMap(row => [row.worker_id, row.corrected_by]),
    ...submissions.flatMap(row => [row.submitted_by, row.reviewed_by]),
    ...events.map(row => row.actor_id)
  ].filter(Boolean))];
  const extraUsers = relatedIds.length ? await getRows(supabase, "employee_users", supabase.from("employee_users").select(USER_SELECT).in("id", relatedIds)) : [];
  const users = new Map([...baseUsers.entries(), ...extraUsers.map(user => [user.id, user])]);
  const namedTask = taskName(task, users);
  const timerVisible = viewer.gla_task_role === "ADMIN" || (viewer.gla_task_role === "MANAGER" && task.task_giver_id === userId);
  const timerRunning = sessions.some(session => !session.ended_at);
  const totalSeconds = timerVisible ? sessions.reduce((sum, session) => sum + Math.max(0, ((session.ended_at ? Date.parse(session.ended_at) : Date.now()) - Date.parse(session.started_at)) / 1000), 0) : null;
  return {
    ...namedTask,
    timer_visible: timerVisible,
    timer_running: timerRunning,
    sessions: timerVisible ? sessions.map(session => ({ ...session, worker_name: displayName(users.get(session.worker_id)), corrected_by_name: session.corrected_by ? displayName(users.get(session.corrected_by)) : null, actual_seconds: Math.max(0, ((session.ended_at ? Date.parse(session.ended_at) : Date.now()) - Date.parse(session.started_at)) / 1000) })) : [],
    submissions,
    events: events.map(event => ({ ...event, actor_name: displayName(users.get(event.actor_id)) })),
    actual_seconds: totalSeconds === null ? null : Math.round(totalSeconds)
  };
}

async function workload(supabase, userId, filters = {}, authenticatedUser = null, perf = null) {
  const user = await requestUser(supabase, userId, authenticatedUser);
  const validStatuses = ["not_started", "in_progress", "waiting_approval", "needs_changes", "completed", "cancelled"];
  const workloadCategories = user.gla_task_role === "ADMIN" ? MANAGER_CATEGORIES : CATEGORIES;
  if (filters.category && !workloadCategories.includes(filters.category)) throw Object.assign(new Error("Invalid category filter"), { status: 400 });
  if (filters.status && !validStatuses.includes(filters.status)) throw Object.assign(new Error("Invalid status filter"), { status: 400 });
  for (const key of ["employee", "giver"]) if (filters[key] && !/^[0-9a-f-]{36}$/i.test(filters[key])) throw Object.assign(new Error(`Invalid ${key} filter`), { status: 400 });
  const dateOnly = value => {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  };
  const rangeStart = filters.dateFrom && dateOnly(filters.dateFrom) ? Date.parse(`${filters.dateFrom}T00:00:00+05:30`) : null;
  const rangeEndStart = filters.dateTo && dateOnly(filters.dateTo) ? Date.parse(`${filters.dateTo}T00:00:00+05:30`) : null;
  const rangeEnd = rangeEndStart === null ? null : rangeEndStart + 86400000;
  if ((filters.dateFrom || filters.dateTo) && (!Number.isFinite(rangeStart) || !Number.isFinite(rangeEnd) || rangeEndStart < rangeStart || rangeEndStart - rangeStart > 89 * 86400000)) {
    throw Object.assign(new Error("Choose a valid date range of no more than 90 days"), { status: 400 });
  }
  const membershipsRead = timeRead(perf, "workload_memberships_read", () => getMemberships(supabase, "is_active", true));
  const giverTasksRead = user.gla_task_role === "MANAGER"
    ? timeRead(perf, "workload_giver_tasks_read", () => getRows(supabase, "gla_tasks", supabase.from("gla_tasks").select(TASK_SELECT).eq("task_giver_id", userId).order("submission_deadline")))
    : Promise.resolve([]);
  const [membershipResult, giverTasksResult] = await Promise.allSettled([membershipsRead, giverTasksRead]);
  if (membershipResult.status === "rejected") throw membershipResult.reason;
  if (giverTasksResult.status === "rejected") throw giverTasksResult.reason;
  const memberships = membershipResult.value;
  const giverTasks = giverTasksResult.value;
  const scopedRoster = projectRoster(user, memberships);
  const visibleIds = [...scopedRoster.taskVisibleIds];
  const rosterQuery = supabase.from("employee_users").select(USER_SELECT).eq("is_active", true).in("gla_task_role", ["EMPLOYEE", "MANAGER", "ADMIN"]).order("employee_name");
  if (user.gla_task_role !== "ADMIN") rosterQuery.in("id", [...new Set(visibleIds)]);
  const rosterUsers = await timeRead(perf, "workload_roster_read", () => getRows(supabase, "employee_users", rosterQuery));
  if (user.gla_task_role !== "ADMIN" && !visibleIds.length) { const empty = []; empty.employees = []; empty.categories = []; empty.givers = []; empty.overall_productivity_percent = filters.employee ? null : undefined; return empty; }
  const roster = projectRoster(user, memberships, rosterUsers);
  let employees = rosterUsers.filter(row => roster.employeeFilterIds.has(row.id));
  if (filters.category) employees = employees.filter(row => roster.categoryEmployeeIds[filters.category]?.has(row.id));
  employees = employees.map(row => ({ id: row.id, name: displayName(row) }));
  const categories = user.gla_task_role === "ADMIN" ? MANAGER_CATEGORIES : roster.categories;
  let taskQuery = supabase.from("gla_tasks").select(TASK_SELECT).order("submission_deadline");
  if (user.gla_task_role !== "ADMIN") taskQuery = taskQuery.in("assigned_to", visibleIds);
  const assigneeTasks = await timeRead(perf, "workload_assignee_tasks_read", () => getRows(supabase, "gla_tasks", taskQuery));
  const queriedTasks = [...new Map([...assigneeTasks, ...giverTasks].map(task => [task.id, task])).values()];
  const teamVisible = task => roster.functionalMemberships.some(link => link.employee_id === task.assigned_to && link.category === task.category && (
    (user.gla_task_role === "MANAGER" && link.manager_id === userId && user.gla_task_categories.includes(link.category)) ||
    (user.gla_task_role === "EMPLOYEE" && roster.peerGroups.has(`${link.manager_id}:${link.category}`))
  ));
  const users = await timeRead(perf, "workload_people_read", () => getUsersForTasks(supabase, queriedTasks));
  for (const person of rosterUsers) users.set(person.id, person);
  const tasks = queriedTasks.filter(task =>
    (user.gla_task_role === "ADMIN" || task.task_giver_id === userId || task.assigned_to === userId || teamVisible(task))
    && users.get(task.assigned_to)?.is_active === true
    && ["EMPLOYEE", "MANAGER", "ADMIN"].includes(users.get(task.assigned_to)?.gla_task_role)
    && (!filters.category || (filters.category === "Founders Office"
      ? roster.categoryEmployeeIds[filters.category].has(task.assigned_to)
      : task.category === filters.category))
    && (!filters.status || task.status === filters.status)
  );
  const sessions = await timeRead(perf, "workload_sessions_read", () => tasks.length ? getRowsByIds(supabase, "gla_task_time_sessions", "task_id,worker_id,started_at,ended_at", "task_id", tasks.map(task => task.id)) : []);
  const allSessionsByTask = new Map(), rangedSessionsByTask = new Map();
  const missingWorkerIds = [...new Set(sessions.map(row => row.worker_id).filter(id => id && !users.has(id)))];
  if (missingWorkerIds.length) {
    const workers = await timeRead(perf, "workload_session_workers_read", () => getRowsByIds(supabase, "employee_users", USER_SELECT, "id", missingWorkerIds));
    for (const worker of workers) users.set(worker.id, worker);
  }
  const now = Date.now();
  const addSessionSeconds = (map, session, from, to) => {
    const seconds = Math.max(0, (to - from) / 1000);
    if (!seconds) return;
    if (!map.has(session.task_id)) map.set(session.task_id, { seconds: 0, completedSeconds: 0, runningSession: null, workers: new Map() });
    const group = map.get(session.task_id);
    group.seconds += seconds;
    if (session.ended_at) group.completedSeconds += seconds;
    else if (!group.runningSession) group.runningSession = { ...session, started_at: new Date(from).toISOString() };
    if (!group.workers.has(session.worker_id)) group.workers.set(session.worker_id, { seconds: 0, completedSeconds: 0, runningSession: null });
    const worker = group.workers.get(session.worker_id);
    worker.seconds += seconds;
    if (session.ended_at) worker.completedSeconds += seconds;
    else if (!worker.runningSession) worker.runningSession = { ...session, started_at: new Date(from).toISOString() };
  };
  for (const session of sessions) {
    const started = Date.parse(session.started_at), ended = session.ended_at ? Date.parse(session.ended_at) : now;
    addSessionSeconds(allSessionsByTask, session, started, ended);
    const clippedStart = rangeStart === null ? started : Math.max(started, rangeStart);
    const clippedEnd = rangeEnd === null ? ended : Math.min(ended, rangeEnd);
    addSessionSeconds(rangedSessionsByTask, session, clippedStart, clippedEnd);
  }
  const rangedTasks = rangeStart === null ? tasks : tasks.filter(task =>
    rangedSessionsByTask.has(task.id) || !["completed", "cancelled"].includes(task.status)
  );
  const selectedSessionMap = rangeStart === null ? allSessionsByTask : rangedSessionsByTask;
  const eligibleTasks = filters.employee
    ? rangedTasks.filter(task => task.assigned_to === filters.employee || selectedSessionMap.get(task.id)?.workers.has(filters.employee))
    : rangedTasks;
  const giverOptions = [...new Map(eligibleTasks.map(task => [task.task_giver_id, {
    id: task.task_giver_id,
    name: displayName(users.get(task.task_giver_id))
  }])).values()].sort((a, b) => a.name.localeCompare(b.name));
  const filteredTasks = filters.giver
    ? eligibleTasks.filter(task => task.task_giver_id === filters.giver)
    : eligibleTasks;
  let overallProductivityPercent;
  if (filters.employee) {
    const productivityTasks = filteredTasks.filter(task => task.status === "completed" && task.task_giver_id !== task.assigned_to);
    const estimatedSeconds = productivityTasks.reduce((sum, task) => {
      const estimateMinutes = Number(task.original_time_needed_minutes);
      const recordedSeconds = Math.round(allSessionsByTask.get(task.id)?.seconds || 0);
      return Number.isFinite(estimateMinutes) && estimateMinutes > 0 && recordedSeconds > 0 ? sum + estimateMinutes * 60 : sum;
    }, 0);
    const recordedSeconds = productivityTasks.reduce((sum, task) => {
      const estimateMinutes = Number(task.original_time_needed_minutes);
      const taskSeconds = Math.round(allSessionsByTask.get(task.id)?.seconds || 0);
      return Number.isFinite(estimateMinutes) && estimateMinutes > 0 && taskSeconds > 0 ? sum + taskSeconds : sum;
    }, 0);
    overallProductivityPercent = recordedSeconds > 0
      ? Math.round((estimatedSeconds / recordedSeconds) * 1000) / 10
      : null;
  }
  const workloadRows = [...filteredTasks].sort((a,b) => {
    const aOpen = !["completed","cancelled"].includes(a.status), bOpen = !["completed","cancelled"].includes(b.status);
    if (aOpen !== bOpen) return Number(bOpen) - Number(aOpen);
    const aCreated = Date.parse(a.created_at || ""), bCreated = Date.parse(b.created_at || "");
    if (Number.isFinite(aCreated) !== Number.isFinite(bCreated)) return Number.isFinite(bCreated) - Number.isFinite(aCreated);
    if (Number.isFinite(aCreated) && aCreated !== bCreated) return bCreated - aCreated;
    return String(b.id || "").localeCompare(String(a.id || ""));
  }).map(task => {
    const timerVisible = user.gla_task_role === "ADMIN" || (user.gla_task_role === "MANAGER" && task.task_giver_id === userId);
    const sharesWorkerTeam = teamVisible(task);
    const efficiencyVisible = user.gla_task_role === "ADMIN" || task.task_giver_id === userId || task.assigned_to === userId || sharesWorkerTeam;
    const allGroup = allSessionsByTask.get(task.id) || { seconds: 0, completedSeconds: 0, runningSession: null, workers: new Map() };
    const group = (rangeStart === null ? allSessionsByTask : rangedSessionsByTask).get(task.id) || { seconds: 0, completedSeconds: 0, runningSession: null, workers: new Map() };
    const selectedWorker = filters.employee ? group.workers.get(filters.employee) : null;
    const rangeContainsNow = rangeStart === null || (now >= rangeStart && now < rangeEnd);
    const runningSession = rangeContainsNow ? (filters.employee ? selectedWorker?.runningSession : group.runningSession) : null;
    const actualSeconds = Math.round(filters.employee ? (selectedWorker?.seconds || 0) : group.seconds);
    const wholeTaskSeconds = Math.round(allGroup.seconds);
    const proposedMinutes = Number(task.original_time_needed_minutes);
    const efficiencyPercent = efficiencyVisible && task.status === "completed" && Number.isFinite(proposedMinutes) && proposedMinutes > 0 && wholeTaskSeconds > 0
      ? Math.round((proposedMinutes * 60 / wholeTaskSeconds) * 1000) / 10
      : null;
    return {
      id: task.id,
      assigned_to: task.assigned_to,
      assigned_to_name: displayName(users.get(task.assigned_to)),
      task_giver_id: task.task_giver_id,
      task_giver_name: displayName(users.get(task.task_giver_id)),
      task_name: task.task_name,
      category: task.category,
      status: task.status,
      version: task.version,
      submission_deadline: task.submission_deadline,
      time_needed_minutes: task.time_needed_minutes,
      ...(efficiencyVisible && task.status === "completed" ? { efficiency_percent: efficiencyPercent } : {}),
      ...(user.gla_task_role === "ADMIN" && task.status === "completed" && wholeTaskSeconds === 0 ? { efficiency_review_required: true } : {}),
      can_open_details: user.gla_task_role === "ADMIN" || [task.task_giver_id, task.assigned_to, task.approver_id].includes(userId),
      timer_visible: timerVisible,
      timer_running: timerVisible && !!runningSession,
      timer_started_at: timerVisible ? runningSession?.started_at || null : null,
      timer_base_seconds: timerVisible ? Math.round(filters.employee ? (selectedWorker?.completedSeconds || 0) : group.completedSeconds) : null,
      actual_seconds: timerVisible ? actualSeconds : null,
      effort_by_worker: timerVisible ? (filters.employee ? (selectedWorker ? [[filters.employee, selectedWorker]] : []) : [...group.workers]).map(([workerId, worker]) => {
        return {
          worker_id: workerId,
          worker_name: displayName(users.get(workerId)),
          worker_active: users.get(workerId)?.is_active === true,
          actual_seconds: Math.round(worker.seconds),
          timer_running: !!worker.runningSession,
          timer_started_at: worker.runningSession?.started_at || null,
          timer_base_seconds: Math.round(worker.completedSeconds)
        };
      }) : [],
      overdue: !["completed", "cancelled", "waiting_approval"].includes(task.status) && task.submission_deadline && Date.parse(task.submission_deadline) < now
    };
  });
  workloadRows.employees = employees;
  workloadRows.categories = categories;
  workloadRows.givers = giverOptions;
  if (filters.employee) workloadRows.overall_productivity_percent = overallProductivityPercent;
  return workloadRows;
}

async function approvalTaskRows(supabase, userId, user) {
  const assigned = await getTasks(supabase, { status: "waiting_approval", approver: userId });
  const adminReview = user.gla_task_role === "ADMIN"
    ? await getTasks(supabase, { status: "waiting_approval", giver: GLA_TASK_ADMIN_ID })
    : [];
  return [...new Map([...assigned, ...adminReview]
    .filter(task => task.task_giver_id !== task.assigned_to)
    .map(task => [task.id, task])).values()];
}

async function approvalCount(supabase, userId, authenticatedUser = null) {
  const user = await requestUser(supabase, userId, authenticatedUser);
  return (await approvalTaskRows(supabase, userId, user)).length;
}

async function approvals(supabase, userId, authenticatedUser = null) {
  const user = await requestUser(supabase, userId, authenticatedUser);
  const tasks = await approvalTaskRows(supabase, userId, user);
  if (!tasks.length) return [];
  const [users, submissions] = await Promise.all([
    getUsersForTasks(supabase, tasks),
    getRowsByIds(supabase, "gla_task_submissions", "task_id,id,version,execution_link,proof_text,proof_links,attachment_path,attachment_name,attachment_content_type,attachment_size,deadline_at_submission,submitted_by,submitted_at,decision,reviewed_by,reviewed_at,feedback", "task_id", tasks.map(row => row.id), { column: "version", ascending: false })
  ]);
  const latest = new Map();
  for (const submission of submissions) if (!latest.has(submission.task_id)) latest.set(submission.task_id, submission);
  return tasks.map(row => ({ ...taskName(row, users), latest_submission: latest.get(row.id) || null }));
}

function notificationWindowStart(now = new Date()) {
  const istOffsetMs = 330 * 60 * 1000;
  const istNow = new Date(new Date(now).getTime() + istOffsetMs);
  const cutoffAsUtcWallTime = Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate() - 4);
  return new Date(cutoffAsUtcWallTime - istOffsetMs).toISOString();
}

function istDateKey(value) {
  if (!value || !Number.isFinite(Date.parse(value))) return "";
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(value));
  const get = type => parts.find(part => part.type === type)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

async function taskBadges(supabase, userId, now = new Date(), perf = null) {
  return timeRead(perf, "task_badges_read", async () => {
    const notifications = await getRows(supabase, "gla_task_notifications", supabase.from("gla_task_notifications")
      .select("id,task_id,notification_type,created_at")
      .eq("recipient_id", userId).is("tab_seen_at", null)
      .in("notification_type", ["assignment", "reassignment", "planning_change", "approval_delegation", "rework", "approval", "comment", "deadline_soon", "overdue"]));
    const taskIds = [...new Set(notifications.map(row => row.task_id).filter(Boolean))];
    const tasks = taskIds.length ? await getRows(supabase, "gla_tasks", supabase.from("gla_tasks")
      .select("id,assigned_to,status,submission_deadline").eq("assigned_to", userId).in("id", taskIds)) : [];
    const tasksById = new Map(tasks.map(task => [task.id, task]));
    const today = istDateKey(now);
    const ids = { today: [], upcoming: [], overdue: [], waiting_approval: [], needs_changes: [] };
    const taskIdsByFilter = Object.fromEntries(Object.keys(ids).map(key => [key, new Set()]));
    const taskIdsOverall = new Set();
    const rows = notifications.filter(row => {
      const task = tasksById.get(row.task_id);
      return task && !["completed", "cancelled"].includes(task.status);
    });
    for (const row of rows) {
      const task = tasksById.get(row.task_id);
      taskIdsOverall.add(task.id);
      const deadlineDay = istDateKey(task.submission_deadline);
      const overdue = task.status !== "waiting_approval" && task.submission_deadline && Date.parse(task.submission_deadline) < new Date(now).getTime();
      const matching = [];
      if (deadlineDay === today) matching.push("today");
      if (deadlineDay && deadlineDay > today) matching.push("upcoming");
      if (overdue) matching.push("overdue");
      if (task.status === "waiting_approval") matching.push("waiting_approval");
      if (task.status === "needs_changes") matching.push("needs_changes");
      for (const filter of matching) {
        taskIdsByFilter[filter].add(task.id);
        ids[filter].push(row.id);
      }
    }
    return { my_tasks: taskIdsOverall.size, filters: Object.fromEntries(Object.entries(taskIdsByFilter).map(([key, values]) => [key, values.size])), notification_ids: ids };
  });
}

async function markTaskBadgeNotificationsSeen(supabase, userId, notificationIds) {
  const ids = [...new Set((Array.isArray(notificationIds) ? notificationIds : []).filter(id => /^[0-9a-f-]{36}$/i.test(id)))].slice(0, 1000);
  if (!ids.length) return 0;
  const { data, error } = await supabase.rpc("gla_task_mark_task_badges_seen", { p_actor_id: userId, p_notification_ids: ids });
  if (error) throw error;
  return Number(data) || 0;
}

async function notifications(supabase, userId, limit = 40, now = new Date(), perf = null) {
  return timeRead(perf, "notifications_read", () => notificationsRead(supabase, userId, limit, now));
}

async function notificationsRead(supabase, userId, limit, now) {
  const pageSize = 200;
  const allowed = [];
  let offset = 0;
  while (allowed.length < limit) {
    const rows = await getPage(supabase.from("gla_task_notifications")
      .select("id,task_id,notification_type,details,created_at,read_at")
      .eq("recipient_id", userId).in("notification_type", ["assignment", "submission", "rework", "approval", "approval_delegation", "reassignment", "cancellation", "planning_change", "comment", "deadline_soon", "overdue"])
      .gte("created_at", notificationWindowStart(now)).order("created_at", { ascending: false }).order("id", { ascending: true }).range(offset, offset + pageSize - 1));
    if (!rows.length) break;
    const candidates = rows.filter(row => row.notification_type !== "deadline_soon" || row.details?.reminder_kind === "due_today");
    const taskIds = [...new Set(candidates.map(row => row.task_id).filter(Boolean))];
    const tasks = taskIds.length ? await getRows(supabase, "gla_tasks", supabase.from("gla_tasks")
      .select("id,assigned_to,task_giver_id,approver_id,status,submission_deadline").in("id", taskIds)) : [];
    const tasksById = new Map(tasks.map(task => [task.id, task]));
    for (const row of candidates) {
      const task = tasksById.get(row.task_id);
      if (["deadline_soon", "overdue"].includes(row.notification_type)) {
        if (!task || ["waiting_approval", "completed", "cancelled"].includes(task.status)) continue;
        const currentDeadline = Date.parse(task.submission_deadline);
        const notifiedDeadline = Date.parse(row.details?.deadline);
        if (Number.isFinite(currentDeadline) && Number.isFinite(notifiedDeadline) && currentDeadline !== notifiedDeadline) continue;
      }
      const roles = Array.isArray(row.details?.recipient_roles) ? row.details.recipient_roles : null;
      if (roles) {
        const allowedRoles = {
          assignment: ["assignee", "category_manager"],
          submission: ["approver", "task_giver", "admin_reviewer"],
          rework: ["assignee", "task_giver"],
          approval: ["assignee", "task_giver", "category_manager"],
          approval_delegation: ["new_reviewer", "former_reviewer", "assignee", "task_giver"],
          reassignment: ["assignee", "former_worker", "task_giver", "reviewer", "former_reviewer"],
          cancellation: ["assignee", "task_giver", "reviewer"],
          planning_change: ["assignee", "task_giver", "reviewer"],
          comment: ["assignee", "task_giver", "reviewer"],
          deadline_soon: ["assignee", "task_giver"],
          overdue: ["assignee", "task_giver"]
        }[row.notification_type] || [];
        if (roles.some(role => allowedRoles.includes(role))) allowed.push(row);
      } else if (task && (
        (row.notification_type === "assignment" && task.assigned_to === userId)
        || (row.notification_type === "submission" && (task.approver_id === userId || task.task_giver_id === userId))
        || (row.notification_type === "approval_delegation" && [task.approver_id, task.assigned_to, task.task_giver_id].includes(userId))
        || (["reassignment", "cancellation", "planning_change", "comment"].includes(row.notification_type) && [task.assigned_to, task.task_giver_id, task.approver_id].includes(userId))
        || (row.notification_type === "rework" && task.assigned_to === userId)
        || (["approval", "deadline_soon", "overdue"].includes(row.notification_type) && (task.assigned_to === userId || task.task_giver_id === userId))
      )) allowed.push(row);
      if (allowed.length >= limit) break;
    }
    if (rows.length < pageSize) break;
    offset += pageSize;
  }
  return allowed.slice(0, limit);
}

async function notificationHistory(supabase, userId, { dateFrom, dateTo, page = 1, pageSize = 50 } = {}) {
  const validDate = value => {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  };
  if (!validDate(dateFrom) || !validDate(dateTo) || dateTo < dateFrom) {
    throw Object.assign(new Error("Choose a valid notification history date range"), { status: 400 });
  }
  if (!Number.isInteger(page) || page < 1 || ![25, 50, 100].includes(pageSize)) {
    throw Object.assign(new Error("Invalid notification history page"), { status: 400 });
  }
  const startAt = new Date(`${dateFrom}T00:00:00+05:30`).toISOString();
  const endAt = new Date(Date.parse(`${dateTo}T00:00:00+05:30`) + 86400000 - 1).toISOString();
  const types = ["assignment", "submission", "rework", "approval", "approval_delegation", "reassignment", "cancellation", "planning_change", "comment", "deadline_soon", "overdue"];
  const countResult = await supabase.from("gla_task_notifications").select("id", { count: "exact", head: true })
    .eq("recipient_id", userId).in("notification_type", types).gte("created_at", startAt).lte("created_at", endAt);
  if (countResult.error) throw countResult.error;
  const total = Number(countResult.count) || 0;
  const { data, error } = await supabase.from("gla_task_notifications")
    .select("id,task_id,notification_type,details,created_at,read_at")
    .eq("recipient_id", userId).in("notification_type", types).gte("created_at", startAt).lte("created_at", endAt)
    .order("created_at", { ascending: false }).order("id", { ascending: true }).range((page - 1) * pageSize, page * pageSize - 1);
  if (error) throw error;
  return { data: data || [], total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
}

async function tabCues(supabase, userId, perf = null) {
  return timeRead(perf, "tab_cues_read", () => tabCuesRead(supabase, userId));
}

async function tabCuesRead(supabase, userId) {
  const rows = await getRows(supabase, "gla_task_notifications", supabase.from("gla_task_notifications")
    .select("task_id,notification_type,details")
    .eq("recipient_id", userId).in("notification_type", ["assignment", "reassignment", "submission", "approval_delegation"]).is("tab_seen_at", null));
  const taskIds = [...new Set(rows.map(row => row.task_id).filter(Boolean))];
  const tasks = taskIds.length ? await getRows(supabase, "gla_tasks", supabase.from("gla_tasks")
    .select("id,assigned_to,task_giver_id,approver_id,status").in("id", taskIds)) : [];
  const tasksById = new Map(tasks.map(task => [task.id, task]));
  const isAssigneeAssignment = row => {
    const task = tasksById.get(row.task_id);
    if (!task || task.assigned_to !== userId || ["completed", "cancelled"].includes(task.status)) return false;
    const roles = row.details?.recipient_roles;
    if (Array.isArray(roles)) return roles.includes("assignee");
    return row.notification_type === "reassignment" ? row.details?.change === "assigned" : true;
  };
  const isApproverSubmission = row => {
    const task = tasksById.get(row.task_id);
    if (!task || task.status !== "waiting_approval") return false;
    const roles = row.details?.recipient_roles;
    if (Array.isArray(roles)) return roles.includes("approver") || roles.includes("new_reviewer") || roles.includes("admin_reviewer");
    if (task.approver_id !== userId) return false;
    return ["submission", "approval_delegation"].includes(row.notification_type);
  };
  return {
    my_tasks: rows.some(row => ["assignment", "reassignment"].includes(row.notification_type) && isAssigneeAssignment(row)),
    to_approve: rows.some(row => ["submission", "approval_delegation"].includes(row.notification_type) && isApproverSubmission(row))
  };
}

async function markTabEventsSeen(supabase, userId, section, perf = null) {
  return timeRead(perf, "tab_cues_mark_seen", () => markTabEventsSeenWrite(supabase, userId, section));
}

async function markTabEventsSeenWrite(supabase, userId, section) {
  if (!["my_tasks", "to_approve"].includes(section)) throw Object.assign(new Error("Invalid GlaTask tab"), { status: 400 });
  const { data, error } = await supabase.rpc("gla_task_mark_tab_events_seen", { p_actor_id: userId, p_section: section });
  if (error) throw error;
  return Number(data) || 0;
}

async function markNotificationsRead(supabase, userId, notificationIds) {
  const ids = [...new Set((Array.isArray(notificationIds) ? notificationIds : []).filter(id => /^[0-9a-f-]{36}$/i.test(id)))].slice(0, 1000);
  if (!ids.length) return 0;
  const { data, error } = await supabase.rpc("gla_task_mark_notifications_read", { p_actor_id: userId, p_notification_ids: ids });
  if (error) throw error;
  return Number(data) || 0;
}

async function emitDueReminders(supabase) {
  const { data, error } = await supabase.rpc("gla_task_emit_due_reminders");
  if (error) throw error;
  return Number(data) || 0;
}

module.exports = { CATEGORIES, COMPLETED_TASK_TEAMS, isHttpUrl, displayName, trackPendingRead, getUser, getContext, myTasks, assignedByMe, completedTasks, teamOverview, taskDetail, workload, approvals, approvalCount, notifications, notificationHistory, tabCues, markTabEventsSeen, markNotificationsRead, taskBadges, markTaskBadgeNotificationsSeen, emitDueReminders, write };

const CATEGORIES = Object.freeze(["E-Commerce", "Performance", "Socials", "Operations", "Technology"]);
const GLA_TASK_ADMIN_ID = "7c78167a-0f1d-493a-abdc-d103eacfbb2d";
const TASK_SELECT = "id,created_at,updated_at,task_giver_id,assigned_to,approver_id,assignment_membership_id,category,task_name,task_link,submission_deadline,original_deadline_at,time_needed_minutes,original_time_needed_minutes,status,submitted_at,completed_at,cancelled_at,version,legacy_review_required";
const USER_SELECT = "id,employee_name,is_active,gla_task_role,gla_task_categories,gla_task_display_name";

function isHttpUrl(value, required = false) {
  if (!value) return !required;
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

async function getUser(supabase, id) {
  const { data, error } = await supabase.from("employee_users").select(USER_SELECT).eq("id", id).eq("is_active", true).maybeSingle();
  if (error) throw error;
  if (!data) throw Object.assign(new Error("Active employee account required"), { status: 401 });
  data.gla_task_role = ["EMPLOYEE", "MANAGER", "ADMIN"].includes(data.gla_task_role) ? data.gla_task_role : "EMPLOYEE";
  data.gla_task_categories = Array.isArray(data.gla_task_categories) ? data.gla_task_categories.filter(item => CATEGORIES.includes(item)) : [];
  return data;
}

async function getRows(supabase, table, query) {
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

async function getMemberships(supabase, column, id) {
  return getRows(supabase, "gla_task_manager_memberships", supabase.from("gla_task_manager_memberships")
    .select("id,manager_id,employee_id,team_key,source_division,source_team,category,is_active")
    .eq(column, id).eq("is_active", true));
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
  const users = await getRows(supabase, "employee_users", supabase.from("employee_users").select(USER_SELECT).in("id", ids));
  return new Map(users.map(user => [user.id, user]));
}

async function getContext(supabase, userId) {
  const [user, outgoing, incoming, approverUsers, activeMemberships, people] = await Promise.all([
    getUser(supabase, userId),
    getMemberships(supabase, "manager_id", userId),
    getMemberships(supabase, "employee_id", userId),
    getRows(supabase, "employee_users", supabase.from("employee_users").select(USER_SELECT).eq("is_active", true).in("gla_task_role", ["MANAGER", "ADMIN"])),
    getMemberships(supabase, "is_active", true),
    getRows(supabase, "employee_users", supabase.from("employee_users").select("id,employee_name,gla_task_display_name").eq("is_active", true).order("employee_name"))
  ]);
  const categories = user.gla_task_role === "ADMIN"
    ? [...CATEGORIES]
    : [...new Set([...(user.gla_task_role === "MANAGER" ? user.gla_task_categories : []), ...incoming.map(row => row.category)].filter(category => CATEGORIES.includes(category)))];
  const outgoingIds = new Set(outgoing.map(link => link.employee_id));
  const rosterRows = user.gla_task_role === "ADMIN"
    ? people
    : user.gla_task_role === "MANAGER"
      ? people.filter(row => outgoingIds.has(row.id))
      : [user];
  const peopleById = new Map(people.map(row => [row.id, { id: row.id, name: displayName(row) }]));
  const categoryPeople = Object.fromEntries(CATEGORIES.map(category => [category, []]));
  const categoryPeopleIds = Object.fromEntries(CATEGORIES.map(category => [category, new Set()]));
  for (const membership of activeMemberships) {
    if (!CATEGORIES.includes(membership.category) || categoryPeopleIds[membership.category].has(membership.employee_id)) continue;
    const person = peopleById.get(membership.employee_id);
    if (!person) continue;
    categoryPeopleIds[membership.category].add(membership.employee_id);
    categoryPeople[membership.category].push(person);
  }
  for (const rows of Object.values(categoryPeople)) rows.sort((a, b) => a.name.localeCompare(b.name));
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
  const recipients = rosterRows.map(row => ({ id: row.id, name: displayName(row) }));
  if (!recipients.some(row => row.id === user.id)) recipients.unshift({ id: user.id, name: displayName(user), self: true });
  const recipientCategories = {};
  if (user.gla_task_role === "ADMIN") {
    for (const row of recipients) recipientCategories[row.id] = [...CATEGORIES];
  } else if (user.gla_task_role === "MANAGER") {
    recipientCategories[user.id] = [...user.gla_task_categories];
    for (const row of outgoing) (recipientCategories[row.employee_id] ||= []).push(row.category);
  } else recipientCategories[user.id] = categories;
  return {
    user: { id: user.id, name: displayName(user), role: user.gla_task_role },
    categories,
    recipients,
    recipientCategories: Object.fromEntries(Object.entries(recipientCategories).map(([id, values]) => [id, [...new Set(values.filter(value => CATEGORIES.includes(value)))]])),
    people: people.map(row => ({ id: row.id, name: displayName(row) })),
    categoryPeople,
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

async function myTasks(supabase, userId, filter = {}) {
  const tasks = await getTasks(supabase, { assignedTo: userId, category: filter.category, status: filter.status });
  const [users, sessions] = await Promise.all([
    getUsersForTasks(supabase, tasks),
    tasks.length ? getRows(supabase, "gla_task_time_sessions", supabase.from("gla_task_time_sessions").select("task_id").eq("worker_id", userId).is("ended_at", null)) : []
  ]);
  const running = new Set(sessions.map(row => row.task_id));
  return tasks.map(row => ({
    ...taskName(row, users),
    timer_running: running.has(row.id),
    submission_on_time: row.submitted_at && row.submission_deadline ? Date.parse(row.submitted_at) <= Date.parse(row.submission_deadline) : null
  }));
}

async function teamOverview(supabase, userId, filters = {}) {
  const viewer = await getUser(supabase, userId);
  if (filters.category && !CATEGORIES.includes(filters.category)) throw Object.assign(new Error("Invalid category filter"), { status: 400 });
  if (filters.status && !["not_started", "in_progress", "waiting_approval", "needs_changes", "completed", "cancelled"].includes(filters.status)) throw Object.assign(new Error("Invalid status filter"), { status: 400 });
  if (filters.person && !/^[0-9a-f-]{36}$/i.test(filters.person)) throw Object.assign(new Error("Invalid person filter"), { status: 400 });
  const tasks = await getTasks(supabase, filters);
  const users = await getUsersForTasks(supabase, tasks);
  return tasks.map(row => {
    const named = taskName(row, users);
    const canSeeDetails = viewer.gla_task_role === "ADMIN" || [row.task_giver_id, row.assigned_to, row.approver_id].includes(userId);
    return {
      id: named.id,
      created_at: named.created_at,
      category: named.category,
      task_name: named.task_name,
      task_giver_name: named.task_giver_name,
      assigned_to_name: named.assigned_to_name,
      status: named.status,
      submission_deadline: named.submission_deadline,
      submission_on_time: named.submitted_at && named.submission_deadline ? Date.parse(named.submitted_at) <= Date.parse(named.submission_deadline) : null,
      time_needed_minutes: named.time_needed_minutes,
      task_link_private: !canSeeDetails,
      ...(canSeeDetails ? { task_link: named.task_link } : {})
    };
  });
}

async function taskDetail(supabase, userId, taskId) {
  const viewer = await getUser(supabase, userId);
  const { data: task, error } = await supabase.from("gla_tasks").select(TASK_SELECT).eq("id", taskId).maybeSingle();
  if (error) throw error;
  if (!task) throw Object.assign(new Error("Task not found"), { status: 404 });
  if (viewer.gla_task_role !== "ADMIN" && ![task.task_giver_id, task.assigned_to, task.approver_id].includes(userId)) throw Object.assign(new Error("Task participant access required"), { status: 403 });
  const [baseUsers, sessions, submissions, events] = await Promise.all([
    getUsersForTasks(supabase, [task]),
    getRows(supabase, "gla_task_time_sessions", supabase.from("gla_task_time_sessions").select("id,worker_id,started_at,ended_at,correction_reason,corrected_by").eq("task_id", taskId).order("started_at")),
    getRows(supabase, "gla_task_submissions", supabase.from("gla_task_submissions").select("id,version,execution_link,submitted_by,submitted_at,decision,reviewed_by,reviewed_at,feedback").eq("task_id", taskId).order("version")),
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
    sessions: timerVisible ? sessions.map(session => ({ ...session, worker_name: displayName(users.get(session.worker_id)), actual_seconds: Math.max(0, ((session.ended_at ? Date.parse(session.ended_at) : Date.now()) - Date.parse(session.started_at)) / 1000) })) : [],
    submissions,
    events: events.map(event => ({ ...event, actor_name: displayName(users.get(event.actor_id)) })),
    actual_seconds: totalSeconds === null ? null : Math.round(totalSeconds)
  };
}

async function workload(supabase, userId) {
  const user = await getUser(supabase, userId);
  let visibleIds = [];
  if (user.gla_task_role === "ADMIN") {
    const people = await getRows(supabase, "employee_users", supabase.from("employee_users").select("id").eq("is_active", true));
    visibleIds = people.map(row => row.id);
  } else if (user.gla_task_role === "MANAGER") {
    const links = await getMemberships(supabase, "manager_id", userId);
    visibleIds = [...new Set([userId, ...links.map(row => row.employee_id)])];
  } else visibleIds = [userId];
  if (!visibleIds.length) return [];
  const tasks = await getRows(supabase, "gla_tasks", supabase.from("gla_tasks").select(TASK_SELECT).in("assigned_to", visibleIds).order("submission_deadline"));
  const users = await getUsersForTasks(supabase, tasks);
  const sessions = tasks.length ? await getRows(supabase, "gla_task_time_sessions", supabase.from("gla_task_time_sessions").select("task_id,worker_id,started_at,ended_at").in("task_id", tasks.map(task => task.id))) : [];
  const sessionsByTask = new Map();
  const missingWorkerIds = [...new Set(sessions.map(row => row.worker_id).filter(id => id && !users.has(id)))];
  if (missingWorkerIds.length) {
    const workers = await getRows(supabase, "employee_users", supabase.from("employee_users").select(USER_SELECT).in("id", missingWorkerIds));
    for (const worker of workers) users.set(worker.id, worker);
  }
  for (const session of sessions) {
    const seconds = Math.max(0, ((session.ended_at ? Date.parse(session.ended_at) : Date.now()) - Date.parse(session.started_at)) / 1000);
    if (!sessionsByTask.has(session.task_id)) sessionsByTask.set(session.task_id, { seconds: 0, completedSeconds: 0, runningSession: null, workers: new Map() });
    const group = sessionsByTask.get(session.task_id);
    group.seconds += seconds;
    if (session.ended_at) group.completedSeconds += seconds;
    else if (!group.runningSession) group.runningSession = session;
    if (!group.workers.has(session.worker_id)) group.workers.set(session.worker_id, { seconds: 0, completedSeconds: 0, runningSession: null });
    const worker = group.workers.get(session.worker_id);
    worker.seconds += seconds;
    if (session.ended_at) worker.completedSeconds += seconds;
    else if (!worker.runningSession) worker.runningSession = session;
  }
  const now = Date.now();
  return tasks.map(task => {
    const timerVisible = user.gla_task_role === "ADMIN" || (user.gla_task_role === "MANAGER" && task.task_giver_id === userId);
    const group = sessionsByTask.get(task.id) || { seconds: 0, completedSeconds: 0, runningSession: null, workers: new Map() };
    const runningSession = group.runningSession;
    const actualSeconds = Math.round(group.seconds);
    const proposedMinutes = Number(task.original_time_needed_minutes);
    const efficiencyPercent = timerVisible && task.status === "completed" && Number.isFinite(proposedMinutes) && proposedMinutes > 0 && actualSeconds > 0
      ? Math.round((proposedMinutes * 60 / actualSeconds) * 1000) / 10
      : null;
    return {
      id: task.id,
      assigned_to: task.assigned_to,
      assigned_to_name: displayName(users.get(task.assigned_to)),
      task_name: task.task_name,
      category: task.category,
      status: task.status,
      submission_deadline: task.submission_deadline,
      time_needed_minutes: task.time_needed_minutes,
      ...(timerVisible && task.status === "completed" ? { efficiency_percent: efficiencyPercent } : {}),
      timer_visible: timerVisible,
      timer_running: timerVisible && !!runningSession,
      timer_started_at: timerVisible ? runningSession?.started_at || null : null,
      timer_base_seconds: timerVisible ? Math.round(group.completedSeconds) : null,
      actual_seconds: timerVisible ? actualSeconds : null,
      effort_by_worker: timerVisible ? [...group.workers].map(([workerId, worker]) => {
        return {
          worker_id: workerId,
          worker_name: displayName(users.get(workerId)),
          actual_seconds: Math.round(worker.seconds),
          timer_running: !!worker.runningSession,
          timer_started_at: worker.runningSession?.started_at || null,
          timer_base_seconds: Math.round(worker.completedSeconds)
        };
      }) : [],
      overdue: !["completed", "cancelled", "waiting_approval"].includes(task.status) && task.submission_deadline && Date.parse(task.submission_deadline) < now
    };
  });
}

async function approvals(supabase, userId) {
  const user = await getUser(supabase, userId);
  const tasks = await getTasks(supabase, { status: "waiting_approval", ...(user.gla_task_role === "ADMIN" ? {} : { approver: userId }) });
  if (!tasks.length) return [];
  const [users, submissions] = await Promise.all([
    getUsersForTasks(supabase, tasks),
    getRows(supabase, "gla_task_submissions", supabase.from("gla_task_submissions")
      .select("task_id,id,version,execution_link,submitted_by,submitted_at,decision,reviewed_by,reviewed_at,feedback")
      .in("task_id", tasks.map(row => row.id)).order("version", { ascending: false }))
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

async function notifications(supabase, userId, limit = 40, now = new Date()) {
  const pageSize = 200;
  const allowed = [];
  let offset = 0;
  while (allowed.length < limit) {
    const rows = await getRows(supabase, "gla_task_notifications", supabase.from("gla_task_notifications")
      .select("id,task_id,notification_type,details,created_at,read_at")
      .eq("recipient_id", userId).in("notification_type", ["assignment", "submission", "rework", "approval", "deadline_soon", "overdue"])
      .gte("created_at", notificationWindowStart(now)).order("created_at", { ascending: false }).range(offset, offset + pageSize - 1));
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
          assignment: ["assignee", "task_giver"],
          submission: ["approver", "task_giver"],
          rework: ["assignee"],
          approval: ["assignee", "task_giver"],
          deadline_soon: ["assignee", "task_giver"],
          overdue: ["assignee", "task_giver"]
        }[row.notification_type] || [];
        if (roles.some(role => allowedRoles.includes(role))) allowed.push(row);
      } else if (task && (
        (row.notification_type === "assignment" && (task.assigned_to === userId || task.task_giver_id === userId))
        || (row.notification_type === "submission" && (task.approver_id === userId || task.task_giver_id === userId))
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

async function tabCues(supabase, userId) {
  const rows = await getRows(supabase, "gla_task_notifications", supabase.from("gla_task_notifications")
    .select("task_id,notification_type,details")
    .eq("recipient_id", userId).in("notification_type", ["assignment", "reassignment", "submission"]).is("tab_seen_at", null));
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
    if (!task || task.approver_id !== userId || task.status !== "waiting_approval") return false;
    const roles = row.details?.recipient_roles;
    if (Array.isArray(roles)) return roles.includes("approver");
    return true;
  };
  return {
    my_tasks: rows.some(row => ["assignment", "reassignment"].includes(row.notification_type) && isAssigneeAssignment(row)),
    to_approve: rows.some(row => row.notification_type === "submission" && isApproverSubmission(row))
  };
}

async function markTabEventsSeen(supabase, userId, section) {
  if (!["my_tasks", "to_approve"].includes(section)) throw Object.assign(new Error("Invalid GlaTask tab"), { status: 400 });
  const { data, error } = await supabase.rpc("gla_task_mark_tab_events_seen", { p_actor_id: userId, p_section: section });
  if (error) throw error;
  return Number(data) || 0;
}

async function markNotificationsRead(supabase, userId, notificationIds) {
  const ids = [...new Set((Array.isArray(notificationIds) ? notificationIds : []).filter(id => /^[0-9a-f-]{36}$/i.test(id)))].slice(0, 100);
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

module.exports = { CATEGORIES, isHttpUrl, displayName, getUser, getContext, myTasks, teamOverview, taskDetail, workload, approvals, notifications, tabCues, markTabEventsSeen, markNotificationsRead, emitDueReminders, write };

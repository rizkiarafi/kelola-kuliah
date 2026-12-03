const TOKEN_STORAGE_KEY = 'kelola_kuliah_admin_token';
const USER_STORAGE_KEY = 'kelola_kuliah_admin_user';
const AUTH_META_STORAGE_KEY = 'kelola_kuliah_auth_meta';

export function getStoredAuth() {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  const username = localStorage.getItem(USER_STORAGE_KEY);
  if (!token) return null;

  let meta = {};
  try {
    const rawMeta = localStorage.getItem(AUTH_META_STORAGE_KEY);
    if (rawMeta) {
      meta = JSON.parse(rawMeta) || {};
    }
  } catch {
    meta = {};
  }

  return {
    token,
    username: username || 'admin',
    role: meta.role || 'admin',
    pjId: meta.pjId ?? null,
    courseId: meta.courseId ?? null,
    courseName: meta.courseName ?? null,
    fullName: meta.fullName ?? null,
  };
}

export function saveStoredAuth(authPayloadOrToken, usernameArg) {
  if (authPayloadOrToken && typeof authPayloadOrToken === 'object') {
    const {
      token,
      username = 'admin',
      role = 'admin',
      pjId = null,
      courseId = null,
      courseName = null,
      fullName = null,
    } = authPayloadOrToken;

    localStorage.setItem(TOKEN_STORAGE_KEY, token);
    localStorage.setItem(USER_STORAGE_KEY, username || 'admin');
    try {
      localStorage.setItem(
        AUTH_META_STORAGE_KEY,
        JSON.stringify({ role, pjId, courseId, courseName, fullName })
      );
    } catch {
      // Ignore storage quota errors
    }
    return;
  }

  localStorage.setItem(TOKEN_STORAGE_KEY, authPayloadOrToken);
  localStorage.setItem(USER_STORAGE_KEY, usernameArg || 'admin');
  try {
    localStorage.setItem(
      AUTH_META_STORAGE_KEY,
      JSON.stringify({ role: 'admin', pjId: null, courseId: null, courseName: null, fullName: 'Admin' })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStoredAuth() {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  localStorage.removeItem(USER_STORAGE_KEY);
  localStorage.removeItem(AUTH_META_STORAGE_KEY);
}

async function request(path, options = {}) {
  const auth = getStoredAuth();
  const headers = { ...(options.headers || {}) };
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (auth?.token && !headers.Authorization) {
    headers.Authorization = `Bearer ${auth.token}`;
  }

  const res = await fetch(`/api${path}`, {
    cache: 'no-store',
    ...options,
    headers,
  });

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!res.ok) {
    const message =
      (data && typeof data === 'object' && (data.detail || data.message)) ||
      `Permintaan gagal (${res.status})`;
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  login: (username, password) =>
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  verifyAuth: () => request('/auth/verify'),
  getCourses: () => request('/courses'),
  createCourse: (payload) =>
    request('/courses', { method: 'POST', body: JSON.stringify(payload) }),
  updateCourse: (id, payload) =>
    request(`/courses/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteCourse: (id) => request(`/courses/${id}`, { method: 'DELETE' }),
  getGdriveLinks: ({ courseId } = {}) => {
    const params = new URLSearchParams();
    if (courseId) params.set('course_id', String(courseId));
    const qs = params.toString();
    return request(`/gdrive-links${qs ? `?${qs}` : ''}`);
  },
  createCourseGdriveLink: (courseId, payload) =>
    request(`/courses/${courseId}/gdrive-links`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateCourseGdriveLink: (courseId, linkId, payload) =>
    request(`/courses/${courseId}/gdrive-links/${linkId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteCourseGdriveLink: (courseId, linkId) =>
    request(`/courses/${courseId}/gdrive-links/${linkId}`, { method: 'DELETE' }),
  getPjAccounts: () => request('/pj-accounts'),
  createPjAccount: (payload) =>
    request('/pj-accounts', { method: 'POST', body: JSON.stringify(payload) }),
  updatePjAccount: (id, payload) =>
    request(`/pj-accounts/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deletePjAccount: (id) => request(`/pj-accounts/${id}`, { method: 'DELETE' }),
  getTasks: ({ courseId, week } = {}) => {
    const params = new URLSearchParams();
    if (courseId) params.set('course_id', String(courseId));
    if (week) params.set('week', String(week));
    const qs = params.toString();
    return request(`/tasks${qs ? `?${qs}` : ''}`);
  },
  createTask: (payload) =>
    request('/tasks', { method: 'POST', body: JSON.stringify(payload) }),
  updateTask: (id, payload) =>
    request(`/tasks/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteTask: (id) => request(`/tasks/${id}`, { method: 'DELETE' }),
  uploadImages: (files) => {
    const formData = new FormData();
    for (const file of files) {
      formData.append('files', file);
    }
    return request('/upload', { method: 'POST', body: formData });
  },
  getSchedule: (classCode = '1IA06') => {
    const params = new URLSearchParams();
    if (classCode) params.set('class_code', classCode);
    const qs = params.toString();
    return request(`/schedule${qs ? `?${qs}` : ''}`);
  },
  syncSchedule: ({ force = false, classCode = '1IA06' } = {}) =>
    request('/schedule/sync', {
      method: 'POST',
      body: JSON.stringify({ class_code: classCode, force }),
    }),
};

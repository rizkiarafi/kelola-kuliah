const TOKEN_STORAGE_KEY = 'kelola_kuliah_admin_token';
const USER_STORAGE_KEY = 'kelola_kuliah_admin_user';

export function getStoredAuth() {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  const username = localStorage.getItem(USER_STORAGE_KEY);
  if (!token) return null;
  return { token, username: username || 'admin' };
}

export function saveStoredAuth(token, username) {
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
  localStorage.setItem(USER_STORAGE_KEY, username || 'admin');
}

export function clearStoredAuth() {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  localStorage.removeItem(USER_STORAGE_KEY);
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
};

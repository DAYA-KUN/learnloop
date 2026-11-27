const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000/api";

export type User = {
  id: number;
  email: string;
  full_name: string;
  role: "admin" | "teacher" | "student";
  institution_id: number;
  student_code?: string | null;
  is_active: boolean;
};

export type AuthResponse = {
  access_token: string;
  token_type: string;
  user: User;
};

function authHeaders(token?: string | null): HeadersInit {
  const headers: HeadersInit = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

async function request<T>(path: string, options: RequestInit = {}, token?: string | null): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { ...authHeaders(token), ...(options.headers || {}) },
    cache: "no-store",
  });
  if (!res.ok) {
    let detail = "Request failed";
    try {
      const body = await res.json();
      detail = body.detail || detail;
    } catch {
      /* ignore */
    }
    throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  login: (email: string, password: string) =>
    request<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  registerInstitution: (payload: {
    institution_name: string;
    admin_full_name: string;
    admin_email: string;
    password: string;
  }) =>
    request<AuthResponse>("/auth/register-institution", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  me: (token: string) => request<User>("/auth/me", {}, token),
  teacherOverview: (token: string, range = "7d") =>
    request<any>(`/analytics/teacher/overview?range=${range}`, {}, token),
  topicAnalytics: (token: string) => request<any[]>("/analytics/topics", {}, token),
  students: (token: string, params: Record<string, string> = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request<any[]>(`/students${qs ? `?${qs}` : ""}`, {}, token);
  },
  studentDetail: (token: string, id: number) => request<any>(`/students/${id}`, {}, token),
  inviteStudent: (token: string, payload: any) =>
    request<any>("/students/invite", { method: "POST", body: JSON.stringify(payload) }, token),
  bulkImport: (token: string, payload: any) =>
    request<any>("/students/bulk-import", { method: "POST", body: JSON.stringify(payload) }, token),
  classes: (token: string) => request<any[]>("/classes", {}, token),
  createClass: (token: string, payload: { name: string; description?: string }) =>
    request<any>("/classes", { method: "POST", body: JSON.stringify(payload) }, token),
  videos: (token: string) => request<any[]>("/videos", {}, token),
  video: (token: string, id: number) => request<any>(`/videos/${id}`, {}, token),
  processVideo: (token: string, payload: any) =>
    request<any>("/videos/process", { method: "POST", body: JSON.stringify(payload) }, token),
  assignments: (token: string) => request<any[]>("/videos/assignments/list", {}, token),
  createAssignment: (token: string, payload: any) =>
    request<any>("/videos/assignments", { method: "POST", body: JSON.stringify(payload) }, token),
  adminOverview: (token: string) => request<any>("/admin/overview", {}, token),
  adminUsers: (token: string) => request<any[]>("/admin/users", {}, token),
  createTeacher: (token: string, payload: any) =>
    request<any>("/admin/teachers", { method: "POST", body: JSON.stringify(payload) }, token),
  setActivation: (token: string, userId: number, is_active: boolean) =>
    request<any>(`/admin/users/${userId}/activation?is_active=${is_active}`, { method: "PATCH" }, token),
  updateSubscription: (token: string, plan: string, status = "active") =>
    request<any>(`/admin/subscription?plan=${encodeURIComponent(plan)}&status=${status}`, { method: "PATCH" }, token),
  learningProfile: (token: string) => request<any>("/learning/profile/me", {}, token),
  getLearningPolicy: (token: string) => request<any>("/admin/learning-policy", {}, token),
  updateLearningPolicy: (token: string, payload: any) =>
    request<any>("/admin/learning-policy", { method: "PUT", body: JSON.stringify(payload) }, token),
  addTeacherQuestion: (token: string, payload: any) =>
    request<any>("/videos/teacher-questions", { method: "POST", body: JSON.stringify(payload) }, token),
  addTeacherQuestionsBulk: (token: string, payload: any) =>
    request<any>(
      "/videos/teacher-questions/bulk",
      { method: "POST", body: JSON.stringify(payload) },
      token
    ),
};
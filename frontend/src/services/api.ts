import axios from 'axios';

const api = axios.create({
    baseURL: '/api',
});

api.interceptors.request.use((config) => {
    const token = localStorage.getItem('token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

api.interceptors.response.use(
    (response) => response,
    (error) => {
        const status = error?.response?.status;
        const requestUrl = String(error?.config?.url || '');
        const isAuthLogin = requestUrl.includes('/auth/login');
        const isLoginPage = window.location.pathname === '/login';

        if (status === 401 && !isAuthLogin && !isLoginPage) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            window.location.href = '/login';
        }

        return Promise.reject(error);
    }
);

export type KeyStatus = 'ACTIVE' | 'INACTIVE' | 'EXPIRED';

export interface SessionUser {
    id: number;
    username: string;
    role: 'ADMIN' | 'DEV' | 'AUDITOR' | 'OPERATOR';
}

export interface SecretKeyItem {
    id: number;
    name: string;
    type: string;
    description?: string | null;
    status: KeyStatus;
    expiresAt?: string | null;
    createdAt: string;
    updatedAt: string;
    creator: { username: string };
    isExpired: boolean;
    isExpiringSoon: boolean;
}

export interface KeyOverview {
    totalKeys: number;
    activeKeys: number;
    inactiveKeys: number;
    expiredKeys: number;
    expiringSoon: number;
    createdLast7Days: number;
    byType: Record<string, number>;
}

export interface AdminOverview {
    usersCount: number;
    keysCount: number;
    activeKeys: number;
    inactiveKeys: number;
    expiredKeys: number;
    logsLast24h: number;
    pendingAccessRequests: number;
    roleDistribution: Record<string, number>;
    actionDistributionLast7Days: Record<string, number>;
}

export interface AdminUserItem {
    id: number;
    username: string;
    role: SessionUser['role'];
    createdAt: string;
    updatedAt: string;
    _count: {
        keys: number;
        auditLogs: number;
    };
    lastAction: null | {
        action: string;
        timestamp: string;
    };
}

export interface AdminRisks {
    expiredKeys: Array<{ id: number; name: string; type: string; status: string; expiresAt: string | null; updatedAt: string }>;
    expiringSoonKeys: Array<{ id: number; name: string; type: string; status: string; expiresAt: string | null }>;
    inactiveKeys: Array<{ id: number; name: string; type: string; updatedAt: string }>;
    topAccessedKeys: Array<{ keyId: number; keyName: string; type: string; accessCount: number }>;
}

export type AccessRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface AccessRequestItem {
    id: number;
    status: AccessRequestStatus;
    reason?: string | null;
    reviewNote?: string | null;
    approvedUntil?: string | null;
    createdAt: string;
    updatedAt: string;
    key: {
        id: number;
        name: string;
        type: string;
    };
    requester?: {
        id: number;
        username: string;
        role: SessionUser['role'];
    };
    reviewer?: {
        id: number;
        username: string;
    } | null;
}

export const authApi = {
    login: (data: any) => api.post('/auth/login', data),
    register: (data: any) => api.post('/auth/register', data),
};

export const keyApi = {
    list: (params?: Record<string, unknown>) => api.get<SecretKeyItem[]>('/keys', { params }),
    overview: () => api.get<KeyOverview>('/keys/overview'),
    get: (id: number) => api.get(`/keys/${id}`),
    create: (data: any) => api.post('/keys', data),
    update: (id: number, data: any) => api.put(`/keys/${id}`, data),
    rotate: (id: number, data: any) => api.post(`/keys/${id}/rotate`, data),
    history: (id: number) => api.get(`/keys/${id}/history`),
    delete: (id: number) => api.delete(`/keys/${id}`),
};

export const logApi = {
    list: (params?: Record<string, unknown>) => api.get('/logs', { params }),
};

export const adminApi = {
    overview: () => api.get<AdminOverview>('/admin/overview'),
    runtime: () => api.get('/admin/runtime'),
    risks: () => api.get<AdminRisks>('/admin/risks'),
    users: (params?: Record<string, unknown>) => api.get<AdminUserItem[]>('/admin/users', { params }),
    createUser: (data: { username: string; password: string; role: SessionUser['role'] }) => api.post('/admin/users', data),
    updateUserRole: (id: number, role: SessionUser['role']) => api.patch(`/admin/users/${id}/role`, { role }),
    resetUserPassword: (id: number, newPassword: string) => api.post(`/admin/users/${id}/reset-password`, { newPassword }),
};

export const accessApi = {
    create: (data: { keyId: number; reason?: string }) => api.post('/access-requests', data),
    mine: () => api.get<AccessRequestItem[]>('/access-requests/mine'),
    pending: () => api.get<AccessRequestItem[]>('/access-requests/pending'),
    all: (params?: Record<string, unknown>) => api.get<AccessRequestItem[]>('/access-requests/all', { params }),
    review: (id: number, data: { status: 'APPROVED' | 'REJECTED'; reviewNote?: string; approvedHours?: number }) =>
        api.patch(`/access-requests/${id}/review`, data),
};

export const getStoredUser = (): SessionUser | null => {
    const raw = localStorage.getItem('user');
    if (!raw) return null;
    try {
        return JSON.parse(raw) as SessionUser;
    } catch {
        return null;
    }
};

export default api;

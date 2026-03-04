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

export const authApi = {
    login: (data: any) => api.post('/auth/login', data),
    register: (data: any) => api.post('/auth/register', data),
};

export const keyApi = {
    list: () => api.get('/keys'),
    get: (id: number) => api.get(`/keys/${id}`),
    create: (data: any) => api.post('/keys', data),
    delete: (id: number) => api.delete(`/keys/${id}`),
};

export const logApi = {
    list: (params: any) => api.get('/logs', { params }),
};

export default api;

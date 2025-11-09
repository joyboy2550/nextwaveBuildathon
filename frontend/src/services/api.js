import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

const api = axios.create({
  baseURL: API_URL,
});

// Add token to requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle errors consistently
api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Handle 401 unauthorized - token expired or invalid
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      // Redirect to login if not already there
      if (window.location.pathname !== '/login') {
        window.location.reload();
      }
    }
    return Promise.reject(error);
  }
);

// Authentication API
export const authAPI = {
  register: (
    email, 
    password, 
    firstName = '', 
    lastName = '',
    skills = undefined,
    preferredDomains = undefined,
    preferredTypes = undefined,
    preferredLocations = undefined,
    remoteOnly = undefined,
    careerGoals = undefined
  ) => {
    const payload = { email, password };
    // Only include firstName/lastName if they're not empty
    if (firstName && firstName.trim()) payload.firstName = firstName.trim();
    if (lastName && lastName.trim()) payload.lastName = lastName.trim();
    if (skills) payload.skills = skills;
    if (preferredDomains) payload.preferredDomains = preferredDomains;
    if (preferredTypes) payload.preferredTypes = preferredTypes;
    if (preferredLocations) payload.preferredLocations = preferredLocations;
    if (remoteOnly !== undefined) payload.remoteOnly = remoteOnly;
    if (careerGoals) payload.careerGoals = careerGoals;
    return api.post('/auth/register', payload);
  },

  login: (email, password) =>
    api.post('/auth/login', { email, password }),

  logout: () =>
    api.post('/auth/logout'),

  getProfile: () =>
    api.get('/auth/profile'),

  updateProfile: (data) =>
    api.put('/auth/profile', data),

  updatePreferences: (preferences) =>
    api.put('/auth/preferences', preferences),
};

// Opportunities API
export const opportunitiesAPI = {
  getAll: (filters, limit = 20, skip = 0) => {
    const params = {
      ...filters,
      limit,
      skip,
    };
    return api.get('/opportunities', { params });
  },

  search: (query) =>
    api.post('/opportunities/search', { query }),

  semanticSearch: (query, limit = 10) =>
    api.post('/opportunities/semantic-search', { query, limit }),

  getRecommendations: (limit = 20) =>
    api.get('/opportunities/recommendations', { params: { limit } }),

  getById: (id) =>
    api.get(`/opportunities/${id}`),

  create: (data) =>
    api.post('/opportunities', data),

  update: (id, data) =>
    api.put(`/opportunities/${id}`, data),

  delete: (id) =>
    api.delete(`/opportunities/${id}`),
};

// Bookmarks API (updated for authenticated endpoints)
export const bookmarksAPI = {
  getMyBookmarks: (limit = 20, skip = 0) =>
    api.get('/bookmarks/my-bookmarks', { params: { limit, skip } }),

  isBookmarked: (opportunityId) =>
    api.get(`/bookmarks/check/${opportunityId}`),
  
  checkBatch: (opportunityIds) =>
    api.post('/bookmarks/check-batch', { opportunityIds }),

  add: (opportunityId, notes = '', tags = []) =>
    api.post('/bookmarks', { opportunityId, notes, tags }),

  remove: (opportunityId) =>
    api.delete(`/bookmarks/${opportunityId}`),
};

// Scrapers API
export const scrapersAPI = {
  getStatus: () => api.get('/scrapers/status'),
  
  getStats: (days = 7) =>
    api.get('/scrapers/stats', { params: { days } }),
  
  getLogs: (page = 1, limit = 20, source = null) => {
    const params = { page, limit };
    if (source) params.source = source;
    return api.get('/scrapers/logs', { params });
  },
  
  runAll: () => api.post('/scrapers/run'),
  
  runScraper: (source) => api.post(`/scrapers/run/${source}`),
  
  getQueueStats: () => api.get('/scrapers/queue-stats'),
};

// Chat API
export const chatAPI = {
  sendMessage: (message, conversationHistory = []) =>
    api.post('/chat', { message, conversationHistory }),
};

export default api;
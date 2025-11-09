import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useStore = create(
  persist(
    (set) => ({
      // Authentication state
      user: null,
      token: localStorage.getItem('token') || null,
      isAuthenticated: !!localStorage.getItem('token'),
      authLoading: false,
      authError: null,

      // Opportunities state
      opportunities: [],
      total: 0,
      loading: false,
      error: null,

      // Filters state
      filters: {
        type: '',
        domain: '',
        location: '',
        remote: false,
      },

      // Search state
      searchQuery: '',

      // Bookmarks state
      bookmarks: [],
      bookmarkedIds: new Set(),

      // Legacy user state (for backwards compatibility)
      userId: localStorage.getItem('userId') || `user_${Date.now()}`,

      // Auth Actions
      setUser: (user) => set({ user, isAuthenticated: !!user }),

      setToken: (token) => {
        if (token) {
          localStorage.setItem('token', token);
        } else {
          localStorage.removeItem('token');
        }
        set({ token, isAuthenticated: !!token });
      },

      setAuthLoading: (loading) => set({ authLoading: loading }),

      setAuthError: (error) => set({ authError: error }),

      logout: () => {
        localStorage.removeItem('token');
        localStorage.removeItem('userId');
        set({ user: null, token: null, isAuthenticated: false, bookmarks: [], bookmarkedIds: new Set() });
      },

      // Opportunities Actions
      setOpportunities: (opportunities, total) =>
        set({ opportunities, total }),

      setLoading: (loading) => set({ loading }),

      setError: (error) => set({ error }),

      setFilters: (filters) =>
        set((state) => ({
          filters: { ...state.filters, ...filters },
        })),

      resetFilters: () =>
        set({
          filters: {
            type: '',
            domain: '',
            location: '',
            remote: false,
          },
        }),

      setSearchQuery: (searchQuery) => set({ searchQuery }),

      // Bookmarks Actions
      setBookmarks: (bookmarks) => {
        const ids = new Set(bookmarks.map((b) => b.opportunityId._id || b.opportunityId));
        set({ bookmarks, bookmarkedIds: ids });
      },

      addBookmark: (opportunityId) =>
        set((state) => ({
          bookmarkedIds: new Set([...state.bookmarkedIds, opportunityId]),
        })),

      removeBookmark: (opportunityId) =>
        set((state) => {
          const newIds = new Set(state.bookmarkedIds);
          newIds.delete(opportunityId);
          return { bookmarkedIds: newIds };
        }),

      isBookmarked: (opportunityId) =>
        (state) => state.bookmarkedIds.has(opportunityId),

      // Legacy userId action
      saveUserId: (userId) => {
        localStorage.setItem('userId', userId);
        set({ userId });
      },
    }),
    {
      name: 'opportune-ai-storage',
      partialize: (state) => ({
        filters: state.filters,
        searchQuery: state.searchQuery,
      }),
    }
  )
);
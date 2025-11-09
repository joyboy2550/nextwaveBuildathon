import React, { useEffect } from 'react';
import { useStore } from '../store/useStore';
import OpportunityCard from '../components/OpportunityCard';
import { bookmarksAPI } from '../services/api';

export default function BookmarksPage({ onBack }) {
  const { bookmarks, setBookmarks, loading, setLoading } = useStore();

  useEffect(() => {
    const loadBookmarks = async () => {
      setLoading(true);
      try {
        const response = await bookmarksAPI.getMyBookmarks(50, 0);
        setBookmarks(response.data.bookmarks);
      } catch (error) {
        const errorMsg = error.response?.data?.error?.message || error.message || 'Failed to load bookmarks';
        console.error('Failed to load bookmarks:', error);
        // Could show error toast here
      } finally {
        setLoading(false);
      }
    };

    loadBookmarks();
  }, []);

  if (loading) {
    return (
      <div className="container">
        <button onClick={onBack} className="btn btn-secondary mb-4">
          ← Back
        </button>
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin">
            <div className="w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full"></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      <button onClick={onBack} className="btn btn-secondary mb-4">
        ← Back
      </button>

      <h2 className="text-2xl font-bold mb-6">My Bookmarks</h2>

      {bookmarks && bookmarks.length > 0 ? (
        <div className="grid gap-4">
          {bookmarks.map((bookmark) => {
            // Handle both populated and unpopulated bookmark structures
            const opportunity = bookmark.opportunityId && typeof bookmark.opportunityId === 'object' 
              ? bookmark.opportunityId 
              : { _id: bookmark.opportunityId };
            return (
              <OpportunityCard
                key={bookmark._id}
                opportunity={opportunity}
              />
            );
          })}
        </div>
      ) : (
        <div className="card bg-gray-50 text-center py-12">
          <p className="text-gray-600">No bookmarks yet. Start bookmarking opportunities!</p>
        </div>
      )}
    </div>
  );
}
import React, { useEffect } from 'react';
import { useStore } from '../store/useStore';
import OpportunityCard from './OpportunityCard';
import { bookmarksAPI } from '../services/api';

export default function OpportunitiesList() {
  const { opportunities, loading, error, total, isAuthenticated, addBookmark, removeBookmark } = useStore();

  // Batch check bookmarks when opportunities load
  useEffect(() => {
    if (isAuthenticated && opportunities && opportunities.length > 0) {
      const checkBookmarksBatch = async () => {
        try {
          const opportunityIds = opportunities.map(opp => opp._id);
          const response = await bookmarksAPI.checkBatch(opportunityIds);
          const bookmarks = response.data.bookmarks || {};
          
          // Update store with bookmark statuses
          Object.entries(bookmarks).forEach(([id, isBookmarked]) => {
            if (isBookmarked) {
              addBookmark(id);
            } else {
              removeBookmark(id);
            }
          });
        } catch (error) {
          // Silently fail - individual cards can still check
          console.error('Failed to batch check bookmarks:', error);
        }
      };

      checkBookmarksBatch();
    }
  }, [opportunities, isAuthenticated, addBookmark, removeBookmark]);

  if (error) {
    return (
      <div className="card bg-red-50 border-red-200">
        <p className="text-red-800">❌ {error}</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin">
          <div className="w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full"></div>
        </div>
      </div>
    );
  }

  if (!opportunities || opportunities.length === 0) {
    return (
      <div className="card bg-gray-50 text-center py-12">
        <p className="text-gray-600">No opportunities found. Try adjusting your filters or search.</p>
      </div>
    );
  }

  return (
    <div>
      <p className="text-sm text-gray-600 mb-4">
        Found <strong>{total}</strong> opportunities
      </p>
      <div className="grid gap-4">
        {opportunities.map((opportunity) => (
          <OpportunityCard key={opportunity._id} opportunity={opportunity} />
        ))}
      </div>
    </div>
  );
}
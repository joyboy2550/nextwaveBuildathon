import React, { useState, useEffect } from 'react';
import { useStore } from '../store/useStore';
import { bookmarksAPI } from '../services/api';

export default function OpportunityCard({ opportunity }) {
  const { bookmarkedIds, addBookmark, removeBookmark, isAuthenticated } = useStore();
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checkingBookmark, setCheckingBookmark] = useState(false);

  // Check bookmark status - prefer local state, only check server if not in store
  useEffect(() => {
    if (bookmarkedIds.has(opportunity._id)) {
      setIsBookmarked(true);
    } else if (isAuthenticated && opportunity._id && !checkingBookmark) {
      // Only check server if not already bookmarked locally and authenticated
      // The batch check in OpportunitiesList should handle most cases
      // This is a fallback for individual updates
      const timer = setTimeout(() => {
        checkBookmarkStatus();
      }, 100); // Small delay to allow batch check to complete first
      return () => clearTimeout(timer);
    } else {
      setIsBookmarked(false);
    }
  }, [opportunity._id, isAuthenticated, bookmarkedIds]);

  const checkBookmarkStatus = async () => {
    if (checkingBookmark) return;
    setCheckingBookmark(true);
    try {
      const response = await bookmarksAPI.isBookmarked(opportunity._id);
      const bookmarked = response.data.bookmarked;
      setIsBookmarked(bookmarked);
      if (bookmarked) {
        addBookmark(opportunity._id);
      } else {
        removeBookmark(opportunity._id);
      }
    } catch (error) {
      // If check fails, fall back to local state
      setIsBookmarked(bookmarkedIds.has(opportunity._id));
      console.error('Failed to check bookmark status:', error);
    } finally {
      setCheckingBookmark(false);
    }
  };

  const handleBookmark = async () => {
    if (!isAuthenticated) {
      alert('Please login to bookmark opportunities');
      return;
    }

    setLoading(true);
    try {
      if (isBookmarked) {
        await bookmarksAPI.remove(opportunity._id);
        removeBookmark(opportunity._id);
        setIsBookmarked(false);
      } else {
        await bookmarksAPI.add(opportunity._id);
        addBookmark(opportunity._id);
        setIsBookmarked(true);
      }
    } catch (error) {
      const errorMsg = error.response?.data?.error?.message || error.message || 'Failed to update bookmark';
      console.error('Bookmark error:', error);
      alert(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (date) => {
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const formatDomain = (domain) => {
    return domain
      .split('-')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  };

  return (
    <div className="card hover:shadow-md transition-shadow">
      <div className="flex justify-between items-start mb-3">
        <div className="flex-1">
          <h3 className="text-lg font-semibold text-gray-900">{opportunity.title}</h3>
          {opportunity.company && (
            <p className="text-sm text-gray-600">{opportunity.company}</p>
          )}
        </div>
        <button
          onClick={handleBookmark}
          disabled={loading}
          className={`text-2xl transition-all ${
            isBookmarked ? 'text-red-500' : 'text-gray-300 hover:text-red-500'
          }`}
        >
          ♥
        </button>
      </div>

      {/* Badges */}
      <div className="flex gap-2 mb-3 flex-wrap">
        <span className="badge badge-primary text-xs">{opportunity.type}</span>
        {opportunity.domain && (
          <span className="badge badge-secondary text-xs">{formatDomain(opportunity.domain)}</span>
        )}
        {opportunity.remote && (
          <span className="badge bg-green-100 text-green-800 text-xs">Remote</span>
        )}
      </div>

      {/* Description */}
      {opportunity.summary ? (
        <p className="text-sm text-gray-600 mb-3 line-clamp-2">{opportunity.summary}</p>
      ) : (
        <p className="text-sm text-gray-600 mb-3 line-clamp-2">{opportunity.description}</p>
      )}

      {/* Details */}
      <div className="grid grid-cols-2 gap-2 text-sm mb-4">
        {opportunity.location && (
          <div>
            <p className="text-gray-500">📍 {opportunity.location}</p>
          </div>
        )}
        {opportunity.salary && (
          <div>
            <p className="text-gray-500">💰 {opportunity.salary}</p>
          </div>
        )}
        {opportunity.deadline && (
          <div>
            <p className="text-gray-500">📅 Deadline: {formatDate(opportunity.deadline)}</p>
          </div>
        )}
      </div>

      {/* Requirements */}
      {opportunity.requirements && opportunity.requirements.length > 0 && (
        <div className="mb-4">
          <p className="text-xs font-semibold text-gray-700 mb-2">Requirements:</p>
          <div className="flex flex-wrap gap-1">
            {opportunity.requirements.slice(0, 3).map((req, i) => (
              <span key={i} className="text-xs bg-gray-100 px-2 py-1 rounded">
                {req}
              </span>
            ))}
            {opportunity.requirements.length > 3 && (
              <span className="text-xs text-gray-500">+{opportunity.requirements.length - 3} more</span>
            )}
          </div>
        </div>
      )}

      {/* Action Button */}
      <a
        href={opportunity.url}
        target="_blank"
        rel="noopener noreferrer"
        className="btn btn-primary w-full text-center"
      >
        View Opportunity →
      </a>
    </div>
  );
}
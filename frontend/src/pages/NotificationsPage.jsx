import React, { useState, useEffect } from 'react';
import { opportunitiesAPI, bookmarksAPI } from '../services/api';
import { useStore } from '../store/useStore';

export default function NotificationsPage({ onBack }) {
  const { isAuthenticated } = useStore();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (isAuthenticated) {
      loadNotifications();
    }
  }, [isAuthenticated]);

  const loadNotifications = async () => {
    setLoading(true);
    setError(null);
    try {
      // Get user's bookmarks
      const bookmarksResponse = await bookmarksAPI.getMyBookmarks(100, 0);
      const bookmarks = bookmarksResponse.data.bookmarks || [];
      
      // Get opportunity details for bookmarked items
      const opportunities = [];
      for (const bookmark of bookmarks) {
        const oppId = bookmark.opportunityId?._id || bookmark.opportunityId;
        if (oppId) {
          try {
            const oppResponse = await opportunitiesAPI.getById(oppId);
            opportunities.push(oppResponse.data);
          } catch (err) {
            console.error('Failed to load opportunity:', err);
          }
        }
      }

      // Generate notifications
      const now = new Date();
      const notificationsList = [];

      opportunities.forEach(opp => {
        if (opp.deadline) {
          const deadline = new Date(opp.deadline);
          const daysUntilDeadline = Math.ceil((deadline - now) / (1000 * 60 * 60 * 24));
          
          if (daysUntilDeadline >= 0 && daysUntilDeadline <= 7) {
            notificationsList.push({
              type: 'deadline',
              title: opp.title,
              message: `Deadline in ${daysUntilDeadline} day${daysUntilDeadline !== 1 ? 's' : ''}`,
              deadline: opp.deadline,
              opportunityId: opp._id,
              url: opp.url,
              priority: daysUntilDeadline <= 2 ? 'high' : daysUntilDeadline <= 4 ? 'medium' : 'low',
            });
          }
        }
      });

      // Sort by priority (high first) then by deadline
      notificationsList.sort((a, b) => {
        const priorityOrder = { high: 3, medium: 2, low: 1 };
        if (priorityOrder[b.priority] !== priorityOrder[a.priority]) {
          return priorityOrder[b.priority] - priorityOrder[a.priority];
        }
        return new Date(a.deadline) - new Date(b.deadline);
      });

      setNotifications(notificationsList);
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to load notifications');
      console.error('Failed to load notifications:', err);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (date) => {
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getPriorityColor = (priority) => {
    switch (priority) {
      case 'high':
        return 'bg-red-100 border-red-300 text-red-800';
      case 'medium':
        return 'bg-yellow-100 border-yellow-300 text-yellow-800';
      case 'low':
        return 'bg-blue-100 border-blue-300 text-blue-800';
      default:
        return 'bg-gray-100 border-gray-300 text-gray-800';
    }
  };

  const getPriorityIcon = (priority) => {
    switch (priority) {
      case 'high':
        return '🚨';
      case 'medium':
        return '⚠️';
      case 'low':
        return '📅';
      default:
        return '📌';
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="container">
        <button onClick={onBack} className="btn btn-secondary mb-4">
          ← Back
        </button>
        <div className="card bg-gray-50 text-center py-12">
          <p className="text-gray-600">Please log in to view your notifications.</p>
        </div>
      </div>
    );
  }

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

  if (error) {
    return (
      <div className="container">
        <button onClick={onBack} className="btn btn-secondary mb-4">
          ← Back
        </button>
        <div className="card bg-red-50 border-red-200">
          <p className="text-red-800">❌ {error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      <button onClick={onBack} className="btn btn-secondary mb-4">
        ← Back
      </button>

      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold">Notifications & Alerts</h2>
        <button
          onClick={loadNotifications}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition text-sm"
        >
          🔄 Refresh
        </button>
      </div>

      {notifications.length === 0 ? (
        <div className="card bg-gray-50 text-center py-12">
          <div className="text-4xl mb-4">🎉</div>
          <p className="text-gray-600 mb-2">No notifications at this time!</p>
          <p className="text-sm text-gray-500">
            You'll see alerts here when deadlines for bookmarked opportunities are approaching.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {notifications.map((notification, index) => (
            <div
              key={index}
              className={`card border-2 ${getPriorityColor(notification.priority)}`}
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-xl">{getPriorityIcon(notification.priority)}</span>
                    <span className="font-semibold">{notification.title}</span>
                    <span className={`px-2 py-1 rounded text-xs font-medium ${
                      notification.priority === 'high' ? 'bg-red-200 text-red-900' :
                      notification.priority === 'medium' ? 'bg-yellow-200 text-yellow-900' :
                      'bg-blue-200 text-blue-900'
                    }`}>
                      {notification.priority.toUpperCase()}
                    </span>
                  </div>
                  <p className="text-sm mb-2">{notification.message}</p>
                  <p className="text-xs opacity-75">Deadline: {formatDate(notification.deadline)}</p>
                </div>
                <a
                  href={notification.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-4 px-4 py-2 bg-white hover:bg-gray-100 rounded-lg text-sm font-medium transition"
                >
                  View →
                </a>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
        <h3 className="font-semibold text-blue-900 mb-2">💡 Tips</h3>
        <ul className="text-sm text-blue-800 space-y-1">
          <li>• Notifications are generated for bookmarked opportunities with deadlines within 7 days</li>
          <li>• High priority alerts appear for deadlines within 2 days</li>
          <li>• Bookmark more opportunities to see relevant deadline reminders here</li>
        </ul>
      </div>
    </div>
  );
}


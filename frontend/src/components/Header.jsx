import React, { useState } from 'react';
import { useStore } from '../store/useStore';
import { authAPI } from '../services/api';

export default function Header({ onBookmarksClick, onProfileClick, onScrapersClick, onNotificationsClick, onChatClick }) {
  const { user, logout } = useStore();
  const [showDropdown, setShowDropdown] = useState(false);

  const handleLogout = async () => {
    try {
      await authAPI.logout();
    } catch (error) {
      console.error('Logout error:', error);
      // Continue with logout even if API call fails
    } finally {
      logout();
      setShowDropdown(false);
    }
  };

  return (
    <header className="bg-white shadow-sm border-b border-gray-200">
      <div className="container flex items-center justify-between py-6">
        <div>
          <h1 className="text-3xl font-bold text-blue-600">OpportuneAI</h1>
          <p className="text-sm text-gray-600">Discover your next opportunity with AI-powered recommendations</p>
        </div>
        <div className="flex items-center gap-4">
          <button
            onClick={onBookmarksClick}
            className="px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg font-medium text-gray-700 transition"
          >
            📌 My Bookmarks
          </button>
          
          {onNotificationsClick && (
            <button
              onClick={onNotificationsClick}
              className="px-4 py-2 bg-orange-100 hover:bg-orange-200 rounded-lg font-medium text-gray-700 transition relative"
            >
              🔔 Notifications
            </button>
          )}
          
          {onChatClick && (
            <button
              onClick={onChatClick}
              className="px-4 py-2 bg-purple-100 hover:bg-purple-200 rounded-lg font-medium text-gray-700 transition"
            >
              💬 AI Chat
            </button>
          )}
          
          {/* User Menu */}
          <div className="relative">
            <button
              onClick={() => setShowDropdown(!showDropdown)}
              className="flex items-center gap-2 px-4 py-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition"
            >
              <span className="text-sm font-medium text-gray-700">
                {user?.firstName || user?.email}
              </span>
              <span className="text-lg">👤</span>
            </button>

            {showDropdown && (
              <div className="absolute right-0 mt-2 w-48 bg-white rounded-lg shadow-lg border border-gray-200 z-50">
                <button
                  onClick={() => {
                    onProfileClick?.();
                    setShowDropdown(false);
                  }}
                  className="w-full text-left px-4 py-2 text-gray-700 hover:bg-gray-50 border-b border-gray-100 transition"
                >
                  ⚙️ My Profile
                </button>
                {onScrapersClick && (
                  <button
                    onClick={() => {
                      onScrapersClick?.();
                      setShowDropdown(false);
                    }}
                    className="w-full text-left px-4 py-2 text-gray-700 hover:bg-gray-50 border-b border-gray-100 transition"
                  >
                    📊 Scraper Stats
                  </button>
                )}
                <button
                  onClick={handleLogout}
                  className="w-full text-left px-4 py-2 text-red-600 hover:bg-red-50 transition"
                >
                  🚪 Logout
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
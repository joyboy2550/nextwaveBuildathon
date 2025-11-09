import React, { useState, useEffect } from 'react';
import { useStore } from './store/useStore';
import { authAPI } from './services/api';
import Header from './components/Header';
import HomePage from './pages/HomePage';
import BookmarksPage from './pages/BookmarksPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ProfilePage from './pages/ProfilePage';
import ScraperStatsPage from './pages/ScraperStatsPage';
import NotificationsPage from './pages/NotificationsPage';
import ChatPage from './pages/ChatPage';

export default function App() {
  const [currentPage, setCurrentPage] = useState('home');
  const [authPage, setAuthPage] = useState('login');
  const { isAuthenticated, user, setUser, token } = useStore();

  useEffect(() => {
    // Load user profile if token exists
    if (token && !user) {
      loadUserProfile();
    }
  }, [token, user]);

  const loadUserProfile = async () => {
    try {
      const response = await authAPI.getProfile();
      setUser(response.data.user);
    } catch (error) {
      // If profile load fails, token might be invalid
      if (error.response?.status === 401) {
        const { logout } = useStore.getState();
        logout();
      }
      console.error('Failed to load profile:', error);
    }
  };

  const handleAuthSuccess = () => {
    setCurrentPage('home');
  };

  const handleNavigateAuth = (page) => {
    setAuthPage(page);
  };

  // Show login/register if not authenticated
  if (!isAuthenticated) {
    return (
      <div>
        {authPage === 'login' ? (
          <LoginPage 
            onSuccess={handleAuthSuccess}
            onNavigate={handleNavigateAuth}
          />
        ) : (
          <RegisterPage 
            onSuccess={handleAuthSuccess}
            onNavigate={handleNavigateAuth}
          />
        )}
      </div>
    );
  }

  // Show authenticated app
  return (
    <div className="min-h-screen bg-gray-50">
      <Header 
        onBookmarksClick={() => setCurrentPage('bookmarks')}
        onProfileClick={() => setCurrentPage('profile')}
        onScrapersClick={() => setCurrentPage('scrapers')}
        onNotificationsClick={() => setCurrentPage('notifications')}
        onChatClick={() => setCurrentPage('chat')}
      />
      
      {currentPage === 'home' ? (
        <HomePage />
      ) : currentPage === 'bookmarks' ? (
        <BookmarksPage onBack={() => setCurrentPage('home')} />
      ) : currentPage === 'profile' ? (
        <ProfilePage onBack={() => setCurrentPage('home')} />
      ) : currentPage === 'notifications' ? (
        <NotificationsPage onBack={() => setCurrentPage('home')} />
      ) : currentPage === 'chat' ? (
        <ChatPage onBack={() => setCurrentPage('home')} />
      ) : (
        <ScraperStatsPage onBack={() => setCurrentPage('home')} />
      )}
    </div>
  );
}
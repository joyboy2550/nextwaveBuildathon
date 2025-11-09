import React, { useEffect, useState } from 'react';
import { useStore } from '../store/useStore';
import SearchBar from '../components/SearchBar';
import FilterPanel from '../components/FilterPanel';
import OpportunitiesList from '../components/OpportunitiesList';
import { opportunitiesAPI } from '../services/api';

export default function HomePage() {
  const { setOpportunities, setLoading, setError, isAuthenticated } = useStore();
  const [activeTab, setActiveTab] = useState('all'); // 'all' or 'recommended'
  const [recommendedOpportunities, setRecommendedOpportunities] = useState([]);

  useEffect(() => {
    // Load initial opportunities
    const loadOpportunities = async () => {
      setLoading(true);
      setError(null); // Clear any previous errors
      try {
        if (activeTab === 'recommended') {
          // Check if user is authenticated before making the request
          if (!isAuthenticated) {
            setError('Please log in to view personalized AI recommendations.');
            setOpportunities([], 0);
            return;
          }
          
          const response = await opportunitiesAPI.getRecommendations(20);
          
          // Check if recommendations exist
          if (response.data && response.data.recommendations) {
            setRecommendedOpportunities(response.data.recommendations);
            setOpportunities(response.data.recommendations, response.data.count || response.data.recommendations.length);
          } else {
            setError('No recommendations available. Try updating your profile preferences.');
            setOpportunities([], 0);
          }
        } else {
          const response = await opportunitiesAPI.getAll({}, 20, 0);
          setOpportunities(response.data.opportunities, response.data.total);
        }
      } catch (error) {
        let errorMsg = 'Failed to load opportunities';
        
        // Handle different error types
        if (error.response) {
          // Server responded with error
          const errorData = error.response.data;
          if (errorData?.error) {
            // Structured error response
            if (typeof errorData.error === 'object' && errorData.error.message) {
              errorMsg = errorData.error.message;
            } else if (typeof errorData.error === 'string') {
              errorMsg = errorData.error;
            }
          }
          
          // Handle specific status codes
          if (error.response.status === 401) {
            errorMsg = 'Please log in to view personalized AI recommendations.';
          } else if (error.response.status === 503 || error.code === 'ECONNABORTED') {
            errorMsg = 'Request timed out. Please try again or adjust your filters.';
          } else if (error.response.status >= 500) {
            errorMsg = 'Server error. Please try again later.';
          }
        } else if (error.request) {
          // Request made but no response
          errorMsg = 'Unable to connect to the server. Please check your internet connection.';
        } else {
          // Error setting up request
          errorMsg = error.message || 'Failed to load opportunities';
        }
        
        console.error('Failed to load opportunities:', error);
        setError(errorMsg);
        setOpportunities([], 0);
      } finally {
        setLoading(false);
      }
    };

    loadOpportunities();
  }, [activeTab, isAuthenticated]);

  return (
    <div className="container">
      {/* Search Section */}
      <div className="mb-8">
        <SearchBar />
      </div>

      {/* AI Recommendations Tabs */}
      <div className="mb-6 border-b border-gray-200">
        <div className="flex space-x-8">
          <button
            onClick={() => setActiveTab('all')}
            className={`pb-4 px-1 border-b-2 font-medium text-sm transition-colors ${
              activeTab === 'all'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            All Opportunities
          </button>
          <button
            onClick={() => setActiveTab('recommended')}
            className={`pb-4 px-1 border-b-2 font-medium text-sm transition-colors flex items-center gap-2 ${
              activeTab === 'recommended'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            <span>🤖 AI Recommendations</span>
            <span className="bg-gradient-to-r from-purple-500 to-pink-500 text-white text-xs px-2 py-0.5 rounded-full">
              For You
            </span>
          </button>
        </div>
      </div>

      {/* Tab Description */}
      {activeTab === 'recommended' && (
        <div className="mb-6 bg-gradient-to-r from-purple-50 to-pink-50 border border-purple-200 rounded-lg p-4">
          <div className="flex items-start gap-3">
            <div className="text-2xl">✨</div>
            <div>
              <h3 className="font-semibold text-gray-900 mb-1">Personalized for You</h3>
              <p className="text-sm text-gray-600">
                These opportunities are handpicked by AI based on your skills, interests, and career goals. 
                Update your profile to get even better recommendations!
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Sidebar */}
        <aside className="lg:col-span-1">
          <FilterPanel />
        </aside>

        {/* Main List */}
        <main className="lg:col-span-3">
          <OpportunitiesList />
        </main>
      </div>
    </div>
  );
}
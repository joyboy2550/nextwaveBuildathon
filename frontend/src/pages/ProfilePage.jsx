import React, { useState, useEffect } from 'react';
import { authAPI } from '../services/api';
import { useStore } from '../store/useStore';

const DOMAINS = [
  'software-engineering',
  'data-science',
  'machine-learning',
  'product',
  'design',
  'marketing',
  'sales',
  'finance',
  'other',
];

const TYPES = ['job', 'internship', 'hackathon'];

export default function ProfilePage({ onBack }) {
  const { user, setUser } = useStore();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [activeTab, setActiveTab] = useState('profile');
  
  const [profile, setProfile] = useState({
    firstName: user?.firstName || '',
    lastName: user?.lastName || '',
    skills: [],
    preferredDomains: [],
    preferredTypes: [],
    preferredLocations: [],
    remoteOnly: false,
  });

  const [preferences, setPreferences] = useState({
    enabled: true,
    dailyDigest: true,
    deadlineAlerts: true,
    newMatches: true,
    frequency: 'daily',
  });

  const [newSkill, setNewSkill] = useState('');
  const [newLocation, setNewLocation] = useState('');

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    try {
      const response = await authAPI.getProfile();
      setProfile({
        firstName: response.data.user.firstName || '',
        lastName: response.data.user.lastName || '',
        skills: response.data.user.profile?.skills || [],
        preferredDomains: response.data.user.profile?.preferredDomains || [],
        preferredTypes: response.data.user.profile?.preferredTypes || [],
        preferredLocations: response.data.user.profile?.preferredLocations || [],
        remoteOnly: response.data.user.profile?.remoteOnly || false,
      });
      setPreferences(response.data.user.emailNotifications || {});
    } catch (err) {
      const errorMsg = err.response?.data?.error?.message || err.message || 'Failed to load profile';
      setError(errorMsg);
    }
  };

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      await authAPI.updateProfile(profile);
      setSuccess('Profile updated successfully');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      const errorMsg = err.response?.data?.error?.message || err.response?.data?.error || err.message || 'Failed to update profile';
      setError(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  const handlePreferencesSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      await authAPI.updatePreferences(preferences);
      setSuccess('Preferences updated successfully');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      const errorMsg = err.response?.data?.error?.message || err.response?.data?.error || err.message || 'Failed to update preferences';
      setError(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  const addSkill = () => {
    if (newSkill.trim() && !profile.skills.includes(newSkill)) {
      setProfile({
        ...profile,
        skills: [...profile.skills, newSkill],
      });
      setNewSkill('');
    }
  };

  const removeSkill = (skill) => {
    setProfile({
      ...profile,
      skills: profile.skills.filter((s) => s !== skill),
    });
  };

  const addLocation = () => {
    if (newLocation.trim() && !profile.preferredLocations.includes(newLocation)) {
      setProfile({
        ...profile,
        preferredLocations: [...profile.preferredLocations, newLocation],
      });
      setNewLocation('');
    }
  };

  const removeLocation = (location) => {
    setProfile({
      ...profile,
      preferredLocations: profile.preferredLocations.filter((l) => l !== location),
    });
  };

  const toggleDomain = (domain) => {
    setProfile({
      ...profile,
      preferredDomains: profile.preferredDomains.includes(domain)
        ? profile.preferredDomains.filter((d) => d !== domain)
        : [...profile.preferredDomains, domain],
    });
  };

  const toggleType = (type) => {
    setProfile({
      ...profile,
      preferredTypes: profile.preferredTypes.includes(type)
        ? profile.preferredTypes.filter((t) => t !== type)
        : [...profile.preferredTypes, type],
    });
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center gap-4">
          <button
            onClick={onBack}
            className="text-gray-600 hover:text-gray-900"
          >
            ← Back
          </button>
          <h1 className="text-2xl font-bold text-gray-900">My Profile</h1>
        </div>
      </div>

      {error && (
        <div className="max-w-4xl mx-auto mt-4 px-4">
          <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
            {error}
          </div>
        </div>
      )}

      {success && (
        <div className="max-w-4xl mx-auto mt-4 px-4">
          <div className="p-4 bg-green-50 border border-green-200 rounded-lg text-green-700">
            {success}
          </div>
        </div>
      )}

      <div className="max-w-4xl mx-auto px-4 py-8">
        {/* Tabs */}
        <div className="flex gap-4 mb-8 border-b border-gray-200">
          <button
            onClick={() => setActiveTab('profile')}
            className={`px-4 py-2 font-medium border-b-2 transition ${
              activeTab === 'profile'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            Profile
          </button>
          <button
            onClick={() => setActiveTab('preferences')}
            className={`px-4 py-2 font-medium border-b-2 transition ${
              activeTab === 'preferences'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            Email Preferences
          </button>
        </div>

        {/* Profile Tab */}
        {activeTab === 'profile' && (
          <form onSubmit={handleProfileSubmit} className="bg-white rounded-lg shadow p-6 space-y-6">
            {/* Name */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  First Name
                </label>
                <input
                  type="text"
                  value={profile.firstName}
                  onChange={(e) => setProfile({ ...profile, firstName: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Last Name
                </label>
                <input
                  type="text"
                  value={profile.lastName}
                  onChange={(e) => setProfile({ ...profile, lastName: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Skills */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Skills
              </label>
              <div className="flex gap-2 mb-2">
                <input
                  type="text"
                  value={newSkill}
                  onChange={(e) => setNewSkill(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addSkill())}
                  placeholder="Add a skill..."
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={addSkill}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                  Add
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {profile.skills.map((skill) => (
                  <span
                    key={skill}
                    className="px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-sm flex items-center gap-2"
                  >
                    {skill}
                    <button
                      type="button"
                      onClick={() => removeSkill(skill)}
                      className="font-bold hover:text-red-600"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>

            {/* Preferred Domains */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-3">
                Preferred Domains
              </label>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                {DOMAINS.map((domain) => (
                  <label key={domain} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={profile.preferredDomains.includes(domain)}
                      onChange={() => toggleDomain(domain)}
                      className="w-4 h-4 text-blue-600 rounded"
                    />
                    <span className="text-sm text-gray-700 capitalize">
                      {domain.replace('-', ' ')}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {/* Preferred Types */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-3">
                Preferred Opportunity Types
              </label>
              <div className="flex gap-4">
                {TYPES.map((type) => (
                  <label key={type} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={profile.preferredTypes.includes(type)}
                      onChange={() => toggleType(type)}
                      className="w-4 h-4 text-blue-600 rounded"
                    />
                    <span className="text-sm text-gray-700 capitalize">{type}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Locations */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Preferred Locations
              </label>
              <div className="flex gap-2 mb-2">
                <input
                  type="text"
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addLocation())}
                  placeholder="Add a location..."
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={addLocation}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                  Add
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {profile.preferredLocations.map((location) => (
                  <span
                    key={location}
                    className="px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-sm flex items-center gap-2"
                  >
                    {location}
                    <button
                      type="button"
                      onClick={() => removeLocation(location)}
                      className="font-bold hover:text-red-600"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>

            {/* Remote Only */}
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={profile.remoteOnly}
                onChange={(e) => setProfile({ ...profile, remoteOnly: e.target.checked })}
                className="w-4 h-4 text-blue-600 rounded"
              />
              <span className="text-sm text-gray-700">Remote opportunities only</span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 text-white py-2 rounded-lg font-semibold hover:bg-blue-700 disabled:bg-gray-400 transition"
            >
              {loading ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        )}

        {/* Preferences Tab */}
        {activeTab === 'preferences' && (
          <form onSubmit={handlePreferencesSubmit} className="bg-white rounded-lg shadow p-6 space-y-6">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={preferences.enabled}
                onChange={(e) => setPreferences({ ...preferences, enabled: e.target.checked })}
                className="w-4 h-4 text-blue-600 rounded"
              />
              <span className="text-sm font-medium text-gray-700">Enable email notifications</span>
            </label>

            {preferences.enabled && (
              <>
                <div className="space-y-3 pl-6">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={preferences.dailyDigest}
                      onChange={(e) => setPreferences({ ...preferences, dailyDigest: e.target.checked })}
                      className="w-4 h-4 text-blue-600 rounded"
                    />
                    <span className="text-sm text-gray-700">Daily digest of new opportunities</span>
                  </label>

                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={preferences.deadlineAlerts}
                      onChange={(e) => setPreferences({ ...preferences, deadlineAlerts: e.target.checked })}
                      className="w-4 h-4 text-blue-600 rounded"
                    />
                    <span className="text-sm text-gray-700">Deadline alerts for bookmarked opportunities</span>
                  </label>

                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={preferences.newMatches}
                      onChange={(e) => setPreferences({ ...preferences, newMatches: e.target.checked })}
                      className="w-4 h-4 text-blue-600 rounded"
                    />
                    <span className="text-sm text-gray-700">Notifications for new matches</span>
                  </label>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Email Frequency
                  </label>
                  <select
                    value={preferences.frequency}
                    onChange={(e) => setPreferences({ ...preferences, frequency: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="never">Never</option>
                  </select>
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 text-white py-2 rounded-lg font-semibold hover:bg-blue-700 disabled:bg-gray-400 transition"
            >
              {loading ? 'Saving...' : 'Save Preferences'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
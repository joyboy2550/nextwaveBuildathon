import React from 'react';
import { useStore } from '../store/useStore';
import { opportunitiesAPI } from '../services/api';

const OPPORTUNITY_TYPES = ['job', 'internship', 'hackathon'];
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

export default function FilterPanel() {
  const { filters, setFilters, resetFilters, setOpportunities, setLoading } = useStore();

  const handleFilterChange = async (filterKey, value) => {
    const newFilters = { ...filters, [filterKey]: value };
    setFilters(newFilters);

    // Clean filters - remove empty strings, but keep booleans
    const cleanFilters = Object.entries(newFilters).reduce((acc, [key, val]) => {
      if (val !== '' && val !== null && val !== undefined) {
        acc[key] = val;
      }
      return acc;
    }, {});

    // Fetch with cleaned filters
    setLoading(true);
    try {
      const response = await opportunitiesAPI.getAll(cleanFilters);
      setOpportunities(response.data.opportunities, response.data.total);
    } catch (error) {
      const errorMsg = error.response?.data?.error?.message || error.message || 'Failed to apply filters';
      console.error('Filter error:', error);
      // Could show error notification here
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card">
      <h3 className="text-lg font-semibold mb-4">Filters</h3>

      {/* Type Filter */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">Type</label>
        <select
          value={filters.type}
          onChange={(e) => handleFilterChange('type', e.target.value)}
          className="input"
        >
          <option value="">All Types</option>
          {OPPORTUNITY_TYPES.map((type) => (
            <option key={type} value={type}>
              {type.charAt(0).toUpperCase() + type.slice(1)}
            </option>
          ))}
        </select>
      </div>

      {/* Domain Filter */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">Domain</label>
        <select
          value={filters.domain}
          onChange={(e) => handleFilterChange('domain', e.target.value)}
          className="input"
        >
          <option value="">All Domains</option>
          {DOMAINS.map((domain) => (
            <option key={domain} value={domain}>
              {domain.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}
            </option>
          ))}
        </select>
      </div>

      {/* Location Filter */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">Location</label>
        <input
          type="text"
          value={filters.location}
          onChange={(e) => handleFilterChange('location', e.target.value)}
          placeholder="e.g., San Francisco, London"
          className="input"
        />
      </div>

      {/* Remote Filter */}
      <div className="mb-6">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={filters.remote}
            onChange={(e) => handleFilterChange('remote', e.target.checked)}
            className="w-4 h-4"
          />
          <span className="text-sm font-medium text-gray-700">Remote Only</span>
        </label>
      </div>

      {/* Reset Button */}
      <button
        onClick={async () => {
          resetFilters();
          setLoading(true);
          try {
            const response = await opportunitiesAPI.getAll({});
            setOpportunities(response.data.opportunities, response.data.total);
          } catch (error) {
            const errorMsg = error.response?.data?.error?.message || error.message || 'Failed to reset filters';
            console.error('Reset filter error:', error);
          } finally {
            setLoading(false);
          }
        }}
        className="btn btn-secondary w-full"
      >
        Reset Filters
      </button>
    </div>
  );
}
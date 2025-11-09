import React, { useState } from 'react';
import { useStore } from '../store/useStore';
import { opportunitiesAPI } from '../services/api';

export default function SearchBar() {
  const { setSearchQuery, setOpportunities, setLoading, setError } = useStore();
  const [input, setInput] = useState('');

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!input.trim()) return;

    setLoading(true);
    setError(null);

    try {
      const response = await opportunitiesAPI.search(input);
      setOpportunities(response.data.opportunities, response.data.total);
      setSearchQuery(input);
    } catch (error) {
      const errorMsg = error.response?.data?.error?.message || error.message || 'Search failed. Try again.';
      setError(errorMsg);
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSearch} className="w-full">
      <div className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Search with natural language... (e.g., 'AI internships in Europe')"
          className="input flex-1"
        />
        <button type="submit" className="btn btn-primary">
          Search
        </button>
      </div>
    </form>
  );
}
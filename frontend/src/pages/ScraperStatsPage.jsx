import React, { useState, useEffect } from 'react';
import { scrapersAPI } from '../services/api';

export default function ScraperStatsPage({ onBack }) {
  const [stats, setStats] = useState(null);
  const [status, setStatus] = useState(null);
  const [logs, setLogs] = useState([]);
  const [queueStats, setQueueStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [days, setDays] = useState(7);

  useEffect(() => {
    loadData();
  }, [days]);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [statsRes, statusRes, logsRes, queueStatsRes] = await Promise.all([
        scrapersAPI.getStats(days),
        scrapersAPI.getStatus(),
        scrapersAPI.getLogs(1, 10),
        scrapersAPI.getQueueStats().catch(() => ({ data: null })), // Optional, fail silently if not available
      ]);

      setStats(statsRes.data);
      setStatus(statusRes.data);
      setLogs(logsRes.data.logs || []);
      if (queueStatsRes.data) {
        setQueueStats(queueStatsRes.data);
      }
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to load scraper data');
      console.error('Error loading scraper data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleTriggerScraper = async (source = null) => {
    try {
      if (source) {
        await scrapersAPI.runScraper(source);
      } else {
        await scrapersAPI.runAll();
      }
      alert(`Scraper${source ? ` ${source}` : ''} triggered successfully!`);
      setTimeout(loadData, 2000); // Reload after 2 seconds
    } catch (err) {
      alert(`Error: ${err.response?.data?.error?.message || 'Failed to trigger scraper'}`);
    }
  };

  const formatDuration = (ms) => {
    if (!ms) return 'N/A';
    if (ms < 1000) return `${ms}ms`;
    const seconds = Math.floor(ms / 1000);
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    return `${minutes}m ${seconds % 60}s`;
  };

  const formatDate = (date) => {
    return new Date(date).toLocaleString();
  };

  if (loading) {
    return (
      <div className="container py-8">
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
      <div className="container py-8">
        <div className="card bg-red-50 border-red-200">
          <p className="text-red-800">❌ {error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container py-8">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Scraper Statistics</h1>
          <p className="text-gray-600 mt-1">Monitor scraper performance and status</p>
        </div>
        {onBack && (
          <button
            onClick={onBack}
            className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300"
          >
            ← Back
          </button>
        )}
      </div>

      {/* Status Card */}
      {status && (
        <div className="card mb-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-semibold">System Status</h2>
            <div className="flex gap-2">
              <button
                onClick={() => handleTriggerScraper()}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                Run All Scrapers
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <p className="text-sm text-gray-600">Running</p>
              <p className="text-lg font-semibold">
                {status.status?.isRunning ? (
                  <span className="text-yellow-600">⏳ Yes</span>
                ) : (
                  <span className="text-green-600">✓ No</span>
                )}
              </p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Next Run</p>
              <p className="text-lg font-semibold">{status.status?.nextRun || 'N/A'}</p>
            </div>
          </div>
        </div>
      )}

      {/* Period Selector */}
      <div className="card mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Time Period
        </label>
        <select
          value={days}
          onChange={(e) => setDays(parseInt(e.target.value))}
          className="input max-w-xs"
        >
          <option value={1}>Last 24 hours</option>
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </select>
      </div>

      {/* Overall Stats */}
      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div className="card bg-blue-50">
            <p className="text-sm text-gray-600 mb-1">Total Runs</p>
            <p className="text-2xl font-bold text-blue-600">{stats.totalRuns}</p>
          </div>
          <div className="card bg-green-50">
            <p className="text-sm text-gray-600 mb-1">Successful</p>
            <p className="text-2xl font-bold text-green-600">{stats.successfulRuns}</p>
          </div>
          <div className="card bg-red-50">
            <p className="text-sm text-gray-600 mb-1">Failed</p>
            <p className="text-2xl font-bold text-red-600">{stats.failedRuns}</p>
          </div>
          <div className="card bg-purple-50">
            <p className="text-sm text-gray-600 mb-1">New Opportunities</p>
            <p className="text-2xl font-bold text-purple-600">{stats.totalNewOpportunities}</p>
          </div>
          <div className="card">
            <p className="text-sm text-gray-600 mb-1">Total Scraped</p>
            <p className="text-2xl font-bold">{stats.totalOpportunitiesScraped}</p>
          </div>
          <div className="card">
            <p className="text-sm text-gray-600 mb-1">Duplicates</p>
            <p className="text-2xl font-bold">{stats.totalDuplicates}</p>
          </div>
        </div>
      )}

      {/* Email Queue Stats */}
      {queueStats && (
        <div className="card mb-6">
          <h2 className="text-xl font-semibold mb-4">Email Queue Statistics</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <p className="text-sm text-gray-600">Pending</p>
              <p className="text-2xl font-bold text-yellow-600">{queueStats.pending || 0}</p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Completed</p>
              <p className="text-2xl font-bold text-green-600">{queueStats.completed || 0}</p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Failed</p>
              <p className="text-2xl font-bold text-red-600">{queueStats.failed || 0}</p>
            </div>
          </div>
        </div>
      )}

      {/* By Source Stats */}
      {stats && stats.bySource && (
        <div className="card mb-6">
          <h2 className="text-xl font-semibold mb-4">By Source</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {Object.entries(stats.bySource).map(([source, sourceStats]) => (
              <div key={source} className="border rounded-lg p-4">
                <div className="flex justify-between items-center mb-3">
                  <h3 className="text-lg font-semibold capitalize">{source}</h3>
                  <button
                    onClick={() => handleTriggerScraper(source)}
                    className="px-3 py-1 bg-blue-600 text-white text-sm rounded hover:bg-blue-700"
                  >
                    Run
                  </button>
                </div>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-600">Runs:</span>
                    <span className="font-semibold">{sourceStats.runs}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Successful:</span>
                    <span className="font-semibold text-green-600">{sourceStats.successful}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Scraped:</span>
                    <span className="font-semibold">{sourceStats.scraped}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">New:</span>
                    <span className="font-semibold">{sourceStats.new}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Avg Duration:</span>
                    <span className="font-semibold">{formatDuration(sourceStats.avgDuration)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Logs */}
      <div className="card">
        <h2 className="text-xl font-semibold mb-4">Recent Logs</h2>
        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead>
              <tr className="border-b">
                <th className="text-left py-2 px-4">Source</th>
                <th className="text-left py-2 px-4">Status</th>
                <th className="text-left py-2 px-4">Scraped</th>
                <th className="text-left py-2 px-4">New</th>
                <th className="text-left py-2 px-4">Duration</th>
                <th className="text-left py-2 px-4">Time</th>
              </tr>
            </thead>
            <tbody>
              {logs.length === 0 ? (
                <tr>
                  <td colSpan="6" className="text-center py-8 text-gray-500">
                    No logs found
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log._id} className="border-b">
                    <td className="py-2 px-4 capitalize">{log.source}</td>
                    <td className="py-2 px-4">
                      <span
                        className={`px-2 py-1 rounded text-xs ${
                          log.status === 'success'
                            ? 'bg-green-100 text-green-800'
                            : log.status === 'failure'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-yellow-100 text-yellow-800'
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="py-2 px-4">{log.totalScraped || 0}</td>
                    <td className="py-2 px-4">{log.totalNew || 0}</td>
                    <td className="py-2 px-4">{formatDuration(log.durationMs)}</td>
                    <td className="py-2 px-4 text-sm text-gray-600">
                      {formatDate(log.timestamp)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}


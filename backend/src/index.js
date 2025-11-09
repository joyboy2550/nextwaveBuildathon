import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load .env from project root (two levels up from src/)
dotenv.config({ path: join(__dirname, '../../.env') });

import express from 'express';
import { randomUUID } from 'crypto';
import cors from 'cors';
import { connectDB } from './config/database.js';
import { initWeaviate } from './config/weaviate.js';
import { initScrapers } from './jobs/scraper-job.js';
import { startEmailWorker } from './services/emailQueue.js';
import opportunitiesRouter from './routes/opportunities.js';
import bookmarksRouter from './routes/bookmarks.js';
import authRouter from './routes/auth.js';
import scrapersRouter from './routes/scrapers.js';
import discoveryRouter from './routes/discovery.js';
import chatRouter from './routes/chat.js';
import mongoose from 'mongoose';

const app = express();
const PORT = process.env.PORT || 3001;

// Global error handlers to suppress ECONNRESET errors from Redis/network
process.on('uncaughtException', (err) => {
  if (err.code === 'ECONNRESET') {
    // Suppress ECONNRESET errors - these are transient connection issues
    return;
  }
  if (err.code === 'EADDRINUSE') {
    // Port conflict - will be handled by server error handler
    console.error('Port conflict detected:', err.message);
    return;
  }
  console.error('Uncaught Exception:', err);
});

process.on('unhandledRejection', (reason, promise) => {
  if (reason && reason.code === 'ECONNRESET') {
    // Suppress ECONNRESET errors - these are transient connection issues
    return;
  }
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

// Middleware
app.use(cors());
app.use(express.json());

// Assign request id, basic metrics, and structured logging
const metrics = {
  requestsTotal: 0,
  errorsTotal: 0,
  requestDurationsMs: [],
};

app.use((req, res, next) => {
  const requestId = randomUUID();
  req.id = requestId;
  const start = Date.now();

  // Request timeout (30s for better performance on slower queries)
  const timeoutMs = parseInt(process.env.REQUEST_TIMEOUT_MS || '30000', 10);
  const timeoutHandle = setTimeout(() => {
    metrics.errorsTotal += 1;
    const payload = { error: { code: 'REQUEST_TIMEOUT', message: 'Request timed out', details: null, requestId } };
    if (!res.headersSent) {
      res.status(503).json(payload);
      req.timedOut = true; // Mark request as timed out
    }
  }, timeoutMs);

  res.on('finish', () => {
    clearTimeout(timeoutHandle);
    const duration = Date.now() - start;
    metrics.requestsTotal += 1;
    metrics.requestDurationsMs.push(duration);
    // Structured log
    const log = {
      ts: new Date().toISOString(),
      requestId,
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      durationMs: duration,
      ip: req.ip,
    };
    if (res.statusCode >= 500) {
      metrics.errorsTotal += 1;
      console.error(JSON.stringify({ level: 'error', ...log }));
    } else if (res.statusCode >= 400) {
      console.warn(JSON.stringify({ level: 'warn', ...log }));
    } else {
      console.log(JSON.stringify({ level: 'info', ...log }));
    }
  });

  next();
});

// Basic security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  next();
});

// Simple in-memory rate limiter for search endpoints
const rateBuckets = new Map();
const WINDOW_MS = 60 * 1000; // 1 minute
const MAX_REQS = 60; // per IP per window

function rateLimit(req, res, next) {
  const ip = req.ip || req.headers['x-forwarded-for'] || req.connection.remoteAddress;
  const now = Date.now();
  const bucket = rateBuckets.get(ip) || { count: 0, resetAt: now + WINDOW_MS };
  if (now > bucket.resetAt) {
    bucket.count = 0;
    bucket.resetAt = now + WINDOW_MS;
  }
  bucket.count += 1;
  rateBuckets.set(ip, bucket);
  if (bucket.count > MAX_REQS) {
    return res.status(429).json({ error: 'Too many requests. Please try again later.' });
  }
  next();
}

// Routes
app.use('/api/auth', authRouter);
// Apply rate limiting only to search-heavy endpoints
app.use('/api/opportunities', (req, res, next) => {
  if (req.method === 'POST' && (req.path === '/search' || req.path === '/semantic-search')) {
    return rateLimit(req, res, next);
  }
  next();
}, opportunitiesRouter);
app.use('/api/bookmarks', bookmarksRouter);
app.use('/api/scrapers', scrapersRouter);
app.use('/api/discovery', discoveryRouter);
app.use('/api/chat', chatRouter);

// Basic metrics endpoint (dev only)
app.get('/metrics', (req, res) => {
  const p95 = (arr) => {
    if (!arr.length) return 0;
    const sorted = [...arr].sort((a, b) => a - b);
    const idx = Math.floor(0.95 * (sorted.length - 1));
    return sorted[idx];
  };
  res.json({
    requestsTotal: metrics.requestsTotal,
    errorsTotal: metrics.errorsTotal,
    requestCountWindow: metrics.requestDurationsMs.length,
    p95DurationMs: p95(metrics.requestDurationsMs),
  });
});

// Health and readiness
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/ready', (req, res) => {
  const state = mongoose.connection.readyState; // 1 = connected
  const ready = state === 1;
  res.status(ready ? 200 : 503).json({ ready, dbState: state });
});

// Helper function to check if a port is available
async function isPortAvailable(port) {
  const net = await import('net');
  return new Promise((resolve) => {
    const server = net.default.createServer();
    server.listen(port, () => {
      server.once('close', () => resolve(true));
      server.close();
    });
    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        resolve(false);
      } else {
        resolve(false);
      }
    });
  });
}

// Helper function to find available port
async function findAvailablePort(startPort, maxAttempts = 10) {
  let port = startPort;
  let attempts = 0;

  while (attempts < maxAttempts) {
    const available = await isPortAvailable(port);
    if (available) {
      return port;
    }
    port++;
    attempts++;
  }

  throw new Error(`Could not find an available port after ${maxAttempts} attempts`);
}

// Initialize and start server
async function start() {
  try {
    console.log('🚀 Starting OpportuneAI Backend...\n');

    // Connect to MongoDB
    await connectDB();

    // Initialize Weaviate (optional)
    await initWeaviate();

    // Initialize discovery service with CRON scheduling
    const { initDiscovery } = await import('./jobs/discovery-job.js');
    initDiscovery();

    // Initialize scrapers with CRON scheduling
    initScrapers();

    // Start email queue worker (if Redis is available)
    if (process.env.REDIS_HOST && process.env.RESEND_API_KEY) {
      try {
        startEmailWorker();
        console.log('✓ Email queue worker started');
      } catch (error) {
        console.warn('⚠️  Email queue worker failed to start:', error.message);
      }
    } else {
      if (!process.env.REDIS_HOST && !process.env.RESEND_API_KEY) {
        console.log('ℹ️  Email queue disabled (Redis and Resend API key not configured)');
      } else if (!process.env.REDIS_HOST) {
        console.log('ℹ️  Email queue disabled (Redis not configured - emails will be sent directly)');
      } else {
        console.log('ℹ️  Email queue disabled (Resend API key not configured)');
      }
    }

    // Check port availability before starting server
    const portAvailable = await isPortAvailable(PORT);

    if (!portAvailable) {
      console.warn(`⚠️  Port ${PORT} is not available. Attempting to find an alternative...`);
      await handlePortConflict(PORT);
      // handlePortConflict will start the server on an alternate port
      return; // Exit early since handlePortConflict starts the server
    }

    // Start Express server
    const server = app.listen(PORT, () => {
      console.log(`\n✓ Server running on http://localhost:${PORT}`);
      console.log(`✓ API available at http://localhost:${PORT}/api\n`);
    });

    // Handle any unexpected errors
    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        // This shouldn't happen if we checked, but handle it just in case
        handlePortConflict(PORT);
      } else {
        console.error('Failed to start server:', err);
        process.exit(1);
      }
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Handle port conflict by finding an available port
async function handlePortConflict(requestedPort) {
  console.error(`\n❌ Error: Port ${requestedPort} is already in use.\n`);
  console.log('To fix this permanently, you can:');
  console.log(`  1. Kill the process using port ${requestedPort}:`);
  if (process.platform === 'win32') {
    console.log(`     From project root: .\\backend\\scripts\\kill-port.ps1 ${requestedPort}`);
    console.log(`     From backend dir:  .\\scripts\\kill-port.ps1 ${requestedPort}`);
    console.log(`     Or use direct command:`);
    console.log(`     Get-NetTCPConnection -LocalPort ${requestedPort} | Select-Object -ExpandProperty OwningProcess | ForEach-Object { Stop-Process -Id $_ -Force }`);
  } else {
    console.log(`     From project root: ./backend/scripts/kill-port.sh ${requestedPort}`);
    console.log(`     From backend dir:  ./scripts/kill-port.sh ${requestedPort}`);
    console.log(`     Or use direct command: lsof -ti:${requestedPort} | xargs kill -9`);
  }
  console.log(`\n  2. Use a different port by setting PORT environment variable:`);
  console.log(`     $env:PORT=3002; npm run dev`);
  
  // Try to find an available port automatically
  try {
    console.log(`\n🔄 Attempting to find an available port...`);
    const availablePort = await findAvailablePort(requestedPort + 1);
    console.log(`✓ Found available port: ${availablePort}`);
    console.log(`🔄 Starting server on port ${availablePort}...\n`);
    
    const newServer = app.listen(availablePort, () => {
      console.log(`\n✓ Server running on http://localhost:${availablePort}`);
      console.log(`✓ API available at http://localhost:${availablePort}/api\n`);
      console.log(`⚠️  Note: Using port ${availablePort} instead of ${requestedPort}. Update your frontend API URL if needed.\n`);
    });

    newServer.on('error', (err) => {
      console.error('Failed to start server on alternate port:', err);
      process.exit(1);
    });
  } catch (findPortError) {
    console.error('\n❌ Failed to find an available port. Please free up port', requestedPort, 'and try again.\n');
    console.log('You can use the provided script to kill the process:');
    if (process.platform === 'win32') {
      console.log(`  From project root: .\\backend\\scripts\\kill-port.ps1 ${requestedPort}`);
      console.log(`  From backend dir:  .\\scripts\\kill-port.ps1 ${requestedPort}`);
    } else {
      console.log(`  From project root: ./backend/scripts/kill-port.sh ${requestedPort}`);
      console.log(`  From backend dir:  ./scripts/kill-port.sh ${requestedPort}`);
    }
    process.exit(1);
  }
}

start();
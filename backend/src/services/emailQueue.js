import { Queue, Worker } from 'bullmq';
import * as emailService from './emailService.js';

let emailQueue = null;
let deadLetterQueue = null;

// Shared Redis connection configuration for BullMQ
// BullMQ will manage its own connections, but we can provide a shared config
function getRedisConnectionConfig() {
  if (!process.env.REDIS_HOST) {
    return null;
  }

  return {
    host: process.env.REDIS_HOST,
    port: parseInt(process.env.REDIS_PORT || '6379'),
    password: process.env.REDIS_PASSWORD,
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
    connectTimeout: 10000,
    keepAlive: 30000,
    retryStrategy: (times) => {
      const delay = Math.min(times * 50, 3000);
      return delay;
    },
  };
}

/**
 * Get or create email queue
 */
function getEmailQueue() {
  if (!process.env.REDIS_HOST) {
    return null; // Redis not configured
  }

  if (!emailQueue) {
    try {
      // Let BullMQ manage its own Redis connection
      const connectionConfig = {
        host: process.env.REDIS_HOST,
        port: parseInt(process.env.REDIS_PORT || '6379'),
        password: process.env.REDIS_PASSWORD,
        maxRetriesPerRequest: null,
        enableReadyCheck: true,
        connectTimeout: 10000,
        lazyConnect: false,
      };

      // Enable TLS for cloud Redis services (Upstash, Redis Cloud, etc.)
      if (process.env.REDIS_TLS === 'true' || process.env.REDIS_HOST.includes('upstash') || process.env.REDIS_HOST.includes('redis.cloud')) {
        connectionConfig.tls = {};
      }

      emailQueue = new Queue('email-queue', {
        connection: connectionConfig,
        defaultJobOptions: {
          attempts: 3,
          backoff: {
            type: 'exponential',
            delay: 2000, // Start with 2 seconds, then 4, 8, etc.
          },
          removeOnComplete: {
            age: 86400, // Keep completed jobs for 24 hours
            count: 1000,
          },
          removeOnFail: {
            age: 86400 * 7, // Keep failed jobs for 7 days
          },
        },
      });
    } catch (error) {
      console.warn('[Email Queue] Failed to create queue:', error.message);
      return null;
    }
  }
  return emailQueue;
}

/**
 * Get or create dead letter queue
 */
function getDeadLetterQueue() {
  if (!process.env.REDIS_HOST) {
    return null; // Redis not configured
  }

  if (!deadLetterQueue) {
    try {
      // Let BullMQ manage its own Redis connection
      const connectionConfig = {
        host: process.env.REDIS_HOST,
        port: parseInt(process.env.REDIS_PORT || '6379'),
        password: process.env.REDIS_PASSWORD,
        maxRetriesPerRequest: null,
        enableReadyCheck: true,
        connectTimeout: 10000,
        lazyConnect: false,
      };

      // Enable TLS for cloud Redis services
      if (process.env.REDIS_TLS === 'true' || process.env.REDIS_HOST.includes('upstash') || process.env.REDIS_HOST.includes('redis.cloud')) {
        connectionConfig.tls = {};
      }

      deadLetterQueue = new Queue('email-dlq', {
        connection: connectionConfig,
      });
    } catch (error) {
      console.warn('[Email Queue] Failed to create DLQ:', error.message);
      return null;
    }
  }
  return deadLetterQueue;
}

// Queues are only used internally, not exported

/**
 * Email worker - processes email jobs
 */
export function startEmailWorker() {
  if (!process.env.REDIS_HOST) {
    throw new Error('Redis not configured (REDIS_HOST not set)');
  }

  const queue = getEmailQueue();
  if (!queue) {
    throw new Error('Failed to create email queue');
  }

  try {
    const worker = new Worker(
      'email-queue',
      async (job) => {
        const { type, to, data } = job.data;

        console.log(`[Email Queue] Processing ${type} email to ${to}`);

        switch (type) {
          case 'welcome':
            return await emailService.sendWelcomeEmail(
              to,
              data.firstName,
              data.verificationLink
            );
          case 'daily-digest':
            return await emailService.sendDailyDigest(
              to,
              data.opportunities,
              data.userFirstName
            );
          case 'deadline-alert':
            return await emailService.sendDeadlineAlert(
              to,
              data.opportunities,
              data.userFirstName
            );
          case 'scraper-alert':
            return await emailService.sendScraperAlert(
              to,
              data.source,
              data.errors
            );
          default:
            throw new Error(`Unknown email type: ${type}`);
        }
      },
      {
        connection: (() => {
          const config = {
            host: process.env.REDIS_HOST,
            port: parseInt(process.env.REDIS_PORT || '6379'),
            password: process.env.REDIS_PASSWORD,
            maxRetriesPerRequest: null,
            enableReadyCheck: true,
            connectTimeout: 10000,
            lazyConnect: false,
          };
          
          // Enable TLS for cloud Redis services
          if (process.env.REDIS_TLS === 'true' || process.env.REDIS_HOST.includes('upstash') || process.env.REDIS_HOST.includes('redis.cloud')) {
            config.tls = {};
          }
          
          return config;
        })(),
        concurrency: 5, // Process 5 emails concurrently
        limiter: {
          max: 50, // Max 50 emails per
          duration: 60000, // per minute (Resend rate limit)
        },
      }
    );

    worker.on('completed', (job) => {
      console.log(`[Email Queue] ✅ Email sent successfully: ${job.data.type} to ${job.data.to}`);
    });

    worker.on('failed', (job, err) => {
      console.error(`[Email Queue] ❌ Email failed: ${job?.data?.type} to ${job?.data?.to}`, err.message);
      
      // Move to DLQ if max retries reached
      if (job && job.attemptsMade >= job.opts.attempts) {
        const dlq = getDeadLetterQueue();
        if (dlq) {
          dlq.add('failed-email', {
            jobId: job.id,
            type: job.data.type,
            to: job.data.to,
            error: err.message,
            timestamp: new Date().toISOString(),
          });
          console.error(`[Email Queue] Moved to DLQ: ${job.id}`);
        }
      }
    });

    // Handle connection errors gracefully
    worker.on('error', (err) => {
      // Suppress ECONNRESET errors - these are usually transient connection issues
      if (err.code !== 'ECONNRESET') {
        console.error('[Email Queue] Worker error:', err.message);
      }
    });

    console.log('✅ Email worker started');
    return worker;
  } catch (error) {
    console.error('[Email Queue] Failed to start worker:', error.message);
    throw error;
  }
}

/**
 * Queue email job
 */
export async function queueEmail(type, to, data) {
  try {
    const queue = getEmailQueue();
    if (!queue) {
      // If Redis not available, send email directly
      console.warn('[Email Queue] Redis not available, sending email directly');
      switch (type) {
        case 'welcome':
          return await emailService.sendWelcomeEmail(to, data.firstName, data.verificationLink);
        case 'daily-digest':
          return await emailService.sendDailyDigest(to, data.opportunities, data.userFirstName);
        case 'deadline-alert':
          return await emailService.sendDeadlineAlert(to, data.opportunities, data.userFirstName);
        case 'scraper-alert':
          return await emailService.sendScraperAlert(to, data.source, data.errors);
        default:
          return { success: false, error: `Unknown email type: ${type}` };
      }
    }

    const job = await queue.add(type, {
      type,
      to,
      data,
    }, {
      // Priority: welcome > deadline > digest > scraper-alert
      priority: type === 'welcome' ? 10 : type === 'deadline-alert' ? 8 : type === 'daily-digest' ? 5 : 1,
    });

    return { success: true, jobId: job.id };
  } catch (error) {
    console.error('Error queueing email:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Get queue stats
 */
export async function getQueueStats() {
  const queue = getEmailQueue();
  if (!queue) {
    return {
      waiting: 0,
      active: 0,
      completed: 0,
      failed: 0,
      delayed: 0,
      error: 'Redis not configured',
    };
  }

  try {
    const [waiting, active, completed, failed, delayed] = await Promise.all([
      queue.getWaitingCount(),
      queue.getActiveCount(),
      queue.getCompletedCount(),
      queue.getFailedCount(),
      queue.getDelayedCount(),
    ]);

    return {
      waiting,
      active,
      completed,
      failed,
      delayed,
    };
  } catch (error) {
    return {
      waiting: 0,
      active: 0,
      completed: 0,
      failed: 0,
      delayed: 0,
      error: error.message,
    };
  }
}


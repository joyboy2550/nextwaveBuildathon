import User from '../models/User.js';
import Opportunity from '../models/Opportunity.js';
import { queueEmail } from './emailQueue.js';

/**
 * Check user email notification preferences
 */
function shouldSendEmail(user, notificationType) {
  if (!user.emailNotifications?.enabled) {
    return false;
  }

  switch (notificationType) {
    case 'daily-digest':
      return user.emailNotifications.dailyDigest === true;
    case 'deadline-alert':
      return user.emailNotifications.deadlineAlerts === true;
    case 'new-match':
      return user.emailNotifications.newMatches === true;
    default:
      return false;
  }
}

/**
 * Find opportunities matching user preferences
 */
async function findMatchingOpportunities(user) {
  const filters = {};

  // Filter by preferred types
  if (user.profile?.preferredTypes && user.profile.preferredTypes.length > 0) {
    filters.type = { $in: user.profile.preferredTypes };
  }

  // Filter by preferred domains
  if (user.profile?.preferredDomains && user.profile.preferredDomains.length > 0) {
    filters.domain = { $in: user.profile.preferredDomains };
  }

  // Filter by location preferences
  if (user.profile?.preferredLocations && user.profile.preferredLocations.length > 0) {
    filters.location = { $in: user.profile.preferredLocations };
  }

  // Filter by remote preference
  if (user.profile?.remoteOnly === true) {
    filters.remote = true;
  }

  // Only get opportunities from the last 24 hours
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  filters.createdAt = { $gte: yesterday };

  return await Opportunity.find(filters).limit(20).lean();
}

/**
 * Send daily digest to user if enabled
 */
export async function sendDailyDigestToUser(userId) {
  try {
    const user = await User.findById(userId);
    if (!user || !shouldSendEmail(user, 'daily-digest')) {
      return { sent: false, reason: 'preferences_disabled' };
    }

    const opportunities = await findMatchingOpportunities(user);

    if (opportunities.length === 0) {
      return { sent: false, reason: 'no_opportunities' };
    }

    const result = await queueEmail('daily-digest', user.email, {
      opportunities: opportunities.slice(0, 10), // Limit to 10 for digest
      userFirstName: user.firstName || 'there',
    });

    return { sent: result.success, result };
  } catch (error) {
    console.error('Error sending daily digest:', error);
    return { sent: false, error: error.message };
  }
}

/**
 * Send deadline alerts for opportunities ending soon
 */
export async function sendDeadlineAlerts() {
  try {
    // Find opportunities ending in the next 48 hours
    const twoDaysFromNow = new Date();
    twoDaysFromNow.setDate(twoDaysFromNow.getDate() + 2);
    const now = new Date();

    const upcomingDeadlines = await Opportunity.find({
      deadline: { $gte: now, $lte: twoDaysFromNow },
    }).lean();

    if (upcomingDeadlines.length === 0) {
      return { sent: 0 };
    }

    // Get all users who have deadline alerts enabled
    const users = await User.find({
      'emailNotifications.enabled': true,
      'emailNotifications.deadlineAlerts': true,
    }).lean();

    let sentCount = 0;

    for (const user of users) {
      // Find opportunities user might be interested in (based on preferences or all if no preferences)
      let relevantOpportunities = upcomingDeadlines;

      if (user.profile?.preferredTypes || user.profile?.preferredDomains) {
        relevantOpportunities = upcomingDeadlines.filter(opp => {
          const matchesType = !user.profile?.preferredTypes || 
            user.profile.preferredTypes.length === 0 ||
            user.profile.preferredTypes.includes(opp.type);
          const matchesDomain = !user.profile?.preferredDomains ||
            user.profile.preferredDomains.length === 0 ||
            user.profile.preferredDomains.includes(opp.domain);
          return matchesType && matchesDomain;
        });
      }

      if (relevantOpportunities.length > 0) {
        const result = await queueEmail('deadline-alert', user.email, {
          opportunities: relevantOpportunities.slice(0, 10), // Limit to 10
          userFirstName: user.firstName || 'there',
        });

        if (result.success) {
          sentCount++;
        }
      }
    }

    return { sent: sentCount };
  } catch (error) {
    console.error('Error sending deadline alerts:', error);
    return { sent: 0, error: error.message };
  }
}

/**
 * Send daily digests to all eligible users
 */
export async function sendDailyDigestsToAllUsers() {
  try {
    const users = await User.find({
      'emailNotifications.enabled': true,
      'emailNotifications.dailyDigest': true,
    });

    let sentCount = 0;
    let skippedCount = 0;

    for (const user of users) {
      const result = await sendDailyDigestToUser(user._id.toString());
      if (result.sent) {
        sentCount++;
      } else {
        skippedCount++;
      }
    }

    return { sent: sentCount, skipped: skippedCount };
  } catch (error) {
    console.error('Error sending daily digests:', error);
    return { sent: 0, error: error.message };
  }
}


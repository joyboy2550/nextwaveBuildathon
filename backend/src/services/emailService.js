import { Resend } from 'resend';

let resend = null;

function getResendClient() {
  if (!resend) {
    if (!process.env.RESEND_API_KEY) {
      throw new Error('RESEND_API_KEY environment variable is not set');
    }
    resend = new Resend(process.env.RESEND_API_KEY);
  }
  return resend;
}

const FROM_EMAIL = process.env.FROM_EMAIL || 'noreply@opportuneai.com';
const APP_NAME = 'OpportuneAI';

/**
 * Email Templates
 */

function getWelcomeEmailTemplate(firstName, verificationLink) {
  return {
    subject: `Welcome to ${APP_NAME}! 🎉`,
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
          .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
          .button { display: inline-block; padding: 12px 24px; background: #667eea; color: white; text-decoration: none; border-radius: 5px; margin: 20px 0; }
          .footer { text-align: center; margin-top: 30px; color: #666; font-size: 12px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Welcome to ${APP_NAME}!</h1>
          </div>
          <div class="content">
            <p>Hi ${firstName || 'there'},</p>
            <p>Thanks for joining ${APP_NAME}! We're excited to help you discover amazing opportunities.</p>
            ${verificationLink ? `
              <p>Please verify your email address to get started:</p>
              <a href="${verificationLink}" class="button">Verify Email</a>
            ` : ''}
            <p>You'll start receiving personalized opportunities based on your preferences.</p>
            <p>Happy job hunting!</p>
            <p>Best regards,<br>The ${APP_NAME} Team</p>
          </div>
          <div class="footer">
            <p>© ${new Date().getFullYear()} ${APP_NAME}. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `,
    text: `Welcome to ${APP_NAME}! Thanks for joining. ${verificationLink ? `Verify your email: ${verificationLink}` : ''}`,
  };
}

function getDailyDigestTemplate(opportunities, userFirstName) {
  const opportunitiesList = opportunities.map(opp => `
    <div style="margin: 20px 0; padding: 15px; background: white; border-left: 4px solid #667eea; border-radius: 5px;">
      <h3 style="margin: 0 0 10px 0; color: #333;">${opp.title}</h3>
      <p style="margin: 5px 0; color: #666;">
        ${opp.company ? `<strong>Company:</strong> ${opp.company}<br>` : ''}
        ${opp.location ? `<strong>Location:</strong> ${opp.location}<br>` : ''}
        ${opp.type ? `<strong>Type:</strong> ${opp.type}<br>` : ''}
        ${opp.deadline ? `<strong>Deadline:</strong> ${new Date(opp.deadline).toLocaleDateString()}<br>` : ''}
      </p>
      ${opp.url ? `<a href="${opp.url}" style="color: #667eea;">View Opportunity →</a>` : ''}
    </div>
  `).join('');

  return {
    subject: `Daily Digest: ${opportunities.length} New Opportunities 🚀`,
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
          .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
          .footer { text-align: center; margin-top: 30px; color: #666; font-size: 12px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Daily Opportunity Digest</h1>
          </div>
          <div class="content">
            <p>Hi ${userFirstName || 'there'},</p>
            <p>We found <strong>${opportunities.length}</strong> new opportunities matching your preferences:</p>
            ${opportunitiesList}
            <p style="margin-top: 30px;">
              <a href="${process.env.FRONTEND_URL || 'https://opportuneai.com'}" style="display: inline-block; padding: 12px 24px; background: #667eea; color: white; text-decoration: none; border-radius: 5px;">View All Opportunities</a>
            </p>
            <p>Best regards,<br>The ${APP_NAME} Team</p>
          </div>
          <div class="footer">
            <p>© ${new Date().getFullYear()} ${APP_NAME}. All rights reserved.</p>
            <p><a href="${process.env.FRONTEND_URL || 'https://opportuneai.com'}/profile">Manage Email Preferences</a></p>
          </div>
        </div>
      </body>
      </html>
    `,
    text: `Daily Digest: ${opportunities.length} new opportunities found. ${opportunities.map(opp => `${opp.title} - ${opp.url}`).join('\n')}`,
  };
}

function getDeadlineAlertTemplate(opportunities, userFirstName) {
  const opportunitiesList = opportunities.map(opp => `
    <div style="margin: 20px 0; padding: 15px; background: #fff3cd; border-left: 4px solid #ffc107; border-radius: 5px;">
      <h3 style="margin: 0 0 10px 0; color: #333;">${opp.title}</h3>
      <p style="margin: 5px 0; color: #666;">
        <strong>Deadline:</strong> ${new Date(opp.deadline).toLocaleDateString()}<br>
        ${opp.company ? `<strong>Company:</strong> ${opp.company}<br>` : ''}
      </p>
      ${opp.url ? `<a href="${opp.url}" style="color: #667eea;">Apply Now →</a>` : ''}
    </div>
  `).join('');

  return {
    subject: `⏰ Deadline Alert: ${opportunities.length} Opportunity(ies) Ending Soon!`,
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
          .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
          .footer { text-align: center; margin-top: 30px; color: #666; font-size: 12px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>⏰ Deadline Alert</h1>
          </div>
          <div class="content">
            <p>Hi ${userFirstName || 'there'},</p>
            <p><strong>Don't miss out!</strong> The following opportunities are ending soon:</p>
            ${opportunitiesList}
            <p>Best regards,<br>The ${APP_NAME} Team</p>
          </div>
          <div class="footer">
            <p>© ${new Date().getFullYear()} ${APP_NAME}. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `,
    text: `Deadline Alert: ${opportunities.length} opportunity(ies) ending soon. ${opportunities.map(opp => `${opp.title} - Deadline: ${new Date(opp.deadline).toLocaleDateString()} - ${opp.url}`).join('\n')}`,
  };
}

function getScraperAlertTemplate(source, errors) {
  return {
    subject: `🚨 Scraper Alert: ${source} Has Failed 3 Consecutive Times`,
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); color: white; padding: 30px; text-align: center; border-radius: 10px; }
          .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>🚨 Scraper Alert</h1>
          </div>
          <div class="content">
            <p>The <strong>${source}</strong> scraper has failed 3 consecutive times.</p>
            <p><strong>Recent Errors:</strong></p>
            <ul>
              ${errors.map(err => `<li>${err.timestamp}: ${err.error}</li>`).join('')}
            </ul>
            <p>Please investigate and fix the issue.</p>
          </div>
        </div>
      </body>
      </html>
    `,
    text: `Scraper Alert: ${source} has failed 3 consecutive times. Errors: ${errors.map(e => `${e.timestamp}: ${e.error}`).join('; ')}`,
  };
}

/**
 * Send email using Resend
 */
export async function sendEmail(to, subject, html, text) {
  try {
    if (!process.env.RESEND_API_KEY) {
      console.warn('RESEND_API_KEY not set, skipping email send');
      return { success: false, error: 'Email not configured' };
    }

    const client = getResendClient();
    const result = await client.emails.send({
      from: FROM_EMAIL,
      to,
      subject,
      html,
      text,
    });

    return { success: true, id: result.data?.id };
  } catch (error) {
    console.error('Error sending email:', error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Send welcome email
 */
export async function sendWelcomeEmail(email, firstName, verificationLink = null) {
  const template = getWelcomeEmailTemplate(firstName, verificationLink);
  return await sendEmail(email, template.subject, template.html, template.text);
}

/**
 * Send daily digest email
 */
export async function sendDailyDigest(email, opportunities, userFirstName) {
  if (!opportunities || opportunities.length === 0) {
    return { success: false, error: 'No opportunities to send' };
  }
  const template = getDailyDigestTemplate(opportunities, userFirstName);
  return await sendEmail(email, template.subject, template.html, template.text);
}

/**
 * Send deadline alert email
 */
export async function sendDeadlineAlert(email, opportunities, userFirstName) {
  if (!opportunities || opportunities.length === 0) {
    return { success: false, error: 'No opportunities to send' };
  }
  const template = getDeadlineAlertTemplate(opportunities, userFirstName);
  return await sendEmail(email, template.subject, template.html, template.text);
}

/**
 * Send scraper alert email (admin)
 */
export async function sendScraperAlert(adminEmail, source, errors) {
  const template = getScraperAlertTemplate(source, errors);
  return await sendEmail(adminEmail, template.subject, template.html, template.text);
}


# OpportuneAI – AI-Powered Opportunity Aggregator

> A centralized AI-powered platform that aggregates opportunities from multiple sources and delivers personalized recommendations based on your skills, interests, and career goals.

![OpportuneAI Banner](https://img.shields.io/badge/OpportuneAI-AI%20Powered-blue?style=for-the-badge)

---

## 📖 Problem Statement

Finding relevant hackathons, internships, and jobs is a major challenge for students and professionals. Opportunities are scattered across multiple platforms, the process is time-consuming and overwhelming due to irrelevant results, current platforms provide generic listings without personalization, and many individuals miss out on opportunities that align with their career goals.

## ✨ Our Solution

**OpportuneAI** centralizes opportunity discovery by:
- **Aggregating** opportunities from trusted sources (Devpost, Internshala, RemoteOK, Unstop, Google Jobs, Microsoft Jobs)
- **Personalizing** recommendations using AI-powered embeddings and semantic matching
- **Simplifying** discovery with natural language search
- **Keeping users informed** with smart deadline notifications and real-time updates

---

## 🚀 Quick Start

### Prerequisites

- **Node.js** 18+ and npm
- **MongoDB Atlas** account (free tier available)
- **Gemini API Key** from [Google AI Studio](https://makersuite.google.com/app/apikey)
- **Resend API Key** (optional, for email notifications)
- **Redis** (optional, for job queues)

### Installation

```bash
# Clone the repository
git clone <repository-url>
cd opportune-ai

# Install dependencies
npm install

# Setup environment variables
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env

# Edit backend/.env with your credentials:
# - MONGODB_URI=<your-mongodb-atlas-uri>
# - GEMINI_API_KEY=<your-gemini-api-key>
# - JWT_SECRET=<your-secret-key>
# - RESEND_API_KEY=<your-resend-key> (optional)
# - REDIS_URL=redis://localhost:6379 (optional)

# Seed database with sample data
npm run seed --workspace=backend

# Run development servers (backend + frontend)
npm run dev
```

The application will be available at:
- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:3000

---

## 🎯 Key Features

### 1. **AI-Powered Personalization**
- Match users with relevant opportunities using Gemini embeddings
- Semantic search that understands context, not just keywords
- Personalized recommendations based on skills and interests

### 2. **Natural Language Search**
- Search in plain English: *"Show me remote AI internships in Europe"*
- AI interprets queries and extracts filters automatically
- No need to learn complex search syntax

### 3. **Opportunity Aggregation**
- Automated scraping from 6+ sources:
  - **Devpost** (hackathons)
  - **Internshala** (internships)
  - **RemoteOK** (remote jobs)
  - **Unstop** (contests & opportunities)
  - **Google Jobs** (general job postings)
  - **Microsoft Jobs** (Microsoft opportunities)
- Daily updates with duplicate detection
- Embedding generation for AI matching

### 4. **Smart Summarization**
- AI-generated concise summaries of long postings
- Quick insights without reading full descriptions
- Powered by Gemini's text generation

### 5. **Smart Notifications**
- Email alerts for approaching deadlines (7 days before)
- Daily digest of top recommendations
- Welcome emails and verification
- BullMQ-powered queue with retry logic

### 6. **User Authentication & Profiles**
- JWT-based authentication
- Secure password hashing with bcrypt
- User profiles with skills and preferences
- Email notification preferences

### 7. **Bookmarking & Filters**
- Save opportunities for later
- Advanced filtering by type, domain, location
- Remote work filter
- Search history and saved searches

---

## 🏗️ Architecture

### Project Structure

```
opportune-ai/
├── backend/                      # Node.js + Express API
│   ├── src/
│   │   ├── models/              # MongoDB schemas (User, Opportunity, Bookmark, etc.)
│   │   ├── routes/              # API routes (auth, opportunities, bookmarks, scrapers)
│   │   ├── services/            # Business logic (email, notifications, opportunities)
│   │   ├── scrapers/            # Web scrapers for different sources
│   │   ├── jobs/                # Scheduled jobs (scraper CRON)
│   │   ├── middleware/          # Auth, rate limiting, error handling
│   │   ├── config/              # Database, Gemini, Weaviate config
│   │   └── index.js             # Express server entry point
│   ├── scripts/
│   │   ├── seed.js              # Seed database with sample data
│   │   └── run-scrapers.js      # Manual scraper execution
│   └── package.json
├── frontend/                     # React + Vite
│   ├── src/
│   │   ├── components/          # Reusable UI components
│   │   ├── pages/               # Page components (Home, Login, Profile, etc.)
│   │   ├── store/               # Zustand global state
│   │   ├── services/            # API client with interceptors
│   │   └── App.jsx              # Main app component
│   └── package.json
├── IMPLEMENTATION_PLAN.md        # Detailed implementation roadmap
├── TODO.md                       # Current project status
├── TESTING_WEEK2.md              # Testing guidelines
└── README.md                     # This file
```

### System Flow

```
┌─────────────────────────────────────────────────────────────┐
│                    User Dashboard Layer                     │
│  (React UI - Search, Filter, Bookmark, Profile Management)  │
└────────────────────┬────────────────────────────────────────┘
                     │ HTTP/HTTPS
┌────────────────────▼────────────────────────────────────────┐
│                    API Gateway Layer                        │
│  (Express.js - Auth, Rate Limiting, Validation, Routing)    │
└────────────────────┬────────────────────────────────────────┘
                     │
         ┌───────────┴───────────┬───────────────┐
         │                       │               │
┌────────▼────────┐   ┌─────────▼────────┐   ┌─▼──────────────┐
│  Business Logic │   │   Data Sources   │   │   AI Services  │
│  - Opportunities│   │   - MongoDB      │   │   - Gemini API │
│  - Bookmarks    │   │   - Redis        │   │   - Embeddings │
│  - Notifications│   │   - Email Queue  │   │   - Summaries  │
│  - Scrapers     │   │                  │   │   - NL Search  │
└─────────────────┘   └──────────────────┘   └────────────────┘
                              │
                    ┌─────────▼─────────┐
                    │  External Sources  │
                    │  - Devpost         │
                    │  - Internshala     │
                    │  - RemoteOK        │
                    │  - Unstop, etc.    │
                    └────────────────────┘
```

---

## 🛠️ Tech Stack

### Frontend
- **React 18** - UI library
- **Vite** - Build tool and dev server
- **Zustand** - State management
- **TailwindCSS** - Utility-first CSS
- **Axios** - HTTP client

### Backend
- **Node.js** - Runtime
- **Express.js** - Web framework
- **MongoDB** - Database
- **Mongoose** - ODM
- **Redis** - Job queue
- **BullMQ** - Job queue manager
- **JWT** - Authentication
- **bcryptjs** - Password hashing

### AI & External Services
- **Gemini API** - Embeddings, text generation, NLP
- **Resend** - Email delivery
- **Cheerio** - HTML parsing for web scraping

### DevOps & Tools
- **Node-Cron** - Scheduled jobs
- **Axios** - HTTP requests
- **Joi** - Input validation
- **String-similarity** - Duplicate detection

---

## 📡 API Endpoints

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login user
- `POST /api/auth/logout` - Logout user
- `GET /api/auth/me` - Get current user profile
- `PUT /api/auth/profile` - Update user profile

### Opportunities
- `GET /api/opportunities` - List opportunities (with filters)
- `GET /api/opportunities/:id` - Get opportunity details
- `POST /api/opportunities` - Create opportunity (admin)
- `POST /api/opportunities/search` - Semantic search
- `PUT /api/opportunities/:id` - Update opportunity
- `DELETE /api/opportunities/:id` - Delete opportunity

### Bookmarks
- `GET /api/bookmarks` - Get user bookmarks
- `POST /api/bookmarks` - Add bookmark
- `DELETE /api/bookmarks/:id` - Remove bookmark

### Scrapers
- `GET /api/scrapers/status` - Get scraper status
- `POST /api/scrapers/run` - Trigger scraper manually
- `GET /api/scrapers/stats` - Get scraping statistics

### System
- `GET /api/health` - Health check
- `GET /api/ready` - Readiness check

See [ENDPOINT_CONNECTIONS.md](ENDPOINT_CONNECTIONS.md) for detailed documentation.

---

## 🤖 How AI Powers OpportuneAI

### Gemini API Integration

**1. Embeddings (Semantic Search)**
```javascript
// Generate embeddings for opportunities
const embedding = await generateEmbedding(
  `${title} ${description} ${requirements.join(' ')}`
);

// Store in MongoDB with embedding field
```

**2. Natural Language Query Parsing**
```javascript
// User query: "Show me remote AI internships in Europe"
const filters = await parseNaturalLanguageQuery(query);
// Returns: { type: 'internship', remote: true, domain: 'machine-learning', location: 'Europe' }
```

**3. Summarization**
```javascript
// Condense long job descriptions
const summary = await generateSummary(fullDescription);
// Returns: "Machine learning internship at TechCorp focusing on NLP research..."
```

**4. Personalized Recommendations**
- Compare user profile embeddings with opportunity embeddings
- Calculate cosine similarity scores
- Rank opportunities by relevance
- Filter by user preferences

---

## 🔄 Scraper Pipeline

### Automated Data Collection

Scrapers run daily via CRON jobs:

```javascript
// Example: Devpost scraper flow
1. Fetch hackathons list from Devpost API
2. Parse HTML/JSON for opportunity details
3. Normalize data to Opportunity schema
4. Check duplicates (URL + fuzzy matching)
5. Generate embeddings in batch
6. Store in MongoDB
7. Log statistics and errors
```

### Supported Sources

| Source | Type | Status | Last Updated |
|--------|------|--------|--------------|
| Devpost | Hackathons | ✅ Active | Daily 2:00 AM |
| Internshala | Internships | ✅ Active | Daily 2:30 AM |
| RemoteOK | Remote Jobs | ✅ Active | Daily 3:00 AM |
| Unstop | Contests | ✅ Active | Daily 3:30 AM |
| Google Jobs | Jobs | ✅ Active | Daily 4:00 AM |
| Microsoft Jobs | Jobs | ✅ Active | Daily 4:30 AM |

### Manual Scraper Execution

```bash
# Run all scrapers
npm run scrapers --workspace=backend

# Run specific scraper (via API)
curl -X POST http://localhost:3000/api/scrapers/run \
  -H "Authorization: Bearer <admin-token>" \
  -d '{"scraper": "devpost"}'
```

---

## 📧 Email Notifications

### Notification Types

1. **Welcome Email** - After user registration
2. **Daily Digest** - Top 5 personalized recommendations (7 PM UTC)
3. **Deadline Alert** - 7 days before opportunity deadline
4. **New Match** - When new opportunity matches user filters
5. **Verification Email** - Email verification link

### Configuration

```bash
# Enable/disable in backend/.env
RESEND_API_KEY=re_xxxxx
FROM_EMAIL=noreply@opportuneai.com

# User preferences are stored in User model
{
  emailNotifications: {
    enabled: true,
    dailyDigest: true,
    deadlineAlerts: true,
    newMatches: true
  }
}
```

### Queue System

- **BullMQ** manages email jobs
- **Redis** stores queue
- **Retry logic** with exponential backoff
- **Dead-letter queue** for failed emails

---

## 🔒 Security

### Authentication & Authorization
- JWT tokens with 7-day expiry
- bcrypt password hashing (12 rounds)
- Protected routes with middleware
- Strong password validation

### API Security
- Rate limiting on search endpoints
- Input validation with Joi
- CORS configuration
- Request timeout handling
- SQL injection prevention (MongoDB)

### Data Privacy
- User data stored securely in MongoDB
- Passwords never stored in plaintext
- API keys in environment variables
- HTTPS recommended for production

---

## 📊 Monitoring & Operations

### Health Checks
```bash
# Health endpoint
GET /api/health
# Returns: { status: 'healthy', timestamp: '...' }

# Readiness endpoint
GET /api/ready
# Returns: { status: 'ready', database: 'connected', gemini: 'ok' }
```

### Logging
- Structured logging with request IDs
- Scraper execution logs
- Error tracking and alerts
- Performance metrics (latency, error rate)

### Metrics
- Request count per endpoint
- Average response time
- Error rate
- Scraper success/failure rates

---

## 🧪 Testing

### Backend Testing
```bash
# Run backend tests (when implemented)
npm test --workspace=backend
```

### Manual Testing
See [TESTING_WEEK2.md](TESTING_WEEK2.md) for comprehensive testing guidelines.

### Key Test Scenarios
1. User registration and login
2. JWT token expiry handling
3. Protected route access
4. Opportunity search and filtering
5. Bookmarking workflows
6. Scraper execution
7. Email notification delivery

---

## 🚢 Deployment

### Environment Variables

**Backend** (`.env`):
```env
# Database
MONGODB_URI=mongodb+srv://...

# AI
GEMINI_API_KEY=...

# Auth
JWT_SECRET=...
JWT_EXPIRE=7d

# Email
RESEND_API_KEY=...
FROM_EMAIL=...

# Redis
REDIS_URL=redis://...

# Scraping
SCRAPER_TIMEOUT=30000
SCRAPER_RATE_LIMIT=2000

# Server
PORT=3000
NODE_ENV=production
```

**Frontend** (`.env`):
```env
VITE_API_URL=http://localhost:3000/api
```

### Production Checklist
- [ ] Set strong `JWT_SECRET`
- [ ] Enable HTTPS
- [ ] Configure CORS for your domain
- [ ] Set up MongoDB backups
- [ ] Monitor API usage and costs
- [ ] Configure Redis persistence
- [ ] Set up error tracking (Sentry, etc.)
- [ ] Enable rate limiting
- [ ] Set up CI/CD pipeline

### Deployment Options
- **Backend**: Heroku, Render, Railway, AWS Elastic Beanstalk
- **Frontend**: Vercel, Netlify, Cloudflare Pages
- **Database**: MongoDB Atlas
- **Redis**: Redis Cloud, Upstash
- **Email**: Resend (already configured)

---

## 📝 Documentation

- [Implementation Plan](IMPLEMENTATION_PLAN.md) - Detailed roadmap
- [TODO List](TODO.md) - Current status and pending tasks
- [Testing Guide](TESTING_WEEK2.md) - Testing instructions
- [API Endpoints](ENDPOINT_CONNECTIONS.md) - Endpoint documentation
- [Redis Setup](REDIS_SETUP.md) - Redis configuration guide
- [Scraper Runbook](SCRAPER_RUNBOOK.md) - Scraper operations and troubleshooting

---

## 🤝 Contributing

Contributions are welcome! Please follow these steps:

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/amazing-feature`
3. Commit changes: `git commit -m 'Add amazing feature'`
4. Push to branch: `git push origin feature/amazing-feature`
5. Open a Pull Request

---

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

---

## 🙏 Acknowledgments

- Gemini API for AI capabilities
- MongoDB Atlas for database hosting
- Resend for email delivery
- All the opportunity platforms we scrape
- The open-source community

---

## 📞 Contact & Support

For questions, issues, or feature requests:
- Open an issue on GitHub
- Contact the development team

---

**Built with ❤️ by the OpportuneAI team**

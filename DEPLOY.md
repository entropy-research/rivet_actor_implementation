# Deployment Guide

This guide covers deploying the Rivet Actor Implementation to Railway with Rivet Cloud.

## Quick Deploy to Railway

### Step 1: Deploy Rivet Engine

Use the Rivet Railway template to deploy Rivet Engine with PostgreSQL:

[![Deploy on Railway](https://railway.com/button.svg)](https://railway.com/deploy/rivet?referralCode=RC7bza)

This creates:
- Rivet Engine service
- PostgreSQL database
- Pre-configured environment variables

### Step 2: Deploy This Application

1. **Fork/Clone this repository to GitHub**

2. **Create a new Railway service:**
   - Go to your Railway project
   - Click "New Service" → "GitHub Repo"
   - Select your repository

3. **Set Environment Variables:**
   In Railway dashboard → Variables, add:
   ```
   DAYTONA_API_KEY=your_daytona_api_key
   ANTHROPIC_API_KEY=your_anthropic_api_key
   RIVET_ENDPOINT=${{Rivet.RAILWAY_PRIVATE_DOMAIN}}
   PORT=3000
   ```

4. **Create Public Domain:**
   - Go to Settings → Networking
   - Click "Create Custom Domain" → "Create Domain"
   - Note your domain (e.g., `your-app.railway.app`)

### Step 3: Connect to Rivet Dashboard

1. Go to [Rivet Dashboard](https://dashboard.rivet.dev/)
2. Select your project
3. Click "Connect Backend"
4. Enter your Railway domain with `/api/rivet` path:
   ```
   https://your-app.railway.app/api/rivet
   ```
5. Click "Done"

## Environment Variables Reference

| Variable | Required | Description |
|----------|----------|-------------|
| `DAYTONA_API_KEY` | Yes | Daytona API key for sandbox creation |
| `ANTHROPIC_API_KEY` | Yes | Anthropic API key for Claude agent |
| `RIVET_ENDPOINT` | Yes (prod) | Rivet Engine endpoint (Railway internal) |
| `PORT` | No | Server port (default: 3000) |
| `NODE_ENV` | No | Environment (development/production) |
| `RIVET_INSPECTOR_TOKEN` | No | Token for Rivet Inspector access |

## Local Development

```bash
# Install dependencies
npm install

# Copy environment file
cp env.example .env

# Edit .env with your API keys
# DAYTONA_API_KEY=...
# ANTHROPIC_API_KEY=...

# Start development server
npm run dev

# Run tests
npm test
npm run test:e2e
```

## API Endpoints

### Health Check
```
GET /health
```

### Sessions
```
POST /sessions              # Create session
GET  /sessions/:id          # Get session status
POST /sessions/:id/start    # Start session
POST /sessions/:id/prompt   # Send prompt
GET  /sessions/:id/events   # Get events/trace
POST /sessions/:id/stop     # Stop session
```

### Integrations
```
GET /integrations           # List integrations
GET /integrations/:name     # Describe integration
```

### Workflows
```
GET /workflows              # List workflows
GET /workflows/:name        # Describe workflow
```

### Rivet Actor API
```
ALL /api/rivet/*            # Rivet actor communication
```

## Troubleshooting

### Health check failing
- Ensure `PORT` environment variable is set
- Check Railway logs for startup errors

### Rivet connection failing
- Verify `RIVET_ENDPOINT` points to correct internal domain
- Check Rivet Engine service is running
- Ensure `/api/rivet` path is accessible

### Sandbox creation failing
- Verify `DAYTONA_API_KEY` is valid
- Check Daytona service status
- Review sandbox-agent logs in Daytona dashboard
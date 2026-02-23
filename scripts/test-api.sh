#!/bin/bash

# Test script for Rivet Actor API
# Runs against Railway deployment

BASE_URL="https://rivet-actors-production.up.railway.app"
SESSION_ID=""

echo "=== Rivet Actor API Test ==="
echo "Base URL: $BASE_URL"
echo ""

# 1. Health check
echo "1. Health check..."
curl -s "$BASE_URL/health" | jq
echo ""

# 2. List integrations
echo "2. List integrations..."
curl -s "$BASE_URL/integrations" | jq
echo ""

# 3. List workflows
echo "3. List workflows..."
curl -s "$BASE_URL/workflows" | jq
echo ""

# 4. Create a session
# Workspace options:
#   - Empty workspace: { "type": "empty" }
#   - Git repo (public): { "type": "git", "repo": "owner/repo", "branch": "main" }
#   - Git repo (private): { "type": "git", "repo": "owner/repo", "installationId": 12345 }
#   - Files: { "type": "files", "files": [{ "path": "file.txt", "content": "..." }] }
#   - Tar: { "type": "tar", "tarUrl": "https://..." }
echo "4. Creating session (empty workspace)..."
SESSION_RESPONSE=$(curl -s -X POST "$BASE_URL/sessions" \
  -H "Content-Type: application/json" \
  -d '{
    "author": "test-user",
    "agent": "claude"
  }')
echo "$SESSION_RESPONSE" | jq
SESSION_ID=$(echo "$SESSION_RESPONSE" | jq -r '.sessionId')
echo "Session ID: $SESSION_ID"
echo ""

# 5. Start the session
echo "5. Starting session..."
curl -s -X POST "$BASE_URL/sessions/$SESSION_ID/start" | jq
echo ""

# 6. Wait for session to be running (will go through "starting" -> "running")
echo "6. Waiting for session to be running..."
for i in {1..60}; do
  STATUS_RESPONSE=$(curl -s "$BASE_URL/sessions/$SESSION_ID")
  STATUS=$(echo "$STATUS_RESPONSE" | jq -r '.status')
  ERROR=$(echo "$STATUS_RESPONSE" | jq -r '.error // empty')
  echo "  Attempt $i: status=$STATUS"
  
  if [ "$STATUS" = "running" ]; then
    echo "  Session is running!"
    break
  elif [ "$STATUS" = "error" ]; then
    echo "  Session errored: $ERROR"
    echo "$STATUS_RESPONSE" | jq
    exit 1
  elif [ "$STATUS" = "starting" ]; then
    echo "  Session is starting up..."
  fi
  
  sleep 5
done
echo ""

# 7. Send a prompt
echo "7. Sending prompt..."
curl -s -X POST "$BASE_URL/sessions/$SESSION_ID/prompt" \
  -H "Content-Type: application/json" \
  -d '{
    "text": "What is 2+2? Reply with just the number."
  }' | jq
echo ""

# 8. Get events
echo "8. Getting events..."
curl -s "$BASE_URL/sessions/$SESSION_ID/events" | jq
echo ""

# 9. Get session status
echo "9. Getting final session status..."
curl -s "$BASE_URL/sessions/$SESSION_ID" | jq
echo ""

# 10. Stop the session
echo "10. Stopping session..."
curl -s -X POST "$BASE_URL/sessions/$SESSION_ID/stop" | jq
echo ""

echo "=== Test Complete ==="
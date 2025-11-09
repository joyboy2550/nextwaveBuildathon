#!/bin/bash
# Bash script to kill process using a specific port
# Usage: ./kill-port.sh <port>

if [ -z "$1" ]; then
    echo "Usage: ./kill-port.sh <port>"
    exit 1
fi

PORT=$1

echo "Checking for processes using port $PORT..."

# Find process using the port
PID=$(lsof -ti:$PORT 2>/dev/null || fuser $PORT/tcp 2>/dev/null | awk '{print $1}')

if [ -z "$PID" ]; then
    echo "No process found using port $PORT."
    exit 0
fi

echo "Found process with PID: $PID"
kill -9 $PID 2>/dev/null

if [ $? -eq 0 ]; then
    echo "✓ Process $PID terminated. Port $PORT is now free."
else
    echo "Failed to terminate process $PID. You may need to run with sudo."
    exit 1
fi


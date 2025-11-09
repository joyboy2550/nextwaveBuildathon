# PowerShell script to kill process using a specific port
param(
    [Parameter(Mandatory=$true)]
    [int]$Port
)

Write-Host "Checking for processes using port $Port..." -ForegroundColor Yellow

$processes = Get-NetTCPConnection -LocalPort $Port -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique

if ($processes) {
    foreach ($processId in $processes) {
        $processInfo = Get-Process -Id $processId -ErrorAction SilentlyContinue
        if ($processInfo) {
            Write-Host "Found process: $($processInfo.ProcessName) (PID: $processId)" -ForegroundColor Red
            Stop-Process -Id $processId -Force -ErrorAction SilentlyContinue
            Write-Host "Process $processId ($($processInfo.ProcessName)) terminated." -ForegroundColor Green
        }
    }
    Write-Host ""
    Write-Host "Port $Port is now free." -ForegroundColor Green
} else {
    Write-Host "No process found using port $Port." -ForegroundColor Green
}


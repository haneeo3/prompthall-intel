# Run manually in PowerShell. The key is not written to a file or command history.
$ErrorActionPreference = 'Stop'
$monitorId = Read-Host 'Existing test monitor ID (numbers only)'
if ($monitorId -notmatch '^[0-9]+$') { throw 'Monitor ID must contain numbers only.' }
$secure = Read-Host 'UptimeRobot API key' -AsSecureString
$oldKey = [Environment]::GetEnvironmentVariable('UPTIMEROBOT_API_KEY', 'Process')
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
  $env:UPTIMEROBOT_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
  node (Join-Path $PSScriptRoot '../src/uptime-probe.mjs') $monitorId
  if ($LASTEXITCODE -ne 0) { throw 'The read-only UptimeRobot test failed.' }
} finally {
  if ($null -eq $oldKey) { Remove-Item Env:UPTIMEROBOT_API_KEY -ErrorAction SilentlyContinue } else { $env:UPTIMEROBOT_API_KEY = $oldKey }
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
  $secure.Dispose()
}

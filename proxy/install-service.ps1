# Registers the stxry proxy + tunnel as logon scheduled tasks for the current user.
# SECURITY: the tunnel task is registered DISABLED and is never started here.
# Enable it only after the Cloudflare Access app is live (see README).
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$node = (Get-Command node).Source
$cf = (Get-Command cloudflared).Source
$settings = New-ScheduledTaskSettingsSet -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit (New-TimeSpan -Seconds 0) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
Register-ScheduledTask -TaskName "stxry-proxy" -Force -Trigger $trigger -Settings $settings `
  -Action (New-ScheduledTaskAction -Execute $node -Argument "server.js" -WorkingDirectory $here)
Register-ScheduledTask -TaskName "stxry-tunnel" -Force -Trigger $trigger -Settings $settings `
  -Action (New-ScheduledTaskAction -Execute $cf -Argument "tunnel --config `"$here\cloudflared.yml`" run stxry-proxy")
Disable-ScheduledTask -TaskName "stxry-tunnel"
Start-ScheduledTask -TaskName "stxry-proxy"

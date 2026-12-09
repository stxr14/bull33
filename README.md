# stxry browser

## Fully disabling DevTools (Chrome/Edge policy)

stxry's DevTools lock is best-effort: a web page can't stop a browser from opening its developer tools. The only real block is a browser policy. On a Windows PC you manage, set `DeveloperToolsAvailability` to `2` (DevTools disallowed everywhere). Run these in an elevated Command Prompt, then restart the browser:

```bat
:: Google Chrome
reg add "HKLM\SOFTWARE\Policies\Google\Chrome" /v DeveloperToolsAvailability /t REG_DWORD /d 2 /f

:: Microsoft Edge
reg add "HKLM\SOFTWARE\Policies\Microsoft\Edge" /v DeveloperToolsAvailability /t REG_DWORD /d 2 /f
```

Check it at `chrome://policy` or `edge://policy`. To undo, delete the value (`reg delete "<key>" /v DeveloperToolsAvailability /f`). On school or work devices this policy is usually set by the administrator.

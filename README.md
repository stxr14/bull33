# stxry browser

## Fully disabling DevTools (Chrome/Edge policy)

stxry's DevTools lock is always on (there is no setting to turn it off), but it is still best-effort: a web page can't stop a browser from opening its developer tools. The only real block is a browser policy. On a Windows PC you manage, set `DeveloperToolsAvailability` to `2` (DevTools disallowed everywhere). Run these in an elevated Command Prompt, then restart the browser:

```bat
:: Google Chrome
reg add "HKLM\SOFTWARE\Policies\Google\Chrome" /v DeveloperToolsAvailability /t REG_DWORD /d 2 /f

:: Microsoft Edge
reg add "HKLM\SOFTWARE\Policies\Microsoft\Edge" /v DeveloperToolsAvailability /t REG_DWORD /d 2 /f
```

Check it at `chrome://policy` or `edge://policy`. To undo, delete the value (`reg delete "<key>" /v DeveloperToolsAvailability /f`). On school or work devices this policy is usually set by the administrator.

## Releasing an update

The site is `https://cdn.jsdelivr.net/gh/stxr14/site/index.svg` (mirrors: `stxr14/bull33`, `stxr14/main`). The launcher reads `version.json` (never cached) and loads that release from its immutable tag URL, so visitors get updates without stale browser caches.

1. `npm test` and `npm run e2e` pass.
2. Bump `version.json` (V1.x.x: `v1.0.1`, `v1.1.0`, ...), commit, then `git tag v1.0.1`.
3. `git push bull33 build:main v1.0.1` and `git push origin build:main v1.0.1`
4. Wait until `curl -sI https://cdn.jsdelivr.net/gh/stxr14/bull33@v1.0.1/app/ui/shell.js` is 200 (fresh tags 404 for a few minutes), then purge: `curl https://purge.jsdelivr.net/gh/stxr14/bull33/version.json (and stxr14/main)`

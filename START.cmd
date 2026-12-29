@echo off
setlocal DisableDelayedExpansion
set "KEYNOTE_ROOT=%~dp0"
set "KEYNOTE_CHECK="
if /I "%~1"=="--check" set "KEYNOTE_CHECK=1"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NonInteractive -Command ^
  "$ErrorActionPreference='Stop';" ^
  "$file=Join-Path $env:KEYNOTE_ROOT 'projector.html';" ^
  "$sum=Get-Content -LiteralPath (Join-Path $env:KEYNOTE_ROOT 'SHA256SUMS') -TotalCount 1;" ^
  "if ($sum -notmatch '^([0-9a-f]{64})  projector[.]html$') {throw 'Invalid checksum file'};" ^
  "$expected=$Matches[1];" ^
  "$sha=[System.Security.Cryptography.SHA256]::Create(); try {$actual=[BitConverter]::ToString($sha.ComputeHash([IO.File]::ReadAllBytes($file))).Replace('-','')} finally {$sha.Dispose()};" ^
  "if ($actual -ne $expected) {throw 'File mismatch. Extract the original ZIP again.'};" ^
  "$roots=@($env:ProgramFiles,${env:ProgramFiles(x86)},$env:LOCALAPPDATA);" ^
  "$browser=$null; foreach($app in @('Google\Chrome\Application\chrome.exe','Microsoft\Edge\Application\msedge.exe')) {foreach($dir in $roots) {if($dir){$p=Join-Path $dir $app; if(Test-Path -LiteralPath $p -PathType Leaf){$browser=$p; break}}}; if($browser){break}};" ^
  "if(!$browser){throw 'Open projector.html in desktop Chrome or Edge.'};" ^
  "$url=([System.Uri]::new($file,[System.UriKind]::Absolute)).AbsoluteUri;" ^
  "if(!$url.StartsWith('file:///')) {throw 'Extract to a local folder first.'};" ^
  "Write-Host ('SHA256 OK. Browser: '+[IO.Path]::GetFileName($browser));" ^
  "if(Get-Process -Name adb -ErrorAction SilentlyContinue){Write-Host 'ADB may be using USB. No processes were stopped.'};" ^
  "if($env:KEYNOTE_CHECK){exit 0};" ^
  "$profile=Join-Path ([IO.Path]::GetTempPath()) ('usb-keynote-'+[guid]::NewGuid().ToString('N'));" ^
  "$null=New-Item -ItemType Directory -Path $profile;" ^
  "try { $q=[char]34; $arg='--no-first-run --no-default-browser-check --disable-background-mode --disable-background-networking --disable-extensions --disable-sync --disable-features=Translate --user-data-dir='+$q+$profile+$q+' --app='+$q+$url+$q; Start-Process -FilePath $browser -ArgumentList $arg -Wait }" ^
  "finally {Remove-Item -LiteralPath $profile -Recurse -Force -ErrorAction SilentlyContinue}"
if errorlevel 1 (
  if not defined KEYNOTE_CHECK pause
  exit /b 1
)
exit /b 0

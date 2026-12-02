@echo off
rem ============================================================
rem  PharmQ - open the queue display FULL SCREEN on the TV (2nd monitor) WITH SOUND
rem  Double-click this file on the computer connected to the TV.
rem  Auto-start at boot: press Win+R, type  shell:startup , copy this file there.
rem  Close the display: click on the TV screen, then press Alt+F4.
rem  No 2nd monitor found -> shows a warning and does NOT cover the main screen.
rem ============================================================

set "URL=https://newpongdanaiv.github.io/pharmacy-queue/display.html?autostart=1"

rem --- TV position: leave empty = auto-detect the 2nd monitor (PowerShell, DPI-aware).
rem     If it opens on the wrong screen, set it manually, e.g.  set "TVPOS=1920,0"
set "TVPOS="

if not "%TVPOS%"=="" goto launch
rem Windows may need a few seconds after boot to detect the TV: try up to 6 times (about 30 s)
set /a TRY=0
:detect
set "TVPOS="
for /f "usebackq delims=" %%P in (`powershell -NoProfile -ExecutionPolicy Bypass -EncodedCommand QQBkAGQALQBUAHkAcABlACAALQBUAHkAcABlAEQAZQBmAGkAbgBpAHQAaQBvAG4AIAAnAHUAcwBpAG4AZwAgAFMAeQBzAHQAZQBtAC4AUgB1AG4AdABpAG0AZQAuAEkAbgB0AGUAcgBvAHAAUwBlAHIAdgBpAGMAZQBzADsAIABwAHUAYgBsAGkAYwAgAGMAbABhAHMAcwAgAEQAIAB7ACAAWwBEAGwAbABJAG0AcABvAHIAdAAoACIAdQBzAGUAcgAzADIALgBkAGwAbAAiACkAXQAgAHAAdQBiAGwAaQBjACAAcwB0AGEAdABpAGMAIABlAHgAdABlAHIAbgAgAGIAbwBvAGwAIABTAGUAdABQAHIAbwBjAGUAcwBzAEQAUABJAEEAdwBhAHIAZQAoACkAOwAgAH0AJwAKAFsARABdADoAOgBTAGUAdABQAHIAbwBjAGUAcwBzAEQAUABJAEEAdwBhAHIAZQAoACkAIAB8ACAATwB1AHQALQBOAHUAbABsAAoAQQBkAGQALQBUAHkAcABlACAALQBBAHMAcwBlAG0AYgBsAHkATgBhAG0AZQAgAFMAeQBzAHQAZQBtAC4AVwBpAG4AZABvAHcAcwAuAEYAbwByAG0AcwAKACQAcwAgAD0AIABbAFMAeQBzAHQAZQBtAC4AVwBpAG4AZABvAHcAcwAuAEYAbwByAG0AcwAuAFMAYwByAGUAZQBuAF0AOgA6AEEAbABsAFMAYwByAGUAZQBuAHMAIAB8ACAAVwBoAGUAcgBlAC0ATwBiAGoAZQBjAHQAIAB7ACAALQBuAG8AdAAgACQAXwAuAFAAcgBpAG0AYQByAHkAIAB9ACAAfAAgAFMAZQBsAGUAYwB0AC0ATwBiAGoAZQBjAHQAIAAtAEYAaQByAHMAdAAgADEACgBpAGYAIAAoACQAcwApACAAewAgAFcAcgBpAHQAZQAtAE8AdQB0AHAAdQB0ACAAKAAiAHsAMAB9ACwAewAxAH0AIgAgAC0AZgAgACgAJABzAC4AQgBvAHUAbgBkAHMALgBYACAAKwAgADUAMAApACwAIAAoACQAcwAuAEIAbwB1AG4AZABzAC4AWQAgACsAIAA1ADAAKQApACAAfQAgAGUAbABzAGUAIAB7ACAAVwByAGkAdABlAC0ATwB1AHQAcAB1AHQAIAAiAE4ATwBOAEUAIgAgAH0A`) do set "TVPOS=%%P"
if not "%TVPOS%"=="NONE" if not "%TVPOS%"=="" goto launch
set /a TRY+=1
if %TRY% LSS 6 (
  timeout /t 5 /nobreak >nul
  goto detect
)
powershell -NoProfile -ExecutionPolicy Bypass -EncodedCommand QQBkAGQALQBUAHkAcABlACAALQBBAHMAcwBlAG0AYgBsAHkATgBhAG0AZQAgAFMAeQBzAHQAZQBtAC4AVwBpAG4AZABvAHcAcwAuAEYAbwByAG0AcwAKAFsAUwB5AHMAdABlAG0ALgBXAGkAbgBkAG8AdwBzAC4ARgBvAHIAbQBzAC4ATQBlAHMAcwBhAGcAZQBCAG8AeABdADoAOgBTAGgAbwB3ACgAIgBEDiEOSA4eDhoOCA4tDhcONQ5IDiAAMgAgACgAFw41DicONQ4pACAAFCAgAAgONg4HDiIOMQ4HDkQOIQ5IDkAOGw40DhQOCA4tDkEOKg4UDgcOBA40DicOIABADh4ONw5IDi0ORA4hDkgOQw4rDkkOFw4xDhoOKw4ZDkkOMg4IDkgOMg4iDiIOMg5gAG4AYABuABUOIw4nDggOJw5IDjIOYABuACIgIABADhsONA4UDhcONQ4nDjUOQQ4lDjAOQA4qDjUOIg4aDioOMg4iDiAASABEAE0ASQAgAEEOJQ5JDicOYABuACIgIAAVDjEOSQ4HDggOLQ5ADhsORw4ZDiAAJwACDiIOMg4iDggOLQ4gACgARQB4AHQAZQBuAGQAKQAnACAAKAABDhQOIABXAGkAbgArAFAAIAA+ACAAAg4iDjIOIg4pAGAAbgBgAG4AQQ4lDkkOJw4UDjEOGg5ADhoONA4lDgQOJQ40DgEORA4fDiUOTA4ZDjUOSQ4tDjUOAQ4EDiMOMQ5JDgcOIgAsACAAIgBADhsONA4UDggOLQ4XDjUOJw41DiAALQAgACMOMA4aDhoOQA4jDjUOIg4BDgQONA4nDiMOMQ4aDiIOMg4iACwAIAAiAE8ASwAiACwAIAAiAFcAYQByAG4AaQBuAGcAIgApACAAfAAgAE8AdQB0AC0ATgB1AGwAbAA=
exit /b 1

:launch
set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not exist "%EDGE%" set "EDGE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if not exist "%EDGE%" (
  echo Microsoft Edge not found. Please install Microsoft Edge.
  pause
  exit /b 1
)

rem Separate profile so these settings always apply, even if Edge is already open for the dispensing page.
start "" "%EDGE%" --user-data-dir="%LOCALAPPDATA%\PharmQ-TV" --no-first-run --no-default-browser-check --disable-features=Translate --window-position=%TVPOS% --kiosk "%URL%" --edge-kiosk-type=fullscreen --autoplay-policy=no-user-gesture-required
exit /b 0

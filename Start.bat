@echo off
setlocal
title Flowline
cd /d "%~dp0"
if not exist "ui\index.html" goto missing
if not exist "engine.py" goto missing
if not exist "flowline.py" goto missing

py -3 -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>&1
if not errorlevel 1 goto launcher
python -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>&1
if not errorlevel 1 goto interpreter
echo Could not find Python 3.10 or newer.
echo Install Python from https://www.python.org/downloads/windows/
echo Enable the Python launcher or add Python to PATH during setup.
echo Then run Start.bat again.
goto fail

:missing
echo Flowline needs the entire extracted folder.
echo Right-click the ZIP, select Extract All, and open Start.bat inside Flowline.
goto fail

:launcher
py -3 flowline.py %*
goto finished

:interpreter
python flowline.py %*

:finished
if not errorlevel 1 exit /b 0
echo.
echo Flowline stopped. Check the message above and README.md.
:fail
pause
exit /b 1

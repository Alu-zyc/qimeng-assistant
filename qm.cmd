@echo off
node "%~dp0src\cli.cjs" %*
exit /b %errorlevel%

@echo off
chcp 65001 >nul
set "TARGET=%~dp0launch-desktop.bat"
set "SHORTCUT=%USERPROFILE%\Desktop\بيتزايا وكريب POS.lnk"

powershell -NoProfile -Command "$s=(New-Object -COM WScript.Shell).CreateShortcut('%SHORTCUT%'); $s.TargetPath='%TARGET%'; $s.WorkingDirectory='%~dp0'; $s.Description='بيتزايا وكريب - نظام إدارة المطعم'; $s.Save()"

echo.
echo ============================================
echo  تم إنشاء اختصار "بيتزايا وكريب POS" على سطح المكتب!
echo ============================================
echo.
pause

@echo off
setlocal
chcp 65001 >nul
title RdvVisa
cd /d "%~dp0"

if not exist package.json (
  echo Dossier incomplet. Extrayez d'abord tout le fichier ZIP, puis relancez LANCER.bat.
  goto fin
)
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js n'est pas installe. Installez la version LTS depuis https://nodejs.org puis relancez LANCER.bat.
  goto fin
)
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>20||(a===20&&b>=9)?0:1)"
if errorlevel 1 (
  echo Votre version de Node.js est trop ancienne. Installez la version LTS depuis https://nodejs.org
  goto fin
)
set "ANCIEN="
if exist "..\convoka\data" set "ANCIEN=..\convoka\data"
if exist "..\..\Convoka\convoka\data" set "ANCIEN=..\..\Convoka\convoka\data"
if not exist data if defined ANCIEN (
  echo Reprise des donnees de Convoka...
  xcopy "%ANCIEN%" "data" /e /i /q >nul
  if errorlevel 1 goto reprise
)
if not exist node_modules\.rdvvisa-1.3.0 (
  echo Installation, quelques minutes...
  call npm ci --no-audit --no-fund
  if errorlevel 1 goto erreur
  echo ok> node_modules\.rdvvisa-1.3.0
)
if not exist .next\rdvvisa-1.25.0 (
  echo Preparation de RdvVisa...
  call npm run build
  if errorlevel 1 goto erreur
  echo ok> .next\rdvvisa-1.25.0
)
echo.
echo RdvVisa demarre sur http://localhost:3100
echo Gardez cette fenetre ouverte. Fermez-la pour arreter RdvVisa.
start "" /min cmd /c "ping -n 5 127.0.0.1 >nul & start http://localhost:3100"
call npm start
goto fin

:reprise
echo Les donnees de Convoka n'ont pas pu etre copiees. Fermez Convoka, supprimez le dossier data d'ici, puis relancez.
goto fin

:erreur
echo.
echo L'installation a echoue. Envoyez une capture de cette fenetre.
:fin
pause

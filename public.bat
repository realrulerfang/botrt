@echo off
where cloudflared >nul 2>nul || (winget install --id Cloudflare.cloudflared -e & echo Close this window and run public.bat again & pause & exit /b)
cloudflared tunnel --url http://localhost:3000
pause

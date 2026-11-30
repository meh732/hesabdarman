@echo off
setlocal enabledelayedexpansion

echo ============================================================
echo   Hesabdari Kochak Man - Windows CMD Android APK Builder
echo   Standalone Offline Mode (Ready for Future Site ^& Ads)
echo ============================================================
echo.

set "BUILD_MODE=%~1"
if "%BUILD_MODE%"=="" set "BUILD_MODE=release"

where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js not found in PATH. Install Node.js 20+ and retry.
    exit /b 1
)

where java >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Java JDK 17+ not found in PATH. Install JDK 17 (Adoptium Temurin) and retry.
    exit /b 1
)

if "%ANDROID_HOME%"=="" (
    if exist "%LOCALAPPDATA%\Android\Sdk" (
        set "ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk"
        set "ANDROID_SDK_ROOT=%LOCALAPPDATA%\Android\Sdk"
    )
)

if "%ANDROID_HOME%"=="" (
    echo [ERROR] ANDROID_HOME is not set and default SDK folder was not found.
    echo         Please install Android Command-Line Tools or Android Studio and set ANDROID_HOME.
    exit /b 1
)
echo [OK] Using Android SDK: %ANDROID_HOME%

echo.
echo [1/4] Installing npm dependencies (if needed)...
if not exist "node_modules" (
    call npm install --legacy-peer-deps --no-audit --no-fund
    if errorlevel 1 exit /b 1
)

echo.
echo [2/4] Building standalone web bundle (dist)...
call npm run build
if errorlevel 1 (
    echo [ERROR] Vite build failed.
    exit /b 1
)

echo.
echo [3/4] Copying dist\ into android\app\src\main\assets\public\ ...
set "ASSETS_DIR=android\app\src\main\assets\public"
if exist "%ASSETS_DIR%" rmdir /s /q "%ASSETS_DIR%"
mkdir "%ASSETS_DIR%"
xcopy /E /I /Y /Q "dist\*" "%ASSETS_DIR%\" >nul
if errorlevel 1 (
    echo [ERROR] Failed to copy web assets into Android project.
    exit /b 1
)

echo sdk.dir=%ANDROID_HOME:\=\\%> android\local.properties

echo.
echo [4/4] Locating or bootstrapping Gradle 8.10.2 and building APK (%BUILD_MODE%)...
set "GRADLE_CMD="
if exist "android\gradlew.bat" (
    set "GRADLE_CMD=%CD%\android\gradlew.bat"
) else (
    where gradle >nul 2>nul
    if not errorlevel 1 (
        set "GRADLE_CMD=gradle"
    ) else if exist "%CD%\.gradle-local\gradle-8.10.2\bin\gradle.bat" (
        set "GRADLE_CMD=%CD%\.gradle-local\gradle-8.10.2\bin\gradle.bat"
    ) else (
        echo [INFO] Global gradle not found. Downloading portable Gradle 8.10.2 into .gradle-local ...
        mkdir ".gradle-local" 2>nul
        powershell -NoProfile -ExecutionPolicy Bypass -Command "Invoke-WebRequest -Uri 'https://services.gradle.org/distributions/gradle-8.10.2-bin.zip' -OutFile '.gradle-local\gradle.zip'; Expand-Archive -Path '.gradle-local\gradle.zip' -DestinationPath '.gradle-local' -Force; Remove-Item '.gradle-local\gradle.zip'"
        if exist "%CD%\.gradle-local\gradle-8.10.2\bin\gradle.bat" (
            set "GRADLE_CMD=%CD%\.gradle-local\gradle-8.10.2\bin\gradle.bat"
        )
    )
)

if "%GRADLE_CMD%"=="" (
    echo [ERROR] Could not locate or download Gradle. Please install Gradle 8.x and retry.
    exit /b 1
)

if not exist "android\app\release-keystore.p12" (
    keytool -genkeypair -v -keystore "android\app\release-keystore.p12" -storetype PKCS12 -alias hesabdar -keyalg RSA -keysize 2048 -validity 10000 -storepass hesabdar_release_2026 -keypass hesabdar_release_2026 -dname "CN=Hesabdari Kochak Man, OU=Mobile, O=Hesabdar, L=Tehran, C=IR" >nul 2>nul
)

pushd android
if /I "%BUILD_MODE%"=="release" (
    call "%GRADLE_CMD%" assembleRelease --no-daemon
    set "APK_PATH=android\app\build\outputs\apk\release\app-release.apk"
) else (
    call "%GRADLE_CMD%" assembleDebug --no-daemon
    set "APK_PATH=android\app\build\outputs\apk\debug\app-debug.apk"
)
set "GRADLE_EXIT=%errorlevel%"
popd

if not "%GRADLE_EXIT%"=="0" (
    echo [ERROR] Android Gradle build failed.
    exit /b %GRADLE_EXIT%
)

if not exist "release-apk" mkdir "release-apk"
copy /Y "%APK_PATH%" "release-apk\hesabdari-kochak-man-%BUILD_MODE%.apk" >nul

echo.
echo ============================================================
echo   BUILD SUCCEEDED!
echo   APK Output: release-apk\hesabdari-kochak-man-%BUILD_MODE%.apk
echo ============================================================
endlocal

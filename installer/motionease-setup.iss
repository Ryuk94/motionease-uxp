; MotionEase for Premiere Pro — Windows Installer
; Built with Inno Setup 6.x (https://jrsoftware.org/isinfo.php)
;
; Before compiling:
;   1. Package plugin with Adobe UXP Developer Tool (UDT) → produces motionease-plugin.ccx
;      (No signing or Adobe certificate required for UXP — that was the legacy CEP workflow)
;   2. Run `npm run build-exe` in /local-server → produces motionease-server.exe
;   3. Place both in the dist/ folder referenced below
;
; Plugin installation strategy:
;   We invoke Adobe's Unified Plugin Installer Agent (UPIA) silently.
;   UPIA is bundled with Creative Cloud on every user machine and handles
;   all UXP plugin registration with no prompts and no developer mode required.
;
;   UPIA path (stable across CC versions):
;   C:\Program Files\Common Files\Adobe\Adobe Desktop Common\
;     RemoteComponents\UPI\UnifiedPluginInstallerAgent\UnifiedPluginInstallerAgent.exe

#define AppName "MotionEase for Premiere"
#define AppVersion "1.0.0"
#define AppPublisher "MotionEase"
#define AppURL "https://motionease.app"
#define AppExeName "motionease-server.exe"
#define PluginCCX "motionease-plugin.ccx"
#define ServiceName "motioneaserenderserver.exe"

; UPIA path — constant across CC installs on Windows
#define UPIAPath "{commonpf64}\Common Files\Adobe\Adobe Desktop Common\RemoteComponents\UPI\UnifiedPluginInstallerAgent\UnifiedPluginInstallerAgent.exe"

[Setup]
AppId={{B2F4A3C1-7D8E-4F2A-9B3C-1E5D6A7F8B9C}}
AppName={#AppName}
AppVersion={#AppVersion}
AppPublisher={#AppPublisher}
AppPublisherURL={#AppURL}
AppSupportURL={#AppURL}/support
AppUpdatesURL={#AppURL}/releases
DefaultDirName={commonpf64}\MotionEase
DefaultGroupName={#AppName}
DisableDirPage=yes
OutputDir=..\dist
OutputBaseFilename=MotionEase-Premiere-Setup-v{#AppVersion}
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
MinVersion=10.0
PrivilegesRequired=admin

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Create a &desktop shortcut for MotionEase Dashboard"; GroupDescription: "Additional icons:"

[Files]
; ── Render server ────────────────────────────────────────────────────────────
; Single self-contained executable built with pkg (bundles Node.js runtime)
Source: "..\dist\{#AppExeName}"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\local-server\service-entry.js"; DestDir: "{app}"; Flags: ignoreversion

; ── UXP Plugin CCX ───────────────────────────────────────────────────────────
; Extract the .ccx to {app} so we can pass its full path to UPIA.
; UPIA reads and registers it; the file can be left or deleted after install.
Source: "..\dist\{#PluginCCX}"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\Uninstall {#AppName}"; Filename: "{uninstallexe}"
Name: "{commondesktop}\MotionEase Dashboard"; Filename: "{#AppURL}"; Tasks: desktopicon

[Registry]
; NOTE: No UXP Developer Mode key needed.
; UPIA installs the plugin into the standard CC plugin registry without
; requiring developer mode — this is the correct path for UXP distribution.

; Store install path for uninstaller and future update checks
Root: HKLM; Subkey: "Software\MotionEase"; ValueType: string; ValueName: "InstallDir"; ValueData: "{app}"
Root: HKLM; Subkey: "Software\MotionEase"; ValueType: string; ValueName: "Version"; ValueData: "{#AppVersion}"

[Run]
; ── Step 1: Install the UXP plugin via UPIA ──────────────────────────────────
; /install triggers a silent, no-prompt installation through the CC runtime.
; UPIA exits 0 on success. The /S flag suppresses any UI from UPIA itself.
Filename: "{#UPIAPath}"; \
  Parameters: "/install ""{app}\{#PluginCCX}"""; \
  Flags: waituntilterminated runhidden; \
  StatusMsg: "Installing MotionEase panel into Premiere Pro…"; \
  Check: UPIAExists

; Fallback message if UPIA is not found (CC not installed or unusual path)
; The Code section handles the check — see UPIAExists() below.

; ── Step 2: Install and start the Windows render service ─────────────────────
Filename: "{app}\{#AppExeName}"; \
  Parameters: "--install-service"; \
  Flags: runhidden waituntilterminated; \
  StatusMsg: "Installing local render service…"

Filename: "net"; \
  Parameters: "start ""{#ServiceName}"""; \
  Flags: runhidden waituntilterminated; \
  StatusMsg: "Starting render service…"

; ── Step 3: Open the post-install confirmation page ──────────────────────────
Filename: "{#AppURL}/installed"; \
  Flags: shellexec nowait

[UninstallRun]
; ── Stop and remove the render service ───────────────────────────────────────
Filename: "net"; Parameters: "stop ""{#ServiceName}"""; Flags: runhidden
Filename: "{app}\{#AppExeName}"; Parameters: "--uninstall-service"; Flags: runhidden waituntilterminated

; ── Uninstall the UXP plugin via UPIA ────────────────────────────────────────
; Note: UPIA uninstall takes the plugin ID from manifest.json, not the .ccx path
Filename: "{#UPIAPath}"; \
  Parameters: "/uninstall ""com.motionease.premiere-plugin"""; \
  Flags: runhidden waituntilterminated skipifdoesntexist

[UninstallDelete]
; Remove the .ccx we extracted during install
Type: files; Name: "{app}\{#PluginCCX}"

[Code]
// ─── UPIA existence check ────────────────────────────────────────────────────

function UPIAExists(): Boolean;
var
  upiaPath: String;
begin
  upiaPath := ExpandConstant('{#UPIAPath}');
  Result := FileExists(upiaPath);
  if not Result then begin
    // Non-fatal: log it. The render server still installs.
    // The user can install the panel manually from motionease.app/docs/manual-install
    MsgBox(
      'The Adobe Plugin Installer was not found.' + #13#10 +
      'This usually means Adobe Creative Cloud is not installed.' + #13#10 + #13#10 +
      'The MotionEase render service will still be installed.' + #13#10 +
      'To install the Premiere panel manually, visit:' + #13#10 +
      'motionease.app/docs/manual-install',
      mbInformation, MB_OK
    );
  end;
end;

// ─── Pre-install checks ──────────────────────────────────────────────────────

function InitializeSetup(): Boolean;
begin
  Result := True;

  // Require Windows 10+
  if GetWindowsVersion < $0A000000 then begin
    MsgBox('MotionEase requires Windows 10 or later.', mbError, MB_OK);
    Result := False;
    Exit;
  end;

  // Warn if no Premiere Pro 2026+ installation is detected
  // (Premiere 2026 = v25.x, installs under Adobe Premiere Pro 2026)
  if not DirExists(ExpandConstant('{commonpf64}\Adobe\Adobe Premiere Pro 2026')) then begin
    if MsgBox(
      'Adobe Premiere Pro 2026 (v25.0+) was not detected.' + #13#10 +
      'The MotionEase panel requires Premiere Pro 2026 or later.' + #13#10 + #13#10 +
      'Continue installation anyway?',
      mbConfirmation, MB_YESNO
    ) = IDNO then
      Result := False;
  end;
end;

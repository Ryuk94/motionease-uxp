/**
 * install-service.js
 *
 * Registers the render server as a Windows Service that starts automatically.
 * Uses PowerShell's New-Service for reliable Windows Service registration.
 */

const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const appDir = path.dirname(process.execPath);
const exePath = path.join(appDir, 'motionease-server.exe');

// Verify executable exists
if (!fs.existsSync(exePath)) {
  console.error(`❌ Server executable not found: ${exePath}`);
  process.exit(1);
}

try {
  const serviceName = 'motioneaserenderserver.exe';
  const displayName = 'MotionEase Render Server';
  const description = 'MotionEase local Remotion render engine for Premiere Pro';

  console.log('📝 Creating Windows Service...');
  console.log(`   Name: ${serviceName}`);
  console.log(`   DisplayName: ${displayName}`);
  console.log(`   BinaryPath: ${exePath}\n`);

  // Build PowerShell script - using proper escaping for paths
  const escapedPath = exePath.replace(/\\/g, '`\\');  // Escape backslashes for PowerShell
  const escapedDesc = description.replace(/"/g, '`"'); // Escape quotes

  const psCmd = `
$ErrorActionPreference = 'Stop'
$serviceName = '${serviceName}'
$displayName = '${displayName}'
$description = '${escapedDesc}'
$exePath = '${escapedPath}'

# Remove existing service if it exists
Get-Service -Name $serviceName -ErrorAction SilentlyContinue | Stop-Service -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 200
Get-Service -Name $serviceName -ErrorAction SilentlyContinue | Remove-Service -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 200

# Create new service using New-Service cmdlet
Write-Host "📝 Creating service..."
New-Service -Name $serviceName -BinaryPathName $exePath -DisplayName $displayName -StartupType Automatic -ErrorAction Stop | Out-Null

# Set description via registry (New-Service doesn't support -Description parameter in PS 5.1)
$regPath = "HKLM:\SYSTEM\CurrentControlSet\Services\$serviceName"
Set-ItemProperty -Path $regPath -Name Description -Value $description -Force | Out-Null

Write-Host "✅ Service created successfully"

# Start the service
Write-Host "▶️  Starting service..."
Start-Service -Name $serviceName -ErrorAction SilentlyContinue
Start-Sleep -Seconds 1

# Verify status
$svc = Get-Service -Name $serviceName -ErrorAction SilentlyContinue
if ($svc.Status -eq 'Running') {
  Write-Host "✅ Service is running"
} else {
  Write-Host "⚠️  Service created, status: $($svc.Status)"
  Write-Host "    The service will auto-start on next system boot"
}
`;

  console.log('📝 Creating service with PowerShell New-Service...');
  const output = execSync(`powershell.exe -NoProfile -Command "${psCmd.replace(/"/g, '\\"')}"`, {
    encoding: 'utf-8',
    stdio: 'pipe'
  });
  console.log(output);

  console.log('\n✅ MotionEase render server installed as Windows Service.');
  process.exit(0);

} catch (err) {
  console.error('❌ Service installation failed:');
  console.error(err.message);
  process.exit(1);
}

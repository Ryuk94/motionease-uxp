/**
 * uninstall-service.js
 *
 * Unregisters the MotionEase Windows Service.
 * Uses cmd.exe and sc.exe for reliable service removal.
 */

const { execSync } = require('child_process');

try {
  const serviceName = 'motioneaserenderserver.exe';

  console.log(`Stopping service: ${serviceName}...`);
  try {
    execSync(`cmd.exe /c sc.exe stop ${serviceName}`, { stdio: 'pipe', shell: true });
  } catch {}

  console.log('Removing service...');
  execSync(`cmd.exe /c sc.exe delete ${serviceName}`, { stdio: 'pipe', shell: true });

  console.log('✅ Service removed successfully');
  console.log('✅ MotionEase render server service removed.');
  process.exit(0);

} catch (err) {
  console.error('❌ Service uninstall error:');
  console.error(err.message);
  process.exit(1);
}

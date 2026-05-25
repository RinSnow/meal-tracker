const { spawnSync } = require('child_process');
const path = require('path');

const localAppData = process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE || process.cwd(), 'AppData', 'Local');
const outputDir = path.join(localAppData, 'IntakeTrackerBuild');

function bin(name) {
  return path.join(process.cwd(), 'node_modules', '.bin', process.platform === 'win32' ? `${name}.cmd` : name);
}

function run(command, args) {
  const result = spawnSync(command, args, {
    shell: true,
    stdio: 'inherit',
  });

  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
}

console.log(`Packaging Intake Tracker to ${outputDir}`);
run(bin('tsc'), ['-b']);
run(bin('vite'), ['build']);
run(bin('electron-builder'), ['--dir', `--config.directories.output=${outputDir}`]);

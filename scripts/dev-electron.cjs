const { spawn } = require('child_process');
const http = require('http');
const path = require('path');

const port = 5174;
const url = `http://127.0.0.1:${port}`;

function bin(name) {
  return path.join(process.cwd(), 'node_modules', '.bin', process.platform === 'win32' ? `${name}.cmd` : name);
}

function waitForServer(targetUrl, timeoutMs = 30000) {
  const startedAt = Date.now();

  return new Promise((resolve, reject) => {
    function check() {
      const request = http.get(targetUrl, (response) => {
        response.resume();
        resolve();
      });

      request.on('error', () => {
        if (Date.now() - startedAt > timeoutMs) {
          reject(new Error(`Vite did not start at ${targetUrl}`));
          return;
        }

        setTimeout(check, 250);
      });
    }

    check();
  });
}

const vite = spawn(bin('vite'), ['--host', '127.0.0.1', '--port', String(port)], {
  shell: true,
  stdio: 'inherit',
});

waitForServer(url)
  .then(() => {
    const electron = spawn(bin('electron'), ['.'], {
      env: {
        ...process.env,
        VITE_DEV_SERVER_URL: url,
      },
      shell: true,
      stdio: 'inherit',
    });

    electron.on('exit', (code) => {
      vite.kill();
      process.exit(code ?? 0);
    });
  })
  .catch((error) => {
    vite.kill();
    console.error(error);
    process.exit(1);
  });

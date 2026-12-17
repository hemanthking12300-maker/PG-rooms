const net = require('net');
const { spawn } = require('child_process');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');

function probeHost(port, host) {
  return new Promise((resolve) => {
    const socket = net
      .connect({ port, host })
      .once('connect', () => {
        socket.destroy();
        resolve(true);
      })
      .once('error', () => {
        socket.destroy();
        resolve(false);
      });
  });
}

async function isPortInUse(port) {
  const [v4, v6] = await Promise.all([probeHost(port, '127.0.0.1'), probeHost(port, '::1')]);
  return v4 || v6;
}

function startNodeProcess(name, args, cwd) {
  const child = spawn(process.execPath, args, {
    cwd,
    stdio: 'inherit',
  });

  child.on('exit', (code) => {
    if (code !== null && code !== 0) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });

  return child;
}

async function main() {
  const backendBusy = await isPortInUse(5000);
  const frontendBusy = await isPortInUse(5173);

  if (backendBusy || frontendBusy) {
    console.log('StayFlow PG is already running in another terminal:');
    if (frontendBusy) console.log('  • Frontend: http://localhost:5173');
    if (backendBusy) console.log('  • Backend:  http://localhost:5000');
    console.log('Close or press Ctrl+C in the existing terminal before running `npm run dev` again.');
    process.exit(0);
  }

  console.log('Starting PG Room Booking backend (port 5000) and frontend (port 5173)...');
  const serverProc = startNodeProcess(
    'server',
    ['--watch', 'src/server.js'],
    path.join(rootDir, 'server')
  );
  const clientProc = startNodeProcess(
    'client',
    [path.join(rootDir, 'client', 'node_modules', 'vite', 'bin', 'vite.js')],
    path.join(rootDir, 'client')
  );

  function shutdown() {
    serverProc.kill();
    clientProc.kill();
    process.exit(0);
  }

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main();

import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';

const root = process.cwd();
const nextBin = path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next');

function waitForPort(port, host = '127.0.0.1', timeoutMs = 30000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const sock = net.createConnection({ port, host });
      sock.once('connect', () => {
        sock.end();
        resolve();
      });
      sock.once('error', () => {
        sock.destroy();
        if (Date.now() - start > timeoutMs) {
          reject(new Error(`Timed out waiting for ${host}:${port}`));
        } else {
          setTimeout(attempt, 200);
        }
      });
    };
    attempt();
  });
}

const serverEnv = {
  ...process.env,
  RESERVE_DB_PATH: path.join(root, 'data', 'e2e-reserve.db'),
  RESERVE_LIVE_NETWORK: 'false',
  AI_PROVIDER: 'none',
};

const server = spawn(process.execPath, [nextBin, 'start', '-p', '3100', '-H', '127.0.0.1'], {
  cwd: path.join(root, 'apps', 'web'),
  env: serverEnv,
  stdio: 'pipe',
});

server.stderr.on('data', (d) => process.stderr.write(d));

try {
  await waitForPort(3100);
  const args = process.argv.slice(2);
  const pwCli = path.join(root, 'node_modules', '@playwright', 'test', 'cli.js');
  const pwEnv = {
    ...process.env,
    RESERVE_SKIP_WEBSERVER: '1',
    NO_PROXY: '127.0.0.1,localhost',
    HTTP_PROXY: '',
    HTTPS_PROXY: '',
  };
  const exitCode = await new Promise((resolve) => {
    const child = spawn(process.execPath, [pwCli, 'test', '--workers=1', ...args], {
      cwd: root,
      env: pwEnv,
      stdio: 'inherit',
    });
    child.on('exit', (code) => resolve(code ?? 1));
  });
  process.exitCode = exitCode;
} finally {
  server.kill('SIGKILL');
}

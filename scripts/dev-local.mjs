import path from 'node:path';
import { spawn } from 'node:child_process';

const nextBin = path.join(process.cwd(), 'node_modules', 'next', 'dist', 'bin', 'next');
const child = spawn(process.execPath, [nextBin, 'dev', '-H', '0.0.0.0'], {
  cwd: process.cwd(),
  env: { ...process.env, ENABLE_LOCAL_SQLITE: 'true' },
  stdio: 'inherit',
});

child.on('exit', (code) => {
  process.exit(code ?? 0);
});

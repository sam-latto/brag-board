// Runs every check a commit needs at the same time, so the wait is the slowest
// one instead of all of them added up. Prints the output of any that fail.
import { spawn } from 'node:child_process';

const CHECKS = ['test', 'lint', 'typecheck', 'format:check'];

function run(name) {
  const start = Date.now();
  return new Promise((resolve) => {
    // One command string, because npm is a .cmd file on Windows and needs a shell.
    const child = spawn(`npm run --silent ${name}`, { shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.setEncoding('utf8').on('data', (text) => (output += text));
    child.stderr.setEncoding('utf8').on('data', (text) => (output += text));
    child.on('close', (code) => {
      const passed = code === 0;
      console.log(`${passed ? 'Passed' : 'FAILED'}  ${name} (${Math.round((Date.now() - start) / 1000)}s)`);
      resolve({ name, passed, output });
    });
  });
}

const results = await Promise.all(CHECKS.map(run));
const failures = results.filter((result) => !result.passed);
for (const { name, output } of failures) console.log(`\n--- ${name} ---\n${output}`);
process.exitCode = failures.length > 0 ? 1 : 0;

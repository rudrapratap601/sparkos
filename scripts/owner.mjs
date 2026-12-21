// Run locally: npm run owner
// Prints the three Vercel environment values for your private owner account.
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { hashPassword } from '../server/spark.mjs';

function hidden(prompt) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      reject(new Error('Run this command in an interactive terminal.'));
      return;
    }
    process.stdout.write(prompt);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding('utf8');
    let value = '';
    const finish = (error) => {
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdin.removeListener('data', type);
      process.stdout.write('\n');
      if (error) reject(error);
      else resolve(value);
    };
    function type(chunk) {
      // Arrow and function keys arrive as escape sequences; they are not part of a password.
      if (chunk.startsWith('\u001b')) return;
      for (const char of chunk) {
        if (char === '\r' || char === '\n') return finish();
        if (char === '\u0003') return finish(new Error('Cancelled.'));
        if (char === '\u007f' || char === '\b') {
          if (value) {
            value = value.slice(0, -1);
            process.stdout.write('\b \b');
          }
        } else if (char >= ' ') {
          value += char;
          process.stdout.write('*');
        }
      }
    }
    process.stdin.on('data', type);
  });
}

const ask = createInterface({ input: process.stdin, output: process.stdout });
const email = (await ask.question('Owner email: ')).trim().toLowerCase();
ask.close();
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Enter a valid email address.');
console.log('Each typed character shows as *. Press Enter when done, Backspace to fix, Ctrl+C to cancel.');
const password = await hidden('New SPARK password (12+ characters): ');
if (password.length < 12) throw new Error('Use at least 12 characters.');
if ((await hidden('Repeat password: ')) !== password) throw new Error('Passwords do not match.');
const hash = await hashPassword(password);
console.log(`\nAdd these three values in Vercel → Settings → Environment Variables (Production).`);
console.log('Keep them private. Do not commit them or paste them into chat.\n');
console.log(`SPARK_OWNER_EMAIL=${email}`);
console.log(`SPARK_OWNER_PASSWORD_HASH=${hash}`);
console.log(`SPARK_SESSION_SECRET=${randomBytes(32).toString('base64url')}`);

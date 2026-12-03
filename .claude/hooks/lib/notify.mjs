import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

function beepCommand(name, text) {
  if (process.platform === 'win32') {
    return ['powershell', ['-NoProfile', '-Command', '[console]::beep(880,300)']];
  }
  if (process.platform === 'darwin') {
    return ['afplay', ['/System/Library/Sounds/Ping.aiff']];
  }
  return ['notify-send', [`Agent ${name || 'human'}`, text]];
}

export function notifyHuman(name, text) {
  const dir = join(homedir(), '.lifo');
  mkdirSync(dir, { recursive: true });
  appendFileSync(join(dir, 'notifications.log'), `${new Date().toISOString()} [${name || 'human'}] ${text}\n`);
  try {
    const [cmd, args] = beepCommand(name, text);
    const child = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true });
    // A missing binary (ENOENT) is reported as an 'error' event; it must not crash the hook.
    child.on('error', () => {});
    child.unref();
  } catch {
    // The log line is the record; the beep is a convenience.
  }
}

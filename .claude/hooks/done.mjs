// The leader runs this once the human's request is finished:
//   node .claude/hooks/done.mjs "<one-line summary>"
// It writes "DONE: <summary>" to ~/.lifo/notifications.log and shows a desktop notification, so the human
// (and anything watching that log) knows at once instead of checking the terminal.
import { notifyHuman } from './lib/notify.mjs';

const summary = process.argv.slice(2).join(' ').trim() || 'finished';
notifyHuman(process.env.AGENT_NAME || 'lead-agent', `DONE: ${summary}`);
console.log(`Your human has been notified: DONE: ${summary}`);

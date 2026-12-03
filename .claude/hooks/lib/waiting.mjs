const WAIT_RE = /\b(wait(ing|s)?[ -](for|until|on)|poll(ing|s)?\b|until\b[^;]*;\s*do\b|while\s+(true|:|1)\b|start-sleep)/i;
const OTHER_AGENT_RE = /\b(mail|inbox|commit|branch|merge|agent|worker|leader)\b/i;
const LONG_SLEEP_RE = /\bsleep\s+(\d+)/i;

// Spots a tool call whose purpose is to sit and wait for another agent instead of ending the turn.
// Background servers and builds are fine; background waits, long sleeps and watches on other agents are not.
export function waitIntent(toolName, input = {}) {
  const text = `${input.description ?? ''} ${input.command ?? ''}`;
  if (toolName === 'Monitor') return OTHER_AGENT_RE.test(text) ? 'a watch on another agent' : null;
  if (toolName !== 'Bash') return null;
  if (input.run_in_background && WAIT_RE.test(text)) return 'a background wait';
  const sleep = LONG_SLEEP_RE.exec(input.command ?? '');
  if (sleep && Number(sleep[1]) >= 30) return `a ${sleep[1]}-second sleep`;
  return null;
}

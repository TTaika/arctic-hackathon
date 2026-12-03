import { readFileSync } from 'node:fs';
import { agentEnv } from './lib/mail.mjs';
import { notifyHuman } from './lib/notify.mjs';

const input = JSON.parse(readFileSync(0, 'utf8').replace(/^\uFEFF/, '') || '{}');
notifyHuman(agentEnv().name, `${input.notification_type ?? 'notification'}: ${input.message ?? ''}`);

export const TEMPLATES = Object.freeze({
  music: { label: 'Music composer (instrumental)', description: 'Create a playable procedural instrumental WAV. No vocals, learned music model or live trend data.' },
  echo: { label: 'Echo', description: 'Return the input unchanged.' },
  greeting: { label: 'Greeting', description: 'Use the supplied name in a welcome message.' },
  analytics: { label: 'Text analytics', description: 'Count words, characters and nonempty lines.' },
  checklist: { label: 'Task checklist', description: 'Turn one task per line into a numbered list.' },
  support: { label: 'FAQ responder', description: 'Answer a known FAQ from a question/answer pair, otherwise report no match.' },
  notification: { label: 'Notification draft', description: 'Create a local draft only. Nothing is sent.' }
});
const fail = message => { throw new Error(message); };
const text = (value, max, label, required = true) => {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) fail(label + ' is missing or too long.');
  return value;
};
export function normalizeBot(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) fail('Invalid blueprint.');
  if (!Object.hasOwn(TEMPLATES, raw.template)) fail('Unsupported template.');
  const name = text(raw.name, 50, 'Name').trim();
  if (name.length < 3) fail('Name must be at least three characters.');
  const purpose = text(raw.purpose ?? '', 500, 'Purpose', false).trim();
  const config = text(raw.config ?? '', 2000, 'Template configuration', false).trim();
  if (raw.template === 'support') {
    const lines = config.split('\n').filter(line => line.trim());
    if (!lines.length || lines.some(line => {
      const i = line.indexOf('|'); return i < 1 || !line.slice(i + 1).trim();
    })) fail('FAQ configuration requires question | answer lines.');
  }
  return { name, purpose, template: raw.template, config };
}
export function executeBot(raw, input) {
  const bot = normalizeBot(raw);
  text(input, 10000, 'Input');
  const clean = input.trim();
  switch (bot.template) {
    case 'music': fail('Select Music composer in Bot Studio for audio generation.');
    case 'echo': return input;
    case 'greeting': return 'Welcome, ' + clean + '!';
    case 'analytics': return JSON.stringify({ words: clean.split(/\s+/u).length, characters: Array.from(input).length, lines: input.split(/\r?\n/).filter(x => x.trim()).length });
    case 'checklist': return input.split(/\r?\n/).map(x => x.trim()).filter(Boolean).map((x, i) => (i + 1) + '. ' + x).join('\n');
    case 'support': {
      const match = bot.config.split('\n').filter(x => x.trim()).map(x => {
        const i = x.indexOf('|'); return [x.slice(0,i).trim().toLowerCase(), x.slice(i+1).trim()];
      }).find(([q]) => q === clean.toLowerCase());
      return match ? match[1] : 'No matching answer. Human review needed.';
    }
    case 'notification': return 'Draft: ' + clean;
    default: fail('Unsupported template.');
  }
}
export function runWithReceipt(bot, input, expected, now = () => performance.now()) {
  text(expected, 20000, 'Expected output', false);
  const start = now();
  const result = executeBot(bot, input);
  return { id: crypto.randomUUID(), botId: bot.id, botName: bot.name, template: bot.template, input, output: result, expected, verdict: expected === '' ? 'executed' : result === expected ? 'pass' : 'fail', durationMs: Math.max(0, Math.round((now() - start)*100)/100), at: new Date().toISOString() };
}
export function importBlueprint(value) {
  if (!value || value.version !== 1 || !value.bot) fail('Unsupported blueprint version.');
  return normalizeBot(value.bot);
}

import type {
  AdaptiveCard,
  LogFields,
  LogLevel,
  LogRecord,
  TeamsAttachment,
  TeamsMessage,
} from './types.js';

const LEVEL_META: Record<
  LogLevel,
  { emoji: string; color: 'Good' | 'Accent' | 'Warning' | 'Attention' }
> = {
  debug: { emoji: '🔍', color: 'Accent' },
  info: { emoji: 'ℹ️', color: 'Good' },
  warn: { emoji: '⚠️', color: 'Warning' },
  error: { emoji: '🚨', color: 'Attention' },
};

const STACK_MAX_LENGTH = 3000;

interface CardContext {
  appName?: string | undefined;
  environment?: string | undefined;
}

/** Turn a single record into one Adaptive Card. */
function buildCard(record: LogRecord, ctx: CardContext): AdaptiveCard {
  const meta = LEVEL_META[record.level];
  const body: unknown[] = [];

  body.push({
    type: 'TextBlock',
    text: `${meta.emoji} ${record.level.toUpperCase()}${ctx.appName ? ` · ${ctx.appName}` : ''}`,
    weight: 'Bolder',
    size: 'Medium',
    color: meta.color,
    wrap: true,
  });

  body.push({
    type: 'TextBlock',
    text: record.message || '(no message)',
    wrap: true,
    spacing: 'Small',
  });

  const facts = buildFacts(record, ctx);
  if (facts.length > 0) {
    body.push({ type: 'FactSet', facts, spacing: 'Medium' });
  }

  if (record.error?.stack) {
    body.push({
      type: 'TextBlock',
      text: truncate(record.error.stack, STACK_MAX_LENGTH),
      wrap: true,
      fontType: 'Monospace',
      size: 'Small',
      isSubtle: true,
      spacing: 'Medium',
    });
  }

  return {
    $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
    type: 'AdaptiveCard',
    version: '1.5',
    msteams: { width: 'Full' },
    body,
  };
}

function buildFacts(record: LogRecord, ctx: CardContext): { title: string; value: string }[] {
  const facts: { title: string; value: string }[] = [];

  facts.push({
    title: 'Time',
    value: new Date(record.timestamp).toISOString(),
  });
  if (ctx.environment) {
    facts.push({ title: 'Environment', value: ctx.environment });
  }
  if (record.error?.name) {
    facts.push({ title: 'Error type', value: record.error.name });
  }

  appendFields(facts, record.context);
  appendFields(facts, record.fields);

  return facts;
}

function appendFields(
  facts: { title: string; value: string }[],
  fields: LogFields | undefined,
): void {
  if (!fields) return;
  for (const [key, value] of Object.entries(fields)) {
    facts.push({ title: key, value: stringifyValue(value) });
  }
}

function stringifyValue(value: unknown): string {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (typeof value === 'string') return value;
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}\n…(truncated)` : text;
}

/**
 * Conservative per-message byte budget. Teams rejects oversized payloads; the real ceiling is
 * higher, but staying well under it leaves headroom for a user `transform`.
 */
const DEFAULT_MAX_MESSAGE_BYTES = 24_000;

// Serialized length of the envelope around an empty attachments array.
const ENVELOPE_BYTES = '{"type":"message","attachments":[]}'.length;

function buildAttachment(record: LogRecord, ctx: CardContext): TeamsAttachment {
  return {
    contentType: 'application/vnd.microsoft.card.adaptive',
    contentUrl: null,
    content: buildCard(record, ctx),
  };
}

/** Pack one or more records into the message format accepted by a Teams workflow. */
export function buildMessage(records: LogRecord[], ctx: CardContext): TeamsMessage {
  return {
    type: 'message',
    attachments: records.map((record) => buildAttachment(record, ctx)),
  };
}

/**
 * Pack records into one or more messages, starting a new message whenever the next card would push
 * the serialized payload past `maxBytes`. A single oversized card is still emitted on its own (its
 * stack is already truncated, bounding the worst case). Each group keeps the records it contains so
 * callers can apply a per-message `transform`.
 */
export function buildMessages(
  records: LogRecord[],
  ctx: CardContext,
  maxBytes = DEFAULT_MAX_MESSAGE_BYTES,
): { message: TeamsMessage; records: LogRecord[] }[] {
  const groups: { message: TeamsMessage; records: LogRecord[] }[] = [];
  let attachments: TeamsAttachment[] = [];
  let groupRecords: LogRecord[] = [];
  let size = ENVELOPE_BYTES;

  for (const record of records) {
    const attachment = buildAttachment(record, ctx);
    const cost = JSON.stringify(attachment).length + 1; // +1 for the joining comma
    if (attachments.length > 0 && size + cost > maxBytes) {
      groups.push({ message: { type: 'message', attachments }, records: groupRecords });
      attachments = [];
      groupRecords = [];
      size = ENVELOPE_BYTES;
    }
    attachments.push(attachment);
    groupRecords.push(record);
    size += cost;
  }

  if (attachments.length > 0) {
    groups.push({ message: { type: 'message', attachments }, records: groupRecords });
  }
  return groups;
}

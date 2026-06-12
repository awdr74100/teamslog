import type {
  AdaptiveCard,
  CardRenderContext,
  CardRenderer,
  LogFields,
  LogLevel,
  LogRecord,
  TeamsAttachment,
  TeamsMessage,
} from './types.js';

type ContainerStyle = 'good' | 'accent' | 'warning' | 'attention';

const LEVEL_META: Record<
  LogLevel,
  {
    emoji: string;
    color: 'Good' | 'Accent' | 'Warning' | 'Attention';
    container: ContainerStyle;
  }
> = {
  debug: { emoji: '🔍', color: 'Accent', container: 'accent' },
  info: { emoji: 'ℹ️', color: 'Good', container: 'good' },
  warn: { emoji: '⚠️', color: 'Warning', container: 'warning' },
  error: { emoji: '🚨', color: 'Attention', container: 'attention' },
};

const DEFAULT_STACK_MAX_LENGTH = 3000;
const DETAILED_STACK_MAX_LENGTH = 6000;

/** Tunables shared by the built-in templates; combine them to compose a card variant. */
interface CardStyle {
  /** Set the Teams card width to `Full`; omit for the default narrower width. */
  fullWidth: boolean;
  /** Include the error stack trace as a monospace block. */
  includeStack: boolean;
  /** Maximum stack length before truncation. */
  stackMaxLength: number;
  /** Wrap the card body in a container tinted by severity. */
  panel: boolean;
}

function titleBlock(record: LogRecord, ctx: CardRenderContext): unknown {
  const meta = LEVEL_META[record.level];
  return {
    type: 'TextBlock',
    text: `${meta.emoji} ${record.level.toUpperCase()}${ctx.appName ? ` · ${ctx.appName}` : ''}`,
    weight: 'Bolder',
    size: 'Medium',
    color: meta.color,
    wrap: true,
  };
}

function messageBlock(record: LogRecord): unknown {
  return {
    type: 'TextBlock',
    text: record.message || '(no message)',
    wrap: true,
    spacing: 'Small',
  };
}

function stackBlock(stack: string, maxLength: number): unknown {
  return {
    type: 'TextBlock',
    text: truncate(stack, maxLength),
    wrap: true,
    fontType: 'Monospace',
    size: 'Small',
    isSubtle: true,
    spacing: 'Medium',
  };
}

/** Shared assembly logic behind the built-in templates. */
function composeCard(record: LogRecord, ctx: CardRenderContext, style: CardStyle): AdaptiveCard {
  const blocks: unknown[] = [titleBlock(record, ctx), messageBlock(record)];

  const facts = buildFacts(record, ctx);
  if (facts.length > 0) {
    blocks.push({ type: 'FactSet', facts, spacing: 'Medium' });
  }

  if (style.includeStack && record.error?.stack) {
    blocks.push(stackBlock(record.error.stack, style.stackMaxLength));
  }

  const body: unknown[] = style.panel
    ? [{ type: 'Container', style: LEVEL_META[record.level].container, bleed: true, items: blocks }]
    : blocks;

  const card: AdaptiveCard = {
    $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
    type: 'AdaptiveCard',
    version: '1.5',
    body,
  };
  if (style.fullWidth) card.msteams = { width: 'Full' };
  return card;
}

/** Balanced default: title, message, facts and a truncated stack, at full width. */
export const defaultCard: CardRenderer = (record, ctx) =>
  composeCard(record, ctx, {
    fullWidth: true,
    includeStack: true,
    stackMaxLength: DEFAULT_STACK_MAX_LENGTH,
    panel: false,
  });

/** Minimal variant: drops the stack block and the full width for a denser channel feed. */
export const compactCard: CardRenderer = (record, ctx) =>
  composeCard(record, ctx, {
    fullWidth: false,
    includeStack: false,
    stackMaxLength: DEFAULT_STACK_MAX_LENGTH,
    panel: false,
  });

/** Richest variant: severity-tinted panel and a longer stack trace, at full width. */
export const detailedCard: CardRenderer = (record, ctx) =>
  composeCard(record, ctx, {
    fullWidth: true,
    includeStack: true,
    stackMaxLength: DETAILED_STACK_MAX_LENGTH,
    panel: true,
  });

function buildFacts(record: LogRecord, ctx: CardRenderContext): { title: string; value: string }[] {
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

function buildAttachment(
  record: LogRecord,
  ctx: CardRenderContext,
  render: CardRenderer,
): TeamsAttachment {
  return {
    contentType: 'application/vnd.microsoft.card.adaptive',
    contentUrl: null,
    content: render(record, ctx),
  };
}

/** Pack one or more records into the message format accepted by a Teams workflow. */
export function buildMessage(
  records: LogRecord[],
  ctx: CardRenderContext,
  render: CardRenderer = defaultCard,
): TeamsMessage {
  return {
    type: 'message',
    attachments: records.map((record) => buildAttachment(record, ctx, render)),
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
  ctx: CardRenderContext,
  render: CardRenderer = defaultCard,
  maxBytes = DEFAULT_MAX_MESSAGE_BYTES,
): { message: TeamsMessage; records: LogRecord[] }[] {
  const groups: { message: TeamsMessage; records: LogRecord[] }[] = [];
  let attachments: TeamsAttachment[] = [];
  let groupRecords: LogRecord[] = [];
  let size = ENVELOPE_BYTES;

  for (const record of records) {
    const attachment = buildAttachment(record, ctx, render);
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

import { postToTeams, type TeamsMessage } from '@teams-logger/core';
import { createError, defineEventHandler, readBody } from 'h3';
import { useRuntimeConfig } from 'nitropack/runtime';

/**
 * Proxy-mode transport: receives the Adaptive Card message the client built and forwards it to the
 * server-only webhook, so the webhook never reaches the browser. Harden this route (auth, rate
 * limiting) as needed for your app.
 */
export default defineEventHandler(async (event) => {
  const webhook = useRuntimeConfig().teamsLogger.webhook;
  if (!webhook) {
    throw createError({ statusCode: 503, statusMessage: 'teams-logger webhook is not configured' });
  }

  const message = await readBody<TeamsMessage>(event);
  await postToTeams(message, { webhook });
  return { ok: true };
});

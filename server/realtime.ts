import type { Request, Response } from 'express';

export type QueueEventName =
  | 'connected'
  | 'queue:updated'
  | 'token:created'
  | 'message:sent'
  | 'message:read'
  | 'department:updated'
  | 'appointment:updated'
  | 'settings:updated'
  | 'staff:updated';

interface SseClient {
  id: number;
  res: Response;
  departmentId: string | null;
}

const clients = new Map<number, SseClient>();
let nextClientId = 1;
let eventVersion = 0;

/**
 * Registers an authenticated or public SSE listener for non-PII queue change notifications.
 * Clients refetch their role-scoped data when an event arrives, ensuring zero personal data
 * is ever leaked across the broadcast channel.
 */
export function registerQueueSseClient(req: Request, res: Response, departmentId: string | null): void {
  const clientId = nextClientId++;

  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  const client: SseClient = { id: clientId, res, departmentId };
  clients.set(clientId, client);

  writeEvent(client, 'connected', {
    version: eventVersion,
    timestamp: new Date().toISOString(),
  });

  const heartbeat = setInterval(() => {
    try {
      res.write(`: keepalive ${Date.now()}\n\n`);
    } catch {
      cleanup();
    }
  }, 20_000);

  const cleanup = () => {
    clearInterval(heartbeat);
    clients.delete(clientId);
  };

  req.on('close', cleanup);
  req.on('aborted', cleanup);
  res.on('error', cleanup);
}

function writeEvent(client: SseClient, event: QueueEventName, payload: Record<string, unknown>): void {
  try {
    const data = JSON.stringify(payload);
    client.res.write(`id: ${eventVersion}\nevent: ${event}\ndata: ${data}\n\n`);
  } catch {
    clients.delete(client.id);
  }
}

export interface BroadcastQueueEventInput {
  type: QueueEventName;
  department_id?: string | null;
  token_number?: string | null;
  queue_status?: string | null;
  entity_id?: string | null;
  reason?: string | null;
  is_demo?: boolean | null;
}

/**
 * Broadcasts a minimal, non-PII event to matching SSE listeners.
 */
export function broadcastQueueEvent(input: BroadcastQueueEventInput): void {
  if (clients.size === 0) return;
  eventVersion += 1;

  const event = input.type;
  const payload = {
    version: eventVersion,
    timestamp: new Date().toISOString(),
    department_id: input.department_id ?? null,
    token_number: input.token_number ?? null,
    status: input.queue_status ?? null,
    entity_id: input.entity_id ?? null,
    reason: input.reason ?? null,
    is_demo: typeof input.is_demo === 'boolean' ? input.is_demo : null,
  };

  for (const client of clients.values()) {
    if (
      input.department_id &&
      client.departmentId &&
      client.departmentId !== input.department_id &&
      event !== 'department:updated' &&
      event !== 'settings:updated'
    ) {
      continue;
    }
    writeEvent(client, event, payload);
  }
}

export function getRealtimeClientCount(): number {
  return clients.size;
}

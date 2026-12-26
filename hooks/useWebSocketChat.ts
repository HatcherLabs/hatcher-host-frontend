// ============================================================
// useWebSocketChat — WebSocket-based real-time chat streaming
// Progressive enhancement: falls back to HTTP SSE if WS fails.
// ============================================================

import { useRef, useCallback, useEffect, useState } from 'react';
import { API_URL } from '@/lib/config';
import type { ChatAttachmentPayload } from '@/lib/api/methods';
import type { ChatThinkingEventPayload, ChatToolEventPayload, ChatUsagePayload } from '@/lib/api/chatStreamEvents';

/** Derive ws:// or wss:// URL from the API base URL */
function getWsUrl(agentId: string): string {
  const base = API_URL.replace(/^http/, 'ws');
  return `${base}/agents/${agentId}/ws`;
}

type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'error';

/** Structured tool-call event surfaced from the agent container while
 *  it runs its agentic loop. UI consumers render an inline indicator
 *  ("🔧 calling exec…") so users see what the agent is doing instead
 *  of staring at silence between thinking and final answer. */
export type ChatToolEvent = ChatToolEventPayload;
export type ChatThinkingEvent = ChatThinkingEventPayload;
export type ChatUsageEvent = ChatUsagePayload;

export interface LiveChatMessage {
  id: string;
  agentId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  source: 'cron' | 'workflow' | 'agent' | 'system';
  ts: number;
  metadata?: Record<string, unknown>;
}

export interface ChatTurnSnapshot {
  id: string;
  agentId: string;
  sessionId: string;
  startedAt: number;
  revision: number;
  status: 'active' | 'completed' | 'aborted' | 'error';
  content: string;
  metadata: unknown;
  thinkingActive: boolean;
  messageId?: string;
  error?: string;
}

interface UseWebSocketChatOptions {
  agentId: string;
  sessionId?: string | null;
  onResume?: (snapshot: ChatTurnSnapshot | null, sessionId: string) => void;
  /** Whether the hook should attempt to connect (e.g. only when authenticated) */
  enabled?: boolean;
  onToken: (token: string) => void;
  onDone: (content: string, model: string) => void;
  onError: (error: string) => void;
  /** Called when the agent invokes a tool mid-stream. Optional — chats
   *  that don't render tool indicators can omit. */
  onToolEvent?: (evt: ChatToolEvent) => void;
  /** Called when the runtime/provider emits visible reasoning trace events. */
  onThinkingEvent?: (evt: ChatThinkingEvent) => void;
  /** Called after chat_done with the AI credit cost of the finished turn.
   *  Only sent when the turn actually consumed hosted credits. */
  onUsage?: (usage: ChatUsageEvent) => void;
  /** Called when the server pushes a complete message that was not
   *  initiated by the current input request, e.g. cron/workflow output. */
  onMessage?: (message: LiveChatMessage) => void;
  /** Called when connection status changes */
  onStatusChange?: (agentId: string, status: string) => void;
  onRateLimit?: (error: string, limit: number, used: number) => void;
}

interface UseWebSocketChatReturn {
  /** Mark a locally streaming HTTP turn so previews cannot duplicate tokens. */
  trackLocalTurn: (turnId: string | null) => void;
  /** Send a chat message through the WebSocket */
  send: (
    message: string,
    history?: Array<{ role: 'user' | 'assistant'; content: string }>,
    sessionId?: string | null,
    attachments?: ChatAttachmentPayload[],
  ) => boolean;
  /** Current connection state */
  connectionState: ConnectionState;
  /** Whether the WebSocket is connected and ready to send */
  isConnected: boolean;
  /** Manually disconnect */
  disconnect: () => void;
  /** Ask the backend to stop the current chat stream on this socket. */
  abort: () => boolean;
  /** Manually reconnect */
  reconnect: () => void;
}

const MAX_RECONNECT_ATTEMPTS = 5;
const RECONNECT_BASE_DELAY_MS = 1000;
const CHAT_KEEPALIVE_MS = 25_000;

export function useWebSocketChat({
  agentId,
  sessionId,
  onResume,
  enabled = true,
  onToken,
  onDone,
  onError,
  onToolEvent,
  onThinkingEvent,
  onUsage,
  onMessage,
  onStatusChange,
  onRateLimit,
}: UseWebSocketChatOptions): UseWebSocketChatReturn {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keepAliveTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>('disconnected');
  const enabledRef = useRef(enabled);
  const agentIdRef = useRef(agentId);
  const sessionIdRef = useRef(sessionId);
  const onResumeRef = useRef(onResume);
  const localTurnIdRef = useRef<string | null>(null);
  const resumedTurnIdRef = useRef<string | null>(null);
  sessionIdRef.current = sessionId;
  onResumeRef.current = onResume;

  // Keep refs in sync for callbacks
  enabledRef.current = enabled;
  agentIdRef.current = agentId;

  // Store latest callbacks in refs to avoid reconnection on callback changes
  const onTokenRef = useRef(onToken);
  const onDoneRef = useRef(onDone);
  const onErrorRef = useRef(onError);
  const onToolEventRef = useRef(onToolEvent);
  const onThinkingEventRef = useRef(onThinkingEvent);
  const onUsageRef = useRef(onUsage);
  const onMessageRef = useRef(onMessage);
  const onStatusChangeRef = useRef(onStatusChange);
  const onRateLimitRef = useRef(onRateLimit);
  onTokenRef.current = onToken;
  onDoneRef.current = onDone;
  onErrorRef.current = onError;
  onToolEventRef.current = onToolEvent;
  onThinkingEventRef.current = onThinkingEvent;
  onUsageRef.current = onUsage;
  onMessageRef.current = onMessage;
  onStatusChangeRef.current = onStatusChange;
  onRateLimitRef.current = onRateLimit;

  const cleanup = useCallback(() => {
    if (keepAliveTimerRef.current) {
      clearInterval(keepAliveTimerRef.current);
      keepAliveTimerRef.current = null;
    }
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.onopen = null;
      wsRef.current.onmessage = null;
      wsRef.current.onerror = null;
      wsRef.current.onclose = null;
      if (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING) {
        wsRef.current.close(1000, 'cleanup');
      }
      wsRef.current = null;
    }
    localTurnIdRef.current = null;
  }, []);

  const connect = useCallback(() => {
    if (!enabledRef.current) return;

    cleanup();
    setConnectionState('connecting');

    const url = getWsUrl(agentIdRef.current);
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => {
      keepAliveTimerRef.current = setInterval(() => {
        if (wsRef.current !== ws || ws.readyState !== WebSocket.OPEN) return;
        ws.send(JSON.stringify({ type: 'ping' }));
      }, CHAT_KEEPALIVE_MS);
    };

    ws.onmessage = (event) => {
      if (wsRef.current !== ws) return;
      let msg: { type: string; payload: Record<string, unknown> };
      try {
        msg = JSON.parse(event.data as string);
      } catch {
        return;
      }

      switch (msg.type) {
        case 'chat_resume': {
          if (msg.payload.sessionId !== sessionIdRef.current) break;
          const snapshot = msg.payload.snapshot as ChatTurnSnapshot | null;
          // The original socket already receives individual tokens. After a
          // reconnect its id is cleared and absolute snapshots take over.
          if (localTurnIdRef.current) break;
          resumedTurnIdRef.current = snapshot?.id ?? null;
          onResumeRef.current?.(snapshot, msg.payload.sessionId as string);
          break;
        }
        case 'chat_token':
          onTokenRef.current(msg.payload.token as string);
          break;
        case 'chat_done':
          onDoneRef.current(
            msg.payload.content as string,
            msg.payload.model as string,
          );
          break;
        case 'chat_response':
          // Legacy non-streaming response (full content at once)
          // Emit as token + done for uniform handling
          onTokenRef.current(msg.payload.content as string);
          onDoneRef.current(
            msg.payload.content as string,
            msg.payload.model as string,
          );
          break;
        case 'chat_error':
          onErrorRef.current(msg.payload.error as string);
          break;
        case 'chat_aborted':
          break;
        case 'chat_tool_event':
          if (onToolEventRef.current) {
            onToolEventRef.current({
              callId: msg.payload.callId as string,
              name: msg.payload.name as string,
              phase: msg.payload.phase as 'start' | 'done',
              argsPreview: msg.payload.argsPreview as string | undefined,
              resultPreview: msg.payload.resultPreview as string | undefined,
              agentId: msg.payload.agentId as string | undefined,
            });
          }
          break;
        case 'chat_thinking_event':
          if (onThinkingEventRef.current) {
            onThinkingEventRef.current({
              phase: msg.payload.phase as 'start' | 'delta' | 'done',
              label: msg.payload.label as string | undefined,
              content: msg.payload.content as string | undefined,
              agentId: msg.payload.agentId as string | undefined,
            });
          }
          break;
        case 'chat_usage':
          if (onUsageRef.current) {
            const credits = msg.payload.credits;
            const inputTokens = msg.payload.inputTokens;
            const outputTokens = msg.payload.outputTokens;
            const model = typeof msg.payload.model === 'string'
              ? msg.payload.model.trim().slice(0, 128)
              : '';
            if (
              typeof credits === 'number' &&
              typeof inputTokens === 'number' &&
              typeof outputTokens === 'number'
            ) {
              onUsageRef.current({
                credits,
                inputTokens,
                outputTokens,
                ...(model ? { model } : {}),
              });
            }
          }
          break;
        case 'chat_message':
          if (msg.payload.sessionId && msg.payload.sessionId !== sessionIdRef.current) break;
          if ((msg.payload.metadata as Record<string, unknown> | undefined)?.turnId === resumedTurnIdRef.current) break;
          if (onMessageRef.current) {
            onMessageRef.current(msg.payload as unknown as LiveChatMessage);
          }
          break;
        case 'pong':
          break;
        case 'rate_limit':
          if (onRateLimitRef.current) {
            onRateLimitRef.current(
              msg.payload.error as string,
              msg.payload.limit as number,
              msg.payload.used as number,
            );
          } else {
            onErrorRef.current(msg.payload.error as string);
          }
          break;
        case 'agent_status':
          reconnectAttemptsRef.current = 0;
          setConnectionState('connected');
          if (sessionIdRef.current) {
            ws.send(JSON.stringify({ type: 'resume', sessionId: sessionIdRef.current }));
          }
          if (onStatusChangeRef.current) {
            onStatusChangeRef.current(
              msg.payload.agentId as string,
              msg.payload.status as string,
            );
          }
          break;
      }
    };

    ws.onerror = () => {
      // onerror is always followed by onclose, so we handle reconnect there
    };

    ws.onclose = (event) => {
      if (wsRef.current !== ws) return;
      if (keepAliveTimerRef.current) {
        clearInterval(keepAliveTimerRef.current);
        keepAliveTimerRef.current = null;
      }
      wsRef.current = null;
      localTurnIdRef.current = null;

      // Don't reconnect if explicitly closed or auth failure
      if (event.code === 1000 || event.code === 1008) {
        setConnectionState('disconnected');
        return;
      }

      // Attempt reconnect with exponential backoff
      if (reconnectAttemptsRef.current < MAX_RECONNECT_ATTEMPTS && enabledRef.current) {
        setConnectionState('connecting');
        const delay = RECONNECT_BASE_DELAY_MS * Math.pow(2, reconnectAttemptsRef.current);
        reconnectAttemptsRef.current++;
        reconnectTimerRef.current = setTimeout(() => {
          connect();
        }, delay);
      } else {
        setConnectionState('error');
      }
    };
  }, [cleanup]);

  // Connect on mount / when agentId or enabled changes
  useEffect(() => {
    if (enabled) {
      connect();
    } else {
      cleanup();
      setConnectionState('disconnected');
    }
    return cleanup;
  }, [agentId, enabled, connect, cleanup]);

  useEffect(() => {
    resumedTurnIdRef.current = null;
    const ws = wsRef.current;
    if (sessionId && ws?.readyState === WebSocket.OPEN && connectionState === 'connected') {
      ws.send(JSON.stringify({ type: 'resume', sessionId }));
    }
  }, [sessionId, connectionState]);

  const send = useCallback(
    (
      message: string,
      history?: Array<{ role: 'user' | 'assistant'; content: string }>,
      sessionId?: string | null,
      attachments?: ChatAttachmentPayload[],
    ): boolean => {
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
        return false;
      }
      try {
        const turnId = crypto.randomUUID();
        localTurnIdRef.current = turnId;
        resumedTurnIdRef.current = null;
        wsRef.current.send(JSON.stringify({
          message,
          turnId,
          ...(sessionId ? { sessionId } : {}),
          ...(history?.length ? { history } : {}),
          ...(attachments?.length ? { attachments } : {}),
        }));
        return true;
      } catch {
        return false;
      }
    },
    [],
  );

  const disconnect = useCallback(() => {
    cleanup();
    setConnectionState('disconnected');
  }, [cleanup]);

  const abort = useCallback((): boolean => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      return false;
    }
    try {
      wsRef.current.send(JSON.stringify({
        type: 'abort',
        ...(localTurnIdRef.current || resumedTurnIdRef.current
          ? { turnId: localTurnIdRef.current || resumedTurnIdRef.current, sessionId: sessionIdRef.current } : {}),
      }));
      return true;
    } catch {
      return false;
    }
  }, []);

  const reconnect = useCallback(() => {
    reconnectAttemptsRef.current = 0;
    connect();
  }, [connect]);

  return {
    trackLocalTurn: (turnId) => {
      localTurnIdRef.current = turnId;
      const ws = wsRef.current;
      if (!turnId && sessionIdRef.current && ws?.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'resume', sessionId: sessionIdRef.current }));
      }
    },
    send,
    connectionState,
    isConnected: connectionState === 'connected',
    disconnect,
    abort,
    reconnect,
  };
}

import { useCallback, useEffect, useRef, useState } from "react";
import { apiClient } from "../services/apiClient";
import { createMessageSender } from "./chatMessageSender";

const DEFAULT_API_BASE_URL = "http://localhost:8000";

function getApiBaseUrl() {
  return (import.meta.env?.VITE_API_BASE_URL ?? DEFAULT_API_BASE_URL).replace(
    /\/$/,
    "",
  );
}

async function getChatSocketUrl() {
  const explicitWsUrl = import.meta.env?.VITE_CHAT_WS_URL?.trim();
  let baseWsUrl = "";
  if (explicitWsUrl) {
    let url = explicitWsUrl
      .replace(/^http:\/\//i, "ws://")
      .replace(/^https:\/\//i, "wss://");
    if (
      typeof window !== "undefined" &&
      window.location.protocol === "https:" &&
      url.startsWith("ws://")
    ) {
      url = url.replace(/^ws:\/\//i, "wss://");
    }
    if (!url.includes("/ws/chat")) {
      url = url.replace(/\/+$/, "") + "/ws/chat";
    }
    baseWsUrl = url;
  } else {
    const apiBase = getApiBaseUrl();
    const isHttps =
      apiBase.startsWith("https:") ||
      (typeof window !== "undefined" && window.location.protocol === "https:");
    const wsProtocol = isHttps ? "wss:" : "ws:";
    const host = apiBase.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
    baseWsUrl = `${wsProtocol}//${host}/ws/chat`;
  }

  // Request a short-lived (30s), single-use ticket over authenticated HTTPS
  try {
    const res = await apiClient.request("/api/auth/ws-ticket", { method: "POST" });
    if (res?.ticket) {
      const sep = baseWsUrl.includes("?") ? "&" : "?";
      return `${baseWsUrl}${sep}ticket=${encodeURIComponent(res.ticket)}`;
    }
  } catch {
    // If ticket request fails, fall back to session token in sessionStorage if present
    const token =
      typeof window !== "undefined"
        ? window.sessionStorage?.getItem("seischat_token")
        : null;
    if (token && !baseWsUrl.includes("token=")) {
      const sep = baseWsUrl.includes("?") ? "&" : "?";
      return `${baseWsUrl}${sep}token=${encodeURIComponent(token)}`;
    }
  }

  return baseWsUrl;
}

function getErrorMessage(error) {
  return error instanceof Error ? error.message : "An unexpected chat error occurred.";
}

function mergeMessages(existingMessages, incomingMessages) {
  const messagesById = new Map();
  for (const message of [...incomingMessages, ...existingMessages]) {
    if (message?.id) messagesById.set(message.id, message);
  }

  return [...messagesById.values()].sort(
    (first, second) =>
      new Date(first.created_at).getTime() -
      new Date(second.created_at).getTime(),
  );
}

function removeDeletedMessage(messages, messageId) {
  return messages
    .filter((message) => message.id !== messageId)
    .map((message) =>
      message.reply_to_id === messageId && message.reply_to
        ? { ...message, reply_to: null }
        : message,
    );
}

function useChat({ currentUserId, currentUsername } = {}) {
  const [messages, setMessages] = useState([]);
  const [historyStatus, setHistoryStatus] = useState("loading");
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [connectionStatus, setConnectionStatus] = useState("connecting");
  const [typingUser, setTypingUser] = useState(null);
  const [error, setError] = useState(null);
  const [nextCursor, setNextCursor] = useState(null);
  const typingTimerRef = useRef(null);
  const [messageSender] = useState(() =>
    createMessageSender({
      identity: { id: currentUserId, username: currentUsername },
    }),
  );

  useEffect(() => {
    messageSender.setIdentity({ id: currentUserId, username: currentUsername });
  }, [currentUserId, currentUsername, messageSender]);

  const fetchMessages = useCallback(async ({ cursor, limit, signal } = {}) => {
    const query = new URLSearchParams();
    if (cursor) query.set("cursor", cursor);
    if (limit) query.set("limit", String(limit));

    const queryString = query.toString();
    const path = `/api/messages${queryString ? `?${queryString}` : ""}`;

    const result = await apiClient.request(path, { signal });
    if (!Array.isArray(result?.messages)) {
      throw new Error("The message history response has an invalid format.");
    }

    setMessages((currentMessages) =>
      mergeMessages(currentMessages, result.messages),
    );
    setNextCursor(result.next_cursor ?? null);
    setError(null);
    return result;
  }, [setError, setMessages, setNextCursor]);

  const deleteMessage = useCallback(async (messageOrId) => {
    const messageId =
      typeof messageOrId === "string" ? messageOrId : messageOrId?.id;
    if (!messageId) {
      setError("A message ID is required to delete a message.");
      return false;
    }

    try {
      await apiClient.request(`/api/messages/${encodeURIComponent(messageId)}`, {
        method: "DELETE",
      });

      setMessages((currentMessages) =>
        removeDeletedMessage(currentMessages, messageId),
      );
      setError(null);
      return true;
    } catch (err) {
      setError(getErrorMessage(err));
      return false;
    }
  }, [setError, setMessages]);

  const fetchMessageById = useCallback(async (messageId) => {
    try {
      const message = await apiClient.request(
        `/api/messages/${encodeURIComponent(messageId)}`,
      );
      if (!message?.id) {
        throw new Error("The requested message response has an invalid format.");
      }
      setMessages((currentMessages) => mergeMessages(currentMessages, [message]));
      setError(null);
      return message;
    } catch (requestError) {
      if (requestError?.status === 404) {
        setMessages((currentMessages) =>
          currentMessages.map((currentMessage) =>
            currentMessage.reply_to_id === messageId
              ? { ...currentMessage, reply_to: null }
              : currentMessage,
          ),
        );
        setError(null);
        return null;
      }
      setError(getErrorMessage(requestError));
      return null;
    }
  }, []);

  useEffect(() => {
    let isDisposed = false;
    let reconnectTimeout = null;
    let socket = null;
    const controller = new AbortController();

    function handleSocketMessage(event) {
      let messageEvent;
      try {
        messageEvent = JSON.parse(event.data);
      } catch (parseError) {
        setError(`Received an invalid chat event: ${getErrorMessage(parseError)}`);
        return;
      }

      const { event: eventName, payload } = messageEvent;
      if (eventName === "new_message" && payload?.id) {
        messageSender.handleNewMessage(payload);
        setMessages((currentMessages) =>
          currentMessages.some((message) => message.id === payload.id)
            ? currentMessages
            : [...currentMessages, payload],
        );
      } else if (eventName === "message_deleted" && payload?.message_id) {
        setMessages((currentMessages) =>
          removeDeletedMessage(currentMessages, payload.message_id),
        );
      } else if (eventName === "online_users" && Array.isArray(payload?.users)) {
        setOnlineUsers(payload.users);
      } else if (eventName === "typing") {
        const username =
          typeof payload?.username === "string"
            ? payload.username
            : typeof payload?.user?.username === "string"
              ? payload.user.username
              : null;

        if (username?.trim()) {
          setTypingUser(username);
          window.clearTimeout(typingTimerRef.current);
          typingTimerRef.current = window.setTimeout(() => {
            setTypingUser(null);
            typingTimerRef.current = null;
          }, 3000);
        }
      } else if (eventName === "error") {
        if (!messageSender.handleServerError()) {
          setError("The chat service could not complete that request.");
        }
      }
    }

    async function connectSocket() {
      if (isDisposed) return;
      const url = await getChatSocketUrl();
      if (isDisposed) return;

      socket = new WebSocket(url);
      messageSender.setSocket(socket);

      socket.onopen = () => {
        if (isDisposed) return;
        setConnectionStatus("connected");
        // Only clear connection error, do not wipe out message history load error
        setError((prev) =>
          prev === "Unable to connect to the chat server." ? null : prev,
        );
      };

      socket.onclose = (event) => {
        if (isDisposed) return;
        messageSender.handleDisconnect();
        messageSender.setSocket(null);
        // Do not auto-reconnect on auth rejection (1008)
        if (event.code !== 1008 && !isDisposed) {
          setConnectionStatus("reconnecting");
          reconnectTimeout = window.setTimeout(connectSocket, 2000);
        } else {
          setConnectionStatus("failed");
        }
      };

      socket.onerror = () => {
        if (isDisposed) return;
        setConnectionStatus("reconnecting");
        setError("Unable to connect to the chat server.");
      };

      socket.onmessage = handleSocketMessage;
    }

    connectSocket();

    Promise.resolve()
      .then(() => {
        if (!controller.signal.aborted) {
          return fetchMessages({ signal: controller.signal }).then((result) => {
            if (!isDisposed) setHistoryStatus("loaded");
            return result;
          });
        }
        return null;
      })
      .catch((historyError) => {
        if (
          historyError instanceof DOMException &&
          historyError.name === "AbortError"
        ) {
          return;
        }
        setHistoryStatus("failed");
        setError(getErrorMessage(historyError));
      });

    return () => {
      isDisposed = true;
      controller.abort();
      if (reconnectTimeout) window.clearTimeout(reconnectTimeout);
      if (socket) {
        socket.onopen = null;
        socket.onclose = null;
        socket.onerror = null;
        socket.onmessage = null;
        socket.close();
      }
      messageSender.setSocket(null);
      window.clearTimeout(typingTimerRef.current);
    };
  }, [fetchMessages, messageSender]);

  const sendMessage = useCallback(async (content, replyToId) => {
    const result = await messageSender.send(content, { replyToId });
    if (result.ok) setError(null);
    return result;
  }, [messageSender, setError]);

  return {
    messages,
    historyStatus,
    onlineUsers,
    isConnected: connectionStatus === "connected",
    connectionStatus,
    typingUser,
    error,
    nextCursor,
    fetchMessages,
    deleteMessage,
    fetchMessageById,
    sendMessage,
  };
}

export default useChat;

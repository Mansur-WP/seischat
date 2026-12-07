import { useEffect, useRef, useState } from "react";
import SeizyMascot from "./mascot/SeizyMascot";
import {
  getMessagePresentation,
  splitValidMentions,
} from "./messageRendering";

function formatTime(timestamp) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "--:--";

  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function renderMessageContent(content, mentions) {
  return splitValidMentions(content, mentions).map((part, index) =>
    part.mention ? (
      <span key={index} className="font-semibold text-blue-300">
        {part.text}
      </span>
    ) : (
      part.text
    ),
  );
}

function getSenderInfo(message) {
  const sender = message?.sender ?? message?.author ?? message?.user;
  const senderUsername =
    typeof sender === "string" ? sender : sender?.username;
  const usernameCandidate = [
    senderUsername,
    message?.username,
    message?.handle,
    typeof sender === "object" ? sender?.name : null,
  ].find(
    (value) =>
      typeof value === "string" &&
      value.trim() &&
      !["undefined", "null"].includes(value.trim().toLowerCase()),
  );
  const username = usernameCandidate?.trim().replace(/^@+/, "") || "someone";
  const displayNameCandidate = [
    typeof sender === "object" ? sender?.display_name : null,
    typeof sender === "object" ? sender?.name : null,
    typeof sender === "string" ? sender : null,
    message?.username,
    username,
  ].find((value) => typeof value === "string" && value.trim());
  const displayName = displayNameCandidate?.trim() || "someone";

  return { sender, username, displayName };
}

function createReplyState(message) {
  const { username } = getSenderInfo(message);
  return {
    id: message?.id,
    username,
  };
}

function isOwnedMessage(
  message,
  { sender, username, displayName },
  currentUserName,
  currentUserHandle,
  currentUserId,
) {
  return (
    message?.username?.toLowerCase() === "you" ||
    sender?.id === "current-user" ||
    (currentUserId && sender?.id === currentUserId) ||
    (currentUserId && message?.user_id === currentUserId) ||
    username.toLowerCase() === currentUserName?.toLowerCase() ||
    username.toLowerCase() === currentUserHandle?.toLowerCase() ||
    displayName.toLowerCase() === currentUserName?.toLowerCase() ||
    message?.handle?.toLowerCase() === currentUserHandle?.toLowerCase()
  );
}

function MessageList({
  messages,
  onReply,
  onDelete,
  onUserClick,
  currentUserName,
  currentUserHandle,
  currentUserId,
  historyStatus = "loaded",
  mascotState = "idle",
  onFetchMessage,
}) {
  const messagesEndRef = useRef(null);
  const messageElementsRef = useRef(new Map());
  const highlightTimeoutRef = useRef(null);
  const [activeMessageId, setActiveMessageId] = useState(null);
  const [contextMenu, setContextMenu] = useState(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState(null);
  const [pendingNavigationId, setPendingNavigationId] = useState(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    const closeContextMenu = () => {
      setContextMenu(null);
      setActiveMessageId(null);
    };

    window.addEventListener("click", closeContextMenu);
    return () => window.removeEventListener("click", closeContextMenu);
  }, []);

  useEffect(
    () => () => window.clearTimeout(highlightTimeoutRef.current),
    [],
  );

  const highlightMessage = (messageId) => {
    setHighlightedMessageId(messageId);
    window.clearTimeout(highlightTimeoutRef.current);
    highlightTimeoutRef.current = window.setTimeout(
      () => setHighlightedMessageId(null),
      1800,
    );
  };

  const navigateToMessage = async (messageId) => {
    const targetId = String(messageId);
    const element = messageElementsRef.current.get(targetId);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "center" });
      element.focus({ preventScroll: true });
      highlightMessage(targetId);
      return;
    }

    setPendingNavigationId(targetId);
    const fetchedMessage = await onFetchMessage?.(targetId);
    if (!fetchedMessage) setPendingNavigationId(null);
  };

  useEffect(() => {
    if (!pendingNavigationId) return;
    const element = messageElementsRef.current.get(pendingNavigationId);
    if (!element) return;

    element.scrollIntoView({ behavior: "smooth", block: "center" });
    element.focus({ preventScroll: true });
    highlightMessage(pendingNavigationId);
    setPendingNavigationId(null);
  }, [messages, pendingNavigationId]);

  const activeMessage = messages.find(
    (message) => message.id === activeMessageId,
  );

  if (historyStatus === "loading") {
    return (
      <section
        aria-busy="true"
        aria-label="Loading chat history"
        className="flex min-h-0 flex-grow flex-col items-center justify-center bg-zinc-950 px-4 text-center"
      >
        <SeizyMascot size="medium" state="thinking" />
        <p className="mt-4 text-sm text-zinc-400" role="status">
          SEIZY is loading the conversation…
        </p>
      </section>
    );
  }

  if (historyStatus === "failed" && messages.length === 0) {
    return (
      <section
        aria-label="Chat history unavailable"
        className="flex min-h-0 flex-grow flex-col items-center justify-center bg-zinc-950 px-4 text-center"
      >
        <SeizyMascot size="medium" state="concerned" />
        <p className="mt-4 text-sm font-medium text-zinc-300">
          The conversation couldn’t be loaded.
        </p>
        <p className="mt-1 max-w-sm text-xs leading-5 text-zinc-500">
          Check your connection and try again in a moment.
        </p>
      </section>
    );
  }

  if (historyStatus === "loaded" && messages.length === 0) {
    return (
      <section
        aria-label="Chat history"
        className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto bg-zinc-950 px-4 text-zinc-500"
      >
        <SeizyMascot size="large" state={mascotState} />
        <p className="mt-5 text-base font-semibold text-zinc-200">
          It’s quiet in here!
        </p>
        <p className="mt-2 max-w-md text-sm leading-6 text-zinc-500">
          Start a conversation. Your first message could make someone’s day.
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label="Chat history"
      className="min-h-0 flex-1 overflow-y-auto bg-zinc-950 px-4 pb-16 pt-6 sm:px-8"
    >
      <div className="flex min-h-full flex-col justify-end space-y-3 text-sm leading-6">
        {messages.map((message) => {
          const senderInfo = getSenderInfo(message);
          const { sender, username, displayName: authorName } = senderInfo;
          const isCurrentUser = isOwnedMessage(
            message,
            senderInfo,
            currentUserName,
            currentUserHandle,
            currentUserId,
          );
          const authorValue = sender ?? authorName;
          const timestamp = formatTime(message.created_at);
          const presentation = getMessagePresentation(message);
          const replyPreview =
            message.reply_to ??
            (presentation.legacyReply
              ? {
                  user: { username: presentation.legacyReply.username },
                  content: presentation.legacyReply.content,
                  legacy: true,
                }
              : null);
          const replyText = replyPreview
            ? getMessagePresentation(replyPreview).content
            : "";
          const replyUsername = replyPreview
            ? getSenderInfo(replyPreview).username
            : null;
          const initials = authorName
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((part) => part[0])
            .join("")
            .toUpperCase();

          return (
            <article
              key={message.id}
              ref={(element) => {
                if (element) {
                  messageElementsRef.current.set(String(message.id), element);
                } else {
                  messageElementsRef.current.delete(String(message.id));
                }
              }}
              tabIndex={-1}
              className={`group flex scroll-mt-8 py-1 outline-none ${
                isCurrentUser ? "justify-end" : "justify-start"
              } ${
                highlightedMessageId === String(message.id)
                  ? "[&>div>div]:ring-2 [&>div>div]:ring-blue-400/80 [&>div>div]:bg-blue-950/60"
                  : ""
              }`}
              onContextMenu={(event) => {
                event.preventDefault();
                setActiveMessageId(message.id);
                setContextMenu({
                  messageId: message.id,
                  x: event.clientX,
                  y: event.clientY,
                });
              }}
            >
              <div className="min-w-0 max-w-[92%] sm:max-w-[75%]">
                <div
                  className={`min-w-0 rounded-xl border px-3 py-2 motion-safe:transition-colors ${
                    isCurrentUser
                      ? "border-blue-900/40 bg-blue-950/30"
                      : "border-zinc-800 bg-zinc-900"
                  }`}
                >
                  <div className="mb-2 flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-[10px] font-semibold text-zinc-300"
                    >
                      {initials || "?"}
                    </span>
                    <div className="flex min-w-0 flex-1 items-baseline gap-2">
                      {isCurrentUser ? (
                        <span className="truncate text-xs font-medium text-zinc-300">
                          @{username}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onUserClick(authorValue)}
                          className="min-w-0 truncate text-xs font-medium text-blue-300 hover:text-blue-200 hover:underline focus:outline-none focus-visible:underline"
                        >
                          @{username}
                        </button>
                      )}
                    <time
                      dateTime={message.created_at}
                      className="ml-auto shrink-0 text-[11px] text-zinc-500"
                    >
                      {timestamp}
                    </time>
                    </div>
                  </div>
                  {replyPreview && (
                    <button
                      type="button"
                      onClick={() => {
                        if (message.reply_to_id && !replyPreview.legacy) {
                          void navigateToMessage(message.reply_to_id);
                        }
                      }}
                      disabled={!message.reply_to_id || replyPreview.legacy}
                      aria-label={
                        replyPreview.legacy
                          ? `Legacy reply to @${replyUsername}`
                          : `Jump to message from @${replyUsername}`
                      }
                      className={`mb-2 block w-full min-w-0 rounded-r-md border-l-2 border-blue-500/60 bg-zinc-950/60 px-2.5 py-1.5 text-left text-xs ${
                        message.reply_to_id && !replyPreview.legacy
                          ? "cursor-pointer hover:bg-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                          : "cursor-default"
                      }`}
                    >
                      <span className="mb-0.5 block truncate font-medium text-blue-300">
                        Replying to @{replyUsername}
                      </span>
                      <span className="line-clamp-3 break-words text-zinc-400 [overflow-wrap:anywhere]">
                        “{replyText}”
                      </span>
                    </button>
                  )}
                  {message.reply_to_id && !message.reply_to && !presentation.legacyReply && (
                    <div
                      role="note"
                      className="mb-2 rounded-r-md border-l-2 border-zinc-700 bg-zinc-950/60 px-2.5 py-1.5 text-xs text-zinc-500"
                    >
                      Original message is no longer available.
                    </div>
                  )}
                  <p className="break-words whitespace-pre-wrap text-sm text-zinc-200 [overflow-wrap:anywhere]">
                    {renderMessageContent(presentation.content, message.mentions)}
                  </p>
                </div>
                <div
                  className={`mt-1 flex gap-3 text-xs ${
                    isCurrentUser ? "justify-end" : "justify-start"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onReply(createReplyState(message))}
                    className="rounded px-1 py-0.5 text-zinc-500 hover:bg-zinc-900 hover:text-zinc-200 focus:outline-none focus-visible:bg-zinc-900 focus-visible:text-zinc-200"
                  >
                    Reply
                  </button>
                  {isCurrentUser && (
                    <button
                      type="button"
                      onClick={() => onDelete(message.id)}
                      className="rounded px-1 py-0.5 text-red-400/80 hover:bg-zinc-900 hover:text-red-300 focus:outline-none focus-visible:bg-zinc-900 focus-visible:text-red-300"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
              {highlightedMessageId === String(message.id) && (
                <span className="sr-only" role="status">
                  Original message
                </span>
              )}
            </article>
          );
        })}
        <div ref={messagesEndRef} />
      </div>
      {contextMenu &&
        contextMenu.messageId === activeMessageId &&
        activeMessage && (
          <div className="pointer-events-none fixed inset-0 z-50">
            <div
              role="menu"
              className="pointer-events-auto absolute z-50 min-w-[120px] rounded-md border border-zinc-700 bg-zinc-900 py-1 shadow-xl"
              style={{ left: contextMenu.x, top: contextMenu.y }}
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onReply(createReplyState(activeMessage));
                  setContextMenu(null);
                  setActiveMessageId(null);
                }}
                className="w-full px-4 py-2 text-left text-sm text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-blue-400"
              >
                Reply
              </button>
              {(() => {
                const isOwned = isOwnedMessage(
                  activeMessage,
                  getSenderInfo(activeMessage),
                  currentUserName,
                  currentUserHandle,
                  currentUserId,
                );
                return isOwned ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onDelete(activeMessage.id);
                      setContextMenu(null);
                      setActiveMessageId(null);
                    }}
                    className="w-full px-4 py-2 text-left text-sm text-red-400 transition-colors hover:bg-zinc-800 hover:text-red-300"
                  >
                    Delete
                  </button>
                ) : null;
              })()}
            </div>
          </div>
        )}
    </section>
  );
}

export default MessageList;

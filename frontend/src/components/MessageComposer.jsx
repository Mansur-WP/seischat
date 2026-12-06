import { useEffect, useRef, useState } from "react";

function getReplyUsername(replyState) {
  const replyTo = replyState?.replyTo;
  const username = [
    replyState?.username,
    replyState?.sender?.username,
    replyState?.sender,
    replyState?.author?.username,
    replyState?.author,
    replyState?.user?.username,
    replyState?.user,
    replyTo?.username,
    replyTo?.sender?.username,
    replyTo?.author?.username,
    replyTo?.user?.username,
  ].find(
    (value) =>
      typeof value === "string" &&
      value.trim() &&
      !["undefined", "null"].includes(value.trim().toLowerCase()),
  );

  return username?.trim().replace(/^@+/, "") || "someone";
}

function MessageComposer({
  sendMessage,
  connectionStatus,
  replyState,
  clearReply,
}) {
  const [text, setText] = useState("");
  const [submissionState, setSubmissionState] = useState({
    status: "idle",
    message: "",
  });
  const inputRef = useRef(null);
  const submissionLockRef = useRef(false);

  useEffect(() => {
    if (replyState) inputRef.current?.focus();
  }, [replyState]);

  useEffect(() => {
    const textarea = inputRef.current;
    if (!textarea) return;

    textarea.style.height = "auto";
    const nextHeight = Math.min(textarea.scrollHeight, 120);
    textarea.style.height = `${nextHeight}px`;
    textarea.style.overflowY =
      textarea.scrollHeight > 120 ? "auto" : "hidden";
  }, [text]);

  useEffect(() => {
    const handleGlobalKeyPress = (event) => {
      if (
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.key.length !== 1
      ) {
        return;
      }

      const activeElement = document.activeElement;
      const isTypingField = ["INPUT", "TEXTAREA"].includes(
        activeElement?.tagName,
      );
      const isEditable = activeElement?.isContentEditable;
      const hasBlockingOverlay = document.querySelector(
        '[role="dialog"], [role="menu"]',
      );

      if (
        isTypingField ||
        isEditable ||
        activeElement?.closest?.('[role="dialog"], [role="menu"]') ||
        hasBlockingOverlay
      ) {
        return;
      }

      event.preventDefault();
      inputRef.current?.focus();
      setText((currentText) => `${currentText}${event.key}`);
    };

    window.addEventListener("keydown", handleGlobalKeyPress);
    return () =>
      window.removeEventListener("keydown", handleGlobalKeyPress);
  }, []);

  const handleTextChange = (event) => {
    setText(event.target.value);
    if (submissionState.status !== "sending") {
      setSubmissionState({ status: "idle", message: "" });
    }
  };

  const sendCurrentMessage = async () => {
    if (
      submissionLockRef.current ||
      connectionStatus !== "connected" ||
      !text.trim()
    ) {
      return;
    }

    const replyContent =
      typeof replyState?.content === "string" ? replyState.content : "";
    const content = replyState
      ? `> @${getReplyUsername(replyState)}: \`${replyContent}\`\n\n${text}`
      : text;
    const submittedDraft = text;
    submissionLockRef.current = true;
    setSubmissionState({ status: "sending", message: "Sending…" });

    let result;
    try {
      result = await sendMessage(content);
    } catch {
      result = {
        ok: false,
        message: "Message not sent. Your draft is safe—please try again.",
      };
    } finally {
      submissionLockRef.current = false;
    }

    if (result.ok) {
      setText((currentText) =>
        currentText === submittedDraft ? "" : currentText,
      );
      if (replyState) clearReply();
      setSubmissionState({ status: "success", message: "Message sent." });
      inputRef.current?.focus();
      return;
    }

    setSubmissionState({ status: "error", message: result.message });
    inputRef.current?.focus();
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    void sendCurrentMessage();
  };

  const handleInputKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendCurrentMessage();
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="min-w-0 w-full max-w-full shrink-0 overflow-x-hidden border-t border-zinc-800 bg-zinc-950 px-3 py-3 sm:px-6 sm:py-4 lg:px-8"
    >
      {replyState && (
        <div className="mb-3 flex items-center justify-between gap-3 border-l border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-500">
          <p className="min-w-0 truncate">
            Replying to @{getReplyUsername(replyState)}
          </p>
          <button
            type="button"
            onClick={clearReply}
            className="shrink-0 text-zinc-500 transition-colors hover:text-blue-400"
            aria-label="Cancel reply"
          >
            [x] to cancel
          </button>
        </div>
      )}
      <label htmlFor="chat-message" className="sr-only">
        Type a message
      </label>
      <div
        className={`flex w-full min-w-0 max-w-full items-end gap-2 rounded-2xl border bg-zinc-900/90 p-2 motion-safe:transition-colors ${
          submissionState.status === "error"
            ? "border-red-800/80"
            : "border-zinc-700 focus-within:border-blue-500/80 focus-within:ring-2 focus-within:ring-blue-500/15"
        }`}
      >
        <textarea
          ref={inputRef}
          id="chat-message"
          rows="1"
          value={text}
          onChange={handleTextChange}
          onKeyDown={handleInputKeyDown}
          placeholder="Type a message..."
          autoComplete="off"
          aria-describedby="composer-status composer-hint"
          className="max-h-[120px] min-h-11 min-w-0 w-full max-w-full flex-1 resize-none overflow-hidden break-words whitespace-pre-wrap bg-transparent px-2 py-2.5 text-sm leading-6 text-zinc-100 outline-none placeholder:text-zinc-500"
        />
        <button
          type="submit"
          disabled={
            connectionStatus !== "connected" ||
            submissionState.status === "sending" ||
            !text.trim()
          }
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white motion-safe:transition-colors hover:bg-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-900 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-600"
          aria-label={
            submissionState.status === "sending"
              ? "Sending message"
              : "Send message"
          }
          aria-busy={submissionState.status === "sending"}
        >
          {submissionState.status === "sending" ? (
            <span
              aria-hidden="true"
              className="h-4 w-4 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin"
            />
          ) : (
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className="h-5 w-5"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="m4 4 17 8-17 8 3-8-3-8Zm3 8h14"
              />
            </svg>
          )}
        </button>
      </div>
      <div className="mt-2 flex min-h-5 items-start justify-between gap-3 px-1 text-xs">
        <p
          id="composer-status"
          className={
            submissionState.status === "error"
              ? "text-red-300"
              : submissionState.status === "success"
                ? "text-emerald-400"
                : "text-zinc-500"
          }
          role={submissionState.status === "error" ? "alert" : "status"}
          aria-live="polite"
        >
          {connectionStatus === "reconnecting"
            ? "Reconnecting… Your draft is safe."
            : connectionStatus === "connecting"
              ? "Connecting to chat…"
              : connectionStatus === "failed"
                ? "Chat is unavailable. Your draft is safe."
                : submissionState.message}
        </p>
        <p id="composer-hint" className="hidden shrink-0 text-zinc-600 sm:block">
          Enter to send · Shift + Enter for a new line
        </p>
      </div>
    </form>
  );
}

export default MessageComposer;

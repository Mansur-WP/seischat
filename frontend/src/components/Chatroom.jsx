import { useCallback, useEffect, useRef, useState } from "react";
import MessageComposer from "./MessageComposer";
import MessageList from "./MessageList";
import OnlineUsers from "./OnlineUsers";
import ProfileModal from "./ProfileModal";
import useChat from "../hooks/useChat";
import { useAuth } from "../context/AuthContext";
import SeizyMascot from "./mascot/SeizyMascot";
import SeizyPanel from "./mascot/SeizyPanel";

function Chatroom() {
  const { user, logout } = useAuth();
  const currentUserName = user?.username || "You";
  const currentUserHandle = user?.username || "you";

  const {
    messages,
    historyStatus,
    onlineUsers,
    isConnected,
    typingUser,
    error,
    sendMessage,
    deleteMessage,
    fetchMessageById,
    connectionStatus,
  } = useChat({ currentUserId: user?.id, currentUsername: user?.username });
  const [replyState, setReplyState] = useState(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [selectedPeer, setSelectedPeer] = useState(null);
  const [isMascotPanelOpen, setIsMascotPanelOpen] = useState(false);
  const [mascotReaction, setMascotReaction] = useState("idle");
  const previousConnectionStatusRef = useRef(connectionStatus);
  const reactionTimerRef = useRef(null);

  const showBriefReaction = useCallback((state, duration = 1600) => {
    window.clearTimeout(reactionTimerRef.current);
    setMascotReaction(state);
    reactionTimerRef.current = window.setTimeout(() => {
      setMascotReaction("idle");
    }, duration);
  }, []);

  const closeMascotPanel = useCallback(() => {
    setIsMascotPanelOpen(false);
  }, []);

  useEffect(() => {
    const previousStatus = previousConnectionStatusRef.current;
    let restoredReactionTimer = null;
    if (
      connectionStatus === "connected" &&
      ["reconnecting", "failed"].includes(previousStatus)
    ) {
      restoredReactionTimer = window.setTimeout(() => {
        showBriefReaction("happy");
      }, 0);
    }
    previousConnectionStatusRef.current = connectionStatus;
    return () => window.clearTimeout(restoredReactionTimer);
  }, [connectionStatus, showBriefReaction]);

  useEffect(() => {
    let loginReactionTimer = null;
    if (window.sessionStorage?.getItem("seischat_login_celebration") === "true") {
      window.sessionStorage.removeItem("seischat_login_celebration");
      loginReactionTimer = window.setTimeout(() => {
        showBriefReaction("celebrating", 1800);
      }, 0);
    }
    return () => {
      window.clearTimeout(loginReactionTimer);
      window.clearTimeout(reactionTimerRef.current);
    };
  }, [showBriefReaction]);

  const handleSendMessage = useCallback(
    async (content, replyToId) => {
      const isFirstMessage = messages.length === 0;
      const result = await sendMessage(content, replyToId);
      if (result.ok && isFirstMessage) showBriefReaction("happy");
      return result;
    },
    [messages.length, sendMessage, showBriefReaction],
  );

  const connectionMascotState =
    connectionStatus === "failed"
      ? "concerned"
      : ["connecting", "reconnecting"].includes(connectionStatus)
        ? "thinking"
        : mascotReaction;

  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-zinc-950 font-sans text-zinc-300 md:flex-row">
      {isSidebarOpen && (
        <button
          type="button"
          aria-label="Close contacts sidebar"
          className="fixed inset-0 z-30 bg-black/70 md:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}
      <aside
        className={`h-full shrink-0 overflow-hidden border-r border-zinc-800 transition-[width] duration-300 ease-in-out ${
          isSidebarOpen
            ? "fixed inset-y-0 left-0 z-40 w-64 shadow-2xl md:relative md:inset-auto md:z-auto md:shadow-none"
            : "hidden md:block md:w-0"
        }`}
      >
        {isSidebarOpen && (
          <OnlineUsers
            onlineUsers={onlineUsers}
            currentUserName={currentUserName}
            onUpdateName={() => {}}
            onSelectPeer={(peer) => {
              setSelectedPeer(peer);
              setIsSidebarOpen(false);
            }}
            onLogout={logout}
          />
        )}
      </aside>

      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-950 px-4 py-3 sm:px-8">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setIsSidebarOpen((open) => !open)}
              className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 hover:border-zinc-700 focus:outline-none focus:ring-0 focus:border-zinc-700 transition-colors"
              aria-expanded={isSidebarOpen}
              aria-label={`${isSidebarOpen ? "Close" : "Open"} contacts`}
            >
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
                  d="M4 6h16M4 12h16M4 18h16"
                />
              </svg>
            </button>
            <div className="relative flex min-w-0 items-center gap-2">
              <button
                aria-controls="seizy-panel"
                aria-expanded={isMascotPanelOpen}
                aria-label="Open SEIZY companion panel"
                className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950"
                onClick={() => setIsMascotPanelOpen((open) => !open)}
                type="button"
              >
                <SeizyMascot alt="" size="small" state={connectionMascotState} />
              </button>
              <h1 className="truncate text-sm font-semibold tracking-wide text-zinc-200">
                SeisChat
              </h1>
              {isMascotPanelOpen ? (
                <div id="seizy-panel">
                  <SeizyPanel
                    connectionStatus={connectionStatus}
                    onClose={closeMascotPanel}
                  />
                </div>
              ) : null}
            </div>
          </div>
          <div className="flex min-w-0 items-center gap-3 text-xs text-zinc-500">
            {typingUser && (
              <span className="truncate animate-pulse text-blue-400">
                {typingUser} is typing...
              </span>
            )}
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                isConnected
                  ? "bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.35)]"
                  : "bg-zinc-600"
              }`}
            />
            <span>
              {{
                connected: "Connected",
                connecting: "Connecting…",
                reconnecting: "Reconnecting…",
                failed: "Connection unavailable",
              }[connectionStatus] ?? "Disconnected"}
            </span>
            <button
              type="button"
              onClick={() => logout()}
              className="ml-2 md:hidden rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300 hover:border-zinc-700 hover:bg-zinc-800 hover:text-white transition-colors"
            >
              Sign out
            </button>
          </div>
        </header>

        {error && (
          <div
            role="alert"
            className="shrink-0 border-b border-red-900/60 bg-red-950/40 px-4 py-2 text-sm text-red-300 sm:px-8"
          >
            {error}
          </div>
        )}

        <MessageList
          messages={messages}
          historyStatus={historyStatus}
          mascotState={connectionMascotState}
          onReply={setReplyState}
          onDelete={deleteMessage}
          onFetchMessage={fetchMessageById}
          currentUserName={currentUserName}
          currentUserHandle={currentUserHandle}
          currentUserId={user?.id}
          onUserClick={(author) =>
            setSelectedPeer(
              typeof author === "string" ? { name: author } : author,
            )
          }
        />
        <MessageComposer
          sendMessage={handleSendMessage}
          connectionStatus={connectionStatus}
          replyState={replyState}
          clearReply={() => setReplyState(null)}
        />
      </main>
      {selectedPeer && (
        <ProfileModal
          user={selectedPeer}
          onClose={() => setSelectedPeer(null)}
        />
      )}
    </div>
  );
}

export default Chatroom;

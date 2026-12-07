const LEGACY_REPLY_PATTERN =
  /^> @([A-Za-z0-9_-]+): `([\s\S]*)`\n\n([\s\S]*)$/;

export function parseLegacyReply(content) {
  if (typeof content !== "string") return null;
  const match = content.match(LEGACY_REPLY_PATTERN);
  if (!match) return null;

  const nestedReply = match[2].match(LEGACY_REPLY_PATTERN);
  return {
    username: match[1],
    content: nestedReply ? nestedReply[3] : match[2],
    messageContent: match[3],
  };
}

export function getMessagePresentation(message) {
  const content = typeof message?.content === "string" ? message.content : "";
  if (message?.reply_to_id || message?.reply_to) {
    return { content, legacyReply: null };
  }

  const legacyReply = parseLegacyReply(content);
  return legacyReply
    ? { content: legacyReply.messageContent, legacyReply }
    : { content, legacyReply: null };
}

export function splitValidMentions(content, mentions = []) {
  const safeContent = typeof content === "string" ? content : "";
  const validNames = new Set(
    mentions
      .filter((name) => typeof name === "string")
      .map((name) => name.toLocaleLowerCase()),
  );
  const pattern = /(^|[^\p{L}\p{N}_@-])@([\p{L}\p{N}_-]+)/gu;
  const parts = [];
  let cursor = 0;

  for (const match of safeContent.matchAll(pattern)) {
    const mentionStart = match.index + match[1].length;
    const mentionEnd = mentionStart + match[2].length + 1;
    if (!validNames.has(match[2].toLocaleLowerCase())) continue;

    parts.push({ text: safeContent.slice(cursor, mentionStart), mention: false });
    parts.push({ text: safeContent.slice(mentionStart, mentionEnd), mention: true });
    cursor = mentionEnd;
  }

  parts.push({ text: safeContent.slice(cursor), mention: false });
  return parts;
}

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getMessagePresentation,
  parseLegacyReply,
  splitValidMentions,
} from "./messageRendering.js";

test("separates the exact legacy reply wrapper without changing its response", () => {
  const presentation = getMessagePresentation({
    content: "> @ada: `How are you?`\n\nI’m well, thanks.",
  });

  assert.equal(presentation.content, "I’m well, thanks.");
  assert.deepEqual(presentation.legacyReply, {
    username: "ada",
    content: "How are you?",
    messageContent: "I’m well, thanks.",
  });
});

test("does not mistake ordinary quoted content for a legacy reply", () => {
  assert.equal(parseLegacyReply("> @ada: just text"), null);
});

test("keeps structured reply content intact, including reply-to-reply messages", () => {
  const message = {
    content: "> @ada: `quoted text`\n\nMy actual reply",
    reply_to_id: "parent-id",
  };
  assert.equal(getMessagePresentation(message).content, message.content);
});

test("splits only server-verified mentions and preserves punctuation and spacing", () => {
  assert.deepEqual(
    splitValidMentions(
      "Hi, @ada!  @unknown and (@GRACE). @@ada",
      ["ada", "grace"],
    ),
    [
      { text: "Hi, ", mention: false },
      { text: "@ada", mention: true },
      { text: "!  @unknown and (", mention: false },
      { text: "@GRACE", mention: true },
      { text: "). @@ada", mention: false },
    ],
  );
});

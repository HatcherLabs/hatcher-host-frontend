import { expect, it } from "vitest";
import { operatorMediaScope, mediaPermissions } from "../../lib/operator-media";
it("separates chat creation from paid actions and permissions", () => {
  expect(operatorMediaScope("hatcher_create_conversation")).toBe(
    "conversation",
  );
  expect(mediaPermissions.conversation.models).toBeNull();
  expect(operatorMediaScope("hatcher_send_conversation_message")).toBeNull();
  for (const kind of ["audio", "speech", "dialogue"])
    expect(operatorMediaScope("hatcher_generate_media", kind)).toBe(
      kind === "audio" ? "music" : kind,
    );
});

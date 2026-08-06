import { segment } from "@crest/engine";
import type { Chunk, UserProfile } from "@crest/engine";

export interface SegmentRequest {
  type: "segment";
  text: string;
  lang: "ja" | "en";
  profile: UserProfile;
}

export interface SegmentResponse {
  type: "segmented";
  chunks: Chunk[];
}

self.onmessage = (event: MessageEvent<SegmentRequest>) => {
  const request = event.data;

  if (request.type === "segment") {
    const response: SegmentResponse = {
      type: "segmented",
      chunks: segment(request.text, request.lang, request.profile),
    };
    self.postMessage(response);
  }
};

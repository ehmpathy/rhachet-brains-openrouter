/**
 * .what = a reply a fake host gives, in the non-stream shape a test declares
 * .why = each fake declares one whole reply; this turns it into the stream the
 *        floor walk reads, so a fake is written once for both supply modes
 */
export type ChatReplyFake = {
  id?: string;
  provider?: string;
  error?: { message: string; code: number };
  choices?: {
    index: number;
    finish_reason: string | null;
    message: { role: string; content?: string | null };
  }[];
  usage?: Record<string, unknown>;
};

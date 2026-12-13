import Anthropic from "@anthropic-ai/sdk";

// Transcribes printed Arabic lines with Claude, which reads fully vowelled Arabic far better than Tesseract (about
// 1 in 5 letters wrong on a khutbah page). Tesseract still finds the lines and the layout; only their text comes
// from here. Used only when ANTHROPIC_API_KEY is set (see .env.example); otherwise, and on any failure, the caller
// keeps Tesseract's reading.

const model = "claude-opus-5-5";

let client: Anthropic | undefined;
const getClient = () => (client ??= new Anthropic());

export const visionEnabled = () => !!process.env.ANTHROPIC_API_KEY;

const instructions = (count: number) =>
  `Each image above is one printed line from a book in Arabic (often Islamic texts with full vowel marks), ` +
  `numbered in order. Transcribe each line exactly as printed: every letter and every mark (fatha, kasra, damma, ` +
  `sukun, shadda, tanwin, superscript alif), Quranic brackets ﴿ ﴾, punctuation and digits as printed. Do not ` +
  `correct, complete or normalise the text, and add nothing that isn't printed. If a line also has Khmer or other ` +
  `text, transcribe that as printed too. Answer with exactly ${count} lines, one per image in order, each written ` +
  `as "<number>| <text>", and nothing else.`;

// `lines` are PNG images of single text lines. Returns one transcription per line, or null for a line Claude gave
// no answer for. Throws on API errors, for the caller to fall back.
export const transcribeArabicLines = async (lines: Buffer[]): Promise<(string | null)[]> => {
  if (!lines.length) return [];
  const content: Anthropic.Beta.BetaContentBlockParam[] = lines.flatMap((png, i) => [
    { type: "text" as const, text: `Line ${i + 1}:` },
    { type: "image" as const, source: { type: "base64" as const, media_type: "image/png" as const, data: png.toString("base64") } },
  ]);
  content.push({ type: "text", text: instructions(lines.length) });

  const response = await getClient().beta.messages.create({
    model,
    max_tokens: 16000,
    // Copying text off an image needs little reasoning.
    output_config: { effort: "low" },
    // If the model declines (a safety classifier can misfire on religious text), the API retries on a fallback
    // model in the same call.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    messages: [{ role: "user", content }],
  });
  if (response.stop_reason === "refusal") throw new Error("Claude declined to transcribe the lines");

  const text = response.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  const result: (string | null)[] = lines.map(() => null);
  for (const row of text.split("\n")) {
    const match = /^\s*(\d+)\s*\|\s?(.*)$/.exec(row);
    if (!match) continue;
    const index = Number(match[1]) - 1;
    if (index >= 0 && index < lines.length && match[2].trim()) result[index] = match[2].trim();
  }
  return result;
};

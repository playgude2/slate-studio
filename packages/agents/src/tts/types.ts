/** A single spoken word with its wall-clock position in the audio. */
export interface SpokenWord {
  readonly word: string;
  readonly startSeconds: number;
  readonly endSeconds: number;
}

export interface SpeechResult {
  /**
   * Encoded audio bytes, or null when the provider is timing-only.
   *
   * Explicitly backed by an `ArrayBuffer` rather than the default
   * `ArrayBufferLike`: these bytes get wrapped in a `Blob` for the alignment
   * upload, and a possibly-`SharedArrayBuffer` view is not a valid `BlobPart`.
   */
  readonly audio: Uint8Array<ArrayBuffer> | null;
  readonly mimeType: string | null;
  readonly words: readonly SpokenWord[];
  readonly durationSeconds: number;
  /** True when timings came from real alignment rather than an estimate. */
  readonly aligned: boolean;
  /**
   * The provider that actually produced this result.
   *
   * Distinct from the provider that was *asked*: when synthesis fails the
   * request degrades to silent timings, and the caller has to be able to tell
   * the difference. Reporting the requested provider here made a silent
   * fallback look like a success.
   */
  readonly provider: string;
  /** Why this result is degraded, when it is. Surfaced to the user. */
  readonly warning?: string;
}

export interface TtsProvider {
  readonly name: string;
  synthesize(text: string): Promise<SpeechResult>;
}

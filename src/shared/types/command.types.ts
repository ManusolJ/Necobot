/**
 * Lets a command answer a failed precondition in its own voice. Keys are precondition error codes
 * (e.g. "target_is_self"); `{target}` in a message becomes a mention of the rejected target.
 */
export interface CustomDeniedMessages {
  readonly deniedMessages: Readonly<Partial<Record<string, string>>>;
}

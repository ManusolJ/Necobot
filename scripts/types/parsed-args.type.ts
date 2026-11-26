export interface ParsedArgs {
  positionals: string[];
  flags: Map<string, string | true>;
}

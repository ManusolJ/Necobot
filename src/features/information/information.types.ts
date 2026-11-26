export interface CommandSummary {
  name: string;
  description: string;
}

export interface CommandGroup {
  name: string;
  commands: readonly CommandSummary[];
}

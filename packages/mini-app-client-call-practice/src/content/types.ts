export interface StarterCall {
  readonly id: string;
  /** Where the call sits in the list; lower comes first. */
  readonly position: number;
  readonly title: string;
  readonly clientName: string;
  readonly clientRole: string;
  readonly topic: string;
  readonly glossary: readonly { readonly term: string; readonly meaning: string }[];
  readonly replies: readonly {
    readonly id: string;
    readonly clientMessage: string;
    readonly segments: readonly { readonly move: string; readonly text: string }[];
    readonly keyPhrases: readonly {
      readonly phrase: string;
      readonly meaning: string;
      readonly hedge?: string;
    }[];
  }[];
}

export interface Source {
  readonly key: string;
  readonly name: string;
  readonly publisher: string;
  readonly url: string;
}

export interface Move {
  readonly id: string;
  readonly label: string;
  readonly does: string;
  readonly say: string;
  readonly example: string;
  readonly sources: readonly string[];
  readonly tips: readonly string[];
}

export interface Phase {
  readonly id: string;
  readonly label: string;
  readonly blurb: string;
  readonly moves: readonly string[];
}

export interface Framework {
  readonly name: string;
  readonly steps: string;
  readonly moves: readonly string[];
  readonly source: string;
}

export interface LanguageTool {
  readonly title: string;
  readonly text: string;
  readonly sources: readonly string[];
}

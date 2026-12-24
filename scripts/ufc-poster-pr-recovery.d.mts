export interface PosterProposal {
  number: number;
  state?: string;
  draft?: boolean;
  base?: { ref?: string };
  head?: { ref?: string; sha?: string; repo?: { full_name?: string } };
  user?: { login?: string };
}
export function reusablePosterPrs<T extends PosterProposal>(prs: T[], repository: string, appSlug: string): T[];
export function matchingPosterScope(expected: readonly string[], actual: readonly string[], sameLedgers: boolean): boolean;
export function validationRunIdFromDispatch(repository: string, output: string): string;

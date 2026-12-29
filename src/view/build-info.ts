const REPO = 'https://github.com/milesburton/skywatch';

export type BuildLink = { readonly text: string; readonly href: string; readonly title: string };

/** The footer's account of this build: version, commit and date, each linked where it can be. */
export const buildLinks = (version: string, commit: string, date: string): readonly BuildLink[] => [
  { text: `v${version}`, href: REPO, title: 'Source on GitHub' },
  commit === 'unknown'
    ? { text: 'unknown commit', href: `${REPO}/commits/main`, title: 'Commits' }
    : { text: commit.slice(0, 7), href: `${REPO}/commit/${commit}`, title: `Commit ${commit}` },
  {
    text: `built ${date.slice(0, 10)} ${date.slice(11, 16)} UTC`,
    href: `${REPO}/actions`,
    title: 'CI runs',
  },
];

import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export function reusablePosterPrs(prs, repository, appSlug) {
  return prs.filter(p =>
    p?.state === "open" && !p.draft && p.base?.ref === "main" &&
    p.head?.repo?.full_name === repository &&
    /^automation\/ufc-poster-\d+$/.test(p.head?.ref ?? "") &&
    /^[a-f0-9]{40}$/.test(p.head?.sha ?? "") &&
    Number.isSafeInteger(p.number) && p.number > 0 &&
    (p.user?.login === "github-actions[bot]" ||
     (appSlug && p.user?.login === appSlug + "[bot]"))
  ).sort((a,b) => b.number - a.number);
}

export function matchingPosterScope(expected, actual, sameLedgers) {
  const allowed = new Set([
    "src/features/picks/ufcMmaManiaWeeklyPosters.json",
    "src/features/picks/ufcNumberedCountdownPosters.json"
  ]);
  return sameLedgers && expected.length > 0 &&
    expected.every(p => allowed.has(p)) &&
    JSON.stringify([...expected].sort()) === JSON.stringify([...actual].sort());
}

export function validationRunIdFromDispatch(repository, output) {
  const prefix = "https://github.com/" + repository + "/actions/runs/";
  const url = output.trim();
  const id = url.slice(prefix.length);
  if (!url.startsWith(prefix) || !/^[1-9][0-9]*$/.test(id)) {
    throw new Error("Validation dispatch did not return an unambiguous run URL for this repository");
  }
  return id;
}

function git(...args) {
  return execFileSync("git", args, {encoding:"utf8", stdio:["ignore","pipe","pipe"]}).trim();
}
function changed(base, head) {
  return git("diff","--name-only",base,head).split("\n").filter(Boolean);
}

function main() {
  const [base, generated, ...ledgers] = process.argv.slice(2);
  const repository = process.env.GITHUB_REPOSITORY;
  const appSlug = process.env.APP_SLUG;
  if (!repository || !appSlug || !/^[a-f0-9]{40}$/.test(base) ||
      !/^[a-f0-9]{40}$/.test(generated) || ledgers.length !== 2) {
    throw new Error("Invalid poster recovery context");
  }
  const pages = JSON.parse(execFileSync("gh", [
    "api","--paginate","--slurp","repos/"+repository+"/pulls?state=open&base=main&per_page=100"
  ],{encoding:"utf8",maxBuffer:32*1024*1024}));
  const expected = changed(base,generated);
  for (const p of reusablePosterPrs(pages.flat(), repository, appSlug)) {
    git("fetch","--no-tags","origin","refs/heads/"+p.head.ref);
    const head = git("rev-parse","FETCH_HEAD");
    if (head !== p.head.sha) throw new Error("Poster PR head moved during inspection");
    const mergeBase = git("merge-base",base,head);
    const same = ledgers.every(path =>
      git("rev-parse",generated+":"+path) === git("rev-parse",head+":"+path));
    if (!matchingPosterScope(expected, changed(mergeBase,head), same)) continue;
    process.stdout.write([p.number,p.head.ref,head,p.user.login === "github-actions[bot]" ? "legacy" : "app"].join("\t"));
    return;
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === "--dispatch-run-id") {
    process.stdout.write(validationRunIdFromDispatch(process.argv[3] ?? "", process.argv[4] ?? ""));
  } else {
    main();
  }
}

# Bug Radar

71 people have put a FortyGuard project on GitHub since November 2026, and many of them ran into the same bugs. Bug Radar reads their reports, puts the same bugs together, and tests nine of them again every night against the live product.

It's three [n8n](https://n8n.io) workflows, a small one that makes the tables, and one web page.

![The Bug Radar page with a made-up shop](docs/page.png)

[Open the page with made-up data.](https://mdraf1.github.io/bug-radar/) The real list names the people who found each bug, so it only opens with a private link.

## How it works

**Collect** reads 10 projects per run. In the pictures, a red mark means that step still needs your key.

![The Collect workflow in n8n, steps 1 to 8](docs/collect.png)

1. Find public FortyGuard projects on GitHub. Skip the ones it already read.
2. Download the files that look like a report. Remove email addresses and account ids.
3. Ask a small Gemini model for the bugs. It has to copy the sentence each bug came from.
4. Drop every bug whose sentence isn't really in that report.
5. Ask a stronger Gemini model which bugs are the same, and which lines aren't bugs at all.
6. Move anything that could be a security problem to a private table. Those are never tested and never shown.
7. Save each bug and the people who reported it.
8. Mark a project as read, but only if every download worked and every part got an answer.

**Join doubles** runs after that.

9. Ask the stronger model which bugs are on the list twice under different names, and show each of those as one. Nothing is deleted.

**Re-test** runs every night at 1:00.

![The Re-test workflow in n8n, steps 10 to 13](docs/retest.png)

10. Download FortyGuard's docs and cut out the seven pages these bugs are about.
11. Send up to 12 small requests to the live API and MCP. They're free, except the Quickstart's example on the one day it starts to work.
12. Compare the answers with one fixed rule per bug: still open, partly fixed, fixed, or couldn't check. There's no AI in this step.
13. Update the page.

## Can you trust the list?

Every bug on the page links to the report it came from. Code checks that the sentence it's based on is really in there. The AI may leave words out, but it can't add one, change one or drop a "not".

Before the first prompt was written, a separate list was made of who had reported the eight best-known bugs: 76 reports. 19 of them were used to improve the workflow. The other 57 were used once, for the final score on 1 January 2027. It found **50 of them (88%)**. One rule for picking files came from an earlier look at some of those projects, so the real score could be a little lower.

"Fixed" needs proof, like a clear 422 or the same date in the docs and the API. An outage isn't proof. When a test can't run, the page keeps the last result and says what went wrong.

The first full run gave 542 entries. Three rounds of Join doubles joined 47 of them to another one. All 47 were read one by one afterwards, and all 47 were right.

A person has the last word. Set a bug's status to `Hidden` in the Bugs table and it's gone from the page. 20 entries were hidden that way: 15 weren't really about FortyGuard's products, and 5 touch on who can access what. That leaves 475.

## Set it up

You need n8n 3 and three keys: FortyGuard, GitHub and Google Gemini. Plan about 20 minutes.

1. Import the four files from [`workflows`](workflows) into n8n.
2. Open these steps and add your keys. n8n stores them, so they're never in the files. The steps sit in groups that are closed at first. Click the arrow at the right of a group's title to open it.

   | Step | Key | Type in n8n |
   |---|---|---|
   | Ask the API | FortyGuard | Header Auth, with `api-key` in the field **Name** |
   | Ask the MCP | the same FortyGuard key | Bearer Auth |
   | Find projects, List the files, Update the page | GitHub token that may write gists | GitHub API |
   | Small Gemini, Strong Gemini (one of them is in Join doubles) | Google Gemini | Google Gemini API |

3. Run **Set up** once. It makes four tables and adds the nine tested bugs.
4. Run **Collect** until nothing is left to read. 72 projects take 8 runs. With a free Gemini key, one run takes a few minutes.
5. Run **Join doubles** three times. One round doesn't find them all.
6. Make a [secret gist](https://gist.github.com) with one file called `bug-radar.json`. Put the gist's id into **Settings** in the Re-test workflow.
7. Run **Re-test** once by hand, then publish it. From then on it runs every night. It needs the keys and the gist's id from step 6.
8. Open `https://mdraf1.github.io/bug-radar/?list=` with your gist's id behind it.

My own runs cost $0: n8n's trial credit and a free Gemini key were enough.

## Use it for your own reports

Your reports don't have to come from GitHub. Replace steps 1 and 2 with your inbox, a form or a Slack channel. Call the last of your own steps **Clean the text** and let it return `project`, `person`, `link` and `text` for every report. Steps 3 to 7 work from there. Step 8 looks at GitHub's file lists, so it has to change too.

## Tests

`npm test` takes the code steps straight out of the workflow files and runs them with made-up input. The 56 tests include nights when nothing answers, when the key has expired, and when every request times out.

A second AI agent, on a different model, followed this page in an empty n8n without any keys and tried to break everything it could reach. In two rounds it found 20 problems, and nine of them could have shown a false "Fixed". All 20 are repaired, and each one has a test now.

## Limits

- Nine bugs have a nightly test. The others are on the page without a result.
- It can miss a bug, or still list one twice.
- A report that's gone from GitHub, or a PDF that can't be opened, is skipped. Its name goes into the table **Projects already read**.
- Step 10 depends on how FortyGuard's docs site is built today. If that changes, the tests that need the docs say they couldn't check.
- It never scores or ranks the people who wrote the reports.

## Who made it

[Md. Rafi](https://rafiautomation.systems). I picked the idea and set the rules, and Claude built the workflows in my n8n. FortyGuard had no part in it.

MIT license. The font, Overpass, has its own license in [`docs/fonts`](docs/fonts/OFL.txt).

# Cross-Application Plan — Dwengo's teaching content and tools

*Plan of 16 December 2026. Based on a reading of the API document, of
[learning_content](https://github.com/dwengovzw/learning_content),
[Learning-Object-Repository](https://github.com/dwengovzw/Learning-Object-Repository),
[PythonNotebooks](https://github.com/dwengovzw/PythonNotebooks), the learning-path code of
[Dwengo-Website](https://github.com/dwengovzw/Dwengo-Website), and of this repository. Nothing was run and no
server was inspected. Nothing in this plan is decided yet: the decisions it waits for are under "Open points".*

This file is about what lies **between** the applications. What happens inside the programming environment stays
in [REFACTORING_PLAN.md](REFACTORING_PLAN.md); steps there are named by their number (A15.10, A16, …).

## Goal and ground rules

A teacher finds a lesson, gives it to a class, and sees what the pupils did, without noticing that the lesson,
the programming environment and the notebooks are separate applications. A pupil follows one link and can work.

1. **The content repository is the only source.** Everything a lesson needs (text, questions, starter projects,
   notebook references) is a file in `learning_content`. Nothing is authored in a database.
2. **The website stays static.** Jekyll gets content through URLs and one script. Whatever is added must load
   that way.
3. **Everything works without an account.** A login adds what needs one: a class, saved progress, handed-in
   work. *(Proposed; open point 2.)*
4. **Build each thing once.** One account and class layer, one question format, one way to embed a program.
5. **Do not break what others use.** The API's URLs keep working, also when what answers them changes.
6. **Small steps, each useful on its own**, as in the refactoring plan. Same sizes: **S** ≤ ½ day, **M** 1–3
   days, **L** 1–4 weeks part-time.

## The applications today

| Part | What it is | State |
|------|------------|-------|
| **learning_content** | Markdown learning objects with YAML metadata, and learning paths as JSON | About 2,400 objects (1,385 nl, 759 en, 246 fr, 15 de) and 235 paths. 2.1 GB, of which most is pictures, CAD files, zips and video. Active (last push 9 December). |
| **Learning-Object-Repository** | Pulls the content every night, renders it to HTML, stores it in MongoDB, serves the API (`dwengo.org/backend`) | About 4,800 lines of JavaScript. Also has an admin interface, users of its own, an upload form and LTI for i-Learn. Old dependencies (Mongoose 5, Passport 0.5, babel-node); last change September 2026; no CI. |
| **Dwengo-Website** | Jekyll; a jQuery script (43 KB) fetches `getRaw` and puts the HTML in the page | No login. "Teacher mode" is the URL parameter `te=true`. Progress is not kept. |
| **PythonNotebooks** | 504 notebooks; `PythonNotebooks.json` gives each set an id and its files | Run on JupyterHub at `kiks.ilabt.imec.be`. The content links to `…/hub/tmplogin?id=<id>`. |
| **Blockly-for-Dwenguino** | The programming environment | The only part with accounts (LeerID and others), classes, join links, assignments, portfolios, share links, starter projects and lesson toolboxes. |

### How they are joined now

- **Content → website:** the API. Works, and third parties can use it too.
- **Content → programming environment:** `![](@blockly/file.xml)` posts the bare XML of the blocks into an iframe
  on `/readonly`. Used by 14 objects. It carries no scenario, circuit, board, toolbox or tutorial. A second way,
  the `dwengo-code-simulator` HTML block (64 objects), holds C++ for the code view.
- **Content → notebooks:** 326 links with the host name written out. Only 2 objects use `@notebook`.
- **Programming environment → content:** nothing.
- **Accounts:** the programming environment has its own, the repository has its own (for admins), the hub gives a
  temporary login, the website has none.

### Findings

- **Designed, never used.** `return_value` is in 1,960 objects and holds the template's example text
  (`callback-url-example`, `att: test`). Paths may branch on conditions; all are linear. The GIFT processor for
  questions is a stub that returns an audio tag.
- **The repository's database holds nothing of its own.** Every record comes from git. A broken object shows up in
  a processing log after the nightly pull, not where the author made the change.
- **Metadata is not checked at the source.** One `hruid` occurs 35 times (probably a template's). 225 objects are
  HTML inside a `.md` file.
- **Links with a host name in them:** 326 to the hub, 263 to `dwengo.org/learning-path.html`. A server move is
  hundreds of edits.
- **Security, to check now.** The public Learning-Object-Repository has `.env` and `certs/key.pem` committed
  (not opened for this plan). The Blockly embed puts the XML into the HTML without sanitising (a `TODO` in
  `blockly_processor.js`); the XML is our own, so the risk is low.

## Where this goes

```
learning_content (git)  ──CI: check, render──►  static HTML + JSON  ──►  website (Jekyll + one script)
   objects, paths,                                                          │
   questions, .dwengo projects,                          <dwengo-question>, <dwengo-project>, <dwengo-notebook>
   notebook ids                                                             │ only when logged in
                                                                            ▼
PythonNotebooks ──► JupyterLite (light) / hub (heavy)      account, classes, assignments, results
                                                           (today's Blockly backend)
```

- **One account and class layer:** the one of the programming environment. A class, its join link (A15.9) and
  an assignment (A15.10) also serve learning paths and notebooks. *(Proposed; open point 3.)*
- **Interactive content is web components.** The rendered HTML holds tags such as `<dwengo-question>`; the site
  loads one Lit bundle that makes them work. Without a login the answer is checked and kept in the browser; with
  one, the result goes to the backend.
- **A program in a lesson is a project file.** A `.dwengo` file in the content repository carries blocks or
  code, the board, the scenario, a breadboard circuit, fixed parts (A15.6), the lesson toolbox (A15.7) and a
  tutorial (A16). One format, already saved, checked and versioned here.
- **One question format** for content and for tutorials (A16 has multiple-choice questions in a step). Whichever
  is built first sets the format for the other.
- **The repository becomes a build step** once nothing needs its database.

## Where we stand

| Step | State |
|------|-------|
| X0 Decisions and the security check | waits for you |
| X1 The content repository checks itself | not started |
| X2 References by id | not started |
| X3 A project in a lesson, a lesson in the IDE | not started; needs A15.8's decision |
| X4 Questions in content | not started |
| X5 Login on the website, paths for a class | not started; needs open points 2 and 3 |
| X6 The repository as a build step | not started; needs open point 1 |
| X7 Notebooks | not started |

X1 to X4 need no account and no server change, so teachers and authors gain from them first.

## The steps

### X0. Decisions and the security check *(S)*

Answer the open points below. Look at `.env` and `certs/key.pem` in the public repository: if they hold real
values, replace them on the server and remove the files (the values stay in git history, so replacing is what
counts).

**Done when:** the open points have answers and the two files are judged.

### X1. The content repository checks itself *(S–M; in `learning_content`)*

A script, run by GitHub Actions on every pull request, that checks:

- the metadata of every object against a schema (the rules of the repository's `metadata_validator.js`);
- that `hruid` + `language` + `version` is unique;
- that every node and transition of a path names an object that exists;
- that local files an object refers to exist, and that every notebook id is in `PythonNotebooks.json`.

Then clean what it reports: the placeholder `return_value` and `educational_goals`, the repeated `hruid`. Take
`return_value` out of the template and the authoring skill until X4 gives it a meaning.

Separately *(S, your call)*: move CAD files, zips and video out of git (release files or the server's storage)
so that a clone is not 2 GB. History keeps the old size unless it is rewritten; a shallow clone on the server
already avoids most of it.

**Done when:** a pull request with a broken object fails, and `main` passes.

### X2. References by id *(S–M; repository and content)*

- `@notebook/<id>` resolves in the repository to the hub's address, from one setting. Replace the 326 links.
- Links to another path become `@learning-path/<hruid>` in the same way. Replace the 263 links.
- X1 checks both kinds.

**Done when:** no object names the hub's host or `learning-path.html`, and the rendered pages are the same.

### X3. A project in a lesson, a lesson in the IDE *(M)*

1. **Content → IDE.** `![](@project/name.dwengo)` renders as `<dwengo-project>`: a picture of the project
   (A15.1 makes one) with "Open", and where it helps the project itself in a frame. The IDE gets a route that
   opens a project file from the content API as a copy, as a share link does (A15.5).
   `@blockly/file.xml` keeps working.
2. **The frame rule.** This is A15.8's decision: which sites may show the IDE in a frame. Proposed: `dwengo.org`
   only, as a fixed list in the server's settings, and no embed code for other sites yet.
3. **IDE → content.** An assignment's instructions (A15.10) may be a learning object or a path, shown beside the
   workspace through `getRaw`. The teacher picks it with the path search the website already uses.

**Done when:** one existing lesson opens its project with the right scenario and toolbox, and one assignment
shows a learning object as its instructions.

### X4. Questions in content *(M–L)*

- **The format** *(decide first; open point 4)*: a fenced block in the Markdown, one question per block, with a
  stable id. Types to start with: one answer, several answers, a short text, put in order. The repository
  renders it to `<dwengo-question>` with the data as attributes or JSON; no script in the content.
- **The component:** Lit, in a small bundle of its own that the website and the IDE's tutorial box (A16) both
  load. Checks the answer, shows the feedback the author wrote, keeps the answer in the browser.
- **A program as a question:** `<dwengo-project>` with an automatic check (A15.16), when that exists.
- **Branching paths** can then use a result: the schema and the API already have conditions on transitions.
  Only when a lesson asks for it.
- The answers of an open question are for a teacher, so they need X5. Until then an open question shows a model
  answer.

**Done when:** one learning path on the website has working questions, on a phone and with keyboard and screen
reader, and the same component shows a question in a tutorial.

### X5. Login on the website, paths for a class *(L)*

- **Login:** a button on the static site that uses the Blockly backend's login (LeerID). Needs both under one
  site for the cookie: the backend reachable under `dwengo.org`, or a cookie for `.dwengo.org`. A security
  decision of its own before building.
- **Teacher mode** follows the role instead of `te=true`. Teacher-only objects are then really for teachers,
  if the API also checks it. *(Today anyone can fetch them; whether that matters is yours to say.)*
- **A path as an assignment:** a teacher gives a path to a class; pupils reach it through the class's join link
  (A15.9).
- **Progress and results:** which objects a pupil opened and the answers of X4, in the overview per assignment
  (A15.11). This is the first real use of `return_value`.
- **Privacy first:** what is kept, how long, who sees it, as A6 did for the IDE.

**Done when:** a teacher assigns a path, a pupil does it on the website, and the teacher sees it in the
overview.

### X6. The repository as a build step *(M; after open point 1)*

- The rendering code (the processors) runs in GitHub Actions on `learning_content` and writes static files:
  one HTML file and one JSON file per object, one JSON file per path, and an index for search.
- The server serves the files. Rewrite rules or a few lines of code keep the URLs of the API document
  (`getRaw`, `getWrapped`, `getMetadata`, `search`) working.
- Search over 2,400 objects can run in the browser from the index, or stay a small endpoint.
- MongoDB, the nightly pull, the admin interface, the upload form and the repository's users go. LTI goes if
  nobody uses it; otherwise it stays as the one small service.
- A pull request in `learning_content` can show a preview of the changed pages.

**Done when:** the website runs on the built files for a week with the old service as fallback, then the old
service is stopped.

### X7. Notebooks *(M–L)*

- **Light notebooks in the browser:** the sets that need only Python and small libraries (programming elements,
  maths) run in JupyterLite: no server, no login, and they can sit inside a lesson as `<dwengo-notebook>`. First
  count which of the 504 qualify.
- **The hub stays** for deep learning (KIKS and the like), and later takes the Dwengo login so that a pupil's
  work is kept. *(Assumed from the name `tmplogin` that work is not kept today: to verify.)*
- **Small Python questions** in content (X4) can use the same in-browser Python.

**Done when:** one set of notebooks runs from a lesson without the hub, and the load on the hub is measured
before and after.

## Open points

### Needed from you

| # | Question | Decides |
|---|----------|---------|
| 1 | Does i-Learn or any other third party still use the API or LTI? | How far X6 goes |
| 2 | May pupils use everything without an account, with a login only for class work? *(Proposed: yes.)* | X4, X5 |
| 3 | Is the Blockly backend the home of accounts and classes for all applications, or a separate service? *(Proposed: the Blockly backend, under a neutral name and address.)* | X5 |
| 4 | The question format: our own fenced block, or GIFT (Moodle's format, already a dependency of the repository)? *(Proposed: our own block; GIFT is hard to read and has no place for ids or translations.)* | X4, A16 |
| 5 | The frame rule (A15.8): `dwengo.org` only? | X3 |
| 6 | Who writes content besides you, and with what (an editor, an agent, GitHub's web page)? | How strict X1 may be, and whether authors need a preview before X6 |

### To verify

- Whether `.env` and `certs/key.pem` in the public repository hold real values (X0).
- Whether the hub keeps a pupil's work between visits (X7).
- Which host serves the IDE for the content's embed (`SIMULATOR_READONLY_BASE_PATH` on the server), and so what
  the frame rule must allow today (X3).

## What we are deliberately not doing

- **No learning platform.** No grades book, no messaging, no content editor in the browser. Schools have
  Smartschool and the like; we give them links, and later perhaps LTI.
- **No rewrite of the website.** Jekyll stays; the learning-path script is replaced part by part as the
  components of X3 and X4 arrive.
- **No second account system.** Not on the website, not on the hub, not in the repository.
- **No content in a database.** Also not questions or results' definitions: those are files.
- **No adaptive paths for their own sake.** Branching waits for a lesson that needs it.

# Contributing to LiiV

Thank you for helping. You don't need to be an expert: issues labelled
[`good first issue`](https://github.com/AkshadGiri/LiiV/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22good%20first%20issue%22) are
small and say which files to look at.

## Before you start

1. **Star the repository. This is mandatory** for everyone who wants to contribute. Use the **Star** button at the top of the
   [project page](https://github.com/AkshadGiri/LiiV).
2. **Be polite.** See [Be polite](#be-polite).
3. **Say so if you use AI.** It is allowed, but you must mention it. See [Use of AI](#use-of-ai).

## Claim an issue

1. Pick an open [issue](https://github.com/AkshadGiri/LiiV/issues) that nobody is assigned to and that has no open pull request.
2. Comment that you want to work on it, and say in a sentence or two how you would do it.
3. Wait until you are assigned before you start.

Take one issue at a time. Once your pull request is open, you can claim the next. If you can't finish, say so, and someone else can
take it. That is no problem at all.

For something that has no issue yet, open one first, so that nobody does work that can't be merged.

## Make the change

1. Fork the repository, clone your fork and follow the [installation](README.md#installation).
2. Create a branch named after the issue, such as `fix/12-skip-link`. Don't work on `main`.
3. Make the change. [Development](docs/development.md) says where things go and which conventions to follow.
4. Add or update a test if the behaviour changes, and the documentation if people use something differently.
5. Run the checks:

   ```bash
   npm run format
   npm run lint
   npm run typecheck
   npm test              # needs the containers from "npm run infra:up"
   ```

Never commit passwords, keys, `.env` files or personal records, and use only a demo workspace for screenshots.

## Open a pull request

- One issue per pull request, without unrelated changes.
- Write `Closes #12` in the description, with the number of your issue.
- Say what you changed, why, and how you tested it. Add screenshots, in the dark and the light theme, if the page looks different.
- Fill in the AI section of the template.
- Fix failing checks and merge conflicts before you ask for a review.

A maintainer reviews every pull request before it is merged. Please allow two days before you ask again.

## Winter of Code Social

LiiV takes part in [Winter of Code Social](https://woc.codesocial.tech) (WOCS) 2026, until 31 January 2027. To earn points:

1. [Register](https://woc.codesocial.tech/get-involved) as a contributor and read the
   [WOCS guidelines](https://woc.codesocial.tech/guidelines).
2. Pick an issue with the label `wocs`. Its level says how large it is.
3. Say in your pull request that you take part. Before merging, check that it has the label `wocs` and one level. Points depend on them.

| Label     | Points | For                                          |
| --------- | ------ | -------------------------------------------- |
| `level 1` | 2      | Documentation, typos and good first issues   |
| `level 2` | 5      | Bug fixes, tests and small features          |
| `level 3` | 11     | Large features, refactoring and architecture |

The level follows the work in the final pull request, so it can differ from the issue. Ask general questions in LiiV's forum on the
[Code Social Discord](https://discord.gg/MSTNyRSPYW), and questions about an issue on that issue. You are welcome without WOCS too.

## Be polite

- Be kind and patient with everyone, beginners included. All of us do this in our free time.
- Criticise code, never people. Say what could be better and why.
- Don't take over an issue that is assigned to someone else, and don't ping people repeatedly for a review.
- Insults, harassment and discrimination are not tolerated. Such comments are removed, and whoever keeps writing them can no longer
  take part.

If someone behaves badly, tell the maintainer or [report it to GitHub](https://docs.github.com/en/communities/maintaining-your-safety-on-github/reporting-abuse-or-spam).

## Use of AI

You may use AI tools. These rules apply:

- **Mention it.** Name the tool in your pull request and say what you used it for, for example "ChatGPT: wrote the first version of
  the test". If you used none, say that.
- **Understand it.** You are responsible for every line and must be able to explain it in the review.
- **Test it.** Run the app and the checks yourself. AI tools invent functions and options that don't exist.
- **Write to people yourself.** Use your own words in issues, comments and descriptions. Using a translator is fine.

Pull requests that hide the use of AI, that nobody has tested, or that their author can't explain are closed.

## Report a problem

- **A bug or an idea:** open an [issue](https://github.com/AkshadGiri/LiiV/issues/new/choose).
- **A security problem:** don't open a public issue. See [security](README.md#security-and-privacy).

## License

By contributing, you agree that your work is published under the [MIT license](LICENSE).

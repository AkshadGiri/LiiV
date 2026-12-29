# Insights

Insights are free and work without an account, key or model from anyone else. By default, fixed rules
write everything and no AI is used.

## What is calculated

The same numbers as the dashboards feed three things: findings for a period, answers to questions, and a
weekly report. Each names its period and the sources of its records.

| Finding     | Shown when                                                                                                  |
| ----------- | ----------------------------------------------------------------------------------------------------------- |
| Consistency | Anything was recorded                                                                                       |
| Change      | A total moved by 20% or more, or a sleep average by 5% or more, with 3 or more records in both periods      |
| Link        | Two values from different categories move together on 14 or more days with both recorded (`t` of 3 or more) |
| Pattern     | One weekday holds 25% or more of a total, over 28 or more days with 14 or more recorded. Not used for sleep |

Counts below five in both periods are ignored. At most five changes and three links are shown, strongest first.

**A link is not a cause.** Every link says so. The threshold lets about 1 in 100 unrelated pairs through, and
up to 14 pairs are compared at once, so an occasional link is chance. Days that follow each other are also not
fully independent, which makes chance links somewhat more likely than that.

## Questions

Questions are matched by keywords, in English. They can cover:

- totals and averages: "How much did I sleep last week?"
- links between two habits: "Does my sleep relate to my focus time?"
- weekdays: "Which day do I commit most?"
- breakdowns: "Which repository did I work on?"
- an overview: "What changed this month?"

Periods such as "yesterday", "last month" or "the last 3 weeks" are understood, up to one year. Without one,
the last 30 days are used. The answer always shows which period it covers. If LiiV does not recognize the
subject, it says so instead of guessing.

The last 20 answers are listed and can be deleted together. Each account can ask questions or write reports
50 times a day.

## Weekly report

A job that runs every hour writes the report for the last full week, Monday to Sunday, once it is Monday 06:00
in the user's timezone. Weeks without records get none, and demo workspaces only get one on request. A report is
a snapshot: later changes to that week appear after **Rewrite last week**. The page lists the last 12 reports.

## Optional: a local language model

A model can put the results into more natural words. LiiV supports [Ollama](https://ollama.com), which is free
and runs on your own computer. It never calculates anything.

1. Install Ollama and pull a model that fits your memory. Smaller models write less reliable text.
2. Set `OLLAMA_URL=http://127.0.0.1:11434` and `OLLAMA_MODEL` to the name of the model, then restart the API.
3. Switch it on under **Insights → Ask**. It is off for every user until they do.

The model gets the question and calculated results, which can include names of repositories and books. It does
not get full records, or the name or email of the user.

Its text is used only if every number in it also appears in those results and it contains no wording such as
"because" or "leads to". Otherwise LiiV shows its own answer and says so. This check has limits: it does not
notice numbers written as words ("doubled"), a correct number used for the wrong thing, or a cause implied
in other words. Text from a model is therefore always labelled.

Under **Settings → Privacy** you can keep categories from the model. They are left out of what it gets, and a
question about one of them is answered by the rules.

- Names that end in `:cloud` or `-cloud` are refused at start-up, because Ollama runs those models on its own servers.
- `OLLAMA_URL` decides where the results are sent. Point it only at a computer you trust.
- The model has 90 seconds to answer. After that, LiiV uses its own answer.

Automated tests use a stand-in server. The connection has not been checked with a real model yet.

Another provider needs one class that implements `LanguageModel` in
`apps/api/src/modules/insights/language-model.ts`.

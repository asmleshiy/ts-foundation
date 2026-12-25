---
"@ts-foundation/core": minor
---

`Method.Split` and `Fn.Split` send a failed batch again in parts, so one entry an API refuses no longer costs the
others. On an error matching its filter the batch is halved until each bad entry is alone; on a `BulkFailure`, the
entries it lists are sent again (`retry`) or rejected by their issues. Rejected entries go to `rejected(entries,
issue)`, such as an `Fn.Broadcast` dead-letter channel, or the call rejects with a `BulkFailure` of them; `max_calls`
caps the calls per batch. `BulkFailure` (code `2.8`) lists the failed entries of a batch, each by its index with an
issue, and `BulkFailure.of({ results, issueOf })` builds one from an API's per-entry results.

With a telemetry hook, `Split` records a `split` event for each part it sends again (`halved` or `retried`) and a
`split.rejected` event for each group of entries it rejects (`failed` or `max_calls`), with their count.

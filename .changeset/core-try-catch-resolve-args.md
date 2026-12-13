---
"@ts-foundation/core": minor
---

`Method.TryCatch` and `Fn.TryCatch`: `resolve` takes the call's arguments after the issue, `resolve: (e, id: string) => …`,
so a fallback or a failure of the caller's can use them. A resolver taking the issue alone works as before.

import { Issue } from './issue'

const REPORTED: unique symbol = Symbol.for('@ts-foundation/core/reported')

type Holder = {
  [REPORTED]?: WeakSet<Issue>
}

const reportedSet = (): WeakSet<Issue> => {
  const holder = globalThis as Holder

  holder[REPORTED] ??= new WeakSet()

  return holder[REPORTED]
}

export const isReported = (issue: Issue): boolean => reportedSet().has(issue)

/**
 * @description Marks `issue` as reported, so `issue.reported` is `true` and `Method.TryCatch` does not report it
 * again; for a handler that logs an issue itself. The mark is kept in a set on `globalThis` shared by every copy of
 * the package, not on the issue.
 */
export const markReported = (issue: Issue): void => {
  reportedSet().add(issue)
}

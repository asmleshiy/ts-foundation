/**
 * @description The group the audit listeners share: one process of the app logs each event, events published while
 * none listens waiting for the next one.
 */
export const AUDIT_GROUP = 'audit' as const

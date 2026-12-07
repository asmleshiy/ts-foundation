# Changesets

Run `pnpm changeset` to describe a change that should be released. On merge to `master` the release
workflow opens a "Version Packages" PR; merging that PR publishes the bumped packages to npm.

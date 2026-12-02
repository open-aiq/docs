# Open AIQ Documentation

Unified documentation for the Open AIQ hardware and software ecosystem, built with Astro Starlight and deployed to GitHub Pages at <https://docs.air-iq.net/>.

## Development

Use the Node version in `.nvmrc` and npm; mise and nvm both pick it up, and CI uses it too. Run `make help` to see every command.

```bash
make init
make dev
```

Run the full local validation before opening a pull request:

```bash
make verify
```

## Synchronize the API reference

The API reference documents what's deployed, so it follows the backend's releases. Each backend
release syncs it on its own (the Registry workflow). To sync by hand:

```bash
make api:sync TAG=v0.4.4   # from a backend release
make api:sync              # from a local backend checkout (SWAGGER=<path> if it's elsewhere)
```

Generated endpoint pages use the committed Swagger 2.0 snapshot. The same command synchronizes the
generated RFC 9457 problem catalog. CI checks both artifacts against the backend's latest release.

## Registry

When a component repository ships a release, it sends a `release` dispatch here. The Registry
workflow adds the version and its label to `src/data/versions.json` (`make registry:add`), syncs the
API reference for a backend release, validates the site, and commits to `main` as the release App,
which redeploys the site.

Opening a release PR sends a `release-pr` dispatch, which only rebuilds the site (`deploy.yml`),
so the new tag shows as Unreleased until it merges into `deploy`.

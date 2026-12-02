#!/usr/bin/env bash
# Fetch the hosted prototype's two halves from the latest component releases
# into public/prototype/, next to the switch page (public/prototype/index.html):
#
#   public/prototype/web/     open-aiq/frontend prototype-web-vX.Y.Z.tar.gz
#   public/prototype/mobile/  open-aiq/app      prototype-mobile-vX.Y.Z.tar.gz
#
# Each tarball is checked against its release's SHA256SUMS. Pin a release with
# FRONTEND_TAG=vX.Y.Z or APP_TAG=vX.Y.Z, or use local tarballs with
# WEB_TARBALL=<path> or MOBILE_TARBALL=<path>.
#
# A missing asset (no release has one yet) or an unreachable GitHub only warns:
# the docs still build, and that half shows as unavailable.
set -euo pipefail

cd "$(dirname "$0")/.."
DEST=public/prototype
OWNER=open-aiq

warn() {
	echo "warning: $*" >&2
	# Shows in the Actions summary too.
	[ -z "${GITHUB_ACTIONS:-}" ] || echo "::warning::$*"
}

# sync <half> <repo> <tag or empty> <local tarball or empty>
sync() {
	local half="$1" repo="$2" tag="$3" local_file="$4" work file
	work="$(mktemp -d)"
	trap 'rm -rf "$work"' RETURN

	if [ -n "$local_file" ]; then
		file="$local_file"
		echo "==> $half: $file"
	else
		if ! command -v gh >/dev/null 2>&1; then
			warn "gh CLI not found; skipping the $half prototype"
			return 0
		fi
		# Latest published release unless pinned.
		if [ -z "$tag" ]; then
			tag="$(gh release view --repo "$OWNER/$repo" --json tagName --jq .tagName 2>/dev/null)" || {
				warn "couldn't read the latest $OWNER/$repo release; skipping the $half prototype"
				return 0
			}
		fi
		if ! gh release download "$tag" --repo "$OWNER/$repo" --dir "$work" \
			--pattern "prototype-$half-$tag.tar.gz" --pattern SHA256SUMS 2>/dev/null; then
			warn "$OWNER/$repo $tag has no prototype-$half-$tag.tar.gz; skipping the $half prototype"
			return 0
		fi
		(cd "$work" && grep " prototype-$half-$tag.tar.gz\$" SHA256SUMS | shasum -a 256 --check --status) ||
			{ echo "error: prototype-$half-$tag.tar.gz doesn't match its SHA256SUMS" >&2; exit 1; }
		file="$work/prototype-$half-$tag.tar.gz"
		echo "==> $half: $OWNER/$repo $tag"
	fi

	rm -rf "${DEST:?}/$half"
	mkdir -p "$DEST/$half"
	tar -xzf "$file" -C "$DEST/$half"
}

sync web frontend "${FRONTEND_TAG:-}" "${WEB_TARBALL:-}"
sync mobile app "${APP_TAG:-}" "${MOBILE_TARBALL:-}"
echo "==> Prototype ready in $DEST"

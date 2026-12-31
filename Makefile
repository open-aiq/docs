NPM ?= npm
# Node version for local work and CI; workflows read .nvmrc too.
NODE_PIN := $(shell cat .nvmrc)

# Swagger file to copy in with api:sync.
SWAGGER ?= ../backend/docs/swagger.yaml

.PHONY: help init node\:check dev build preview types\:check versions\:check links\:check refs\:check api\:sync prototype\:sync registry\:add api\:check erd\:check tokens\:sync tokens\:check icons\:sync brand\:sync brand\:check workflows\:check verify clean

## help: Show available commands
help:
	@echo "Available commands:"
	@echo ""
	@sed -n 's/^## //p' $(MAKEFILE_LIST) | awk '{ i = index($$0, ": "); if (i) printf "  %-20s %s\n", substr($$0, 1, i - 1), substr($$0, i + 2); else print "" }'

## init: Check Node (.nvmrc), then install the exact dependencies from package-lock.json
init:
	@$(MAKE) --no-print-directory node:check
	$(NPM) ci

## node:check: Check the installed Node is the one .nvmrc pins
node\:check:
	@have="$$(node --version 2>/dev/null)"; have="$${have#v}"; \
	if [ "$$have" = "$(NODE_PIN)" ]; then echo "Node $$have, as pinned."; exit 0; fi; \
	if [ -z "$$have" ]; then \
		echo "error: Node $(NODE_PIN) is needed (pinned in .nvmrc), but node isn't installed."; \
	else \
		echo "error: Node $(NODE_PIN) is needed (pinned in .nvmrc), but node is $$have."; \
	fi; \
	echo "Install it, then run make init again:"; \
	echo "  mise (recommended): mise settings add idiomatic_version_file_enable_tools node && mise install"; \
	echo "  nvm:                nvm install"; \
	echo "  or download it:     https://nodejs.org/en/download"; \
	echo "mise and nvm both read .nvmrc. To move to a new Node, change .nvmrc."; \
	exit 1

## dev: Start the Astro dev server with live reload
dev:
	$(NPM) run dev

## build: Build the static site into dist/
build:
	$(NPM) run build

## preview: Serve the production build locally
preview:
	$(NPM) run preview

## types:check: Type-check pages and components with astro check
types\:check:
	$(NPM) run check

## versions:check: Check that documented versions match the releases
versions\:check:
	$(NPM) run check:versions

## links:check: Check internal links in the built site (run build first)
links\:check:
	$(NPM) run check:links

## refs:check: Check every code reference (extractors and <CodeRef>) at the shipped tags — make refs:check [REF=main] [component=firmware]
# REF and component reach the script through the environment, quoted, never
# pasted into the shell line, so a value can't run a command.
refs\:check:
	node scripts/check-refs.mjs $${REF:+--ref "$$REF"} $${component:+--component "$$component"}

##.
## api:sync: Copy the backend's Swagger snapshot, problem catalog and database diagram data — make api:sync [TAG=v0.4.4 | SWAGGER=../backend/docs/swagger.yaml]
api\:sync:
	@if [ -n "$(TAG)" ]; then \
		dir="$$(mktemp -d)"; \
		for file in swagger.yaml problems.json erd.json; do \
			curl -fsSL "https://raw.githubusercontent.com/open-aiq/backend/$(TAG)/docs/$$file" -o "$$dir/$$file" || exit 1; \
		done; \
		$(NPM) run sync:api -- "$$dir/swagger.yaml"; \
	else \
		$(NPM) run sync:api -- $(SWAGGER); \
	fi

## prototype:sync: Fetch the prototype's web and mobile halves from the latest releases into public/prototype/ — make prototype:sync [FRONTEND_TAG=v0.4.8] [APP_TAG=v0.4.8] [WEB_TARBALL=<path>] [MOBILE_TARBALL=<path>]
prototype\:sync:
	bash scripts/sync-prototype.sh

## registry:add: Add a released version to the registry — make registry:add COMPONENT=firmware VERSION=0.4.7 INFO="PMS wake"
registry\:add:
	@test -n "$(COMPONENT)" -a -n "$(VERSION)" -a -n "$(INFO)" || { echo 'usage: make registry:add COMPONENT=<component> VERSION=<x.y.z> INFO="<1-3 words>"'; exit 1; }
	node scripts/add-release.mjs "$(COMPONENT)" "$(VERSION)" "$(INFO)"

## api:check: Check the API snapshot against the backend's latest release, and say which side is behind
api\:check:
	$(NPM) run check:api

## erd:check: Check that the database diagram has a tidy place for every table
erd\:check:
	$(NPM) run check:erd

##.
## tokens:sync: Generate the docs, frontend and app theme files and the firmware's AQI bands from src/data/tokens.json
tokens\:sync:
	$(NPM) run sync:tokens

## tokens:check: Check that every generated theme file matches src/data/tokens.json
tokens\:check:
	$(NPM) run check:tokens

## icons:sync: Copy the app's Material icons into src/data/icons.json (needs Flutter and fonttools), then run tokens:sync
icons\:sync:
	python3 scripts/extract-icons.py
	$(NPM) run sync:tokens

## brand:sync: Draw the logo (favicons, Starlight logo, app launcher icons, org avatar) from src/data/tokens.json
brand\:sync:
	$(NPM) run sync:brand

## brand:check: Check that the logo SVGs match src/data/tokens.json
brand\:check:
	$(NPM) run check:brand

##.
## workflows:check: Check that workflows build their JSON with jq
workflows\:check:
	@bash scripts/check-workflow-json.sh

## verify: Run workflows:check, the extractor tests, versions:check, tokens:check, brand:check, refs:check, types:check, build, links:check, erd:check and api:check
# api:check stays out of `validate`, which the deploy and registry workflows
# also run: a new backend release would block them until the snapshot syncs.
# It runs last, so docs written ahead of a release still get every other check.
verify:
	@$(MAKE) --no-print-directory workflows:check
	$(NPM) run validate
	$(NPM) run check:erd
	$(NPM) run check:api

## clean: Remove build output and Astro's cache
clean:
	rm -rf dist/ .astro/

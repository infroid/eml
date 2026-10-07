SHELL := /bin/bash
.SHELLFLAGS := -euo pipefail -c
FLUTTER ?= flutter
DENO := ./node_modules/.bin/deno

.PHONY: setup check spec-test db-test edge-test flutter-test android-build ios-build

setup:
	npm ci
	npm --prefix supabase/tests ci
	cd flutter && $(FLUTTER) pub get --enforce-lockfile

check: spec-test db-test edge-test flutter-test

spec-test:
	OPENSPEC_TELEMETRY=0 ./node_modules/.bin/openspec validate --all --strict --no-interactive

db-test:
	npm --prefix supabase/tests test

edge-test:
	$(DENO) fmt --check supabase/functions
	$(DENO) check --config supabase/functions/deno.json supabase/functions/eml-auth/index.ts supabase/functions/send-whatsapp-hook/index.ts supabase/functions/listing-media/index.ts
	$(DENO) test --config supabase/functions/deno.json supabase/functions

flutter-test:
	cd flutter && $(FLUTTER) pub get --enforce-lockfile
	cd flutter && $(FLUTTER) analyze
	cd flutter && $(FLUTTER) test packages/eml_core/test
	cd flutter && $(FLUTTER) test apps/customer/test
	cd flutter && $(FLUTTER) test apps/staff/test

android-build:
	cd flutter/apps/customer && $(FLUTTER) build apk --debug
	cd flutter/apps/staff && $(FLUTTER) build apk --debug

ios-build:
	cd flutter/apps/customer && $(FLUTTER) build ios --no-codesign
	cd flutter/apps/staff && $(FLUTTER) build ios --no-codesign

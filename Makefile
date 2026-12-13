# Manage website
#
# Copyright (c) 2025 Arthur Taft. All Rights Reserved.

SHELL := bash

SITE      := site
CONTENT   := content
STATIC    := static
TEMPLATES := templates

DEPLOY_DIR := /var/www/arthurtaft.net/

ASCIIDOCTOR := bundle exec asciidoctor
BASE_FLAGS  := -T $(TEMPLATES) -E slim --failure-level=WARN \
               -a source-url=https://github.com/arthur-taft/website \
               -a author='arthur taft' \
               -a showtitle@
ADOC_FLAGS  := $(BASE_FLAGS) \
               -a site-name=arthurtaft.net \
               -a site-url=https://arthurtaft.net

# extra attributes applied only to blog posts
POST_FLAGS := -a content-id=article-content -a paragraph-role= \
              -a heading-offset=1 -a h2-role=article-header -a h3-role=article-subheading \
              -a posts-json=$(SITE)/blog/posts/posts.json

# ---- writeups site (writeups.arthurtaft.net) -----------------------------
# class writeups are built from their own content and static folders, with
# the same templates, styles and blog.js as the main site

W_SITE    := site-writeups
W_CONTENT := content-writeups
W_STATIC  := static-writeups

W_DEPLOY_DIR := /var/www/writeups.arthurtaft.net/

W_FLAGS      := $(BASE_FLAGS) \
                -a site-name=writeups.arthurtaft.net \
                -a site-url=https://writeups.arthurtaft.net \
                -a nav=writeups -a list-path=/
W_POST_FLAGS := -a content-id=article-content -a paragraph-role= \
                -a heading-offset=1 -a h2-role=article-header -a h3-role=article-subheading \
                -a posts-json=$(W_SITE)/post/posts.json

# nginx 301s from the old arthurtaft.net/blog/post/<slug>/ urls
REDIRECTS := nginx/writeups-redirects.conf

# ---- sources -------------------------------------------------------------
PAGE_SRC  := $(filter-out $(CONTENT)/index.adoc,$(wildcard $(CONTENT)/*.adoc))
POST_SRC  := $(wildcard $(CONTENT)/posts/*.adoc)
RAW_SRC   := $(wildcard $(CONTENT)/*.html)
RESUME_SRC := vendor/resume/arthur-taft-resume-public.adoc
ASSETS    := $(shell find $(STATIC) -type f -not -name '.gitkeep')
TPL       := $(shell find $(TEMPLATES) -type f)

W_POST_SRC := $(wildcard $(W_CONTENT)/posts/*.adoc)
W_ASSETS   := $(shell find $(W_STATIC) -type f -not -name '.gitkeep')
# files the writeups site borrows from the main site's static folder
W_SHARED   := $(wildcard $(STATIC)/styles/*) $(STATIC)/scripts/blog.js $(STATIC)/media/favicon.ico

# ---- targets -------------------------------------------------------------
PAGES  := $(patsubst $(CONTENT)/%.adoc,$(SITE)/%/index.html,$(PAGE_SRC))
POSTS  := $(patsubst $(CONTENT)/posts/%.adoc,$(SITE)/blog/post/%/index.html,$(POST_SRC))
RAW    := $(patsubst $(CONTENT)/%.html,$(SITE)/%/index.html,$(RAW_SRC))
COPIED := $(patsubst $(STATIC)/%,$(SITE)/%,$(ASSETS))
INDEX  := $(SITE)/index.html
JSON   := $(SITE)/blog/posts/posts.json

W_INDEX  := $(W_SITE)/index.html
W_POSTS  := $(patsubst $(W_CONTENT)/posts/%.adoc,$(W_SITE)/post/%/index.html,$(W_POST_SRC))
W_COPIED := $(patsubst $(W_STATIC)/%,$(W_SITE)/%,$(W_ASSETS)) \
            $(patsubst $(STATIC)/%,$(W_SITE)/%,$(W_SHARED))
W_JSON   := $(W_SITE)/post/posts.json

.PHONY: help
help:
	@echo 'make build		default target, builds site into ./site'
	@echo 'make writeups		builds writeups.arthurtaft.net into ./site-writeups'
	@echo 'make redirects		regenerates nginx/writeups-redirects.conf'
	@echo 'make deploy-writeups	deploy writeups site'
	@echo 'make serve		serve site locally using simple python webserver'
	@echo 'make deploy		deploy site'
	@echo 'make test		build and serve site'
	@echo 'make all 		build and deploy site'
	@echo 'make rebuild		clean + build, after deleting or renaming a post'
	@echo 'make clean		cleans'

.PHONY: setup
setup:
	bundle config set --local path vendor/bundle
	bundle install

.PHONY: build
build: $(INDEX) $(PAGES) $(POSTS) $(RAW) $(COPIED) $(JSON) $(SITE)/terminal.txt $(SITE)/resume/index.html

.PHONY: writeups
writeups: $(W_INDEX) $(W_POSTS) $(W_COPIED) $(W_JSON)

.PHONY: redirects
redirects: $(REDIRECTS)

$(REDIRECTS): $(W_POST_SRC) tools/gen-nginx-redirects.py
	@mkdir -p $(@D)
	python3 tools/gen-nginx-redirects.py $(W_CONTENT)/posts $(W_STATIC)/post/media > $@

# resume lives in its own repo, checked out at vendor/resume
$(RESUME_SRC):
	git submodule update --init vendor/resume

$(SITE)/resume/index.html: $(RESUME_SRC) $(TPL)
	@mkdir -p $(@D)
	$(ASCIIDOCTOR) $(ADOC_FLAGS) -a browser-title=resume -a page-path=/resume/ \
		-a heading-offset=1 -a content-id=resume-body \
		-a extra-styles=/styles/resume-styles.css -o $@ $<

# homepage lives at the root, not /index/. recent_posts::[] in it is an
# extension that reads posts.json; the commands its terminal types out are
# copied to /terminal.txt for /scripts/home.js
$(INDEX): $(CONTENT)/index.adoc $(TPL) $(JSON) tools/recent-posts.rb
	@mkdir -p $(@D)
	$(ASCIIDOCTOR) $(ADOC_FLAGS) -r ./tools/recent-posts.rb \
		-a recent-posts-json=$(JSON) -a page-path=/ -o $@ $<

$(SITE)/terminal.txt: $(CONTENT)/terminal.txt
	@mkdir -p $(@D)
	cp $< $@

# blog posts -> /blog/post/<slug>/index.html
# posts read posts.json for their series previous/next links
$(SITE)/blog/post/%/index.html: $(CONTENT)/posts/%.adoc $(TPL) $(JSON)
	@mkdir -p $(@D)
	$(ASCIIDOCTOR) $(ADOC_FLAGS) $(POST_FLAGS) -a page-path=/blog/post/$*/ -o $@ $<

# top-level pages -> /<name>/index.html
$(SITE)/%/index.html: $(CONTENT)/%.adoc $(TPL)
	@mkdir -p $(@D)
	$(ASCIIDOCTOR) $(ADOC_FLAGS) -o $@ $<

# hand-written HTML pages pass straight through
$(SITE)/%/index.html: $(CONTENT)/%.html
	@mkdir -p $(@D)
	cp $< $@

# static assets mirror their path under static/
$(SITE)/%: $(STATIC)/%
	@mkdir -p $(@D)
	cp $< $@

# post index consumed by /scripts/blog.js and the post template. Only replace
# it when its content changes, so editing a post's body does not rebuild
# every other post.
$(JSON): $(POST_SRC) tools/gen-posts-json.py
	@mkdir -p $(@D)
	python3 tools/gen-posts-json.py $(CONTENT)/posts > $@.tmp
	@if cmp -s $@.tmp $@; then rm $@.tmp; else mv $@.tmp $@; fi

# ---- writeups site rules --------------------------------------------------

$(W_INDEX): $(W_CONTENT)/index.adoc $(TPL)
	@mkdir -p $(@D)
	$(ASCIIDOCTOR) $(W_FLAGS) -a page-path=/ -o $@ $<

# writeups -> /post/<slug>/index.html
$(W_SITE)/post/%/index.html: $(W_CONTENT)/posts/%.adoc $(TPL) $(W_JSON)
	@mkdir -p $(@D)
	$(ASCIIDOCTOR) $(W_FLAGS) $(W_POST_FLAGS) -a page-path=/post/$*/ -o $@ $<

$(W_JSON): $(W_POST_SRC) tools/gen-posts-json.py
	@mkdir -p $(@D)
	python3 tools/gen-posts-json.py $(W_CONTENT)/posts /post/ > $@.tmp
	@if cmp -s $@.tmp $@; then rm $@.tmp; else mv $@.tmp $@; fi

$(W_SITE)/%: $(W_STATIC)/%
	@mkdir -p $(@D)
	cp $< $@

$(W_SITE)/%: $(STATIC)/%
	@mkdir -p $(@D)
	cp $< $@

.PHONY: all
all:
	$(MAKE) rebuild
	$(MAKE) deploy
	$(MAKE) deploy-writeups

# full rebuild -- use this after deleting or renaming a post, since an
# incremental build leaves the old output directory behind
.PHONY: rebuild
rebuild:
	$(MAKE) clean
	$(MAKE) build writeups redirects

.PHONY: test
test: build serve

.PHONY: serve
serve:
	python -m http.server -d $(SITE)

.PHONY: clean
clean:
	rm -rf $(SITE) $(W_SITE)

.PHONY: deploy
deploy: build
	rsync -avh --delete ./$(SITE)/ $(DEPLOY_DIR)

.PHONY: deploy-writeups
deploy-writeups: writeups
	rsync -avh --delete ./$(W_SITE)/ $(W_DEPLOY_DIR)

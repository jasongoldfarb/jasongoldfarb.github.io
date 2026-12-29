(function () {
  "use strict";

  const MONTHS = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
  ];

  const state = {
    data: null,
    previewAll: new URLSearchParams(window.location.search).get("preview") === "all",
    activeView: "projects",
    activeCategory: "All"
  };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function externalLink(href, label, className) {
    const a = el("a", className, label);
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    return a;
  }

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function formatIsoDate(iso) {
    if (!iso || typeof iso !== "string") return "";
    const parts = iso.split("-");
    if (parts.length !== 3) return iso;
    const year = Number(parts[0]);
    const month = Number(parts[1]);
    const day = Number(parts[2]);
    if (!year || month < 1 || month > 12 || !day) return iso;
    return MONTHS[month - 1] + " " + day + ", " + year;
  }

  function isHttpsUrl(url) {
    return typeof url === "string" && url.startsWith("https://") && url.length > 10;
  }

  /**
   * Strict completion gate:
   * A multi-part LinkedIn series renders on the live site ONLY when
   * status === "published" AND every post in the series is "live" with a valid https:// LinkedIn URL.
   */
  function isSeriesCompleteAndPublished(item) {
    if (!item || item.status !== "published") return false;
    if (!Array.isArray(item.posts) || item.posts.length === 0) return false;
    return item.posts.every(function (post) {
      return post && post.status === "live" && isHttpsUrl(post.linkedinUrl);
    });
  }

  function isStandalonePublished(item) {
    return Boolean(item && item.status === "published");
  }

  function getVisibleSeries() {
    const list = (state.data && state.data.series) || [];
    return list
      .filter(function (item) {
        return state.previewAll ? true : isSeriesCompleteAndPublished(item);
      })
      .slice()
      .sort(function (a, b) {
        return String(b.completedDate || "").localeCompare(String(a.completedDate || ""));
      });
  }

  function getVisibleStandalone() {
    const list = (state.data && state.data.standalone) || [];
    return list.filter(function (item) {
      return state.previewAll ? true : isStandalonePublished(item);
    });
  }

  function getWritingItems() {
    return (state.data && state.data.writing) || [];
  }

  function getArchiveItems() {
    return (state.data && state.data.archive) || [];
  }

  function collectAllPosts() {
    const entries = [];

    getVisibleSeries().forEach(function (series) {
      const staged = !isSeriesCompleteAndPublished(series);
      (series.posts || []).forEach(function (post) {
        const isLive = post.status === "live" && isHttpsUrl(post.linkedinUrl);
        if (!state.previewAll && (!isLive || staged)) return;
        entries.push({
          sortDate: post.publishedDate || series.completedDate || "",
          displayDate: formatIsoDate(post.publishedDate),
          eyebrow: series.seriesLabel + " · Part " + pad2(post.part) + " · " + series.category,
          category: series.category,
          title: post.title,
          summary: post.summary,
          linkedinUrl: isLive ? post.linkedinUrl : "",
          repoAssetLabel: post.repoAssetLabel || "View Repository",
          repoAssetUrl: post.repoAssetUrl || series.repoUrl,
          parentId: series.id,
          staged: staged || !isLive
        });
      });
    });

    getVisibleStandalone().forEach(function (item) {
      if (!isHttpsUrl(item.linkedinUrl)) return;
      entries.push({
        sortDate: item.publishedDate || "",
        displayDate: item.displayDate,
        eyebrow: item.eyebrowLabel + " · " + item.category,
        category: item.category,
        title: item.linkedinPostTitle || item.title,
        summary: item.linkedinPostSummary || item.subtitle,
        linkedinUrl: item.linkedinUrl,
        repoAssetLabel: "Walkthrough Repo",
        repoAssetUrl: item.repoUrl,
        parentId: item.id,
        staged: !isStandalonePublished(item)
      });
    });

    getWritingItems().forEach(function (item) {
      if (!isHttpsUrl(item.linkedinUrl)) return;
      entries.push({
        sortDate: item.sortDate || "",
        displayDate: item.displayDate || item.badge,
        eyebrow: (item.badge + " · " + item.category).toUpperCase(),
        category: item.category,
        title: item.title,
        summary: item.summary,
        linkedinUrl: item.linkedinUrl,
        repoAssetLabel: item.externalLabel || "",
        repoAssetUrl: item.externalUrl || "",
        parentId: item.id,
        staged: false
      });
    });

    entries.sort(function (a, b) {
      return String(b.sortDate).localeCompare(String(a.sortDate));
    });

    return entries;
  }

  function renderProfile(profile) {
    if (!profile) return;
    document.getElementById("profile-name").textContent = profile.name;
    document.getElementById("profile-eyebrow").textContent = profile.eyebrow.toUpperCase();
    document.getElementById("profile-label").textContent = (profile.headerLabel || "Portfolio Hub").toUpperCase();
    document.getElementById("profile-tagline").textContent = profile.tagline;
    document.getElementById("about-heading").textContent = profile.aboutHeading || "About";
    document.getElementById("about-text").textContent = profile.aboutText;
    document.getElementById("profile-github").href = profile.githubUrl;
    document.getElementById("profile-linkedin").href = profile.linkedinUrl;
    if (profile.footerNote) {
      document.getElementById("footer-note").textContent = profile.footerNote;
    }
  }

  function renderPreviewBanner() {
    const banner = document.getElementById("preview-banner");
    if (!state.previewAll) {
      banner.hidden = true;
      return;
    }
    banner.hidden = false;
    banner.textContent = "";

    const left = el("div");
    left.appendChild(el("strong", "", "Author Preview Mode"));
    left.appendChild(
      document.createTextNode("Showing staged series and upcoming posts hidden on the live hub.")
    );

    const exitLink = el("a", "", "View public site");
    exitLink.href = window.location.pathname;
    banner.appendChild(left);
    banner.appendChild(exitLink);
  }

  function copyAnchorLink(id, button) {
    const url = window.location.origin + window.location.pathname + "#" + id;
    const done = function () {
      button.textContent = "Copied";
      button.classList.add("is-copied");
      window.setTimeout(function () {
        button.textContent = "Copy link";
        button.classList.remove("is-copied");
      }, 1800);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done).catch(done);
    } else {
      const input = document.createElement("input");
      input.value = url;
      document.body.appendChild(input);
      input.select();
      try {
        document.execCommand("copy");
      } catch (_err) {
        // Ignore fallback copy failure
      }
      document.body.removeChild(input);
      done();
    }
  }

  function buildTakeawayBox(heading, highlights) {
    if (!Array.isArray(highlights) || highlights.length === 0) return null;
    const box = el("div", "takeaway-box");
    box.appendChild(el("div", "takeaway-heading", heading || "Key takeaways"));
    const ul = el("ul", "takeaway-list");
    highlights.forEach(function (line) {
      ul.appendChild(el("li", "", line));
    });
    box.appendChild(ul);
    return box;
  }

  function buildStackRow(stack) {
    if (!Array.isArray(stack) || stack.length === 0) return null;
    const row = el("div", "stack-row");
    stack.forEach(function (tech) {
      row.appendChild(el("span", "stack-tag", tech));
    });
    return row;
  }

  function buildSeriesCard(item, index, total) {
    const staged = !isSeriesCompleteAndPublished(item);
    const card = el("article", "dossier-card" + (staged ? " is-staged" : ""));
    card.id = item.id;

    // Top carousel chrome
    const chrome = el("div", "card-chrome");
    chrome.appendChild(
      el("span", "eyebrow", (item.seriesLabel + " · " + item.category).toUpperCase())
    );

    const metaRight = el("div", "card-meta-right");
    if (staged) {
      metaRight.appendChild(el("span", "staged-badge", "Staged"));
    }
    metaRight.appendChild(el("span", "", item.displayDate));
    metaRight.appendChild(el("span", "meta-sep", "·"));
    metaRight.appendChild(el("span", "", pad2(index + 1) + " / " + pad2(total)));

    const copyBtn = el("button", "copy-link-btn", "Copy link");
    copyBtn.type = "button";
    copyBtn.setAttribute("aria-label", "Copy direct link to " + item.title);
    copyBtn.addEventListener("click", function () {
      copyAnchorLink(item.id, copyBtn);
    });
    metaRight.appendChild(copyBtn);

    chrome.appendChild(metaRight);
    card.appendChild(chrome);

    card.appendChild(el("h3", "card-title", item.title));
    card.appendChild(el("p", "card-subtitle", item.subtitle));
    card.appendChild(el("hr", "card-divider"));

    // Takeaway callout card
    const takeaway = buildTakeawayBox(item.takeawayHeading, item.highlights);
    if (takeaway) card.appendChild(takeaway);

    // Numbered LinkedIn series posts
    if (Array.isArray(item.posts) && item.posts.length > 0) {
      const postsWrap = el("div", "series-posts");
      postsWrap.appendChild(
        el("div", "series-posts-heading", "Series Posts (" + item.posts.length + " parts)")
      );
      const ul = el("ul", "post-list");

      item.posts.forEach(function (post) {
        const li = el("li", "post-row");
        const meta = el("div", "post-meta");
        meta.appendChild(el("span", "post-part", "Part " + pad2(post.part)));
        meta.appendChild(el("span", "post-date", formatIsoDate(post.publishedDate)));
        li.appendChild(meta);

        const body = el("div", "post-body");
        body.appendChild(el("div", "post-title", post.title));
        body.appendChild(el("p", "post-summary", post.summary));

        const actions = el("div", "post-actions");
        if (post.status === "live" && isHttpsUrl(post.linkedinUrl)) {
          actions.appendChild(
            externalLink(post.linkedinUrl, "Read on LinkedIn \u2197", "post-link-primary")
          );
        } else {
          actions.appendChild(el("span", "post-upcoming-pill", "Scheduled " + formatIsoDate(post.publishedDate)));
        }
        if (isHttpsUrl(post.repoAssetUrl)) {
          actions.appendChild(
            externalLink(post.repoAssetUrl, (post.repoAssetLabel || "Notebook") + " \u2197", "post-link-secondary")
          );
        }
        body.appendChild(actions);
        li.appendChild(body);
        ul.appendChild(li);
      });

      postsWrap.appendChild(ul);
      card.appendChild(postsWrap);
    }

    const stackRow = buildStackRow(item.stack);
    if (stackRow) card.appendChild(stackRow);

    // Actions row
    const actions = el("div", "card-actions");
    actions.appendChild(externalLink(item.repoUrl, "View GitHub Repository \u2197", "btn-primary"));
    (item.secondaryLinks || []).forEach(function (lnk) {
      if (isHttpsUrl(lnk.url)) {
        actions.appendChild(externalLink(lnk.url, lnk.label + " \u2197", "secondary-link"));
      }
    });
    card.appendChild(actions);

    if (item.scopeNote) {
      card.appendChild(el("p", "scope-note", item.scopeNote));
    }

    return card;
  }

  function buildStandaloneCard(item, index, total) {
    const staged = !isStandalonePublished(item);
    const card = el("article", "dossier-card" + (staged ? " is-staged" : ""));
    card.id = item.id;

    const chrome = el("div", "card-chrome");
    chrome.appendChild(
      el("span", "eyebrow", (item.eyebrowLabel + " · " + item.category).toUpperCase())
    );

    const metaRight = el("div", "card-meta-right");
    metaRight.appendChild(el("span", "", item.displayDate));
    if (total > 1) {
      metaRight.appendChild(el("span", "meta-sep", "·"));
      metaRight.appendChild(el("span", "", pad2(index + 1) + " / " + pad2(total)));
    }

    const copyBtn = el("button", "copy-link-btn", "Copy link");
    copyBtn.type = "button";
    copyBtn.setAttribute("aria-label", "Copy direct link to " + item.title);
    copyBtn.addEventListener("click", function () {
      copyAnchorLink(item.id, copyBtn);
    });
    metaRight.appendChild(copyBtn);

    chrome.appendChild(metaRight);
    card.appendChild(chrome);

    card.appendChild(el("h3", "card-title", item.title));
    card.appendChild(el("p", "card-subtitle", item.subtitle));
    card.appendChild(el("hr", "card-divider"));

    const takeaway = buildTakeawayBox(item.takeawayHeading, item.highlights);
    if (takeaway) card.appendChild(takeaway);

    if (isHttpsUrl(item.linkedinUrl)) {
      const postsWrap = el("div", "series-posts");
      postsWrap.appendChild(el("div", "series-posts-heading", "LinkedIn Write-Up"));
      const ul = el("ul", "post-list");
      const li = el("li", "post-row");

      const meta = el("div", "post-meta");
      meta.appendChild(el("span", "post-part", "Post"));
      meta.appendChild(el("span", "post-date", item.displayDate));
      li.appendChild(meta);

      const body = el("div", "post-body");
      body.appendChild(el("div", "post-title", item.linkedinPostTitle || item.title));
      if (item.linkedinPostSummary) {
        body.appendChild(el("p", "post-summary", item.linkedinPostSummary));
      }
      const postActions = el("div", "post-actions");
      postActions.appendChild(
        externalLink(item.linkedinUrl, "Read on LinkedIn \u2197", "post-link-primary")
      );
      body.appendChild(postActions);
      li.appendChild(body);
      ul.appendChild(li);
      postsWrap.appendChild(ul);
      card.appendChild(postsWrap);
    }

    const stackRow = buildStackRow(item.stack);
    if (stackRow) card.appendChild(stackRow);

    const actions = el("div", "card-actions");
    actions.appendChild(externalLink(item.repoUrl, "View GitHub Repository \u2197", "btn-primary"));
    (item.secondaryLinks || []).forEach(function (lnk) {
      if (isHttpsUrl(lnk.url)) {
        actions.appendChild(externalLink(lnk.url, lnk.label + " \u2197", "secondary-link"));
      }
    });
    card.appendChild(actions);

    if (item.scopeNote) {
      card.appendChild(el("p", "scope-note", item.scopeNote));
    }

    return card;
  }

  function buildArchiveCard(item) {
    const card = el("article", "archive-card");
    card.id = item.id;

    const top = el("div");
    const chrome = el("div", "archive-chrome");
    chrome.appendChild(el("span", "archive-badge", item.badge));
    chrome.appendChild(el("span", "archive-date", item.displayDate));
    top.appendChild(chrome);

    top.appendChild(el("h3", "archive-title", item.title));
    top.appendChild(el("p", "archive-summary", item.summary));
    card.appendChild(top);

    const footer = el("div", "archive-footer");
    const stackRow = buildStackRow(item.stack);
    if (stackRow) footer.appendChild(stackRow);
    footer.appendChild(externalLink(item.repoUrl, "View Repository \u2197", "archive-link"));
    if (item.scopeNote) {
      footer.appendChild(el("p", "archive-scope", item.scopeNote));
    }
    card.appendChild(footer);

    return card;
  }

  function renderFilters() {
    const filterBar = document.getElementById("filter-bar");
    const categories = [];
    const seen = new Set();

    getVisibleSeries().forEach(function (s) {
      if (s.category && !seen.has(s.category)) {
        seen.add(s.category);
        categories.push(s.category);
      }
    });
    getVisibleStandalone().forEach(function (s) {
      if (s.category && !seen.has(s.category)) {
        seen.add(s.category);
        categories.push(s.category);
      }
    });
    getWritingItems().forEach(function (w) {
      if (w.category && !seen.has(w.category)) {
        seen.add(w.category);
        categories.push(w.category);
      }
    });

    if (categories.length < 2) {
      filterBar.hidden = true;
      state.activeCategory = "All";
      return;
    }

    filterBar.hidden = false;
    filterBar.textContent = "";

    ["All"].concat(categories).forEach(function (cat) {
      const btn = el(
        "button",
        "filter-pill" + (state.activeCategory === cat ? " is-active" : ""),
        cat
      );
      btn.type = "button";
      btn.setAttribute("aria-pressed", String(state.activeCategory === cat));
      btn.addEventListener("click", function () {
        state.activeCategory = cat;
        renderContent();
      });
      filterBar.appendChild(btn);
    });
  }

  function matchesCategory(item) {
    return state.activeCategory === "All" || item.category === state.activeCategory;
  }

  function buildWritingRow(item) {
    const row = el("article", "ledger-row");
    row.id = item.id;
    row.appendChild(el("div", "ledger-date", item.displayDate || item.badge));

    const body = el("div", "post-body");
    body.appendChild(el("div", "ledger-eyebrow", (item.badge + " · " + item.category).toUpperCase()));
    body.appendChild(el("h3", "ledger-title", item.title));
    body.appendChild(el("p", "ledger-summary", item.summary));

    const actions = el("div", "post-actions");
    if (isHttpsUrl(item.externalUrl)) {
      actions.appendChild(
        externalLink(item.externalUrl, (item.externalLabel || "Read Article") + " \u2197", "post-link-primary")
      );
    }
    if (isHttpsUrl(item.linkedinUrl)) {
      actions.appendChild(
        externalLink(
          item.linkedinUrl,
          "Read on LinkedIn \u2197",
          isHttpsUrl(item.externalUrl) ? "post-link-secondary" : "post-link-primary"
        )
      );
    }
    body.appendChild(actions);
    row.appendChild(body);
    return row;
  }

  function getFeaturedSeriesLimit() {
    if (state.previewAll) {
      const override = Number(new URLSearchParams(window.location.search).get("limit"));
      if (Number.isInteger(override) && override > 0) return override;
    }
    const raw = state.data && state.data.settings && state.data.settings.featuredSeriesLimit;
    return Number.isInteger(raw) && raw > 0 ? raw : 3;
  }

  function buildEarlierSeriesRow(item) {
    const staged = !isSeriesCompleteAndPublished(item);
    const row = el("article", "ledger-row" + (staged ? " is-staged-row" : ""));
    row.id = item.id;
    row.appendChild(el("div", "ledger-date", item.displayDate));

    const body = el("div", "post-body");
    const eyebrowRow = el("div", "ledger-eyebrow-row");
    eyebrowRow.appendChild(
      el("div", "ledger-eyebrow", (item.seriesLabel + " · " + item.category).toUpperCase())
    );
    if (staged) {
      eyebrowRow.appendChild(el("span", "staged-badge", "Staged"));
    }
    body.appendChild(eyebrowRow);

    body.appendChild(el("h4", "ledger-title", item.title));
    body.appendChild(el("p", "ledger-summary", item.subtitle));

    const actions = el("div", "post-actions");
    actions.appendChild(externalLink(item.repoUrl, "View Repo \u2197", "post-link-primary"));

    (item.posts || []).forEach(function (post) {
      if (post.status === "live" && isHttpsUrl(post.linkedinUrl)) {
        actions.appendChild(
          externalLink(post.linkedinUrl, "Part " + post.part + " \u2197", "post-link-secondary")
        );
      } else if (isHttpsUrl(post.repoAssetUrl)) {
        actions.appendChild(
          externalLink(post.repoAssetUrl, "Part " + post.part + " Code \u2197", "post-link-secondary")
        );
      }
    });

    const copyBtn = el("button", "copy-link-btn", "Copy link");
    copyBtn.type = "button";
    copyBtn.setAttribute("aria-label", "Copy direct link to " + item.title);
    copyBtn.addEventListener("click", function () {
      copyAnchorLink(item.id, copyBtn);
    });
    actions.appendChild(copyBtn);

    body.appendChild(actions);
    row.appendChild(body);
    return row;
  }

  function buildCompactStandaloneRow(item) {
    const row = el("article", "ledger-row");
    row.id = item.id;
    row.appendChild(el("div", "ledger-date", item.displayDate));

    const body = el("div", "post-body");
    body.appendChild(
      el("div", "ledger-eyebrow", (item.eyebrowLabel + " · " + item.category).toUpperCase())
    );
    body.appendChild(el("h3", "ledger-title", item.title));
    body.appendChild(el("p", "ledger-summary", item.subtitle));

    const actions = el("div", "post-actions");
    actions.appendChild(externalLink(item.repoUrl, "View Repo \u2197", "post-link-primary"));
    if (isHttpsUrl(item.linkedinUrl)) {
      actions.appendChild(externalLink(item.linkedinUrl, "Read on LinkedIn \u2197", "post-link-secondary"));
    }
    (item.secondaryLinks || []).forEach(function (lnk) {
      if (isHttpsUrl(lnk.url)) {
        actions.appendChild(externalLink(lnk.url, lnk.label + " \u2197", "post-link-secondary"));
      }
    });

    const copyBtn = el("button", "copy-link-btn", "Copy link");
    copyBtn.type = "button";
    copyBtn.setAttribute("aria-label", "Copy direct link to " + item.title);
    copyBtn.addEventListener("click", function () {
      copyAnchorLink(item.id, copyBtn);
    });
    actions.appendChild(copyBtn);

    body.appendChild(actions);
    row.appendChild(body);
    return row;
  }

  function renderProjectsView() {
    const visibleSeries = getVisibleSeries().filter(matchesCategory);
    const visibleStandalone = getVisibleStandalone().filter(matchesCategory);
    const visibleWriting = getWritingItems().filter(matchesCategory);
    const archiveItems = state.activeCategory === "All" ? getArchiveItems() : [];
    const limit = getFeaturedSeriesLimit();
    let featuredCount = 0;

    // 1. LinkedIn Series (auto-hidden when 0 series are published; newest N featured, older in Earlier Series)
    const seriesSection = document.getElementById("series-section");
    const seriesList = document.getElementById("series-list");
    const earlierWrap = document.getElementById("earlier-series-wrap");
    const earlierList = document.getElementById("earlier-series-list");
    seriesList.textContent = "";
    earlierList.textContent = "";

    if (visibleSeries.length > 0) {
      seriesSection.hidden = false;
      document.getElementById("series-counter").textContent =
        pad2(visibleSeries.length) + " SERIES";

      const shouldSplit = state.activeCategory === "All" && visibleSeries.length > limit;
      const featured = shouldSplit ? visibleSeries.slice(0, limit) : visibleSeries;
      const earlier = shouldSplit ? visibleSeries.slice(limit) : [];
      featuredCount = featured.length;

      featured.forEach(function (item, idx) {
        seriesList.appendChild(buildSeriesCard(item, idx, featured.length));
      });

      if (earlier.length > 0) {
        earlierWrap.hidden = false;
        document.getElementById("earlier-series-counter").textContent =
          pad2(earlier.length) + " ARCHIVED";
        earlier.forEach(function (item) {
          earlierList.appendChild(buildEarlierSeriesRow(item));
        });
      } else {
        earlierWrap.hidden = true;
      }
    } else {
      seriesSection.hidden = true;
      earlierWrap.hidden = true;
    }

    // 2. Standalone Projects (uses remaining full-card slots up to limit; steps down to compact ledger once full)
    const standaloneSection = document.getElementById("standalone-section");
    const standaloneList = document.getElementById("standalone-list");
    const standaloneCompact = document.getElementById("standalone-compact-list");
    standaloneList.textContent = "";
    standaloneCompact.textContent = "";

    if (visibleStandalone.length > 0) {
      standaloneSection.hidden = false;
      document.getElementById("standalone-counter").textContent =
        pad2(visibleStandalone.length) + (visibleStandalone.length === 1 ? " PROJECT" : " PROJECTS");

      const remainingSlots =
        state.activeCategory === "All" ? Math.max(0, limit - featuredCount) : visibleStandalone.length;
      const fullStandalone = visibleStandalone.slice(0, remainingSlots);
      const compactStandalone = visibleStandalone.slice(remainingSlots);

      if (fullStandalone.length > 0) {
        standaloneList.hidden = false;
        fullStandalone.forEach(function (item, idx) {
          standaloneList.appendChild(buildStandaloneCard(item, idx, fullStandalone.length));
        });
      } else {
        standaloneList.hidden = true;
      }

      if (compactStandalone.length > 0) {
        standaloneCompact.hidden = false;
        compactStandalone.forEach(function (item) {
          standaloneCompact.appendChild(buildCompactStandaloneRow(item));
        });
      } else {
        standaloneCompact.hidden = true;
      }
    } else {
      standaloneSection.hidden = true;
      standaloneList.hidden = true;
      standaloneCompact.hidden = true;
    }

    // 3. Talks and Selected Writing
    const writingSection = document.getElementById("writing-section");
    const writingList = document.getElementById("writing-list");
    writingList.textContent = "";
    if (visibleWriting.length > 0) {
      writingSection.hidden = false;
      document.getElementById("writing-counter").textContent =
        pad2(visibleWriting.length) + (visibleWriting.length === 1 ? " ITEM" : " ITEMS");
      visibleWriting.forEach(function (item) {
        writingList.appendChild(buildWritingRow(item));
      });
    } else {
      writingSection.hidden = true;
    }

    // 4. Teaching & Course Archive (compact 2-column grid)
    const archiveSection = document.getElementById("archive-section");
    const archiveList = document.getElementById("archive-list");
    archiveList.textContent = "";
    if (archiveItems.length > 0) {
      archiveSection.hidden = false;
      document.getElementById("archive-counter").textContent =
        pad2(archiveItems.length) + " ARCHIVES";
      archiveItems.forEach(function (item) {
        archiveList.appendChild(buildArchiveCard(item));
      });
    } else {
      archiveSection.hidden = true;
    }

    const empty = document.getElementById("empty-filter-state");
    empty.hidden = visibleSeries.length + visibleStandalone.length + visibleWriting.length + archiveItems.length > 0;
  }

  function renderPostsView() {
    const allPosts = collectAllPosts();
    const filtered = allPosts.filter(matchesCategory);

    document.getElementById("posts-count").textContent = "(" + allPosts.length + ")";
    document.getElementById("posts-ledger-counter").textContent =
      pad2(filtered.length) + (filtered.length === 1 ? " POST" : " POSTS");

    const ledger = document.getElementById("posts-ledger");
    const empty = document.getElementById("empty-posts-state");
    ledger.textContent = "";

    if (filtered.length === 0) {
      ledger.hidden = true;
      empty.hidden = false;
      return;
    }

    ledger.hidden = false;
    empty.hidden = true;

    filtered.forEach(function (post) {
      const row = el("article", "ledger-row");
      row.appendChild(el("div", "ledger-date", post.displayDate));

      const body = el("div", "post-body");
      body.appendChild(el("div", "ledger-eyebrow", post.eyebrow));
      body.appendChild(el("h3", "ledger-title", post.title));
      body.appendChild(el("p", "ledger-summary", post.summary));

      const actions = el("div", "post-actions");
      if (isHttpsUrl(post.linkedinUrl)) {
        actions.appendChild(
          externalLink(post.linkedinUrl, "Read on LinkedIn \u2197", "post-link-primary")
        );
      } else {
        actions.appendChild(el("span", "post-upcoming-pill", "Scheduled " + post.displayDate));
      }
      if (isHttpsUrl(post.repoAssetUrl)) {
        actions.appendChild(
          externalLink(post.repoAssetUrl, post.repoAssetLabel + " \u2197", "post-link-secondary")
        );
      }
      if (post.parentId) {
        const jump = el("a", "post-link-secondary", "View in hub");
        jump.href = "#" + post.parentId;
        jump.addEventListener("click", function (evt) {
          evt.preventDefault();
          state.activeCategory = "All";
          setActiveView("projects");
          highlightTarget(post.parentId);
        });
        actions.appendChild(jump);
      }
      body.appendChild(actions);
      row.appendChild(body);
      ledger.appendChild(row);
    });
  }

  function setActiveView(view) {
    state.activeView = view;
    const isProjects = view === "projects";

    const tabProjects = document.getElementById("tab-projects");
    const tabPosts = document.getElementById("tab-posts");
    const panelProjects = document.getElementById("panel-projects");
    const panelPosts = document.getElementById("panel-posts");

    tabProjects.classList.toggle("is-active", isProjects);
    tabProjects.setAttribute("aria-selected", String(isProjects));
    tabPosts.classList.toggle("is-active", !isProjects);
    tabPosts.setAttribute("aria-selected", String(!isProjects));

    panelProjects.hidden = !isProjects;
    panelPosts.hidden = isProjects;

    renderContent();
  }

  function renderContent() {
    renderFilters();
    renderProjectsView();
    renderPostsView();
  }

  function highlightTarget(id) {
    if (!id) return;
    const target = document.getElementById(id);
    if (!target) return;
    document.querySelectorAll(".is-highlighted").forEach(function (node) {
      node.classList.remove("is-highlighted");
    });
    if (window.location.hash !== "#" + id) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search + "#" + id);
    }
    target.scrollIntoView({ behavior: "smooth", block: "start" });
    if (target.classList.contains("dossier-card") || target.classList.contains("ledger-row")) {
      target.classList.add("is-highlighted");
      window.setTimeout(function () {
        target.classList.remove("is-highlighted");
      }, 2400);
    }
  }

  function bindEvents() {
    document.querySelectorAll(".tab-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setActiveView(btn.dataset.view);
      });
    });

    window.addEventListener("hashchange", function () {
      const id = window.location.hash.replace(/^#/, "");
      if (id) {
        if (state.activeView !== "projects") setActiveView("projects");
        highlightTarget(id);
      }
    });
  }

  function init() {
    bindEvents();
    fetch("data/portfolio.json", { cache: "no-cache" })
      .then(function (resp) {
        if (!resp.ok) throw new Error("Failed to load portfolio data (" + resp.status + ")");
        return resp.json();
      })
      .then(function (data) {
        state.data = data;
        renderProfile(data.profile);
        renderPreviewBanner();
        renderContent();

        const initialHash = window.location.hash.replace(/^#/, "");
        if (initialHash) {
          window.requestAnimationFrame(function () {
            highlightTarget(initialHash);
          });
        }
      })
      .catch(function (err) {
        const empty = document.getElementById("empty-filter-state");
        empty.textContent = "Unable to load portfolio index. Please visit github.com/jasongoldfarb directly.";
        empty.hidden = false;
        console.error(err);
      });
  }

  document.addEventListener("DOMContentLoaded", init);
})();

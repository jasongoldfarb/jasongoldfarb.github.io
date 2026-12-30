(function () {
  "use strict";

  const MONTHS = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
  ];

  const TAB_VIEWS = ["projects", "posts", "teaching"];

  const state = {
    data: null,
    previewAll: new URLSearchParams(window.location.search).get("preview") === "all",
    activeView: "projects",
    activeCategory: "All",
    expandedIds: new Set()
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
   * 3-state publishing gate:
   * - "published": all parts are live with valid https:// LinkedIn URLs (no badge).
   * - "in_progress": at least 1 part is live with an https:// LinkedIn URL (shown publicly with dateless "In Progress" badge).
   * - "staged": hidden publicly (previewable only via ?preview=all).
   */
  function isSeriesCompleteAndPublished(item) {
    if (!item || item.status !== "published") return false;
    if (!Array.isArray(item.posts) || item.posts.length === 0) return false;
    return item.posts.every(function (post) {
      return post && post.status === "live" && isHttpsUrl(post.linkedinUrl);
    });
  }

  function isSeriesInProgress(item) {
    if (!item || item.status !== "in_progress") return false;
    if (!Array.isArray(item.posts) || item.posts.length === 0) return false;
    return item.posts.some(function (post) {
      return post && post.status === "live" && isHttpsUrl(post.linkedinUrl);
    });
  }

  function isSeriesPublic(item) {
    return isSeriesCompleteAndPublished(item) || isSeriesInProgress(item);
  }

  function isStandalonePublished(item) {
    return Boolean(item && item.status === "published");
  }

  function getVisibleSeries() {
    const list = (state.data && state.data.series) || [];
    return list
      .filter(function (item) {
        return state.previewAll ? true : isSeriesPublic(item);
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

  function getFeaturedSeriesLimit() {
    if (state.previewAll) {
      const override = Number(new URLSearchParams(window.location.search).get("limit"));
      if (Number.isInteger(override) && override > 0) return override;
    }
    const raw = state.data && state.data.settings && state.data.settings.featuredSeriesLimit;
    return Number.isInteger(raw) && raw > 0 ? raw : 3;
  }

  function collectAllPosts() {
    const entries = [];

    getVisibleSeries().forEach(function (series) {
      const isPublicSeries = isSeriesPublic(series);
      (series.posts || []).forEach(function (post) {
        const isLive = post.status === "live" && isHttpsUrl(post.linkedinUrl);
        if (!state.previewAll && (!isLive || !isPublicSeries)) return;
        entries.push({
          rowId: "",
          sortDate: post.publishedDate || series.completedDate || "",
          displayDate: isLive || state.previewAll ? formatIsoDate(post.publishedDate) : "Up next",
          eyebrow: (series.seriesLabel + " · Part " + pad2(post.part) + " · " + series.category).toUpperCase(),
          category: series.category,
          title: post.title,
          summary: post.summary,
          linkedinUrl: isLive ? post.linkedinUrl : "",
          externalLabel: isLive || state.previewAll ? (post.repoAssetLabel || "View Repository") : "",
          externalUrl: isLive || state.previewAll ? (post.repoAssetUrl || series.repoUrl) : "",
          preferExternalPrimary: false,
          projectTargetId: series.id,
          staged: !isPublicSeries || !isLive
        });
      });
    });

    getVisibleStandalone().forEach(function (item) {
      if (!isHttpsUrl(item.linkedinUrl)) return;
      entries.push({
        rowId: "",
        sortDate: item.publishedDate || "",
        displayDate: item.displayDate,
        eyebrow: (item.eyebrowLabel + " · " + item.category).toUpperCase(),
        category: item.category,
        title: item.linkedinPostTitle || item.title,
        summary: item.linkedinPostSummary || item.subtitle,
        linkedinUrl: item.linkedinUrl,
        externalLabel: "Walkthrough Repo",
        externalUrl: item.repoUrl,
        preferExternalPrimary: false,
        projectTargetId: item.id,
        staged: !isStandalonePublished(item)
      });
    });

    getWritingItems().forEach(function (item) {
      if (!isHttpsUrl(item.linkedinUrl) && !isHttpsUrl(item.externalUrl)) return;
      entries.push({
        rowId: item.id,
        sortDate: item.sortDate || "",
        displayDate: item.displayDate || item.badge,
        eyebrow: (item.badge + " · " + item.category).toUpperCase(),
        category: item.category,
        title: item.title,
        summary: item.summary,
        linkedinUrl: item.linkedinUrl || "",
        externalLabel: item.externalLabel || "",
        externalUrl: item.externalUrl || "",
        preferExternalPrimary: isHttpsUrl(item.externalUrl),
        projectTargetId: "",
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

  function attachDisclosureToggle(card, itemId, labelCollapsed, labelExpanded, detailsEl) {
    const isExpanded = state.expandedIds.has(itemId);
    const detailsId = "details-" + itemId;
    detailsEl.id = detailsId;
    detailsEl.hidden = !isExpanded;

    const btn = el(
      "button",
      "details-toggle-btn",
      isExpanded ? labelExpanded + " \u25B4" : labelCollapsed + " \u25BE"
    );
    btn.type = "button";
    btn.setAttribute("aria-expanded", String(isExpanded));
    btn.setAttribute("aria-controls", detailsId);

    btn.addEventListener("click", function () {
      const next = !state.expandedIds.has(itemId);
      if (next) {
        state.expandedIds.add(itemId);
      } else {
        state.expandedIds.delete(itemId);
      }
      detailsEl.hidden = !next;
      btn.setAttribute("aria-expanded", String(next));
      btn.textContent = next ? labelExpanded + " \u25B4" : labelCollapsed + " \u25BE";
    });

    return btn;
  }

  function buildSeriesCard(item, index, total) {
    const staged = !isSeriesPublic(item);
    const inProgress = isSeriesInProgress(item);
    const posts = Array.isArray(item.posts) ? item.posts : [];
    const liveCount = posts.filter(function (p) {
      return p.status === "live" && isHttpsUrl(p.linkedinUrl);
    }).length;
    const heldAssetUrls = new Set();
    if (!state.previewAll) {
      posts.forEach(function (p) {
        if (!(p.status === "live" && isHttpsUrl(p.linkedinUrl)) && p.repoAssetUrl) {
          heldAssetUrls.add(p.repoAssetUrl);
        }
      });
    }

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
    } else if (inProgress) {
      metaRight.appendChild(
        el("span", "in-progress-badge", "In Progress · " + liveCount + " of " + posts.length)
      );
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

    const stackRow = buildStackRow(item.stack);
    if (stackRow) card.appendChild(stackRow);

    // Collapsible deep details drawer (Key findings, full part summaries, secondary docs, scope note)
    const details = el("div", "card-details");

    const takeaway = buildTakeawayBox(item.takeawayHeading, item.highlights);
    if (takeaway) details.appendChild(takeaway);

    if (posts.length > 0) {
      const postsWrap = el("div", "series-posts");
      const partsLabel = inProgress
        ? "Series Posts (" + liveCount + " of " + posts.length + " live)"
        : "Series Posts (" + posts.length + " parts)";
      postsWrap.appendChild(el("div", "series-posts-heading", partsLabel));
      const ul = el("ul", "post-list");

      posts.forEach(function (post) {
        const isLive = post.status === "live" && isHttpsUrl(post.linkedinUrl);
        const li = el("li", "post-row");
        const meta = el("div", "post-meta");
        meta.appendChild(el("span", "post-part", "Part " + pad2(post.part)));
        meta.appendChild(
          el("span", "post-date", isLive || state.previewAll ? formatIsoDate(post.publishedDate) : "Up next")
        );
        li.appendChild(meta);

        const body = el("div", "post-body");
        body.appendChild(el("div", "post-title", post.title));
        body.appendChild(el("p", "post-summary", post.summary));

        const actions = el("div", "post-actions");
        if (isLive) {
          actions.appendChild(
            externalLink(post.linkedinUrl, "Read on LinkedIn \u2197", "post-link-primary")
          );
          if (isHttpsUrl(post.repoAssetUrl)) {
            actions.appendChild(
              externalLink(post.repoAssetUrl, (post.repoAssetLabel || "Notebook") + " \u2197", "post-link-secondary")
            );
          }
        } else if (state.previewAll) {
          actions.appendChild(el("span", "post-upcoming-pill", "Scheduled " + formatIsoDate(post.publishedDate)));
          if (isHttpsUrl(post.repoAssetUrl)) {
            actions.appendChild(
              externalLink(post.repoAssetUrl, (post.repoAssetLabel || "Notebook") + " \u2197", "post-link-secondary")
            );
          }
        } else {
          actions.appendChild(el("span", "post-upcoming-pill", "Up next"));
        }
        body.appendChild(actions);
        li.appendChild(body);
        ul.appendChild(li);
      });

      postsWrap.appendChild(ul);
      details.appendChild(postsWrap);
    }

    const visibleSecondaryLinks = (item.secondaryLinks || []).filter(function (lnk) {
      return isHttpsUrl(lnk.url) && !heldAssetUrls.has(lnk.url);
    });
    if (visibleSecondaryLinks.length > 0) {
      const extra = el("div", "details-extra-links");
      extra.appendChild(el("span", "details-extra-label", "Notebooks & Docs:"));
      visibleSecondaryLinks.forEach(function (lnk) {
        extra.appendChild(externalLink(lnk.url, lnk.label + " \u2197", "secondary-link"));
      });
      details.appendChild(extra);
    }

    if (item.scopeNote) {
      details.appendChild(el("p", "scope-note", item.scopeNote));
    }

    // Always-visible compact action bar (Repo CTA + quick Part links + disclosure toggle)
    const actionsBar = el("div", "card-actions-bar");
    const quickActions = el("div", "card-actions");
    quickActions.appendChild(externalLink(item.repoUrl, "View Repo \u2197", "btn-primary"));

    posts.forEach(function (post) {
      const isLive = post.status === "live" && isHttpsUrl(post.linkedinUrl);
      if (isLive) {
        quickActions.appendChild(
          externalLink(post.linkedinUrl, "Part " + post.part + " \u2197", "secondary-link")
        );
      } else if (state.previewAll && isHttpsUrl(post.repoAssetUrl)) {
        quickActions.appendChild(
          externalLink(post.repoAssetUrl, "Part " + post.part + " Code \u2197", "secondary-link")
        );
      } else {
        quickActions.appendChild(
          el("span", "part-upcoming-inline", "Part " + post.part + " · Up next")
        );
      }
    });

    const toggleBtn = attachDisclosureToggle(
      card,
      item.id,
      "Findings & parts",
      "Hide details",
      details
    );

    actionsBar.appendChild(quickActions);
    actionsBar.appendChild(toggleBtn);
    card.appendChild(actionsBar);
    card.appendChild(details);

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

    const stackRow = buildStackRow(item.stack);
    if (stackRow) card.appendChild(stackRow);

    // Collapsible deep details drawer
    const details = el("div", "card-details");
    const takeaway = buildTakeawayBox(item.takeawayHeading, item.highlights);
    if (takeaway) details.appendChild(takeaway);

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
      details.appendChild(postsWrap);
    }

    if (item.scopeNote) {
      details.appendChild(el("p", "scope-note", item.scopeNote));
    }

    // Always-visible compact action bar
    const actionsBar = el("div", "card-actions-bar");
    const quickActions = el("div", "card-actions");
    quickActions.appendChild(externalLink(item.repoUrl, "View Repo \u2197", "btn-primary"));
    if (isHttpsUrl(item.linkedinUrl)) {
      quickActions.appendChild(
        externalLink(item.linkedinUrl, "Read on LinkedIn \u2197", "secondary-link")
      );
    }
    (item.secondaryLinks || []).forEach(function (lnk) {
      if (isHttpsUrl(lnk.url)) {
        quickActions.appendChild(externalLink(lnk.url, lnk.label + " \u2197", "secondary-link"));
      }
    });

    const toggleBtn = attachDisclosureToggle(
      card,
      item.id,
      "Findings & details",
      "Hide details",
      details
    );

    actionsBar.appendChild(quickActions);
    actionsBar.appendChild(toggleBtn);
    card.appendChild(actionsBar);
    card.appendChild(details);

    return card;
  }

  function buildEarlierSeriesRow(item) {
    const staged = !isSeriesPublic(item);
    const inProgress = isSeriesInProgress(item);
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
    } else if (inProgress) {
      eyebrowRow.appendChild(el("span", "in-progress-badge", "In Progress"));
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

  function getActiveTabCategories() {
    const categories = [];
    const seen = new Set();
    const add = function (cat) {
      if (cat && !seen.has(cat)) {
        seen.add(cat);
        categories.push(cat);
      }
    };

    if (state.activeView === "projects") {
      getVisibleSeries().forEach(function (s) { add(s.category); });
      getVisibleStandalone().forEach(function (s) { add(s.category); });
    } else if (state.activeView === "posts") {
      collectAllPosts().forEach(function (p) { add(p.category); });
    }

    return categories;
  }

  function renderFilters() {
    const filterBar = document.getElementById("filter-bar");
    const categories = getActiveTabCategories();

    if (categories.length < 2) {
      filterBar.hidden = true;
      state.activeCategory = "All";
      return;
    }

    if (state.activeCategory !== "All" && categories.indexOf(state.activeCategory) === -1) {
      state.activeCategory = "All";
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

  function renderTabCounts() {
    const totalProjects = getVisibleSeries().length + getVisibleStandalone().length;
    const totalPosts = collectAllPosts().length;
    const totalTeaching = getArchiveItems().length;

    document.getElementById("projects-count").textContent = "(" + totalProjects + ")";
    document.getElementById("posts-count").textContent = "(" + totalPosts + ")";
    document.getElementById("teaching-count").textContent = "(" + totalTeaching + ")";
  }

  function renderProjectsView() {
    const visibleSeries = getVisibleSeries().filter(matchesCategory);
    const visibleStandalone = getVisibleStandalone().filter(matchesCategory);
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

    const empty = document.getElementById("empty-filter-state");
    empty.hidden = visibleSeries.length + visibleStandalone.length > 0;
  }

  function renderPostsView() {
    const allPosts = collectAllPosts();
    const filtered = allPosts.filter(matchesCategory);

    document.getElementById("posts-ledger-counter").textContent =
      pad2(filtered.length) + (filtered.length === 1 ? " ITEM" : " ITEMS");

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
      if (post.rowId) row.id = post.rowId;
      row.appendChild(el("div", "ledger-date", post.displayDate));

      const body = el("div", "post-body");
      body.appendChild(el("div", "ledger-eyebrow", post.eyebrow));
      body.appendChild(el("h3", "ledger-title", post.title));
      body.appendChild(el("p", "ledger-summary", post.summary));

      const actions = el("div", "post-actions");
      if (post.preferExternalPrimary && isHttpsUrl(post.externalUrl)) {
        actions.appendChild(
          externalLink(post.externalUrl, (post.externalLabel || "Read Article") + " \u2197", "post-link-primary")
        );
        if (isHttpsUrl(post.linkedinUrl)) {
          actions.appendChild(
            externalLink(post.linkedinUrl, "Read on LinkedIn \u2197", "post-link-secondary")
          );
        }
      } else {
        if (isHttpsUrl(post.linkedinUrl)) {
          actions.appendChild(
            externalLink(post.linkedinUrl, "Read on LinkedIn \u2197", "post-link-primary")
          );
        } else {
          const pillText = post.displayDate && post.displayDate !== "Up next"
            ? "Scheduled " + post.displayDate
            : "Up next";
          actions.appendChild(el("span", "post-upcoming-pill", pillText));
        }
        if (isHttpsUrl(post.externalUrl)) {
          actions.appendChild(
            externalLink(post.externalUrl, (post.externalLabel || "Notebook") + " \u2197", "post-link-secondary")
          );
        }
      }

      if (post.projectTargetId) {
        const jump = el("a", "post-link-secondary", "View in Projects");
        jump.href = "#" + post.projectTargetId;
        jump.addEventListener("click", function (evt) {
          evt.preventDefault();
          navigateToHash(post.projectTargetId, true);
        });
        actions.appendChild(jump);
      }

      body.appendChild(actions);
      row.appendChild(body);
      ledger.appendChild(row);
    });
  }

  function renderTeachingView() {
    const archiveItems = getArchiveItems();
    const archiveList = document.getElementById("archive-list");
    archiveList.textContent = "";
    document.getElementById("archive-counter").textContent =
      pad2(archiveItems.length) + (archiveItems.length === 1 ? " ARCHIVE" : " ARCHIVES");
    archiveItems.forEach(function (item) {
      archiveList.appendChild(buildArchiveCard(item));
    });
  }

  function setActiveView(view, options) {
    if (TAB_VIEWS.indexOf(view) === -1) view = "projects";
    const changed = state.activeView !== view;
    state.activeView = view;
    if (changed) {
      state.activeCategory = "All";
    }

    TAB_VIEWS.forEach(function (v) {
      const active = v === view;
      const tab = document.getElementById("tab-" + v);
      const panel = document.getElementById("panel-" + v);
      if (tab) {
        tab.classList.toggle("is-active", active);
        tab.setAttribute("aria-selected", String(active));
        tab.tabIndex = active ? 0 : -1;
      }
      if (panel) {
        panel.hidden = !active;
      }
    });

    if (options && options.updateHash) {
      const targetHash = view === "projects" ? "" : "#" + view;
      const nextUrl = window.location.pathname + window.location.search + targetHash;
      if (window.location.hash !== targetHash) {
        window.history.replaceState(null, "", nextUrl);
      }
    }

    renderContent();
  }

  function renderContent() {
    renderTabCounts();
    renderFilters();
    renderProjectsView();
    renderPostsView();
    renderTeachingView();
  }

  function findOwningViewForId(id) {
    const hasProject =
      getVisibleSeries().some(function (s) { return s.id === id; }) ||
      getVisibleStandalone().some(function (s) { return s.id === id; });
    if (hasProject) return "projects";

    const hasWriting = getWritingItems().some(function (w) { return w.id === id; });
    if (hasWriting) return "posts";

    const hasArchive = getArchiveItems().some(function (a) { return a.id === id; });
    if (hasArchive) return "teaching";

    return null;
  }

  function highlightTarget(id, updateHash) {
    if (!id) return;
    const target = document.getElementById(id);
    if (!target) return;

    document.querySelectorAll(".is-highlighted").forEach(function (node) {
      node.classList.remove("is-highlighted");
    });

    if (updateHash && window.location.hash !== "#" + id) {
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

  function navigateToHash(rawHash, updateHash) {
    const id = String(rawHash || "").replace(/^#/, "");
    if (!id) {
      setActiveView("projects");
      return;
    }

    if (TAB_VIEWS.indexOf(id) !== -1) {
      setActiveView(id, { updateHash: Boolean(updateHash) });
      return;
    }

    const ownerView = findOwningViewForId(id);
    if (!ownerView) return;

    if (ownerView === "projects") {
      state.expandedIds.add(id);
    }
    state.activeCategory = "All";
    setActiveView(ownerView, { updateHash: false });

    window.requestAnimationFrame(function () {
      highlightTarget(id, Boolean(updateHash));
    });
  }

  function bindEvents() {
    const tabs = Array.prototype.slice.call(document.querySelectorAll('[role="tab"]'));

    tabs.forEach(function (btn, idx) {
      btn.addEventListener("click", function () {
        setActiveView(btn.dataset.view, { updateHash: true });
      });

      btn.addEventListener("keydown", function (evt) {
        let nextIdx = null;
        if (evt.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
        else if (evt.key === "ArrowLeft") nextIdx = (idx - 1 + tabs.length) % tabs.length;
        else if (evt.key === "Home") nextIdx = 0;
        else if (evt.key === "End") nextIdx = tabs.length - 1;

        if (nextIdx !== null) {
          evt.preventDefault();
          tabs[nextIdx].focus();
          setActiveView(tabs[nextIdx].dataset.view, { updateHash: true });
        }
      });
    });

    window.addEventListener("hashchange", function () {
      navigateToHash(window.location.hash, false);
    });
  }

  function init() {
    bindEvents();
    fetch("data/portfolio.json?v=20261230-1", { cache: "no-cache" })
      .then(function (resp) {
        if (!resp.ok) throw new Error("Failed to load portfolio data (" + resp.status + ")");
        return resp.json();
      })
      .then(function (data) {
        state.data = data;
        renderProfile(data.profile);
        renderPreviewBanner();
        renderContent();

        if (window.location.hash) {
          navigateToHash(window.location.hash, false);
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

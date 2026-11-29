(function () {
  "use strict";

  var DATA = window.GROCERY_TAX_DATA;
  var classifyItem = window.GroceryClassifier.classifyItem;
  var calc = window.GroceryCalc;

  var STORAGE_KEY = "grocery-cost-calculator:v1";
  var APP_VERSION = "1.2.4";
  var versionLabel = document.getElementById("app-version");
  if (versionLabel) versionLabel.textContent = "Version " + APP_VERSION;
  var deferredInstallPrompt = null;
  var updateAvailableVersion = null;

  var state = {
    stateId: "CA",
    localRate: "",
    localOnGrocery: false,
    localOnGroceryTouched: false,
    mode: "bill",
    items: [newItem(1)],
    nextId: 2,
    billTotal: "",
    nonGroceryAmount: "",
    history: [],
  };

  function newItem(id) {
    return {
      id: id,
      name: "",
      price: "",
      qty: "1",
      nonGrocery: false,
      override: false,
    };
  }

  function currentState() {
    return DATA.states.find(function (s) {
      return s.id === state.stateId;
    }) || DATA.states[0];
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var saved = JSON.parse(raw);
      if (!saved || typeof saved !== "object") return;
      if (typeof saved.stateId === "string" && DATA.states.some(function (s) { return s.id === saved.stateId; })) {
        state.stateId = saved.stateId;
      }
      if (typeof saved.localRate === "string") state.localRate = saved.localRate;
      if (typeof saved.localOnGrocery === "boolean") state.localOnGrocery = saved.localOnGrocery;
      if (typeof saved.localOnGroceryTouched === "boolean") state.localOnGroceryTouched = saved.localOnGroceryTouched;
      if (saved.mode === "items" || saved.mode === "bill") state.mode = saved.mode;
      if (Array.isArray(saved.items) && saved.items.length) {
        state.items = saved.items.map(function (item, i) {
          return {
            id: typeof item.id === "number" ? item.id : i + 1,
            name: String(item.name || ""),
            price: String(item.price || ""),
            qty: item.qty == null || item.qty === "" ? "1" : String(item.qty),
            nonGrocery: !!item.nonGrocery,
            override: !!item.override,
          };
        });
        state.nextId = Math.max.apply(null, state.items.map(function (it) { return it.id; })) + 1;
      }
      if (typeof saved.billTotal === "string") state.billTotal = saved.billTotal;
      if (typeof saved.nonGroceryAmount === "string") state.nonGroceryAmount = saved.nonGroceryAmount;
      if (Array.isArray(saved.history)) state.history = saved.history.filter(function (entry) { return entry && typeof entry.id === "number" && typeof entry.date === "string" && Number.isFinite(Number(entry.total)); }).slice(0, 100);
    } catch (err) {
      // Corrupt storage should not break the calculator.
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      // Private mode or full storage: keep running without persistence.
    }
  }

  function el(id) {
    return document.getElementById(id);
  }

  function applyGuess(item, stateId) {
    if (item.override) return item;
    var guess = classifyItem(item.name, stateId);
    item.nonGrocery = guess.category === "general";
    return item;
  }

  function onSelectState(id) {
    state.stateId = id;
    var next = currentState();
    if (!state.localOnGroceryTouched) {
      state.localOnGrocery = !!next.localOnGrocery;
    }
    state.items.forEach(function (item) {
      applyGuess(item, id);
    });
    save();
    render();
  }

  function addItem() {
    state.items.push(newItem(state.nextId));
    state.nextId += 1;
    save();
    render();
    var list = el("item-list");
    var inputs = list.querySelectorAll('input[data-field="name"]');
    var last = inputs[inputs.length - 1];
    if (last) last.focus();
  }

  function clearItems() {
    state.items = [newItem(state.nextId)];
    state.nextId += 1;
    save();
    render();
  }

  function removeItem(id) {
    state.items = state.items.filter(function (item) {
      return item.id !== id;
    });
    if (state.items.length === 0) {
      state.items = [newItem(state.nextId)];
      state.nextId += 1;
    }
    save();
    render();
  }

  function updateItem(id, field, value) {
    state.items.forEach(function (item) {
      if (item.id !== id) return;
      if (field === "name") {
        item.name = value;
        if (String(value).trim() === "") {
          item.override = false;
          item.nonGrocery = false;
        } else {
          applyGuess(item, state.stateId);
        }
      } else if (field === "price") {
        item.price = value;
      } else if (field === "qty") {
        item.qty = value;
      } else if (field === "nonGrocery") {
        item.nonGrocery = value;
        item.override = true;
      }
    });
    save();
    renderTotalsOnly();
    refreshItemMeta(id);
  }

  function totals() {
    return calc.computeTotals({
      mode: state.mode,
      state: currentState(),
      localRate: state.localRate,
      localOnGrocery: state.localOnGrocery,
      items: state.items,
      billTotal: state.billTotal,
    });
  }

  function renderStateOptions() {
    var select = el("state-select");
    select.innerHTML = "";
    DATA.states.forEach(function (s) {
      var opt = document.createElement("option");
      opt.value = s.id;
      opt.textContent = s.name;
      select.appendChild(opt);
    });
    select.value = state.stateId;
  }

  function renderRateSummary() {
    var s = currentState();
    var addon = s.mandatoryAddon || {};
    var addonGeneral = Number(addon.general) || 0;
    var addonGrocery = Number(addon.grocery) || 0;
    el("rate-summary").innerHTML =
      "<div><dt>Grocery tax rate</dt><dd>" + escapeHtml(calc.groceryRateLabel(s)) + "</dd></div>" +
      "<div><dt>General sales tax</dt><dd>" + escapeHtml(calc.generalRateLabel(s)) + "</dd></div>" +
      "<div><dt>Mandatory statewide add-on</dt><dd>" + escapeHtml(addonGeneral + "% general / " + addonGrocery + "% grocery") + "</dd></div>";
    el("state-note").textContent = calc.describeState(s);
    el("state-note").textContent += addonGeneral || addonGrocery
      ? " Mandatory statewide add-on is already included in the displayed state rates; it is broken out below, not added twice."
      : " No separate mandatory statewide local add-on is listed.";
    el("rates-as-of").textContent =
      "General state rates: Tax Foundation, July 1, 2026. Grocery treatment: state guidance and 2026 reference data, last checked October 8, 2026. Candy and soda treatment: guidance compiled through September 6, 2026. Local rates vary by address.";
  }

  function renderItems() {
    var list = el("item-list");
    list.innerHTML = "";
    state.items.forEach(function (item) {
      list.appendChild(renderItem(item));
    });
  }

  function renderItem(item) {
    var guess = classifyItem(item.name, state.stateId);
    var wrap = document.createElement("div");
    wrap.className = "item";
    wrap.dataset.id = String(item.id);

    var row = document.createElement("div");
    row.className = "row tight";

    row.appendChild(field(item, "name", "Item", "text", "Milk, paper towels…", false));
    row.appendChild(field(item, "price", "Price", "text", "0.00", true));
    row.appendChild(field(item, "qty", "Quantity", "text", "1", true, "short"));

    var toggleWrap = document.createElement("div");
    var toggleId = "tax-" + item.id;
    var label = document.createElement("label");
    label.className = "toggle";
    label.setAttribute("for", toggleId);
    var checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.id = toggleId;
    checkbox.checked = item.nonGrocery;
    checkbox.setAttribute("aria-describedby", "guess-" + item.id);
    checkbox.addEventListener("change", function () {
      updateItem(item.id, "nonGrocery", checkbox.checked);
    });
    label.appendChild(checkbox);
    label.appendChild(document.createTextNode(" Tax as non-grocery"));
    toggleWrap.appendChild(label);
    row.appendChild(toggleWrap);

    var remove = document.createElement("button");
    remove.type = "button";
    remove.className = "btn quiet";
    remove.textContent = "Remove";
    var accessibleName = String(item.name || "").trim() || "blank item";
    remove.setAttribute("aria-label", "Remove " + accessibleName);
    remove.addEventListener("click", function () {
      removeItem(item.id);
    });
    row.appendChild(remove);

    wrap.appendChild(row);

    var guessP = document.createElement("p");
    guessP.className = "guess" + (item.override ? " overridden" : "");
    guessP.id = "guess-" + item.id;
    guessP.textContent = guessMessage(item, guess);
    if (guess.reason && (guess.guessed || item.override)) {
      guessP.title = guess.reason;
    }
    wrap.appendChild(guessP);
    return wrap;
  }

  function field(item, key, labelText, type, placeholder, decimal, extraClass) {
    var box = document.createElement("div");
    if (extraClass) box.className = extraClass;
    var lab = document.createElement("label");
    var id = key + "-" + item.id;
    lab.setAttribute("for", id);
    lab.textContent = labelText;
    var input = document.createElement("input");
    input.id = id;
    input.type = type;
    input.value = item[key];
    input.placeholder = placeholder;
    input.autocomplete = "off";
    input.dataset.field = key;
    if (decimal) input.inputMode = "decimal";
    if (key === "price" || key === "qty") {
      input.setAttribute("aria-invalid", isInvalidNumber(item[key], key === "qty") ? "true" : "false");
      if (isInvalidNumber(item[key], key === "qty")) input.className = "invalid";
    }
    input.addEventListener("input", function () {
      updateItem(item.id, key, input.value);
    });
    input.addEventListener("blur", function () {
      if (key === "price" && calc.hasPrice(input.value)) {
        var n = calc.parseAmount(input.value);
        var pretty = n.toFixed(2);
        if (pretty !== input.value) {
          item.price = pretty;
          input.value = pretty;
          save();
          renderTotalsOnly();
        }
      }
    });
    box.appendChild(lab);
    box.appendChild(input);
    return box;
  }

  function isInvalidNumber(value, allowBlankAsOk) {
    var trimmed = String(value == null ? "" : value).trim();
    if (trimmed === "") return false;
    var n = Number(trimmed.replace(/[$,\s]/g, ""));
    return !Number.isFinite(n) || n < 0;
  }

  function guessMessage(item, guess) {
    if (!String(item.name || "").trim()) {
      return "No name yet — tax toggle stays available and defaults to the grocery rate.";
    }
    if (item.override) {
      return "Override: " + (item.nonGrocery ? "non-grocery (general rate)" : "grocery rate") + ". The automatic guess is left unchanged.";
    }
    return guess.label + (guess.reason ? " — " + guess.reason : "");
  }

  function refreshItemMeta(id) {
    var item = state.items.find(function (it) { return it.id === id; });
    if (!item) return;
    var root = document.querySelector('.item[data-id="' + id + '"]');
    if (!root) return;
    var guess = classifyItem(item.name, state.stateId);
    var guessP = root.querySelector(".guess");
    if (guessP) {
      guessP.className = "guess" + (item.override ? " overridden" : "");
      guessP.textContent = guessMessage(item, guess);
      guessP.title = guess.reason || "";
    }
    var box = root.querySelector("#tax-" + id);
    if (box && box.checked !== item.nonGrocery) box.checked = item.nonGrocery;
    var price = root.querySelector("#price-" + id);
    if (price) {
      var bad = isInvalidNumber(item.price, false);
      price.classList.toggle("invalid", bad);
      price.setAttribute("aria-invalid", bad ? "true" : "false");
    }
  }

  function renderTotalsOnly() {
    var t = totals();
    var s = currentState();
    el("trip-totals").innerHTML =
      row("Before tax", calc.money(t.subtotal)) +
      row("Total (including tax)", calc.money(t.total));

    var hint = el("empty-price-hint");
    if (state.mode === "items" && t.skippedEmptyPrice > 0) {
      hint.hidden = false;
      hint.textContent =
        t.skippedEmptyPrice === 1
          ? "One named item has no price, so it is left out of the totals. The tax toggle still works."
          : t.skippedEmptyPrice + " named items have no price, so they are left out of the totals. The tax toggles still work.";
    } else {
      hint.hidden = true;
      hint.textContent = "";
    }

    var localWarn = el("local-warn");
    var localVal = calc.parseAmount(state.localRate);
    var localRaw = String(state.localRate || "").trim();
    if (localRaw && isInvalidNumber(state.localRate, false)) {
      localWarn.hidden = false;
      localWarn.textContent = "Enter a local tax rate as a non-negative number, for example 2.5.";
    } else if (localVal > 15) {
      localWarn.hidden = false;
      localWarn.textContent = "That local rate is unusually high. Double-check the percentage from your receipt or locality.";
    } else {
      localWarn.hidden = true;
      localWarn.textContent = "";
    }

    renderHistory();
  }

  function row(label, value) {
    return "<div><dt>" + escapeHtml(label) + "</dt><dd>" + escapeHtml(value) + "</dd></div>";
  }


  function saveTrip() {
    var t = totals();
    var note = el("save-trip-note");
    if (!t.pricedCount || t.subtotal <= 0) {
      note.textContent = "Add a priced item or enter a bill total before saving this trip.";
      return;
    }
    var description = state.mode === "bill"
      ? "Whole bill"
      : state.items.filter(function (item) { return String(item.name || "").trim() && calc.hasPrice(item.price); }).map(function (item) { return item.name.trim(); }).slice(0, 3).join(", ") || "Itemized trip";
    state.history.unshift({
      id: Date.now(),
      date: new Date().toISOString(),
      stateId: state.stateId,
      stateName: currentState().name,
      description: description,
      subtotal: Number(t.subtotal.toFixed(2)),
      tax: Number(t.tax.toFixed(2)),
      baseStateTax: Number(t.baseStateTax.toFixed(2)),
      mandatoryStatewideTax: Number(t.mandatoryStatewideTax.toFixed(2)),
      localTax: Number(t.localTax.toFixed(2)),
      total: Number(t.total.toFixed(2))
    });
    state.history = state.history.slice(0, 100);
    save();
    note.textContent = "Trip saved on this device.";
    renderHistory();
  }

  function metric(value, label, detail) {
    return '<div class="metric"><div class="value">' +
      escapeHtml(value) + '</div><div class="label">' +
      escapeHtml(label) + '</div><div class="detail">' +
      escapeHtml(detail) + '</div></div>';
  }

  function renderHistory() {
    var list = el("trip-history");
    if (!list) return;
    var empty = el("history-empty");
    var entries = state.history || [];
    var now = Date.now();
    var cutoff = now - 30 * 24 * 60 * 60 * 1000;
    var recent = entries.filter(function (entry) {
      var time = new Date(entry.date).getTime();
      return Number.isFinite(time) && time >= cutoff && time <= now + 86400000;
    });
    var recentTotal = recent.reduce(function (sum, entry) { return sum + Number(entry.total || 0); }, 0);
    var average = recent.length ? recentTotal / recent.length : 0;
    el("history-metrics").innerHTML = recent.length
      ? metric(calc.money(recentTotal), "Saved spending · last 30 days", recent.length + " saved trips") +
        metric(calc.money(average), "Average saved trip", "Based on recent saved trips") +
        metric(calc.money(recentTotal * 12), "Annualized pace", "Last 30 days × 12")
      : metric(calc.money(0), "Saved spending · last 30 days", "Save trips to build history") +
        metric("—", "Average saved trip", "Not enough history yet") +
        metric("—", "Annualized pace", "Not enough history yet");
    list.innerHTML = entries.map(function (entry) {
      var date = new Date(entry.date);
      var dateText = Number.isFinite(date.getTime()) ? date.toLocaleString() : "Unknown date";
      return '<li class="history-item"><div class="history-main"><strong>' +
        escapeHtml(entry.description || "Shopping trip") + '</strong><span>' +
        escapeHtml(entry.stateName || entry.stateId || "") + " · " + escapeHtml(dateText) +
        '</span></div><div class="history-total">' + escapeHtml(calc.money(entry.total)) +
        '<small>Tax ' + escapeHtml(calc.money(entry.tax)) + '</small></div><button type="button" class="btn quiet history-delete" data-history-delete="' +
        escapeAttr(entry.id) + '" aria-label="Delete saved trip">Delete</button></li>';
    }).join("");
    empty.textContent = entries.length ? "" : "No saved trips yet. Use “Save this trip” after entering a purchase.";
  }

  function deleteHistoryEntry(id) {
    state.history = state.history.filter(function (entry) { return String(entry.id) !== String(id); });
    save();
    renderHistory();
  }

  function renderMode() {
    var itemsMode = state.mode === "items";
    el("mode-items").setAttribute("aria-pressed", itemsMode ? "true" : "false");
    el("mode-bill").setAttribute("aria-pressed", itemsMode ? "false" : "true");
    el("items-panel").hidden = !itemsMode;
    el("bill-panel").hidden = itemsMode;
  }

  function renderRateTable() {
    var body = el("rate-table-body");
    body.innerHTML = DATA.states.map(function (s) {
      return (
        "<tr><td>" +
        escapeHtml(s.name) +
        "</td><td>" +
        escapeHtml(calc.groceryRateLabel(s)) +
        "</td><td>" +
        escapeHtml(calc.generalRateLabel(s)) +
        "</td><td>" +
        escapeHtml(calc.localFoodLabel(s)) +
        "</td></tr>"
      );
    }).join("");
  }

  function renderSources() {
    el("sources-intro").textContent =
      "General state sales tax rates are from the Tax Foundation midyear 2026 update (July 1, 2026). Grocery treatment was checked against official state pages and a compiled 2026 reference table last updated October 8, 2026. Candy and soft-drink treatment was checked against official guidance compiled through September 6, 2026.";
    el("source-list").innerHTML = DATA.sources.map(function (src) {
      var date = src.date ? " (" + escapeHtml(src.date) + ")" : "";
      return (
        "<li><a href=\"" +
        escapeAttr(src.href) +
        "\">" +
        escapeHtml(src.title) +
        "</a> — " +
        escapeHtml(src.site) +
        date +
        "</li>"
      );
    }).join("");
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function escapeAttr(value) {
    return escapeHtml(value);
  }

  function render() {
    el("state-select").value = state.stateId;
    el("local-rate").value = state.localRate;
    el("local-on-grocery").checked = state.localOnGrocery;
    el("bill-total").value = state.billTotal;
    renderRateSummary();
    renderMode();
    if (state.mode === "items") renderItems();
    renderTotalsOnly();
  }

  function bind() {
    el("open-info").addEventListener("click", function () {
      el("info-dialog").showModal();
      updateInstallStatus();
      checkForUpdates();
    });
    el("close-info").addEventListener("click", function () {
      el("info-dialog").close();
    });
    el("install-web").addEventListener("click", installWebVersion);
    el("check-updates").addEventListener("click", function () {
      if (updateAvailableVersion) {
        reloadForUpdate();
      } else {
        checkForUpdates();
      }
    });
    el("info-dialog").addEventListener("click", function (event) {
      if (event.target === el("info-dialog")) el("info-dialog").close();
    });
    el("open-help").addEventListener("click", function () {
      el("help-dialog").showModal();
    });
    el("close-help").addEventListener("click", function () {
      el("help-dialog").close();
    });
    document.querySelectorAll("[data-help-tab]").forEach(function (tab) {
      tab.addEventListener("click", function () {
        var selected = tab.getAttribute("data-help-tab");
        document.querySelectorAll("[data-help-tab]").forEach(function (other) {
          other.setAttribute("aria-selected", other === tab ? "true" : "false");
        });
        el("help-how").hidden = selected !== "how";
        el("help-legal").hidden = selected !== "legal";
      });
    });
    el("help-dialog").addEventListener("click", function (event) {
      if (event.target === el("help-dialog")) el("help-dialog").close();
    });
    el("state-select").addEventListener("change", function (e) {
      onSelectState(e.target.value);
    });
    el("local-rate").addEventListener("input", function (e) {
      state.localRate = e.target.value;
      save();
      renderTotalsOnly();
    });
    el("local-on-grocery").addEventListener("change", function (e) {
      state.localOnGrocery = e.target.checked;
      state.localOnGroceryTouched = true;
      save();
      renderTotalsOnly();
    });
    el("mode-items").addEventListener("click", function () {
      state.mode = "items";
      save();
      render();
    });
    el("mode-bill").addEventListener("click", function () {
      state.mode = "bill";
      save();
      render();
    });
    el("add-item").addEventListener("click", addItem);
    el("clear-items").addEventListener("click", clearItems);
    el("bill-total").addEventListener("input", function (e) {
      state.billTotal = e.target.value;
      save();
      renderTotalsOnly();
    });
    el("save-trip").addEventListener("click", saveTrip);
    el("trip-history").addEventListener("click", function (event) {
      var button = event.target.closest("[data-history-delete]");
      if (button) deleteHistoryEntry(button.getAttribute("data-history-delete"));
    });
    el("clear-history").addEventListener("click", function () {
      if (!state.history.length) return;
      if (window.confirm("Clear all saved trip history from this browser?")) {
        state.history = [];
        save();
        renderHistory();
      }
    });
    el("reset-all").addEventListener("click", function () {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch (err) {}
      state = {
        stateId: "CA",
        localRate: "",
        localOnGrocery: false,
        localOnGroceryTouched: false,
        mode: "bill",
        items: [newItem(1)],
        nextId: 2,
        billTotal: "",
        nonGroceryAmount: "",
        history: [],
      };
      render();
    });
  }

  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
    deferredInstallPrompt = event;
    updateInstallStatus();
    var button = el("install-web");
    if (button) {
      button.disabled = false;
      button.textContent = "Install web version";
    }
  });
  window.addEventListener("appinstalled", function () {
    deferredInstallPrompt = null;
    var webButton = el("install-web");
    var apkButton = el("install-apk");
    if (webButton) webButton.hidden = true;
    if (apkButton) apkButton.hidden = true;
    var status = el("install-status");
    if (status) status.textContent = "Grocery Calculator has been installed.";
  });

  async function reloadForUpdate() {
    var button = el("check-updates");
    var status = el("update-status");
    button.disabled = true;
    button.textContent = "Updating…";
    status.textContent = "Getting the latest version…";
    try {
      if ("serviceWorker" in navigator) {
        var registration = await navigator.serviceWorker.getRegistration();
        if (registration) await registration.update();
      }
    } catch (err) {
      // A service-worker update check can fail temporarily; the page reload still bypasses cached URLs.
    }
    var target = "./?v=" + encodeURIComponent(updateAvailableVersion || "latest") + "&refresh=" + Date.now();
    window.location.replace(target);
  }

  async function checkForUpdates() {
    var button = el("check-updates");
    var status = el("update-status");
    button.disabled = true;
    button.textContent = "Checking…";
    status.textContent = "Checking for updates…";
    try {
      // Use the canonical Pages URL, including when launched from an installed WebView.
      var checkUrl = "https://phoenix7377.github.io/Grocery-calc/version.json?check=" + Date.now();
      var response = await fetch(checkUrl, {
        method: "GET",
        cache: "no-store",
        mode: "cors",
        credentials: "omit",
        headers: { "Accept": "application/json" }
      });
      if (!response.ok) throw new Error("Update information returned HTTP " + response.status);
      var remote = await response.json();
      if (!remote || typeof remote.version !== "string" || !remote.version) {
        throw new Error("Update information was invalid");
      }
      if (remote.version !== APP_VERSION) {
        updateAvailableVersion = remote.version;
        status.textContent = "Update available";
        button.textContent = "Update now";
      } else {
        updateAvailableVersion = null;
        status.textContent = "You're up to date";
        button.textContent = "Update";
      }
    } catch (err) {
      updateAvailableVersion = null;
      status.textContent = "Update status unavailable. Please try again shortly.";
      button.textContent = "Check again";
    } finally {
      button.disabled = false;
    }
  }

  function isInstalledApp() {
    var userAgent = window.navigator.userAgent || "";
    return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      (window.matchMedia && window.matchMedia("(display-mode: fullscreen)").matches) ||
      window.navigator.standalone === true ||
      /; wv\)/i.test(userAgent) ||
      document.referrer.indexOf("android-app://") === 0;
  }

  function updateInstallStatus() {
    var installed = isInstalledApp();
    var apkButton = el("install-apk");
    var webButton = el("install-web");
    var status = el("install-status");
    if (apkButton) apkButton.hidden = installed;
    if (webButton) webButton.hidden = installed;
    if (!status) return;
    status.textContent = installed
      ? ""
      : (deferredInstallPrompt
        ? "Your browser can install the web version directly."
        : "Install the web version from this button, or use your browser menu and choose Install app or Add to Home screen.");
  }

  async function installWebVersion() {
    var button = el("install-web");
    var status = el("install-status");
    if (isInstalledApp()) {
      updateInstallStatus();
      return;
    }
    if (!deferredInstallPrompt) {
      status.textContent = "If no install prompt appears, open your browser menu and choose Install app or Add to Home screen.";
      return;
    }
    button.disabled = true;
    try {
      deferredInstallPrompt.prompt();
      var choice = await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      if (choice && choice.outcome === "accepted") {
        button.hidden = true;
        status.textContent = "The web app is being installed.";
      } else {
        status.textContent = "Installation was cancelled. You can try again from your browser menu.";
      }
    } catch (err) {
      status.textContent = "Your browser could not open the install prompt. Use its menu and choose Install app or Add to Home screen.";
    } finally {
      button.disabled = false;
    }
  }

  load();
  if (!state.localOnGroceryTouched) {
    state.localOnGrocery = !!currentState().localOnGrocery;
  }
  renderStateOptions();
  renderRateTable();
  renderSources();
  bind();
  render();
  checkForUpdates();
  window.setInterval(function () {
    if (document.visibilityState === "visible") checkForUpdates();
  }, 60000);
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).then(function (registration) {
      registration.update().catch(function () {});
      window.setInterval(function () {
        if (document.visibilityState === "visible") registration.update().catch(function () {});
      }, 60000);
      document.addEventListener("visibilitychange", function () {
        if (document.visibilityState === "visible") registration.update().catch(function () {});
      });
    }).catch(function () {});
  }
})();

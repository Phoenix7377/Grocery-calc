(function () {
  "use strict";

  var DATA = window.GROCERY_TAX_DATA;
  var classifyItem = window.GroceryClassifier.classifyItem;
  var calc = window.GroceryCalc;

  var STORAGE_KEY = "grocery-cost-calculator:v1";

  var state = {
    stateId: "CA",
    localRate: "",
    localOnGrocery: false,
    localOnGroceryTouched: false,
    mode: "items",
    items: [newItem(1)],
    nextId: 2,
    billTotal: "",
    nonGroceryAmount: "",
    frequency: "weekly",
    customTrips: "4",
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
      if (["weekly", "biweekly", "monthly", "custom"].indexOf(saved.frequency) !== -1) {
        state.frequency = saved.frequency;
      }
      if (typeof saved.customTrips === "string") state.customTrips = saved.customTrips;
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
      nonGroceryAmount: state.nonGroceryAmount,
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
    el("rate-summary").innerHTML =
      "<div><dt>Grocery tax rate</dt><dd>" + escapeHtml(calc.groceryRateLabel(s)) + "</dd></div>" +
      "<div><dt>General sales tax</dt><dd>" + escapeHtml(calc.generalRateLabel(s)) + "</dd></div>";
    el("state-note").textContent = calc.describeState(s);
    el("rates-as-of").textContent =
      "Rates as of October 2026. State grocery rules were last checked October 8, 2026. General rates are from the Tax Foundation as of January 1, 2026. Candy and soda rules were checked against official guidance as of September 6, 2026.";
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
      row("Grocery subtotal", calc.money(t.grocerySub) + " at " + calc.formatRate(s.grocery)) +
      row("Non-grocery subtotal", calc.money(t.generalSub) + " at " + calc.formatRate(s.general)) +
      row("Subtotal", calc.money(t.subtotal)) +
      row("State tax", calc.money(t.stateTax)) +
      row("Local tax", calc.money(t.localTax)) +
      row("Estimated tax", calc.money(t.tax)) +
      row("Trip total", calc.money(t.total));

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

    renderProjections(t);
  }

  function row(label, value) {
    return "<div><dt>" + escapeHtml(label) + "</dt><dd>" + escapeHtml(value) + "</dd></div>";
  }

  function renderProjections(t) {
    var yearlyTrips = calc.tripsPerYear(state.frequency, state.customTrips);
    var monthly = t.total * (yearlyTrips / 12);
    var yearly = t.total * yearlyTrips;
    var tripDetail =
      state.frequency === "weekly"
        ? "If you shop once a week"
        : state.frequency === "biweekly"
          ? "If you shop every two weeks"
          : state.frequency === "monthly"
            ? "If you shop once a month"
            : "If you take " + (calc.parseAmount(state.customTrips) === 1 ? "1 trip" : calc.parseAmount(state.customTrips) + " trips") + " a month";
    el("project-note").textContent = tripDetail + ", here is what groceries may cost over time.";
    el("project-metrics").innerHTML =
      metric(calc.money(t.total), "This trip", calc.money(t.tax) + " tax") +
      metric(calc.money(monthly), "Monthly estimate", formatTrips(yearlyTrips / 12) + " trips") +
      metric(calc.money(yearly), "Yearly estimate", yearlyTrips + " trips");
  }

  function formatTrips(n) {
    return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  }

  function metric(value, label, detail) {
    return (
      '<div class="metric"><div class="value">' +
      escapeHtml(value) +
      '</div><div class="label">' +
      escapeHtml(label) +
      '</div><div class="detail">' +
      escapeHtml(detail) +
      "</div></div>"
    );
  }

  function renderMode() {
    var itemsMode = state.mode === "items";
    el("mode-items").setAttribute("aria-pressed", itemsMode ? "true" : "false");
    el("mode-bill").setAttribute("aria-pressed", itemsMode ? "false" : "true");
    el("items-panel").hidden = !itemsMode;
    el("bill-panel").hidden = itemsMode;
  }

  function renderFrequency() {
    document.querySelectorAll("[data-freq]").forEach(function (btn) {
      btn.setAttribute("aria-pressed", btn.getAttribute("data-freq") === state.frequency ? "true" : "false");
    });
    el("custom-freq-wrap").hidden = state.frequency !== "custom";
    el("custom-trips").value = state.customTrips;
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
      "General state sales tax rates are from the Tax Foundation as of January 1, 2026. Grocery treatment was checked against official state pages and a compiled 2026 table last updated October 8, 2026. Candy and soft-drink treatment was checked against official guidance compiled through September 6, 2026.";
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
    el("bill-nongrocery").value = state.nonGroceryAmount;
    renderRateSummary();
    renderMode();
    renderFrequency();
    if (state.mode === "items") renderItems();
    renderTotalsOnly();
  }

  function bind() {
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
    el("bill-nongrocery").addEventListener("input", function (e) {
      state.nonGroceryAmount = e.target.value;
      save();
      renderTotalsOnly();
    });
    document.querySelectorAll("[data-freq]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.frequency = btn.getAttribute("data-freq");
        save();
        renderFrequency();
        renderTotalsOnly();
      });
    });
    el("custom-trips").addEventListener("input", function (e) {
      state.customTrips = e.target.value;
      save();
      renderTotalsOnly();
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
        mode: "items",
        items: [newItem(1)],
        nextId: 2,
        billTotal: "",
        nonGroceryAmount: "",
        frequency: "weekly",
        customTrips: "4",
      };
      render();
    });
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
})();

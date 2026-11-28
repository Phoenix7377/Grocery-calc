/**
 * Totals, projections, and money helpers for the grocery cost calculator.
 * Works in the browser and in Node with no bundler.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.GroceryCalc = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function parseAmount(value) {
    if (value == null) return 0;
    var trimmed = String(value).trim().replace(/[$,\s]/g, "");
    if (trimmed === "") return 0;
    var n = Number(trimmed);
    if (!Number.isFinite(n) || n < 0) return 0;
    return n;
  }

  function hasPrice(value) {
    if (value == null) return false;
    var trimmed = String(value).trim();
    if (trimmed === "") return false;
    var n = Number(trimmed.replace(/[$,\s]/g, ""));
    return Number.isFinite(n) && n >= 0;
  }

  function parseQty(value) {
    var trimmed = value == null ? "" : String(value).trim();
    if (trimmed === "") return 1;
    var n = Number(trimmed);
    if (!Number.isFinite(n) || n < 0) return 0;
    return n;
  }

  function money(value) {
    var n = Number(value);
    if (!Number.isFinite(n)) n = 0;
    return n.toLocaleString("en-US", { style: "currency", currency: "USD" });
  }

  function formatRate(rate) {
    var n = Number(rate);
    if (!Number.isFinite(n)) n = 0;
    return String(n) + "%";
  }

  function tripsPerYear(frequency, customMonthly) {
    if (frequency === "weekly") return 52;
    if (frequency === "biweekly") return 26;
    if (frequency === "monthly") return 12;
    var monthly = parseAmount(customMonthly);
    return Math.max(0, monthly) * 12;
  }

  /**
   * Compute trip totals.
   * Item rows with no price (blank) are omitted from totals.
   * Nameless rows that do have a price are included, using their tax toggle.
   */
  function computeTotals(opts) {
    var state = opts.state;
    var localRate = parseAmount(opts.localRate);
    var localOnGrocery = !!opts.localOnGrocery;
    var grocerySub = 0;
    var generalSub = 0;
    var pricedCount = 0;
    var skippedEmptyPrice = 0;

    if (opts.mode === "items") {
      var items = opts.items || [];
      for (var i = 0; i < items.length; i++) {
        var item = items[i];
        if (!hasPrice(item.price)) {
          if (String(item.name || "").trim() !== "" || String(item.price || "").trim() !== "") {
            // A named row with no price, or a row with unparsable price, is skipped.
          }
          if (String(item.name || "").trim() !== "") skippedEmptyPrice += 1;
          continue;
        }
        var line = parseAmount(item.price) * parseQty(item.qty);
        pricedCount += 1;
        if (item.nonGrocery) generalSub += line;
        else grocerySub += line;
      }
    } else {
      var preTax = parseAmount(opts.billTotal);
      var nonGrocery = Math.min(parseAmount(opts.nonGroceryAmount), preTax);
      generalSub = nonGrocery;
      grocerySub = preTax - nonGrocery;
      if (preTax > 0) pricedCount = 1;
    }

    var general = state && typeof state.general === "number" ? state.general : 0;
    var grocery = state && typeof state.grocery === "number" ? state.grocery : 0;
    var addOn = state && state.mandatoryAddon ? state.mandatoryAddon : {};
    var addOnGroceryRate = Math.min(grocery, Math.max(0, Number(addOn.grocery) || 0));
    var addOnGeneralRate = Math.min(general, Math.max(0, Number(addOn.general) || 0));
    var baseGroceryRate = Math.max(0, grocery - addOnGroceryRate);
    var baseGeneralRate = Math.max(0, general - addOnGeneralRate);
    var baseStateTax = grocerySub * (baseGroceryRate / 100) + generalSub * (baseGeneralRate / 100);
    var mandatoryStatewideTax = grocerySub * (addOnGroceryRate / 100) + generalSub * (addOnGeneralRate / 100);
    var groceryTax = grocerySub * (grocery / 100);
    var generalTax = generalSub * (general / 100);
    var localGroceryTax = localOnGrocery ? grocerySub * (localRate / 100) : 0;
    var localGeneralTax = generalSub * (localRate / 100);
    var stateTax = baseStateTax + mandatoryStatewideTax;
    var localTax = localGroceryTax + localGeneralTax;
    var tax = stateTax + localTax;
    var subtotal = grocerySub + generalSub;
    var total = subtotal + tax;

    return {
      grocerySub: grocerySub,
      generalSub: generalSub,
      subtotal: subtotal,
      groceryTax: groceryTax,
      generalTax: generalTax,
      stateTax: stateTax,
      baseStateTax: baseStateTax,
      mandatoryStatewideTax: mandatoryStatewideTax,
      localTax: localTax,
      tax: tax,
      total: total,
      pricedCount: pricedCount,
      skippedEmptyPrice: skippedEmptyPrice,
    };
  }

  function groceryRateLabel(state) {
    if (!state) return "";
    if (state.grocery === 0) return "Exempt (0%)";
    if (state.id === "NC") return "2% (statewide local food rate)";
    if (state.id === "VA") return "1% (statewide)";
    if (state.id === "UT") return "3% (statewide, includes mandatory local)";
    if (state.grocery === state.general) return formatRate(state.grocery) + " (full state rate)";
    return formatRate(state.grocery) + " (reduced)";
  }

  function generalRateLabel(state) {
    if (!state) return "";
    if (state.general === 0) return "None (0%)";
    if (state.id === "CA" || state.id === "UT" || state.id === "VA") {
      return formatRate(state.general) + " (statewide minimum)";
    }
    return formatRate(state.general);
  }

  function describeState(state) {
    if (!state) return "";
    if (state.note) return state.note;
    if (state.general === 0) {
      return "No state sales tax. Add a local rate only if your city or borough charges one.";
    }
    if (state.grocery === 0 && state.localOnGrocery) {
      return "Most groceries are exempt from the state sales tax, but city or county tax may still apply. Mark household goods, prepared food, and (in many states) candy or soda as non-grocery.";
    }
    if (state.grocery === 0) {
      return "Most groceries are exempt from the state sales tax, and local sales tax usually does not apply to them either. Mark household goods, prepared food, and (in many states) candy or soda as non-grocery.";
    }
    if (state.grocery === state.general) {
      return "Groceries are taxed at the full state rate. SNAP or WIC purchases are exempt under federal rules.";
    }
    return "Groceries are taxed at a reduced state rate. Mark household goods, prepared food, and (in many states) candy or soda as non-grocery.";
  }

  function localFoodLabel(state) {
    if (!state) return "";
    if (state.id === "NC" || state.id === "UT" || state.id === "VA") return "Included in grocery rate";
    if (state.localOnGrocery) return "May apply";
    return "Usually no";
  }

  return {
    parseAmount: parseAmount,
    hasPrice: hasPrice,
    parseQty: parseQty,
    money: money,
    formatRate: formatRate,
    tripsPerYear: tripsPerYear,
    computeTotals: computeTotals,
    groceryRateLabel: groceryRateLabel,
    generalRateLabel: generalRateLabel,
    describeState: describeState,
    localFoodLabel: localFoodLabel,
  };
});

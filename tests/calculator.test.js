"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const rates = require("../rates.js");
const calc = require("../calc.js");
const classifier = require("../classifier.js");

test("all 50 states and DC exist exactly once", () => {
  assert.equal(rates.states.length, 51);
  assert.equal(new Set(rates.states.map(s => s.id)).size, 51);
  for (const s of rates.states) {
    assert.ok(Number.isFinite(s.general) && s.general >= 0 && s.general <= 15, s.id);
    assert.ok(Number.isFinite(s.grocery) && s.grocery >= 0 && s.grocery <= s.general, s.id);
  }
});
test("mandatory statewide add-ons are components, not extra charges", () => {
  const cases = [
    { id: "CA", grocery: 0, general: 7.25, addonG: 0, addonN: 1.25 },
    { id: "UT", grocery: 3, general: 6.1, addonG: 1.25, addonN: 1.25 },
    { id: "VA", grocery: 1, general: 5.3, addonG: 1, addonN: 1 }
  ];
  for (const c of cases) {
    const s = rates.states.find(x => x.id === c.id);
    assert.equal(s.grocery, c.grocery);
    assert.equal(s.general, c.general);
    assert.equal(s.mandatoryAddon.grocery, c.addonG);
    assert.equal(s.mandatoryAddon.general, c.addonN);
  }
  const result = calc.computeTotals({ mode:"bill", state:rates.states.find(s=>s.id==="CA"), localRate:"0", localOnGrocery:false, billTotal:"100", nonGroceryAmount:"100" });
  assert.ok(Math.abs(result.baseStateTax - 6) < 1e-9);
  assert.ok(Math.abs(result.mandatoryStatewideTax - 1.25) < 1e-9);
  assert.ok(Math.abs(result.stateTax - 7.25) < 1e-9);
  assert.equal(result.total, 107.25);
});
test("California groceries remain exempt while taxable goods include the statewide component", () => {
  const result = calc.computeTotals({ mode:"bill", state:rates.states.find(s=>s.id==="CA"), localRate:"0", localOnGrocery:false, billTotal:"100", nonGroceryAmount:"40" });
  assert.equal(result.grocerySub, 60);
  assert.equal(result.generalSub, 40);
  assert.ok(Math.abs(result.baseStateTax - 2.4) < 1e-9);
  assert.ok(Math.abs(result.mandatoryStatewideTax - 0.5) < 1e-9);
  assert.ok(Math.abs(result.stateTax - 2.9) < 1e-9);
});
test("Utah and Virginia grocery add-ons are included exactly once", () => {
  const ut = calc.computeTotals({mode:"bill",state:rates.states.find(s=>s.id==="UT"),localRate:"0",localOnGrocery:false,billTotal:"100",nonGroceryAmount:"0"});
  assert.ok(Math.abs(ut.baseStateTax - 1.75) < 1e-9);
  assert.ok(Math.abs(ut.mandatoryStatewideTax - 1.25) < 1e-9);
  assert.ok(Math.abs(ut.stateTax - 3) < 1e-9);
  const utGeneral = calc.computeTotals({mode:"bill",state:rates.states.find(s=>s.id==="UT"),localRate:"0",localOnGrocery:false,billTotal:"100",nonGroceryAmount:"100"});
  assert.ok(Math.abs(utGeneral.stateTax - 6.1) < 1e-9);
  assert.ok(Math.abs(utGeneral.baseStateTax - 4.85) < 1e-9);
  const va = calc.computeTotals({mode:"bill",state:rates.states.find(s=>s.id==="VA"),localRate:"0",localOnGrocery:false,billTotal:"100",nonGroceryAmount:"0"});
  assert.equal(va.baseStateTax, 0);
  assert.equal(va.mandatoryStatewideTax, 1);
  assert.equal(va.stateTax, 1);
});
test("local grocery tax toggle only applies to grocery subtotal", () => {
  const s = {general:6,grocery:0,mandatoryAddon:{general:0,grocery:0}};
  const result = calc.computeTotals({mode:"bill",state:s,localRate:"2",localOnGrocery:false,billTotal:"100",nonGroceryAmount:"40"});
  assert.equal(result.localTax, 0.8);
});
test("item quantities and blank prices are handled safely", () => {
  const result = calc.computeTotals({mode:"items",state:{general:6,grocery:0},localRate:"0",localOnGrocery:false,items:[{name:"milk",price:"3.50",qty:"2",nonGrocery:false},{name:"soap",price:"",qty:"1",nonGrocery:true}]});
  assert.equal(result.grocerySub,7);
  assert.equal(result.skippedEmptyPrice,1);
});
test("classifier distinguishes typical grocery and household items", () => {
  assert.equal(classifier.classifyItem("milk","CA").category,"grocery");
  assert.equal(classifier.classifyItem("paper towels","CA").category,"general");
  assert.equal(classifier.classifyItem("candy","CA").category,"grocery");
});

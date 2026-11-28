/**
 * Guess whether a grocery-list item is taxed at the grocery/food rate
 * or at the general merchandise rate.
 *
 * Works in the browser and in Node (`node --test`) with no bundler.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./rates.js"));
  } else {
    root.GroceryClassifier = factory(root.GROCERY_TAX_DATA);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (TAX_DATA) {
  "use strict";

  var TYPOS = {
    brocolli: "broccoli",
    broccolli: "broccoli",
    tomatos: "tomatoes",
    tomatoe: "tomato",
    potatos: "potatoes",
    potatoe: "potato",
    resteraunt: "restaurant",
    restaraunt: "restaurant",
    resturant: "restaurant",
    spagetti: "spaghetti",
    spagettios: "spaghettios",
    papertowel: "paper towel",
    papertowels: "paper towels",
    "paper towl": "paper towel",
    "paper towles": "paper towels",
    toiletpaper: "toilet paper",
    "toilet papper": "toilet paper",
    "toilet papr": "toilet paper",
    deteregent: "detergent",
    deturgent: "detergent",
    "dishsoap": "dish soap",
    shampooo: "shampoo",
    toothpase: "toothpaste",
    toothpast: "toothpaste",
    toothbursh: "toothbrush",
    alchohol: "alcohol",
    alchohol: "alcohol",
    alchol: "alcohol",
    ciggarettes: "cigarettes",
    cigarretes: "cigarettes",
    cigaretts: "cigarettes",
    pepsie: "pepsi",
    "coke cola": "coca cola",
    cocacola: "coca cola",
    "coca-cola": "coca cola",
    drpepper: "dr pepper",
    "dr. pepper": "dr pepper",
    gatoraid: "gatorade",
    "red bull": "red bull",
    redbull: "red bull",
    vitimins: "vitamins",
    vitemins: "vitamins",
    suppliments: "supplements",
    suppliment: "supplement",
    trashbags: "trash bags",
    "trashbags": "trash bags",
    ziplocks: "ziploc",
    ziplock: "ziploc",
    "aluminun foil": "aluminum foil",
    "alluminum foil": "aluminum foil",
    tinfoil: "aluminum foil",
    "tin foil": "aluminum foil",
    mayonaise: "mayonnaise",
    mayonaise: "mayonnaise",
    katchup: "ketchup",
    resteraunt: "restaurant",
    yogourt: "yogurt",
    omlet: "omelet",
    sandwhich: "sandwich",
    sandwhiches: "sandwiches",
    reciept: "receipt",
    "hotdogs": "hot dogs",
    "hot-dogs": "hot dogs",
  };

  var PHRASE_EXCEPTIONS = [
    { phrase: "baking soda", kind: "staple", category: "grocery" },
    { phrase: "baking powder", kind: "staple", category: "grocery" },
    { phrase: "soda bread", kind: "staple", category: "grocery" },
    { phrase: "soda crackers", kind: "staple", category: "grocery" },
    { phrase: "club soda as ingredient", kind: "staple", category: "grocery" },
    { phrase: "hot sauce", kind: "staple", category: "grocery" },
    { phrase: "hot pepper", kind: "staple", category: "grocery" },
    { phrase: "hot peppers", kind: "staple", category: "grocery" },
    { phrase: "hot cocoa", kind: "staple", category: "grocery" },
    { phrase: "hot chocolate", kind: "staple", category: "grocery" },
    { phrase: "hot chocolate mix", kind: "staple", category: "grocery" },
    { phrase: "pack of hot dogs", kind: "staple", category: "grocery" },
    { phrase: "hot dogs", kind: "staple", category: "grocery" },
    { phrase: "hot dog buns", kind: "staple", category: "grocery" },
    { phrase: "hot dog buns", kind: "staple", category: "grocery" },
    { phrase: "ice cream", kind: "staple", category: "grocery" },
    { phrase: "ice cream bars", kind: "staple", category: "grocery" },
    { phrase: "iceberg", kind: "staple", category: "grocery" },
    { phrase: "iceberg lettuce", kind: "staple", category: "grocery" },
    { phrase: "crushed ice for smoothies", kind: "staple", category: "grocery" },
    { phrase: "vanilla extract", kind: "staple", category: "grocery" },
    { phrase: "cooking wine", kind: "staple", category: "grocery" },
    { phrase: "ginger beer", kind: "soda", category: null },
    { phrase: "root beer", kind: "soda", category: null },
    { phrase: "catfish", kind: "staple", category: "grocery" },
    { phrase: "dogfish", kind: "staple", category: "grocery" },
    { phrase: "vitamin water", kind: "soda", category: null },
    { phrase: "vitamins water", kind: "soda", category: null },
    { phrase: "gummy vitamins", kind: "supplements", category: "general" },
    { phrase: "vitamin gummies", kind: "supplements", category: "general" },
    { phrase: "gummy vitamin", kind: "supplements", category: "general" },
    { phrase: "chocolate chips", kind: "staple", category: "grocery" },
    { phrase: "baking chocolate", kind: "staple", category: "grocery" },
    { phrase: "cocoa powder", kind: "staple", category: "grocery" },
    { phrase: "powdered milk", kind: "staple", category: "grocery" },
    { phrase: "baby formula", kind: "staple", category: "grocery" },
    { phrase: "infant formula", kind: "staple", category: "grocery" },
    { phrase: "protein bars candy", kind: "supplements", category: "general" },
    { phrase: "guar gum", kind: "staple", category: "grocery" },
    { phrase: "xanthan gum", kind: "staple", category: "grocery" },
    { phrase: "popcorn", kind: "staple", category: "grocery" },
    { phrase: "pop tarts", kind: "staple", category: "grocery" },
    { phrase: "poptarts", kind: "staple", category: "grocery" },
    { phrase: "pop tart", kind: "staple", category: "grocery" },
    { phrase: "mint leaves", kind: "staple", category: "grocery" },
    { phrase: "fresh mint", kind: "staple", category: "grocery" },
    { phrase: "spearmint", kind: "staple", category: "grocery" },
    { phrase: "peppermint extract", kind: "staple", category: "grocery" },
  ];

  var FLOUR_CANDY = [
    "twix",
    "kit kat",
    "kitkat",
    "kit kat bar",
    "milky way",
    "3 musketeers",
    "three musketeers",
    "twizzlers",
    "twizzler",
  ];

  var CANDY = [
    "candy",
    "candies",
    "chocolate bar",
    "candy bar",
    "chocolate candy",
    "hershey",
    "hersheys",
    "hershey bar",
    "m and m",
    "m and ms",
    "mms",
    "skittles",
    "starburst",
    "sour patch",
    "reeses",
    "reese",
    "butterfinger",
    "baby ruth",
    "snickers",
    "jolly rancher",
    "nerds candy",
    "nerds",
    "gummy bears",
    "gummy worms",
    "gummies",
    "gummy",
    "haribo",
    "trolli",
    "airheads",
    "laffy taffy",
    "lollipop",
    "lollipops",
    "sucker",
    "candy cane",
    "candy canes",
    "kisses",
    "hershey kisses",
    "tootsie",
    "tootsie roll",
    "licorice",
    "gobstopper",
    "jawbreaker",
    "chewing gum",
    "bubble gum",
    "gum",
    "taffy",
    "fudge",
    "caramel squares",
    "peanut brittle",
    "candy corn",
    "breath mints",
    "after dinner mints",
    "peppermint patty",
    "peppermint patties",
    "york peppermint",
    "dove chocolate",
    "godiva",
    "lindt",
    "truffle",
    "truffles",
    "confection",
    "confectionery",
  ];

  var SODA_BRANDS_OR_TERMS = [
    "soda",
    "sodas",
    "soda pop",
    "cola",
    "soft drink",
    "soft drinks",
    "coke",
    "coca cola",
    "diet coke",
    "coke zero",
    "pepsi",
    "diet pepsi",
    "sprite",
    "fanta",
    "mountain dew",
    "dr pepper",
    "7 up",
    "7up",
    "seven up",
    "ginger ale",
    "sierra mist",
    "schweppes",
    "barqs",
    "a and w",
    "mug root beer",
    "sunkist soda",
    "crush soda",
    "orange crush",
    "energy drink",
    "energy drinks",
    "sports drink",
    "sports drinks",
    "gatorade",
    "powerade",
    "bodyarmor",
    "propel",
    "red bull",
    "monster energy",
    "rockstar energy",
    "bang energy",
    "celsius drink",
    "celsius energy",
    "prime energy",
    "lemonade",
    "fruit punch",
    "hawaiian punch",
    "sweet tea",
    "sweetened iced tea",
    "bottled iced tea",
    "iced tea drink",
    "hi c",
    "kool aid",
    "tonic water",
    "club soda",
    "soda water",
  ];

  var CARBONATED_WATER = [
    "sparkling water",
    "seltzer",
    "sparkling seltzer",
    "la croix",
    "lacroix",
    "topo chico",
    "perrier",
    "san pellegrino",
    "carbonated water",
    "club soda",
    "sparkling mineral water",
  ];

  var BOTTLED_WATER = [
    "bottled water",
    "spring water",
    "drinking water",
    "mineral water",
    "distilled water",
    "case of water",
    "pack of water",
    "dasani",
    "aquafina",
    "evian",
    "fiji water",
    "poland spring",
    "arrowhead water",
  ];

  var ALCOHOL = [
    "beer",
    "wine",
    "liquor",
    "vodka",
    "whiskey",
    "whisky",
    "tequila",
    "rum",
    "gin",
    "champagne",
    "prosecco",
    "hard seltzer",
    "white claw",
    "truly seltzer",
    "mikes hard",
    "alcoholic",
    "alcohol",
    "booze",
    "bourbon",
    "scotch",
    "brandy",
    "cognac",
    "sake",
    "vermouth",
    "merlot",
    "cabernet",
    "chardonnay",
    "pilsner",
    "ipa beer",
    "lager",
    "stout",
    "ale",
    "cider alcoholic",
    "angry orchard",
    "baileys",
    "kahlua",
    "malt beverage",
    "malt liquor",
  ];

  var TOBACCO = [
    "cigarette",
    "cigarettes",
    "cigar",
    "cigars",
    "tobacco",
    "vape",
    "vaping",
    "nicotine",
    "chewing tobacco",
    "snuff",
    "juul",
    "elf bar",
    "zyn",
    "nicotine pouch",
    "rolling papers",
    "cigarillos",
  ];

  var PET = [
    "dog food",
    "cat food",
    "pet food",
    "puppy food",
    "kitten food",
    "cat litter",
    "kitty litter",
    "dog treats",
    "cat treats",
    "pet treats",
    "dog toy",
    "dog toys",
    "pet toy",
    "flea collar",
    "flea treatment",
    "pet shampoo",
    "bird seed",
    "fish food",
    "hamster food",
    "rawhide",
    "dog biscuits",
    "pet bed",
  ];

  var HOUSEHOLD = [
    "paper towels",
    "paper towel",
    "toilet paper",
    "toilet tissue",
    "kleenex",
    "tissues",
    "facial tissue",
    "paper napkins",
    "napkins",
    "paper plates",
    "paper cups",
    "plastic cups",
    "plastic forks",
    "plastic spoons",
    "plastic knives",
    "plastic utensils",
    "trash bags",
    "garbage bags",
    "sandwich bags",
    "freezer bags",
    "ziploc",
    "aluminum foil",
    "plastic wrap",
    "cling wrap",
    "parchment paper",
    "wax paper",
    "cupcake liners",
    "light bulbs",
    "light bulb",
    "batteries",
    "battery",
    "charcoal",
    "lighter fluid",
    "matches",
    "air freshener",
    "laundry basket",
    "food storage bags",
    "plastic wrap",
    "foil pans",
    "coffee filters",
  ];

  var CLEANING = [
    "laundry detergent",
    "detergent",
    "dish soap",
    "dishwasher detergent",
    "dish detergent",
    "bleach",
    "cleaner",
    "cleaning spray",
    "all purpose cleaner",
    "windex",
    "lysol",
    "clorox",
    "sponges",
    "sponge",
    "disinfectant",
    "fabric softener",
    "dryer sheets",
    "stain remover",
    "disinfecting wipes",
    "cleaning wipes",
    "steel wool",
    "comet cleaner",
    "ajax",
    "pine sol",
    "pinesol",
    "fabuloso",
    "mr clean",
    "mop",
    "broom",
    "toilet cleaner",
    "bathroom cleaner",
  ];

  var TOILETRIES = [
    "shampoo",
    "conditioner",
    "toothpaste",
    "toothbrush",
    "deodorant",
    "antiperspirant",
    "lotion",
    "body wash",
    "bodywash",
    "mouthwash",
    "floss",
    "dental floss",
    "razor",
    "razors",
    "shaving cream",
    "sunscreen",
    "makeup",
    "cosmetics",
    "mascara",
    "lipstick",
    "hand soap",
    "bar soap",
    "soap",
    "tampon",
    "tampons",
    "sanitary pads",
    "maxi pads",
    "pads feminine",
    "diapers",
    "diaper",
    "baby wipes",
    "q tips",
    "cotton balls",
    "hair gel",
    "hairspray",
    "hair spray",
    "perfume",
    "cologne",
    "nail polish",
    "face wash",
    "moisturizer",
    "chapstick",
    "lip balm",
    "contact solution",
    "band aids",
    "bandaids",
    "bandages",
    "first aid",
    "ibuprofen",
    "tylenol",
    "advil",
    "aspirin",
    "allergy medicine",
    "pain reliever",
    "hydrogen peroxide",
    "rubbing alcohol",
    "cotton swabs",
  ];

  var SUPPLEMENTS = [
    "vitamin",
    "vitamins",
    "multivitamin",
    "multivitamins",
    "supplement",
    "supplements",
    "protein powder",
    "whey protein",
    "creatine",
    "fish oil",
    "omega 3",
    "omega3",
    "melatonin",
    "probiotic",
    "probiotics",
    "dietary supplement",
    "collagen",
    "prenatal vitamins",
    "prenatals",
  ];

  var PREPARED = [
    "rotisserie",
    "rotisserie chicken",
    "hot food",
    "hot meal",
    "hot soup",
    "hot bar",
    "hot deli",
    "fried chicken",
    "deli sandwich",
    "prepared sandwich",
    "made to order",
    "salad bar",
    "soup bar",
    "hot wings",
    "restaurant",
    "takeout",
    "take out",
    "take-out",
    "fast food",
    "mcdonalds",
    "burger king",
    "wendy",
    "taco bell",
    "prepared food",
    "prepared meal",
    "hot pizza",
    "pizza slice",
    "fountain drink",
    "fountain soda",
    "coffee from the cafe",
    "cafe latte",
    "starbucks drink",
  ];

  function escapeRe(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function singularize(word) {
    if (word.length <= 3) return word;
    if (word.endsWith("ies") && word.length > 4) return word.slice(0, -3) + "y";
    if (/(sses|shes|ches|xes)$/.test(word)) return word.slice(0, -2);
    if (word.endsWith("ses") && word.length > 4) return word.slice(0, -2);
    if (word.endsWith("s") && !word.endsWith("ss") && !word.endsWith("us") && !word.endsWith("is")) {
      return word.slice(0, -1);
    }
    return word;
  }

  function normalizeName(raw) {
    if (raw == null) return "";
    var s = String(raw)
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "");
    s = s.replace(/&/g, " and ");
    s = s.replace(/['’]/g, "");
    s = s.replace(/[^a-z0-9\s]/g, " ");
    s = s.replace(/\s+/g, " ").trim();
    if (!s) return "";
    if (TYPOS[s]) s = TYPOS[s];
    var words = s.split(" ").map(function (w) {
      return TYPOS[w] || w;
    });
    s = words.join(" ");
    // Multi-word typo keys already handled if the whole string matched;
    // also try joining common glued words after typo map.
    if (TYPOS[s]) s = TYPOS[s];
    return s;
  }

  function hasPhrase(text, phrase) {
    var p = normalizeName(phrase);
    if (!p) return false;
    var parts = p.split(" ");
    var pattern = parts
      .map(function (part) {
        var stem = singularize(part);
        return escapeRe(stem) + "(?:es|s)?";
      })
      .join("\\s+");
    return new RegExp("(^|\\s)" + pattern + "(\\s|$)", "i").test(text);
  }

  function hasAny(text, list) {
    for (var i = 0; i < list.length; i++) {
      if (hasPhrase(text, list[i])) return list[i];
    }
    return null;
  }

  function getState(stateId) {
    if (!TAX_DATA || !TAX_DATA.states) return null;
    for (var i = 0; i < TAX_DATA.states.length; i++) {
      if (TAX_DATA.states[i].id === stateId) return TAX_DATA.states[i];
    }
    return null;
  }

  function treatmentCategory(treatment, unverifiedDefault) {
    if (treatment === "general") return "general";
    if (treatment === "grocery") return "grocery";
    return unverifiedDefault || "grocery";
  }

  function result(opts) {
    return {
      category: opts.category,
      kind: opts.kind,
      label: opts.label,
      reason: opts.reason,
      guessed: opts.guessed !== false,
      verified: opts.verified !== false,
    };
  }

  function shortLabel(category, kind, verified) {
    if (category === "grocery") {
      if (!verified) return "Guessed: grocery (unverified rule)";
      return "Guessed: grocery";
    }
    var suffix = "";
    if (kind === "household") suffix = " (household)";
    else if (kind === "cleaning") suffix = " (cleaning)";
    else if (kind === "pet") suffix = " (pet supplies)";
    else if (kind === "toiletries") suffix = " (toiletries)";
    else if (kind === "alcohol") suffix = " (alcohol)";
    else if (kind === "tobacco") suffix = " (tobacco)";
    else if (kind === "supplements") suffix = " (supplements)";
    else if (kind === "prepared") suffix = " (prepared food)";
    else if (kind === "candy") suffix = " (candy)";
    else if (kind === "soda") suffix = " (soda)";
    else if (kind === "water") suffix = " (bottled water)";
    if (!verified) {
      return "Guessed: non-grocery (unverified rule)";
    }
    return "Guessed: non-grocery" + suffix;
  }

  var GROCERY_STAPLES = [
    "milk", "eggs", "bread", "rice", "beans", "flour", "sugar", "salt", "pepper",
    "butter", "cheese", "yogurt", "cream", "juice", "coffee", "tea", "cereal",
    "oatmeal", "pasta", "noodles", "tomato", "tomatoes", "potato", "potatoes",
    "onion", "onions", "lettuce", "spinach", "broccoli", "carrot", "carrots",
    "apple", "apples", "banana", "bananas", "orange", "oranges", "grapes",
    "strawberries", "blueberries", "chicken", "beef", "pork", "fish", "salmon",
    "ground beef", "turkey", "tofu", "frozen vegetables", "canned vegetables",
    "canned beans", "canned soup", "peanut butter", "jelly", "jam", "honey",
    "olive oil", "vegetable oil", "flour tortillas", "tortillas", "bread rolls"
  ];

  function classifyItem(name, stateId) {
    var normalized = normalizeName(name);
    if (!normalized) {
      return result({ category: "grocery", kind: "blank", label: "", reason: "No item name yet. The tax toggle still works and defaults to the grocery rate.", guessed: false, verified: true });
    }
    var state = getState(stateId);
    var defaultCategory = state && state.unverifiedDefault === "general" ? "general" : "grocery";
    function classified(treatment, kind, description) {
      var verified = treatment === "grocery" || treatment === "general";
      var category = treatmentCategory(treatment, defaultCategory);
      return result({
        category: category,
        kind: kind,
        label: shortLabel(category, kind, verified),
        reason: description + (verified ? "" : " This state's specific rule was not verified; check the receipt or state guidance."),
        verified: verified
      });
    }
    for (var i = 0; i < PHRASE_EXCEPTIONS.length; i++) {
      var ex = PHRASE_EXCEPTIONS[i];
      if (hasPhrase(normalized, ex.phrase)) {
        if (ex.category) return classified(ex.category, ex.kind, "Matched " + ex.phrase + ".");
        if (ex.kind === "soda") return classified(state ? state.soda : "unverified", "soda", "State-specific soft-drink treatment.");
      }
    }
    var hit;
    if ((hit = hasAny(normalized, ALCOHOL))) return classified("general", "alcohol", "Alcohol is not grocery food.");
    if ((hit = hasAny(normalized, TOBACCO))) return classified("general", "tobacco", "Tobacco products are not grocery food.");
    if ((hit = hasAny(normalized, PREPARED))) return classified("general", "prepared", "Prepared or hot food is generally taxed as prepared food.");
    if ((hit = hasAny(normalized, PET))) return classified("general", "pet", "Pet food and pet supplies are not human groceries.");
    if ((hit = hasAny(normalized, HOUSEHOLD))) return classified("general", "household", "Household and paper goods are not grocery food.");
    if ((hit = hasAny(normalized, CLEANING))) return classified("general", "cleaning", "Cleaning supplies are not grocery food.");
    if ((hit = hasAny(normalized, TOILETRIES))) return classified("general", "toiletries", "Personal-care products are not grocery food.");
    if ((hit = hasAny(normalized, SUPPLEMENTS))) return classified("general", "supplements", "Vitamins and dietary supplements are not grocery food.");
    if ((hit = hasAny(normalized, BOTTLED_WATER))) {
      return classified(state && state.taxBottledWater ? "general" : "grocery", "water", "Bottled-water treatment can vary by state.");
    }
    if ((hit = hasAny(normalized, CARBONATED_WATER))) {
      return classified(state && state.taxCarbonatedWater ? "general" : "grocery", "water", "Carbonated-water treatment can vary by state.");
    }
    if (hasAny(normalized, FLOUR_CANDY) && state && state.candyFlourRule) {
      return classified("grocery", "candy", "This state treats qualifying flour-containing candy as grocery food.");
    }
    if ((hit = hasAny(normalized, CANDY))) {
      return classified(state ? state.candy : "unverified", "candy", "State-specific candy treatment.");
    }
    if ((hit = hasAny(normalized, SODA_BRANDS_OR_TERMS))) {
      return classified(state ? state.soda : "unverified", "soda", "State-specific soft-drink treatment.");
    }
    if (hasAny(normalized, GROCERY_STAPLES)) {
      return classified("grocery", "staple", "Common grocery food.");
    }
    return result({
      category: "grocery",
      kind: "assumed-grocery",
      label: "Assumed grocery — check if unsure",
      reason: "No specific category matched, so this defaults to the grocery rate. Override it if the item is taxable as general merchandise.",
      guessed: true,
      verified: false
    });
  }

  return {
    classifyItem: classifyItem,
    normalizeName: normalizeName
  };
});

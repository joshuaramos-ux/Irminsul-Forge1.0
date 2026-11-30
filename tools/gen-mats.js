#!/usr/bin/env node
/**
 * Regenerates data/mats/<slug>.json from the single table at the bottom of this
 * file.
 *
 * Why this exists: each of the 123 payloads restated the same ascension and
 * talent numbers. A wrong count therefore had to be fixed in every file, and the
 * totals could silently disagree with the phase-by-phase breakdown ("--ascend
 * costs 46 boss drops" while the six phases added to 40). Now the counts exist
 * once, below, and each row supplies only what genuinely varies: material names.
 *
 *   node tools/gen-mats.js            verify the payloads match the table
 *   node tools/gen-mats.js --write    rewrite the payloads from the table
 *
 * Verify mode runs in CI (via tools/site-check.js), so editing a row without
 * writing it out fails the build rather than silently diverging.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const MATS = path.join(ROOT, 'data/mats');
const SOLO = path.join(ROOT, 'data/solo');

/* ------------------------------------------------------- game-wide constants
 * Identical for every character; that is the whole point of the table. */

const ASC_MORA = 420000;
const TAL_MORA = 1652500;

/* One row per ascension phase:
 * [sliver, fragment, chunk, gemstone, specialty, boss, mob] */
const PHASES = [
  [1, 0, 0, 0, 3, 0, 3, 0, 0],
  [0, 3, 0, 0, 10, 2, 15, 0, 0],
  [0, 6, 0, 0, 20, 4, 0, 12, 0],
  [0, 0, 3, 0, 30, 8, 0, 18, 0],
  [0, 0, 6, 0, 45, 12, 0, 0, 12],
  [0, 0, 0, 6, 60, 20, 0, 0, 24]
];

/* Phase order for talents: [teachings, guide, philosophy, weekly, crown, mob].
 * Level 9 takes no crown; only the final step does. */
const TALENT_STEPS = [
  [3, 0, 0, 0, 0, 6, 0, 0],
  [0, 2, 0, 0, 0, 0, 3, 0],
  [0, 4, 0, 0, 0, 0, 4, 0],
  [0, 6, 0, 0, 0, 0, 6, 0],
  [0, 9, 0, 0, 0, 0, 9, 0],
  [0, 0, 4, 1, 0, 0, 0, 4],
  [0, 0, 6, 1, 0, 0, 0, 6],
  [0, 0, 12, 2, 0, 0, 0, 9],
  [0, 0, 16, 2, 1, 0, 0, 12]
];

/* 7.2 additions spread the gem tiers across phases differently from the older
 * roster; totals are the same, only the per-phase split changes. */
const PHASES_72 = [
  [1, 0, 0, 0, 3, 0, 3, 0, 0],
  [0, 3, 0, 0, 10, 2, 15, 0, 0],
  [0, 6, 0, 0, 20, 4, 0, 12, 0],
  [0, 0, 3, 0, 30, 8, 0, 18, 0],
  [0, 0, 6, 0, 45, 12, 0, 0, 12],
  [0, 0, 0, 6, 60, 20, 0, 0, 24]
];

/* ------------------------------------------------------------- building */

function item(name, count, kind) { return [name, count, kind]; }

function buildMats(row) {
  if (row.stub) {
    return {"ascPhases": [], "asc": {"mora": 420000, "items": [], "note": "The Traveler's materials follow the element they are attuned to: the gem line, the local specialty, the boss drop, the talent books and the weekly material all change with it. The totals are always the standard 5★ set — 420,000 Mora, 168 local specialties, 46 boss drops, 18 / 30 / 36 enemy drops, and per talent 3 / 21 / 38 books, 6 weekly drops and 1 Crown of Insight. Check the in-game Ascension screen after switching element for the exact list."}, "tal": {"mora": null, "items": [], "note": "The Traveler's materials follow the element they are attuned to: the gem line, the local specialty, the boss drop, the talent books and the weekly material all change with it. The totals are always the standard 5★ set — 420,000 Mora, 168 local specialties, 46 boss drops, 18 / 30 / 36 enemy drops, and per talent 3 / 21 / 38 books, 6 weekly drops and 1 Crown of Insight. Check the in-game Ascension screen after switching element for the exact list."}, "talSteps": []};
  }
  const [sliver, fragment, chunk, gemstone] = row.gems;
  const [mob1, mob2, mob3] = row.mob;
  const [teach, guide, philo] = row.books;
  const phases = row.var ? PHASES_72 : PHASES;

  const ascNames = [sliver, fragment, chunk, gemstone, row.sp, row.boss, mob1, mob2, mob3];
  const ascKinds = ['gem', 'gem', 'gem', 'gem', 'specialty', 'boss', 'mob', 'mob', 'mob'];
  const ascTotals = new Array(9).fill(0);

  const ascPhases = phases.map(p => {
    const items = p.map((n, i) => {
      if (!n) return null;
      ascTotals[i] += n;
      return item(ascNames[i], n, ascKinds[i]);
    }).filter(Boolean);
    if (row.var) {
      const bi = items.findIndex(x => x[2] === 'boss'), si = items.findIndex(x => x[2] === 'specialty');
      if (bi > -1 && si > -1 && si < bi) { const t = items[bi]; items[bi] = items[si]; items[si] = t; }
    }
    return items;
  });

  const talNames = [teach, guide, philo, row.weekly, 'Crown of Insight', mob1, mob2, mob3];
  const talKinds = ['book', 'book', 'book', 'weekly', 'crown', 'mob', 'mob', 'mob'];
  const talTotals = new Array(8).fill(0);

  const talSteps = TALENT_STEPS.map(step => step
    .map((n, i) => {
      if (!n) return null;
      talTotals[i] += n;
      return item(talNames[i], n, talKinds[i]);
    })
    .filter(Boolean));

  const out = {
    asc: { mora: ASC_MORA, items: ascTotals.map((n, i) => item(ascNames[i], n, ascKinds[i])) },
    tal: { mora: TAL_MORA, items: talTotals.map((n, i) => item(talNames[i], n, talKinds[i])) },
    ascPhases
  };
  if (row.var) out.beta = true;
  out.talSteps = talSteps;
  return out;
}

/* ------------------------------------------------------------- the table */

const TABLE = {
  'aino': { gems: ["Varunada Lazurite Sliver", "Varunada Lazurite Fragment", "Varunada Lazurite Chunk", "Varunada Lazurite Gemstone"],
      sp: "Portable Bearing", boss: "Precision Kuuvahki Stamping Die",
      mob: ["Broken Drive Shaft", "Reinforced Drive Shaft", "Precision Drive Shaft"],
      books: ["Teachings of Elysium", "Guide to Elysium", "Philosophies of Elysium"], weekly: "Silken Feather" },
  'albedo': { gems: ["Prithiva Topaz Sliver", "Prithiva Topaz Fragment", "Prithiva Topaz Chunk", "Prithiva Topaz Gemstone"],
      sp: "Cecilia", boss: "Basalt Pillar",
      mob: ["Divining Scroll", "Sealed Scroll", "Forbidden Curse Scroll"],
      books: ["Teachings of Ballad", "Guide to Ballad", "Philosophies of Ballad"], weekly: "Tusk of Monoceros Caeli" },
  'alhaitham': { gems: ["Nagadus Emerald Sliver", "Nagadus Emerald Fragment", "Nagadus Emerald Chunk", "Nagadus Emerald Gemstone"],
      sp: "Sand Grease Pupa", boss: "Pseudo-Stamens",
      mob: ["Faded Red Satin", "Trimmed Red Silk", "Rich Red Brocade"],
      books: ["Teachings of Ingenuity", "Guide to Ingenuity", "Philosophies of Ingenuity"], weekly: "Mirror of Mushin" },
  'aloy': { gems: ["Shivada Jade Sliver", "Shivada Jade Fragment", "Shivada Jade Chunk", "Shivada Jade Gemstone"],
      sp: "Crystal Marrow", boss: "Crystalline Bloom",
      mob: ["Spectral Husk", "Spectral Heart", "Spectral Nucleus"],
      books: ["Teachings of Freedom", "Guide to Freedom", "Philosophies of Freedom"], weekly: "Molten Moment" },
  'alyosha': { gems: ["Vajrada Amethyst Sliver", "Vajrada Amethyst Fragment", "Vajrada Amethyst Chunk", "Vajrada Amethyst Gemstone"],
      sp: "Flockingweed", boss: "Severed Tail of the Sky-Roamer",
      mob: ["Chimeric Core", "Symbiotic Chimeric Nucleus", "Prime Chimeric Nexus"],
      books: ["Teachings of Fortitude", "Guide to Fortitude", "Philosophies of Fortitude"], weekly: "Elixir of the Heretic" },
  'amber': { gems: ["Agnidus Agate Sliver", "Agnidus Agate Fragment", "Agnidus Agate Chunk", "Agnidus Agate Gemstone"],
      sp: "Small Lamp Grass", boss: "Everflame Seed",
      mob: ["Firm Arrowhead", "Sharp Arrowhead", "Weathered Arrowhead"],
      books: ["Teachings of Freedom", "Guide to Freedom", "Philosophies of Freedom"], weekly: "Dvalin's Sigh" },
  'arlecchino': { gems: ["Agnidus Agate Sliver", "Agnidus Agate Fragment", "Agnidus Agate Chunk", "Agnidus Agate Gemstone"],
      sp: "Rainbow Rose", boss: "Fragment of a Golden Melody",
      mob: ["Recruit's Insignia", "Sergeant's Insignia", "Lieutenant's Insignia"],
      books: ["Teachings of Order", "Guide to Order", "Philosophies of Order"], weekly: "Fading Candle" },
  'ayaka': { gems: ["Shivada Jade Sliver", "Shivada Jade Fragment", "Shivada Jade Chunk", "Shivada Jade Gemstone"],
      sp: "Sakura Bloom", boss: "Perpetual Heart",
      mob: ["Old Handguard", "Kageuchi Handguard", "Famed Handguard"],
      books: ["Teachings of Elegance", "Guide to Elegance", "Philosophies of Elegance"], weekly: "Bloodjade Branch" },
  'ayato': { gems: ["Varunada Lazurite Sliver", "Varunada Lazurite Fragment", "Varunada Lazurite Chunk", "Varunada Lazurite Gemstone"],
      sp: "Sakura Bloom", boss: "Dew of Repudiation",
      mob: ["Old Handguard", "Kageuchi Handguard", "Famed Handguard"],
      books: ["Teachings of Elegance", "Guide to Elegance", "Philosophies of Elegance"], weekly: "Mudra of the Malefic General" },
  'baizhu': { gems: ["Nagadus Emerald Sliver", "Nagadus Emerald Fragment", "Nagadus Emerald Chunk", "Nagadus Emerald Gemstone"],
      sp: "Violetgrass", boss: "Evergloom Ring",
      mob: ["Fungal Spores", "Luminescent Pollen", "Crystalline Cyst Dust"],
      books: ["Teachings of Gold", "Guide to Gold", "Philosophies of Gold"], weekly: "Worldspan Fern" },
  'barbara': { gems: ["Varunada Lazurite Sliver", "Varunada Lazurite Fragment", "Varunada Lazurite Chunk", "Varunada Lazurite Gemstone"],
      sp: "Philanemo Mushroom", boss: "Cleansing Heart",
      mob: ["Divining Scroll", "Sealed Scroll", "Forbidden Curse Scroll"],
      books: ["Teachings of Freedom", "Guide to Freedom", "Philosophies of Freedom"], weekly: "Ring of Boreas" },
  'beidou': { gems: ["Vajrada Amethyst Sliver", "Vajrada Amethyst Fragment", "Vajrada Amethyst Chunk", "Vajrada Amethyst Gemstone"],
      sp: "Noctilucous Jade", boss: "Lightning Prism",
      mob: ["Treasure Hoarder Insignia", "Silver Raven Insignia", "Golden Raven Insignia"],
      books: ["Teachings of Gold", "Guide to Gold", "Philosophies of Gold"], weekly: "Dvalin's Sigh" },
  'bennett': { gems: ["Agnidus Agate Sliver", "Agnidus Agate Fragment", "Agnidus Agate Chunk", "Agnidus Agate Gemstone"],
      sp: "Windwheel Aster", boss: "Everflame Seed",
      mob: ["Treasure Hoarder Insignia", "Silver Raven Insignia", "Golden Raven Insignia"],
      books: ["Teachings of Resistance", "Guide to Resistance", "Philosophies of Resistance"], weekly: "Dvalin's Plume" },
  'candace': { gems: ["Varunada Lazurite Sliver", "Varunada Lazurite Fragment", "Varunada Lazurite Chunk", "Varunada Lazurite Gemstone"],
      sp: "Henna Berry", boss: "Light Guiding Tetrahedron",
      mob: ["Faded Red Satin", "Trimmed Red Silk", "Rich Red Brocade"],
      books: ["Teachings of Admonition", "Guide to Admonition", "Philosophies of Admonition"], weekly: "Tears of the Calamitous God" },
  'charlotte': { gems: ["Shivada Jade Sliver", "Shivada Jade Fragment", "Shivada Jade Chunk", "Shivada Jade Gemstone"],
      sp: "Beryl Conch", boss: "\"Tourbillon Device\"",
      mob: ["Meshing Gear", "Mechanical Spur Gear", "Artificed Dynamic Gear"],
      books: ["Teachings of Justice", "Guide to Justice", "Philosophies of Justice"], weekly: "Lightless Silk String" },
  'chasca': { gems: ["Vayuda Turquoise Sliver", "Vayuda Turquoise Fragment", "Vayuda Turquoise Chunk", "Vayuda Turquoise Gemstone"],
      sp: "Withering Purpurbloom", boss: "Ensnaring Gaze",
      mob: ["Juvenile Fang", "Seasoned Fang", "Tyrant's Fang"],
      books: ["Teachings of Conflict", "Guide to Conflict", "Philosophies of Conflict"], weekly: "Silken Feather" },
  'chevreuse': { gems: ["Agnidus Agate Sliver", "Agnidus Agate Fragment", "Agnidus Agate Chunk", "Agnidus Agate Gemstone"],
      sp: "Lumidouce Bell", boss: "Fontemer Unihorn",
      mob: ["Meshing Gear", "Mechanical Spur Gear", "Artificed Dynamic Gear"],
      books: ["Teachings of Order", "Guide to Order", "Philosophies of Order"], weekly: "Lightless Eye of the Maelstrom" },
  'chiori': { gems: ["Prithiva Topaz Sliver", "Prithiva Topaz Fragment", "Prithiva Topaz Chunk", "Prithiva Topaz Gemstone"],
      sp: "Dendrobium", boss: "Artificed Spare Clockwork Component — Coppelia",
      mob: ["Spectral Husk", "Spectral Heart", "Spectral Nucleus"],
      books: ["Teachings of Light", "Guide to Light", "Philosophies of Light"], weekly: "Lightless Silk String" },
  'chongyun': { gems: ["Shivada Jade Sliver", "Shivada Jade Fragment", "Shivada Jade Chunk", "Shivada Jade Gemstone"],
      sp: "Cor Lapis", boss: "Hoarfrost Core",
      mob: ["Damaged Mask", "Stained Mask", "Ominous Mask"],
      books: ["Teachings of Diligence", "Guide to Diligence", "Philosophies of Diligence"], weekly: "Dvalin's Sigh" },
  'citlali': { gems: ["Shivada Jade Sliver", "Shivada Jade Fragment", "Shivada Jade Chunk", "Shivada Jade Gemstone"],
      sp: "Quenepa Berry", boss: "Talisman of the Enigmatic Land",
      mob: ["Juvenile Fang", "Seasoned Fang", "Tyrant's Fang"],
      books: ["Teachings of Kindling", "Guide to Kindling", "Philosophies of Kindling"], weekly: "Denial and Judgment" },
  'clorinde': { gems: ["Vajrada Amethyst Sliver", "Vajrada Amethyst Fragment", "Vajrada Amethyst Chunk", "Vajrada Amethyst Gemstone"],
      sp: "Lumitoile", boss: "Fontemer Unihorn",
      mob: ["Transoceanic Pearl", "Transoceanic Chunk", "Xenochromatic Crystal"],
      books: ["Teachings of Justice", "Guide to Justice", "Philosophies of Justice"], weekly: "Everamber" },
  'collei': { gems: ["Nagadus Emerald Sliver", "Nagadus Emerald Fragment", "Nagadus Emerald Chunk", "Nagadus Emerald Gemstone"],
      sp: "Rukkhashava Mushrooms", boss: "Majestic Hooked Beak",
      mob: ["Firm Arrowhead", "Sharp Arrowhead", "Weathered Arrowhead"],
      books: ["Teachings of Praxis", "Guide to Praxis", "Philosophies of Praxis"], weekly: "Tears of the Calamitous God" },
  'columbina': { gems: ["Varunada Lazurite Sliver", "Varunada Lazurite Fragment", "Varunada Lazurite Chunk", "Varunada Lazurite Gemstone"],
      sp: "Winter Icelea", boss: "Radiant Antler",
      mob: ["Slime Condensate", "Slime Secretions", "Slime Concentrate"],
      books: ["Teachings of Moonlight", "Guide to Moonlight", "Philosophies of Moonlight"], weekly: "Mask of the Virtuous Doctor" },
  'cyno': { gems: ["Vajrada Amethyst Sliver", "Vajrada Amethyst Fragment", "Vajrada Amethyst Chunk", "Vajrada Amethyst Gemstone"],
      sp: "Scarab", boss: "Thunderclap Fruitcore",
      mob: ["Divining Scroll", "Sealed Scroll", "Forbidden Curse Scroll"],
      books: ["Teachings of Admonition", "Guide to Admonition", "Philosophies of Admonition"], weekly: "Mudra of the Malefic General" },
  'dahlia': { gems: ["Varunada Lazurite Sliver", "Varunada Lazurite Fragment", "Varunada Lazurite Chunk", "Varunada Lazurite Gemstone"],
      sp: "Calla Lily", boss: "Secret Source Airflow Accumulator",
      mob: ["Firm Arrowhead", "Sharp Arrowhead", "Weathered Arrowhead"],
      books: ["Teachings of Ballad", "Guide to Ballad", "Philosophies of Ballad"], weekly: "Eroded Scale-Feather" },
  'dehya': { gems: ["Agnidus Agate Sliver", "Agnidus Agate Fragment", "Agnidus Agate Chunk", "Agnidus Agate Gemstone"],
      sp: "Sand Grease Pupa", boss: "Light Guiding Tetrahedron",
      mob: ["Faded Red Satin", "Trimmed Red Silk", "Rich Red Brocade"],
      books: ["Teachings of Praxis", "Guide to Praxis", "Philosophies of Praxis"], weekly: "Puppet Strings" },
  'diluc': { gems: ["Agnidus Agate Sliver", "Agnidus Agate Fragment", "Agnidus Agate Chunk", "Agnidus Agate Gemstone"],
      sp: "Small Lamp Grass", boss: "Everflame Seed",
      mob: ["Recruit's Insignia", "Sergeant's Insignia", "Lieutenant's Insignia"],
      books: ["Teachings of Resistance", "Guide to Resistance", "Philosophies of Resistance"], weekly: "Dvalin's Plume" },
  'diona': { gems: ["Shivada Jade Sliver", "Shivada Jade Fragment", "Shivada Jade Chunk", "Shivada Jade Gemstone"],
      sp: "Calla Lily", boss: "Hoarfrost Core",
      mob: ["Firm Arrowhead", "Sharp Arrowhead", "Weathered Arrowhead"],
      books: ["Teachings of Freedom", "Guide to Freedom", "Philosophies of Freedom"], weekly: "Shard of a Foul Legacy" },
  'dori': { gems: ["Vajrada Amethyst Sliver", "Vajrada Amethyst Fragment", "Vajrada Amethyst Chunk", "Vajrada Amethyst Gemstone"],
      sp: "Kalpalata Lotus", boss: "Thunderclap Fruitcore",
      mob: ["Faded Red Satin", "Trimmed Red Silk", "Rich Red Brocade"],
      books: ["Teachings of Ingenuity", "Guide to Ingenuity", "Philosophies of Ingenuity"], weekly: "Bloodjade Branch" },
  'durin': { gems: ["Agnidus Agate Sliver", "Agnidus Agate Fragment", "Agnidus Agate Chunk", "Agnidus Agate Gemstone"],
      sp: "Frostlamp Flower", boss: "Cyclic Military Kuuvahki Core",
      mob: ["Tattered Warrant", "Immaculate Warrant", "Frost-Etched Warrant"],
      books: ["Teachings of Ballad", "Guide to Ballad", "Philosophies of Ballad"], weekly: "Eroded Sunfire" },
  'emilie': { gems: ["Nagadus Emerald Sliver", "Nagadus Emerald Fragment", "Nagadus Emerald Chunk", "Nagadus Emerald Gemstone"],
      sp: "Lakelight Lily", boss: "Fragment of a Golden Melody",
      mob: ["Meshing Gear", "Mechanical Spur Gear", "Artificed Dynamic Gear"],
      books: ["Teachings of Order", "Guide to Order", "Philosophies of Order"], weekly: "Silken Feather" },
  'escoffier': { gems: ["Shivada Jade Sliver", "Shivada Jade Fragment", "Shivada Jade Chunk", "Shivada Jade Gemstone"],
      sp: "Beryl Conch", boss: "Secret Source Airflow Accumulator",
      mob: ["Meshing Gear", "Mechanical Spur Gear", "Artificed Dynamic Gear"],
      books: ["Teachings of Justice", "Guide to Justice", "Philosophies of Justice"], weekly: "Eroded Horn" },
  'eula': { gems: ["Shivada Jade Sliver", "Shivada Jade Fragment", "Shivada Jade Chunk", "Shivada Jade Gemstone"],
      sp: "Dandelion Seed", boss: "Crystalline Bloom",
      mob: ["Damaged Mask", "Stained Mask", "Ominous Mask"],
      books: ["Teachings of Resistance", "Guide to Resistance", "Philosophies of Resistance"], weekly: "Dragon Lord's Crown" },
  'faruzan': { gems: ["Vayuda Turquoise Sliver", "Vayuda Turquoise Fragment", "Vayuda Turquoise Chunk", "Vayuda Turquoise Gemstone"],
      sp: "Henna Berry", boss: "Light Guiding Tetrahedron",
      mob: ["Faded Red Satin", "Trimmed Red Silk", "Rich Red Brocade"],
      books: ["Teachings of Admonition", "Guide to Admonition", "Philosophies of Admonition"], weekly: "Puppet Strings" },
  'fischl': { gems: ["Vajrada Amethyst Sliver", "Vajrada Amethyst Fragment", "Vajrada Amethyst Chunk", "Vajrada Amethyst Gemstone"],
      sp: "Small Lamp Grass", boss: "Lightning Prism",
      mob: ["Firm Arrowhead", "Sharp Arrowhead", "Weathered Arrowhead"],
      books: ["Teachings of Ballad", "Guide to Ballad", "Philosophies of Ballad"], weekly: "Spirit Locket of Boreas" },
  'flins': { gems: ["Vajrada Amethyst Sliver", "Vajrada Amethyst Fragment", "Vajrada Amethyst Chunk", "Vajrada Amethyst Gemstone"],
      sp: "Frostlamp Flower", boss: "Precision Kuuvahki Stamping Die",
      mob: ["Broken Drive Shaft", "Reinforced Drive Shaft", "Precision Drive Shaft"],
      books: ["Teachings of Vagrancy", "Guide to Vagrancy", "Philosophies of Vagrancy"], weekly: "Ascended Sample: Queen" },
  'freminet': { gems: ["Shivada Jade Sliver", "Shivada Jade Fragment", "Shivada Jade Chunk", "Shivada Jade Gemstone"],
      sp: "Romaritime Flower", boss: "Artificed Spare Clockwork Component — Coppelius",
      mob: ["Transoceanic Pearl", "Transoceanic Chunk", "Xenochromatic Crystal"],
      books: ["Teachings of Justice", "Guide to Justice", "Philosophies of Justice"], weekly: "Worldspan Fern" },
  'furina': { gems: ["Varunada Lazurite Sliver", "Varunada Lazurite Fragment", "Varunada Lazurite Chunk", "Varunada Lazurite Gemstone"],
      sp: "Lakelight Lily", boss: "Water That Failed To Transcend",
      mob: ["Whopperflower Nectar", "Shimmering Nectar", "Energy Nectar"],
      books: ["Teachings of Justice", "Guide to Justice", "Philosophies of Justice"], weekly: "Lightless Mass" },
  'gaming': { gems: ["Agnidus Agate Sliver", "Agnidus Agate Fragment", "Agnidus Agate Chunk", "Agnidus Agate Gemstone"],
      sp: "Starconch", boss: "Emperor's Resolution",
      mob: ["Slime Condensate", "Slime Secretions", "Slime Concentrate"],
      books: ["Teachings of Prosperity", "Guide to Prosperity", "Philosophies of Prosperity"], weekly: "Lightless Mass" },
  'ganyu': { gems: ["Shivada Jade Sliver", "Shivada Jade Fragment", "Shivada Jade Chunk", "Shivada Jade Gemstone"],
      sp: "Qingxin", boss: "Hoarfrost Core",
      mob: ["Whopperflower Nectar", "Shimmering Nectar", "Energy Nectar"],
      books: ["Teachings of Diligence", "Guide to Diligence", "Philosophies of Diligence"], weekly: "Shadow of the Warrior" },
  'gorou': { gems: ["Prithiva Topaz Sliver", "Prithiva Topaz Fragment", "Prithiva Topaz Chunk", "Prithiva Topaz Gemstone"],
      sp: "Sango Pearl", boss: "Perpetual Heart",
      mob: ["Spectral Husk", "Spectral Heart", "Spectral Nucleus"],
      books: ["Teachings of Light", "Guide to Light", "Philosophies of Light"], weekly: "Molten Moment" },
  'heizou': { gems: ["Vayuda Turquoise Sliver", "Vayuda Turquoise Fragment", "Vayuda Turquoise Chunk", "Vayuda Turquoise Gemstone"],
      sp: "Onikabuto", boss: "Runic Fang",
      mob: ["Treasure Hoarder Insignia", "Silver Raven Insignia", "Golden Raven Insignia"],
      books: ["Teachings of Transience", "Guide to Transience", "Philosophies of Transience"], weekly: "The Meaning of Aeons" },
  'hu-tao': { gems: ["Agnidus Agate Sliver", "Agnidus Agate Fragment", "Agnidus Agate Chunk", "Agnidus Agate Gemstone"],
      sp: "Silk Flower", boss: "Juvenile Jade",
      mob: ["Whopperflower Nectar", "Shimmering Nectar", "Energy Nectar"],
      books: ["Teachings of Diligence", "Guide to Diligence", "Philosophies of Diligence"], weekly: "Shard of a Foul Legacy" },
  'iansan': { gems: ["Vajrada Amethyst Sliver", "Vajrada Amethyst Fragment", "Vajrada Amethyst Chunk", "Vajrada Amethyst Gemstone"],
      sp: "Dracolite", boss: "Ensnaring Gaze",
      mob: ["Sentry's Wooden Whistle", "Warrior's Metal Whistle", "Saurian-Crowned Warrior's Golden Whistle"],
      books: ["Teachings of Contention", "Guide to Contention", "Philosophies of Contention"], weekly: "Denial and Judgment" },
  'ifa': { gems: ["Vayuda Turquoise Sliver", "Vayuda Turquoise Fragment", "Vayuda Turquoise Chunk", "Vayuda Turquoise Gemstone"],
      sp: "Saurian Claw Succulent", boss: "Sparkless Statue Core",
      mob: ["Juvenile Fang", "Seasoned Fang", "Tyrant's Fang"],
      books: ["Teachings of Conflict", "Guide to Conflict", "Philosophies of Conflict"], weekly: "Ascended Sample: Rook" },
  'illuga': { gems: ["Prithiva Topaz Sliver", "Prithiva Topaz Fragment", "Prithiva Topaz Chunk", "Prithiva Topaz Gemstone"],
      sp: "Pine Amber", boss: "Cyclic Military Kuuvahki Core",
      mob: ["Broken Drive Shaft", "Reinforced Drive Shaft", "Precision Drive Shaft"],
      books: ["Teachings of Elysium", "Guide to Elysium", "Philosophies of Elysium"], weekly: "Eroded Horn" },
  'ineffa': { gems: ["Vajrada Amethyst Sliver", "Vajrada Amethyst Fragment", "Vajrada Amethyst Chunk", "Vajrada Amethyst Gemstone"],
      sp: "Glowing Hornshroom", boss: "Secret Source Airflow Accumulator",
      mob: ["Sentry's Wooden Whistle", "Warrior's Metal Whistle", "Saurian-Crowned Warrior's Golden Whistle"],
      books: ["Teachings of Conflict", "Guide to Conflict", "Philosophies of Conflict"], weekly: "Eroded Sunfire" },
  'itto': { gems: ["Prithiva Topaz Sliver", "Prithiva Topaz Fragment", "Prithiva Topaz Chunk", "Prithiva Topaz Gemstone"],
      sp: "Onikabuto", boss: "Riftborn Regalia",
      mob: ["Slime Condensate", "Slime Secretions", "Slime Concentrate"],
      books: ["Teachings of Elegance", "Guide to Elegance", "Philosophies of Elegance"], weekly: "Ashen Heart" },
  'jahoda': { gems: ["Vayuda Turquoise Sliver", "Vayuda Turquoise Fragment", "Vayuda Turquoise Chunk", "Vayuda Turquoise Gemstone"],
      sp: "Portable Bearing", boss: "Lightbearing Scale-Feather",
      mob: ["Broken Drive Shaft", "Reinforced Drive Shaft", "Precision Drive Shaft"],
      books: ["Teachings of Vagrancy", "Guide to Vagrancy", "Philosophies of Vagrancy"], weekly: "Ascended Sample: Knight" },
  'jean': { gems: ["Vayuda Turquoise Sliver", "Vayuda Turquoise Fragment", "Vayuda Turquoise Chunk", "Vayuda Turquoise Gemstone"],
      sp: "Dandelion Seed", boss: "Hurricane Seed",
      mob: ["Damaged Mask", "Stained Mask", "Ominous Mask"],
      books: ["Teachings of Resistance", "Guide to Resistance", "Philosophies of Resistance"], weekly: "Dvalin's Plume" },
  'kachina': { gems: ["Prithiva Topaz Sliver", "Prithiva Topaz Fragment", "Prithiva Topaz Chunk", "Prithiva Topaz Gemstone"],
      sp: "Quenepa Berry", boss: "Overripe Flamegranate",
      mob: ["Sentry's Wooden Whistle", "Warrior's Metal Whistle", "Saurian-Crowned Warrior's Golden Whistle"],
      books: ["Teachings of Conflict", "Guide to Conflict", "Philosophies of Conflict"], weekly: "Fading Candle" },
  'kaeya': { gems: ["Shivada Jade Sliver", "Shivada Jade Fragment", "Shivada Jade Chunk", "Shivada Jade Gemstone"],
      sp: "Calla Lily", boss: "Hoarfrost Core",
      mob: ["Treasure Hoarder Insignia", "Silver Raven Insignia", "Golden Raven Insignia"],
      books: ["Teachings of Ballad", "Guide to Ballad", "Philosophies of Ballad"], weekly: "Spirit Locket of Boreas" },
  'kaveh': { gems: ["Nagadus Emerald Sliver", "Nagadus Emerald Fragment", "Nagadus Emerald Chunk", "Nagadus Emerald Gemstone"],
      sp: "Mourning Flower", boss: "Quelled Creeper",
      mob: ["Fungal Spores", "Luminescent Pollen", "Crystalline Cyst Dust"],
      books: ["Teachings of Ingenuity", "Guide to Ingenuity", "Philosophies of Ingenuity"], weekly: "Primordial Greenbloom" },
  'kazuha': { gems: ["Vayuda Turquoise Sliver", "Vayuda Turquoise Fragment", "Vayuda Turquoise Chunk", "Vayuda Turquoise Gemstone"],
      sp: "Sea Ganoderma", boss: "Marionette Core",
      mob: ["Treasure Hoarder Insignia", "Silver Raven Insignia", "Golden Raven Insignia"],
      books: ["Teachings of Diligence", "Guide to Diligence", "Philosophies of Diligence"], weekly: "Gilded Scale" },
  'keqing': { gems: ["Vajrada Amethyst Sliver", "Vajrada Amethyst Fragment", "Vajrada Amethyst Chunk", "Vajrada Amethyst Gemstone"],
      sp: "Cor Lapis", boss: "Lightning Prism",
      mob: ["Whopperflower Nectar", "Shimmering Nectar", "Energy Nectar"],
      books: ["Teachings of Prosperity", "Guide to Prosperity", "Philosophies of Prosperity"], weekly: "Ring of Boreas" },
  'kinich': { gems: ["Nagadus Emerald Sliver", "Nagadus Emerald Fragment", "Nagadus Emerald Chunk", "Nagadus Emerald Gemstone"],
      sp: "Saurian Claw Succulent", boss: "Overripe Flamegranate",
      mob: ["Juvenile Fang", "Seasoned Fang", "Tyrant's Fang"],
      books: ["Teachings of Kindling", "Guide to Kindling", "Philosophies of Kindling"], weekly: "Denial and Judgment" },
  'kirara': { gems: ["Nagadus Emerald Sliver", "Nagadus Emerald Fragment", "Nagadus Emerald Chunk", "Nagadus Emerald Gemstone"],
      sp: "Amakumo Fruit", boss: "Evergloom Ring",
      mob: ["Spectral Husk", "Spectral Heart", "Spectral Nucleus"],
      books: ["Teachings of Transience", "Guide to Transience", "Philosophies of Transience"], weekly: "Everamber" },
  'klee': { gems: ["Agnidus Agate Sliver", "Agnidus Agate Fragment", "Agnidus Agate Chunk", "Agnidus Agate Gemstone"],
      sp: "Philanemo Mushroom", boss: "Everflame Seed",
      mob: ["Divining Scroll", "Sealed Scroll", "Forbidden Curse Scroll"],
      books: ["Teachings of Freedom", "Guide to Freedom", "Philosophies of Freedom"], weekly: "Ring of Boreas" },
  'kokomi': { gems: ["Varunada Lazurite Sliver", "Varunada Lazurite Fragment", "Varunada Lazurite Chunk", "Varunada Lazurite Gemstone"],
      sp: "Sango Pearl", boss: "Dew of Repudiation",
      mob: ["Spectral Husk", "Spectral Heart", "Spectral Nucleus"],
      books: ["Teachings of Transience", "Guide to Transience", "Philosophies of Transience"], weekly: "Hellfire Butterfly" },
  'kujou-sara': { gems: ["Vajrada Amethyst Sliver", "Vajrada Amethyst Fragment", "Vajrada Amethyst Chunk", "Vajrada Amethyst Gemstone"],
      sp: "Dendrobium", boss: "Storm Beads",
      mob: ["Damaged Mask", "Stained Mask", "Ominous Mask"],
      books: ["Teachings of Elegance", "Guide to Elegance", "Philosophies of Elegance"], weekly: "Ashen Heart" },
  'kuki-shinobu': { gems: ["Vajrada Amethyst Sliver", "Vajrada Amethyst Fragment", "Vajrada Amethyst Chunk", "Vajrada Amethyst Gemstone"],
      sp: "Naku Weed", boss: "Runic Fang",
      mob: ["Spectral Husk", "Spectral Heart", "Spectral Nucleus"],
      books: ["Teachings of Elegance", "Guide to Elegance", "Philosophies of Elegance"], weekly: "Tears of the Calamitous God" },
  'lan-yan': { gems: ["Vayuda Turquoise Sliver", "Vayuda Turquoise Fragment", "Vayuda Turquoise Chunk", "Vayuda Turquoise Gemstone"],
      sp: "Clearwater Jade", boss: "Gold-Inscribed Secret Source Core",
      mob: ["Whopperflower Nectar", "Shimmering Nectar", "Energy Nectar"],
      books: ["Teachings of Diligence", "Guide to Diligence", "Philosophies of Diligence"], weekly: "Eroded Sunfire" },
  'lauma': { gems: ["Nagadus Emerald Sliver", "Nagadus Emerald Fragment", "Nagadus Emerald Chunk", "Nagadus Emerald Gemstone"],
      sp: "Moonfall Silver", boss: "Lightbearing Scale-Feather",
      mob: ["Tattered Warrant", "Immaculate Warrant", "Frost-Etched Warrant"],
      books: ["Teachings of Moonlight", "Guide to Moonlight", "Philosophies of Moonlight"], weekly: "Eroded Scale-Feather" },
  'layla': { gems: ["Shivada Jade Sliver", "Shivada Jade Fragment", "Shivada Jade Chunk", "Shivada Jade Gemstone"],
      sp: "Nilotpala Lotus", boss: "Perpetual Caliber",
      mob: ["Divining Scroll", "Sealed Scroll", "Forbidden Curse Scroll"],
      books: ["Teachings of Ingenuity", "Guide to Ingenuity", "Philosophies of Ingenuity"], weekly: "Mirror of Mushin" },
  'linnea': { gems: ["Prithiva Topaz Sliver", "Prithiva Topaz Fragment", "Prithiva Topaz Chunk", "Prithiva Topaz Gemstone"],
      sp: "Etherwing Moth", boss: "Plume of the Fallen Watcher",
      mob: ["Tattered Warrant", "Immaculate Warrant", "Frost-Etched Warrant"],
      books: ["Teachings of Vagrancy", "Guide to Vagrancy", "Philosophies of Vagrancy"], weekly: "Elixir of the Heretic" },
  'lisa': { gems: ["Vajrada Amethyst Sliver", "Vajrada Amethyst Fragment", "Vajrada Amethyst Chunk", "Vajrada Amethyst Gemstone"],
      sp: "Valberry", boss: "Lightning Prism",
      mob: ["Slime Condensate", "Slime Secretions", "Slime Concentrate"],
      books: ["Teachings of Ballad", "Guide to Ballad", "Philosophies of Ballad"], weekly: "Dvalin's Claw" },
  'lohen': { gems: ["Shivada Jade Sliver", "Shivada Jade Fragment", "Shivada Jade Chunk", "Shivada Jade Gemstone"],
      sp: "Etherwing Moth", boss: "Prismatic Severed Tail",
      mob: ["Firm Arrowhead", "Sharp Arrowhead", "Weathered Arrowhead"],
      books: ["Teachings of Resistance", "Guide to Resistance", "Philosophies of Resistance"], weekly: "Ascended Sample: Knight" },
  'lynette': { gems: ["Vayuda Turquoise Sliver", "Vayuda Turquoise Fragment", "Vayuda Turquoise Chunk", "Vayuda Turquoise Gemstone"],
      sp: "Lumidouce Bell", boss: "Artificed Spare Clockwork Component — Coppelia",
      mob: ["Meshing Gear", "Mechanical Spur Gear", "Artificed Dynamic Gear"],
      books: ["Teachings of Order", "Guide to Order", "Philosophies of Order"], weekly: "Everamber" },
  'lyney': { gems: ["Agnidus Agate Sliver", "Agnidus Agate Fragment", "Agnidus Agate Chunk", "Agnidus Agate Gemstone"],
      sp: "Rainbow Rose", boss: "Emperor's Resolution",
      mob: ["Recruit's Insignia", "Sergeant's Insignia", "Lieutenant's Insignia"],
      books: ["Teachings of Equity", "Guide to Equity", "Philosophies of Equity"], weekly: "Primordial Greenbloom" },
  'mavuika': { gems: ["Agnidus Agate Sliver", "Agnidus Agate Fragment", "Agnidus Agate Chunk", "Agnidus Agate Gemstone"],
      sp: "Withering Purpurbloom", boss: "Gold-Inscribed Secret Source Core",
      mob: ["Sentry's Wooden Whistle", "Warrior's Metal Whistle", "Saurian-Crowned Warrior's Golden Whistle"],
      books: ["Teachings of Contention", "Guide to Contention", "Philosophies of Contention"], weekly: "Eroded Horn" },
  'mika': { gems: ["Shivada Jade Sliver", "Shivada Jade Fragment", "Shivada Jade Chunk", "Shivada Jade Gemstone"],
      sp: "Wolfhook", boss: "Pseudo-Stamens",
      mob: ["Recruit's Insignia", "Sergeant's Insignia", "Lieutenant's Insignia"],
      books: ["Teachings of Ballad", "Guide to Ballad", "Philosophies of Ballad"], weekly: "Mirror of Mushin" },
  'mitya': { gems: ["Vajrada Amethyst Sliver", "Vajrada Amethyst Fragment", "Vajrada Amethyst Chunk", "Vajrada Amethyst Gemstone"],
      sp: "Crystalfold", boss: "Shattered Stabilizing Anchor",
      mob: ["Chimeric Core", "Symbiotic Chimeric Nucleus", "Prime Chimeric Nexus"],
      books: ["Teachings of Charity", "Guide to Charity", "Philosophies of Charity"], weekly: "Mask of the Virtuous Doctor", var: true },
  'mizuki': { gems: ["Vayuda Turquoise Sliver", "Vayuda Turquoise Fragment", "Vayuda Turquoise Chunk", "Vayuda Turquoise Gemstone"],
      sp: "Sea Ganoderma", boss: "Talisman of the Enigmatic Land",
      mob: ["Old Handguard", "Kageuchi Handguard", "Famed Handguard"],
      books: ["Teachings of Transience", "Guide to Transience", "Philosophies of Transience"], weekly: "Fading Candle" },
  'mona': { gems: ["Varunada Lazurite Sliver", "Varunada Lazurite Fragment", "Varunada Lazurite Chunk", "Varunada Lazurite Gemstone"],
      sp: "Philanemo Mushroom", boss: "Cleansing Heart",
      mob: ["Whopperflower Nectar", "Shimmering Nectar", "Energy Nectar"],
      books: ["Teachings of Resistance", "Guide to Resistance", "Philosophies of Resistance"], weekly: "Ring of Boreas" },
  'mualani': { gems: ["Varunada Lazurite Sliver", "Varunada Lazurite Fragment", "Varunada Lazurite Chunk", "Varunada Lazurite Gemstone"],
      sp: "Sprayfeather Gill", boss: "Mark of the Binding Blessing",
      mob: ["Sentry's Wooden Whistle", "Warrior's Metal Whistle", "Saurian-Crowned Warrior's Golden Whistle"],
      books: ["Teachings of Contention", "Guide to Contention", "Philosophies of Contention"], weekly: "Lightless Mass" },
  'nahida': { gems: ["Nagadus Emerald Sliver", "Nagadus Emerald Fragment", "Nagadus Emerald Chunk", "Nagadus Emerald Gemstone"],
      sp: "Kalpalata Lotus", boss: "Quelled Creeper",
      mob: ["Fungal Spores", "Luminescent Pollen", "Crystalline Cyst Dust"],
      books: ["Teachings of Ingenuity", "Guide to Ingenuity", "Philosophies of Ingenuity"], weekly: "Puppet Strings" },
  'navia': { gems: ["Prithiva Topaz Sliver", "Prithiva Topaz Fragment", "Prithiva Topaz Chunk", "Prithiva Topaz Gemstone"],
      sp: "Spring of the First Dewdrop", boss: "Artificed Spare Clockwork Component — Coppelius",
      mob: ["Transoceanic Pearl", "Transoceanic Chunk", "Xenochromatic Crystal"],
      books: ["Teachings of Equity", "Guide to Equity", "Philosophies of Equity"], weekly: "Lightless Silk String" },
  'nefer': { gems: ["Nagadus Emerald Sliver", "Nagadus Emerald Fragment", "Nagadus Emerald Chunk", "Nagadus Emerald Gemstone"],
      sp: "Moonfall Silver", boss: "Radiant Antler",
      mob: ["Tattered Warrant", "Immaculate Warrant", "Frost-Etched Warrant"],
      books: ["Teachings of Elysium", "Guide to Elysium", "Philosophies of Elysium"], weekly: "Ascended Sample: Rook" },
  'neuvillette': { gems: ["Varunada Lazurite Sliver", "Varunada Lazurite Fragment", "Varunada Lazurite Chunk", "Varunada Lazurite Gemstone"],
      sp: "Lumitoile", boss: "Fontemer Unihorn",
      mob: ["Transoceanic Pearl", "Transoceanic Chunk", "Xenochromatic Crystal"],
      books: ["Teachings of Equity", "Guide to Equity", "Philosophies of Equity"], weekly: "Everamber" },
  'nicole': { gems: ["Agnidus Agate Sliver", "Agnidus Agate Fragment", "Agnidus Agate Chunk", "Agnidus Agate Gemstone"],
      sp: "Pine Amber", boss: "Remnant of the Dreadwing",
      mob: ["Tattered Warrant", "Immaculate Warrant", "Frost-Etched Warrant"],
      books: ["Teachings of Elysium", "Guide to Elysium", "Philosophies of Elysium"], weekly: "Counterfeit Resin" },
  'nilou': { gems: ["Varunada Lazurite Sliver", "Varunada Lazurite Fragment", "Varunada Lazurite Chunk", "Varunada Lazurite Gemstone"],
      sp: "Padisarah", boss: "Perpetual Caliber",
      mob: ["Fungal Spores", "Luminescent Pollen", "Crystalline Cyst Dust"],
      books: ["Teachings of Praxis", "Guide to Praxis", "Philosophies of Praxis"], weekly: "Tears of the Calamitous God" },
  'ningguang': { gems: ["Prithiva Topaz Sliver", "Prithiva Topaz Fragment", "Prithiva Topaz Chunk", "Prithiva Topaz Gemstone"],
      sp: "Glaze Lily", boss: "Basalt Pillar",
      mob: ["Recruit's Insignia", "Sergeant's Insignia", "Lieutenant's Insignia"],
      books: ["Teachings of Prosperity", "Guide to Prosperity", "Philosophies of Prosperity"], weekly: "Spirit Locket of Boreas" },
  'noelle': { gems: ["Prithiva Topaz Sliver", "Prithiva Topaz Fragment", "Prithiva Topaz Chunk", "Prithiva Topaz Gemstone"],
      sp: "Valberry", boss: "Basalt Pillar",
      mob: ["Damaged Mask", "Stained Mask", "Ominous Mask"],
      books: ["Teachings of Resistance", "Guide to Resistance", "Philosophies of Resistance"], weekly: "Dvalin's Claw" },
  'odette': { gems: ["Shivada Jade Sliver", "Shivada Jade Fragment", "Shivada Jade Chunk", "Shivada Jade Gemstone"],
      sp: "Frostfairy Flower", boss: "Unscorched Blossom Branch",
      mob: ["Ethereal Glimmershard", "Ethereal Crystal", "Ethereal Crystalscale Stone"],
      books: ["Teachings of Charity", "Guide to Charity", "Philosophies of Charity"], weekly: "Twisted Withered Branch" },
  'ororon': { gems: ["Vajrada Amethyst Sliver", "Vajrada Amethyst Fragment", "Vajrada Amethyst Chunk", "Vajrada Amethyst Gemstone"],
      sp: "Glowing Hornshroom", boss: "Mark of the Binding Blessing",
      mob: ["Juvenile Fang", "Seasoned Fang", "Tyrant's Fang"],
      books: ["Teachings of Kindling", "Guide to Kindling", "Philosophies of Kindling"], weekly: "Lightless Silk String" },
  'prune': { gems: ["Vayuda Turquoise Sliver", "Vayuda Turquoise Fragment", "Vayuda Turquoise Chunk", "Vayuda Turquoise Gemstone"],
      sp: "Winter Icelea", boss: "Radiant Antler",
      mob: ["Treasure Hoarder Insignia", "Silver Raven Insignia", "Golden Raven Insignia"],
      books: ["Teachings of Resistance", "Guide to Resistance", "Philosophies of Resistance"], weekly: "Mask of the Virtuous Doctor" },
  'qiqi': { gems: ["Shivada Jade Sliver", "Shivada Jade Fragment", "Shivada Jade Chunk", "Shivada Jade Gemstone"],
      sp: "Violetgrass", boss: "Hoarfrost Core",
      mob: ["Divining Scroll", "Sealed Scroll", "Forbidden Curse Scroll"],
      books: ["Teachings of Prosperity", "Guide to Prosperity", "Philosophies of Prosperity"], weekly: "Tail of Boreas" },
  'raiden-shogun': { gems: ["Vajrada Amethyst Sliver", "Vajrada Amethyst Fragment", "Vajrada Amethyst Chunk", "Vajrada Amethyst Gemstone"],
      sp: "Amakumo Fruit", boss: "Storm Beads",
      mob: ["Old Handguard", "Kageuchi Handguard", "Famed Handguard"],
      books: ["Teachings of Light", "Guide to Light", "Philosophies of Light"], weekly: "Molten Moment" },
  'razor': { gems: ["Vajrada Amethyst Sliver", "Vajrada Amethyst Fragment", "Vajrada Amethyst Chunk", "Vajrada Amethyst Gemstone"],
      sp: "Wolfhook", boss: "Lightning Prism",
      mob: ["Damaged Mask", "Stained Mask", "Ominous Mask"],
      books: ["Teachings of Resistance", "Guide to Resistance", "Philosophies of Resistance"], weekly: "Dvalin's Claw" },
  'rosaria': { gems: ["Shivada Jade Sliver", "Shivada Jade Fragment", "Shivada Jade Chunk", "Shivada Jade Gemstone"],
      sp: "Valberry", boss: "Hoarfrost Core",
      mob: ["Recruit's Insignia", "Sergeant's Insignia", "Lieutenant's Insignia"],
      books: ["Teachings of Ballad", "Guide to Ballad", "Philosophies of Ballad"], weekly: "Shadow of the Warrior" },
  'sandrone': { gems: ["Shivada Jade Sliver", "Shivada Jade Fragment", "Shivada Jade Chunk", "Shivada Jade Gemstone"],
      sp: "Subdetection Unit", boss: "Plume of the Fallen Watcher",
      mob: ["Broken Drive Shaft", "Reinforced Drive Shaft", "Precision Drive Shaft"],
      books: ["Teachings of Vagrancy", "Guide to Vagrancy", "Philosophies of Vagrancy"], weekly: "Madman's Restraint" },
  'sayu': { gems: ["Vayuda Turquoise Sliver", "Vayuda Turquoise Fragment", "Vayuda Turquoise Chunk", "Vayuda Turquoise Gemstone"],
      sp: "Crystal Marrow", boss: "Marionette Core",
      mob: ["Whopperflower Nectar", "Shimmering Nectar", "Energy Nectar"],
      books: ["Teachings of Light", "Guide to Light", "Philosophies of Light"], weekly: "Gilded Scale" },
  'sethos': { gems: ["Vajrada Amethyst Sliver", "Vajrada Amethyst Fragment", "Vajrada Amethyst Chunk", "Vajrada Amethyst Gemstone"],
      sp: "Trishiraite", boss: "Cloudseam Scale",
      mob: ["Faded Red Satin", "Trimmed Red Silk", "Rich Red Brocade"],
      books: ["Teachings of Praxis", "Guide to Praxis", "Philosophies of Praxis"], weekly: "Daka's Bell" },
  'shenhe': { gems: ["Shivada Jade Sliver", "Shivada Jade Fragment", "Shivada Jade Chunk", "Shivada Jade Gemstone"],
      sp: "Qingxin", boss: "Dragonheir's False Fin",
      mob: ["Whopperflower Nectar", "Shimmering Nectar", "Energy Nectar"],
      books: ["Teachings of Prosperity", "Guide to Prosperity", "Philosophies of Prosperity"], weekly: "Hellfire Butterfly" },
  'sigewinne': { gems: ["Varunada Lazurite Sliver", "Varunada Lazurite Fragment", "Varunada Lazurite Chunk", "Varunada Lazurite Gemstone"],
      sp: "Romaritime Flower", boss: "Water That Failed To Transcend",
      mob: ["Transoceanic Pearl", "Transoceanic Chunk", "Xenochromatic Crystal"],
      books: ["Teachings of Equity", "Guide to Equity", "Philosophies of Equity"], weekly: "Lightless Eye of the Maelstrom" },
  'skirk': { gems: ["Shivada Jade Sliver", "Shivada Jade Fragment", "Shivada Jade Chunk", "Shivada Jade Gemstone"],
      sp: "Skysplit Gembloom", boss: "Ensnaring Gaze",
      mob: ["Meshing Gear", "Mechanical Spur Gear", "Artificed Dynamic Gear"],
      books: ["Teachings of Contention", "Guide to Contention", "Philosophies of Contention"], weekly: "Ascended Sample: Knight" },
  'sucrose': { gems: ["Vayuda Turquoise Sliver", "Vayuda Turquoise Fragment", "Vayuda Turquoise Chunk", "Vayuda Turquoise Gemstone"],
      sp: "Windwheel Aster", boss: "Hurricane Seed",
      mob: ["Whopperflower Nectar", "Shimmering Nectar", "Energy Nectar"],
      books: ["Teachings of Freedom", "Guide to Freedom", "Philosophies of Freedom"], weekly: "Spirit Locket of Boreas" },
  'tartaglia': { gems: ["Varunada Lazurite Sliver", "Varunada Lazurite Fragment", "Varunada Lazurite Chunk", "Varunada Lazurite Gemstone"],
      sp: "Starconch", boss: "Cleansing Heart",
      mob: ["Recruit's Insignia", "Sergeant's Insignia", "Lieutenant's Insignia"],
      books: ["Teachings of Freedom", "Guide to Freedom", "Philosophies of Freedom"], weekly: "Shard of a Foul Legacy" },
  'thoma': { gems: ["Agnidus Agate Sliver", "Agnidus Agate Fragment", "Agnidus Agate Chunk", "Agnidus Agate Gemstone"],
      sp: "Fluorescent Fungus", boss: "Smoldering Pearl",
      mob: ["Treasure Hoarder Insignia", "Silver Raven Insignia", "Golden Raven Insignia"],
      books: ["Teachings of Transience", "Guide to Transience", "Philosophies of Transience"], weekly: "Hellfire Butterfly" },
  'tighnari': { gems: ["Nagadus Emerald Sliver", "Nagadus Emerald Fragment", "Nagadus Emerald Chunk", "Nagadus Emerald Gemstone"],
      sp: "Nilotpala Lotus", boss: "Majestic Hooked Beak",
      mob: ["Fungal Spores", "Luminescent Pollen", "Crystalline Cyst Dust"],
      books: ["Teachings of Admonition", "Guide to Admonition", "Philosophies of Admonition"], weekly: "The Meaning of Aeons" },
  'traveler-cryo': { stub: true },
  'valeriy': { gems: ["Vajrada Amethyst Sliver", "Vajrada Amethyst Fragment", "Vajrada Amethyst Chunk", "Vajrada Amethyst Gemstone"],
      sp: "Fairy Wormwood", boss: "Severed Tail of the Sky-Roamer",
      mob: ["Ethereal Glimmershard", "Ethereal Crystal", "Ethereal Crystalscale Stone"],
      books: ["Teachings of Glory", "Guide to Glory", "Philosophies of Glory"], weekly: "Counterfeit Resin", var: true },
  'varesa': { gems: ["Vajrada Amethyst Sliver", "Vajrada Amethyst Fragment", "Vajrada Amethyst Chunk", "Vajrada Amethyst Gemstone"],
      sp: "Skysplit Gembloom", boss: "Sparkless Statue Core",
      mob: ["Juvenile Fang", "Seasoned Fang", "Tyrant's Fang"],
      books: ["Teachings of Conflict", "Guide to Conflict", "Philosophies of Conflict"], weekly: "Eroded Scale-Feather" },
  'varka': { gems: ["Vayuda Turquoise Sliver", "Vayuda Turquoise Fragment", "Vayuda Turquoise Chunk", "Vayuda Turquoise Gemstone"],
      sp: "Wolfhook", boss: "Prismatic Severed Tail",
      mob: ["Broken Drive Shaft", "Reinforced Drive Shaft", "Precision Drive Shaft"],
      books: ["Teachings of Freedom", "Guide to Freedom", "Philosophies of Freedom"], weekly: "Ascended Sample: Rook" },
  'venti': { gems: ["Vayuda Turquoise Sliver", "Vayuda Turquoise Fragment", "Vayuda Turquoise Chunk", "Vayuda Turquoise Gemstone"],
      sp: "Cecilia", boss: "Hurricane Seed",
      mob: ["Slime Condensate", "Slime Secretions", "Slime Concentrate"],
      books: ["Teachings of Ballad", "Guide to Ballad", "Philosophies of Ballad"], weekly: "Tail of Boreas" },
  'vesna': { gems: ["Vayuda Turquoise Sliver", "Vayuda Turquoise Fragment", "Vayuda Turquoise Chunk", "Vayuda Turquoise Gemstone"],
      sp: "Golden Fern", boss: "Vagabond's Cracked Armor",
      mob: ["Ethereal Glimmershard", "Ethereal Crystal", "Ethereal Crystalscale Stone"],
      books: ["Teachings of Glory", "Guide to Glory", "Philosophies of Glory"], weekly: "Profaned Sprout" },
  'vodyanitsa': { gems: ["Varunada Lazurite Sliver", "Varunada Lazurite Fragment", "Varunada Lazurite Chunk", "Varunada Lazurite Gemstone"],
      sp: "Frostfairy Flower", boss: "Unscorched Blossom Branch",
      mob: ["Chimeric Core", "Symbiotic Chimeric Nucleus", "Prime Chimeric Nexus"],
      books: ["Teachings of Fortitude", "Guide to Fortitude", "Philosophies of Fortitude"], weekly: "Madman's Restraint" },
  'wanderer': { gems: ["Vayuda Turquoise Sliver", "Vayuda Turquoise Fragment", "Vayuda Turquoise Chunk", "Vayuda Turquoise Gemstone"],
      sp: "Rukkhashava Mushrooms", boss: "Perpetual Caliber",
      mob: ["Old Handguard", "Kageuchi Handguard", "Famed Handguard"],
      books: ["Teachings of Praxis", "Guide to Praxis", "Philosophies of Praxis"], weekly: "Daka's Bell" },
  'wriothesley': { gems: ["Shivada Jade Sliver", "Shivada Jade Fragment", "Shivada Jade Chunk", "Shivada Jade Gemstone"],
      sp: "Subdetection Unit", boss: "\"Tourbillon Device\"",
      mob: ["Meshing Gear", "Mechanical Spur Gear", "Artificed Dynamic Gear"],
      books: ["Teachings of Order", "Guide to Order", "Philosophies of Order"], weekly: "Primordial Greenbloom" },
  'xiangling': { gems: ["Agnidus Agate Sliver", "Agnidus Agate Fragment", "Agnidus Agate Chunk", "Agnidus Agate Gemstone"],
      sp: "Jueyun Chili", boss: "Everflame Seed",
      mob: ["Slime Condensate", "Slime Secretions", "Slime Concentrate"],
      books: ["Teachings of Diligence", "Guide to Diligence", "Philosophies of Diligence"], weekly: "Dvalin's Claw" },
  'xianyun': { gems: ["Vayuda Turquoise Sliver", "Vayuda Turquoise Fragment", "Vayuda Turquoise Chunk", "Vayuda Turquoise Gemstone"],
      sp: "Clearwater Jade", boss: "Cloudseam Scale",
      mob: ["Divining Scroll", "Sealed Scroll", "Forbidden Curse Scroll"],
      books: ["Teachings of Gold", "Guide to Gold", "Philosophies of Gold"], weekly: "Lightless Eye of the Maelstrom" },
  'xiao': { gems: ["Vayuda Turquoise Sliver", "Vayuda Turquoise Fragment", "Vayuda Turquoise Chunk", "Vayuda Turquoise Gemstone"],
      sp: "Qingxin", boss: "Juvenile Jade",
      mob: ["Slime Condensate", "Slime Secretions", "Slime Concentrate"],
      books: ["Teachings of Prosperity", "Guide to Prosperity", "Philosophies of Prosperity"], weekly: "Shadow of the Warrior" },
  'xilonen': { gems: ["Prithiva Topaz Sliver", "Prithiva Topaz Fragment", "Prithiva Topaz Chunk", "Prithiva Topaz Gemstone"],
      sp: "Brilliant Chrysanthemum", boss: "Gold-Inscribed Secret Source Core",
      mob: ["Sentry's Wooden Whistle", "Warrior's Metal Whistle", "Saurian-Crowned Warrior's Golden Whistle"],
      books: ["Teachings of Kindling", "Guide to Kindling", "Philosophies of Kindling"], weekly: "Mirror of Mushin" },
  'xingqiu': { gems: ["Varunada Lazurite Sliver", "Varunada Lazurite Fragment", "Varunada Lazurite Chunk", "Varunada Lazurite Gemstone"],
      sp: "Silk Flower", boss: "Cleansing Heart",
      mob: ["Damaged Mask", "Stained Mask", "Ominous Mask"],
      books: ["Teachings of Gold", "Guide to Gold", "Philosophies of Gold"], weekly: "Tail of Boreas" },
  'xinyan': { gems: ["Agnidus Agate Sliver", "Agnidus Agate Fragment", "Agnidus Agate Chunk", "Agnidus Agate Gemstone"],
      sp: "Violetgrass", boss: "Everflame Seed",
      mob: ["Treasure Hoarder Insignia", "Silver Raven Insignia", "Golden Raven Insignia"],
      books: ["Teachings of Gold", "Guide to Gold", "Philosophies of Gold"], weekly: "Tusk of Monoceros Caeli" },
  'yae-miko': { gems: ["Vajrada Amethyst Sliver", "Vajrada Amethyst Fragment", "Vajrada Amethyst Chunk", "Vajrada Amethyst Gemstone"],
      sp: "Sea Ganoderma", boss: "Dragonheir's False Fin",
      mob: ["Old Handguard", "Kageuchi Handguard", "Famed Handguard"],
      books: ["Teachings of Light", "Guide to Light", "Philosophies of Light"], weekly: "The Meaning of Aeons" },
  'yanfei': { gems: ["Agnidus Agate Sliver", "Agnidus Agate Fragment", "Agnidus Agate Chunk", "Agnidus Agate Gemstone"],
      sp: "Noctilucous Jade", boss: "Juvenile Jade",
      mob: ["Treasure Hoarder Insignia", "Silver Raven Insignia", "Golden Raven Insignia"],
      books: ["Teachings of Gold", "Guide to Gold", "Philosophies of Gold"], weekly: "Bloodjade Branch" },
  'yaoyao': { gems: ["Nagadus Emerald Sliver", "Nagadus Emerald Fragment", "Nagadus Emerald Chunk", "Nagadus Emerald Gemstone"],
      sp: "Jueyun Chili", boss: "Quelled Creeper",
      mob: ["Slime Condensate", "Slime Secretions", "Slime Concentrate"],
      books: ["Teachings of Diligence", "Guide to Diligence", "Philosophies of Diligence"], weekly: "Daka's Bell" },
  'yelan': { gems: ["Varunada Lazurite Sliver", "Varunada Lazurite Fragment", "Varunada Lazurite Chunk", "Varunada Lazurite Gemstone"],
      sp: "Starconch", boss: "Runic Fang",
      mob: ["Recruit's Insignia", "Sergeant's Insignia", "Lieutenant's Insignia"],
      books: ["Teachings of Prosperity", "Guide to Prosperity", "Philosophies of Prosperity"], weekly: "Gilded Scale" },
  'yoimiya': { gems: ["Agnidus Agate Sliver", "Agnidus Agate Fragment", "Agnidus Agate Chunk", "Agnidus Agate Gemstone"],
      sp: "Naku Weed", boss: "Smoldering Pearl",
      mob: ["Divining Scroll", "Sealed Scroll", "Forbidden Curse Scroll"],
      books: ["Teachings of Transience", "Guide to Transience", "Philosophies of Transience"], weekly: "Dragon Lord's Crown" },
  'yun-jin': { gems: ["Prithiva Topaz Sliver", "Prithiva Topaz Fragment", "Prithiva Topaz Chunk", "Prithiva Topaz Gemstone"],
      sp: "Glaze Lily", boss: "Riftborn Regalia",
      mob: ["Damaged Mask", "Stained Mask", "Ominous Mask"],
      books: ["Teachings of Diligence", "Guide to Diligence", "Philosophies of Diligence"], weekly: "Ashen Heart" },
  'zhongli': { gems: ["Prithiva Topaz Sliver", "Prithiva Topaz Fragment", "Prithiva Topaz Chunk", "Prithiva Topaz Gemstone"],
      sp: "Cor Lapis", boss: "Basalt Pillar",
      mob: ["Slime Condensate", "Slime Secretions", "Slime Concentrate"],
      books: ["Teachings of Gold", "Guide to Gold", "Philosophies of Gold"], weekly: "Tusk of Monoceros Caeli" },
  'zibai': { gems: ["Prithiva Topaz Sliver", "Prithiva Topaz Fragment", "Prithiva Topaz Chunk", "Prithiva Topaz Gemstone"],
      sp: "Glaze Lily", boss: "Remnant of the Dreadwing",
      mob: ["Tattered Warrant", "Immaculate Warrant", "Frost-Etched Warrant"],
      books: ["Teachings of Gold", "Guide to Gold", "Philosophies of Gold"], weekly: "Ascended Sample: Queen" }
};

/* --------------------------------------------------------------- driver */

const slugs = Object.keys(TABLE).sort();

function render(slug) {
  return JSON.stringify({ v: 1, m: buildMats(TABLE[slug]) });
}

function main() {
  const write = process.argv.includes('--write');

  // every payload on disk must have a row, and every row a payload
  const onDisk = fs.readdirSync(MATS).filter(f => f.endsWith('.json')).map(f => f.replace(/\.json$/, '')).sort();
  const problems = [];
  for (const s of onDisk) if (!TABLE[s]) problems.push('data/mats/' + s + '.json has no row in the TABLE');
  for (const s of slugs) if (!onDisk.includes(s)) problems.push('TABLE row ' + s + ' has no data/mats/' + s + '.json');

  if (write) {
    for (const slug of slugs) {
      if (!onDisk.includes(slug)) continue;
      const built = buildMats(TABLE[slug]);
      fs.writeFileSync(path.join(MATS, slug + '.json'), JSON.stringify({ v: 1, m: built }));
      const soloPath = path.join(SOLO, slug + '.json');
      if (fs.existsSync(soloPath)) {
        const solo = JSON.parse(fs.readFileSync(soloPath, 'utf8'));
        if (solo.h) {
          solo.h.MATS = built;
          fs.writeFileSync(soloPath, JSON.stringify(solo));
        }
      }
    }
    console.log('gen-mats: wrote ' + slugs.length + ' mats + solo payloads from the table.');
    return problems.length ? 1 : 0;
  }

  let mismatched = 0;
  for (const slug of onDisk) {
    if (!TABLE[slug]) continue;
    const built = buildMats(TABLE[slug]);
    const want = JSON.stringify(built, Object.keys(built).sort());
    const haveObj = JSON.parse(fs.readFileSync(path.join(MATS, slug + '.json'), 'utf8')).m;
    const have = JSON.stringify(haveObj, Object.keys(haveObj).sort());
    if (want !== have) { mismatched++; problems.push('data/mats/' + slug + '.json is out of date with the TABLE'); }
    const soloPath = path.join(SOLO, slug + '.json');
    if (fs.existsSync(soloPath)) {
      const solo = JSON.parse(fs.readFileSync(soloPath, 'utf8'));
      const soloMats = solo.h && solo.h.MATS;
      if (!soloMats) { mismatched++; problems.push('data/solo/' + slug + '.json is missing h.MATS'); }
      else {
        const haveSolo = JSON.stringify(soloMats, Object.keys(soloMats).sort());
        if (want !== haveSolo) { mismatched++; problems.push('data/solo/' + slug + '.json h.MATS is out of date with the TABLE'); }
      }
    }
  }

  if (!problems.length) {
    console.log('gen-mats: ' + slugs.length + ' payloads match the table.');
    return 0;
  }
  console.error('gen-mats: ' + problems.length + ' problem(s)');
  for (const p of problems.slice(0, 10)) console.error('  ' + p);
  if (problems.length > 10) console.error('  … and ' + (problems.length - 10) + ' more');
  console.error('  (run: node tools/gen-mats.js --write)');
  return 1;
}

if (require.main === module) process.exit(main());

module.exports = { TABLE, buildMats, render, slugs };

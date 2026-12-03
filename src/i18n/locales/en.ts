// English: the source of truth. Every other locale must have exactly these keys
// (the type checker and tests/i18n.test.ts both enforce it).
//
// Rules for translators:
// - keep {n} / {name} placeholders and <b>…</b> tags exactly as they are
// - keep the arrows ↖ ↗ ↙ ↘ — they are the button labels
// - plural messages are objects keyed by CLDR plural category (one, few, many, other…);
//   give every category your language uses
export const en = {
  // HUD
  "hud.height": "height",
  "hud.best": "best",
  "hud.danger": "danger",
  "hud.safe": "safe",
  "pad.none": "void",

  // main menu
  "menu.play": "Play",
  "menu.skins": "Skins",
  "menu.how": "How to play",
  "menu.settings": "Settings",
  "menu.best": { one: "Best <b>{n}</b> step", other: "Best <b>{n}</b> steps" },
  "menu.first": "Climb as high as you can",

  // the interactive tutorial (How to play)
  "tut.step": "Step {n} of {total}",
  "tut.climb": "Climb",
  "tut.climbTask": "Climb up to the glowing tile",
  "tut.drop": "Drop",
  "tut.dropTask": "Drop back down to the glowing tile",
  "tut.air": "Air jump",
  "tut.airTask": "Jump into the gap, then <b>tap again mid-air</b> to clear it",
  "tut.back": "Back-hop",
  "tut.backTask": "Press up, <b>away from the stairs</b>, to hop two steps back down",
  "tut.fall": "Falling",
  "tut.fallTask": "Step onto the cracked tile. Falling is fine: only falling <b>past the red line</b> ends a run",
  "tut.done": "Nice!",
  "tut.next": "Next",
  "tut.close": "Close",
  "tut.tap": "TAP {a}",

  // settings
  "set.title": "Settings",
  "set.sfx": "Sound effects",
  "set.music": "Music",
  "set.musicSub": "follows the danger as you climb",
  "set.groupSound": "Sound",
  "set.groupGeneral": "General",
  "set.vib": "Vibration",
  "set.vibSub": "a light tick when you tap",
  "set.undo": "can't be undone",
  "set.lang": "Language",
  "set.langAuto": "Device language",
  "set.tuning": "Tuning panel",
  "set.tuningSub": "shows the ⚙ button during play",
  "set.privacy": "Ad privacy choices",
  "set.privacySub": "change how ads use your data",
  "set.open": "Open",
  "set.policy": "Privacy policy",
  "set.terms": "Terms of use",
  "set.best": "Best height",
  "set.bestSteps": { one: "{n} step", other: "{n} steps" },
  "set.bestNone": "none yet",
  "set.reset": "Reset",
  "set.resetArm": "Tap again",
  "set.resetDone": "Done",
  "common.back": "Back",

  // pause
  "pause.title": "Paused",
  "pause.resume": "Resume",
  "pause.restart": "Restart",
  "common.menu": "Main menu",

  // skins
  "skins.title": "Skins",
  "skins.count": "<b>{n}</b> of {total} unlocked",
  "skins.selected": "Selected",
  "skins.wear": "Tap to wear",
  "skins.reach": "Reach {n}",
  "skins.goal.frag": "Break tiles",
  "skins.goal.bats": "Dodge bats",
  "skins.goal.rockets": "Ride rockets",
  "skins.goal.steps": "Total steps",
  "skins.unknown": "???",
  "skins.special": "Special skin · one ad",
  "skins.watch": "Watch",
  "skins.watchTime": "~30 seconds",
  "skins.adNone": "Not available right now",
  "skin.classic": "Classic",
  "skin.shades": "Shades",
  "skin.grape": "Grape",
  "skin.ghost": "Ghost",
  "skin.robot": "Robot",
  "skin.gold": "Gold",
  "skin.galaxy": "Galaxy",
  "skin.rainbow": "Rainbow",
  "skin.diamond": "Diamond",
  "skin.cow": "Cow",

  // death, revive, results
  "death.fell": "Fell",
  "death.caught": "Caught",
  "death.spiked": "Spiked",
  "revive.title": "Keep climbing?",
  "revive.close": "Only <b>{n} {u}</b> from your best",
  "revive.ahead": "New best this run. Keep it going!",
  "revive.free": "Revive",
  "revive.ad": "▶ Watch ad to revive",
  "revive.no": "No thanks",
  "revive.hint": "You'll be back on the last fork you passed.",
  "over.unit": { one: "step", other: "steps" },
  "over.newBest": "New best",
  "over.best": "Best <b>{n}</b>",
  "over.toBeat": "Best <b>{b}</b> · {n} to beat it",
  "over.newBestBy": "New best · +{n}",
  "over.next": "Next skin",
  "over.newSkins": { one: "New skin: {names}", other: "New skins: {names}" },
  "over.again": "Again",

  // toasts
  "toast.skin": "New skin unlocked: <b>{name}</b>",
  "toast.airJump": "Nice! <b>Double jump</b> learned",

  // the air-jump lesson, drawn on the canvas (plain text: no tags)
  "lesson.title": "DOUBLE JUMP",
  "lesson.sub": "{a} then {a} again mid-air",
  "lesson.again": "TAP {a} AGAIN!",
} as const;

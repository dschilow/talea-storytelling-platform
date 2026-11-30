/**
 * Assemble the S1E9 seeds of both Originals series (Friday 2026-12-11): texts written by
 * Claude, counter-read and revised by GPT-6.2 Sol (Codex subscription, final grade at least 8),
 * plus scene-specific FLUX direction.
 *
 *   bun run scripts/library/prepare-s1e9.ts            # reads docs/talea-originals/2026-12-11/<key>.lektoriert.txt
 *   bun run scripts/library/prepare-s1e9.ts --from v2  # reads <key>.v2.txt instead (pictures before the final edit)
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { parseChapters } from "../../backend/story/library/engine";
import type { EpisodeSeed, ImageSlot } from "../../backend/story/library/types";

const root = resolve(import.meta.dir, "../..");
const docs = join(root, "docs/talea-originals/2026-12-11");
const fromAt = process.argv.indexOf("--from");
const suffix = fromAt > 0 ? process.argv[fromAt + 1] : "lektoriert";
/** Falls back to the edited text when a series has no file with the requested suffix. */
const read = (key: string) => {
  const wanted = join(docs, `${key}.${suffix}.txt`);
  return parseChapters(readFileSync(existsSync(wanted) ? wanted : join(docs, `${key}.lektoriert.txt`), "utf8"));
};
const publishAt = "2026-12-11T14:00:00.000Z";
type Boxes = Record<string, number[]>;
const slot = (url: string, sceneEn: string, characterIds: string[], boxes: Boxes, afterParagraph?: number, outfits?: Record<string, string>): ImageSlot => ({
  url, sceneEn, characterIds, ...(afterParagraph === undefined ? {} : { afterParagraph }), ...(outfits ? { outfits } : {}), boxes,
});
/** Paragraph index of the first paragraph matching the anchor; a picture sits after it. */
function place(text: string, phrase: RegExp): number {
  const paragraphs = text.split(/\n\n/);
  const match = paragraphs.findIndex((p) => phrase.test(p));
  if (match < 0) throw new Error(`Bildanker fehlt: ${phrase}`);
  return Math.max(2, Math.min(paragraphs.length - 3, match));
}

// ---------- Bruno, der Flunkerfisch: S1E9 „Bruno wird still“ ----------
const b = "/library/series/bruno-der-flunkerfisch/s1e9";
const hat = "a tall black top hat far too big for him, slipping down to his eyebrows, with only a tiny silver fish stitched on its band";
const matsShow = { mats: `${hat}, an old black grown-up's shirt worn open like a magician's coat over his orange dinosaur T-shirt, its long sleeves rolled up three times, blue shorts over striped leggings, one sock slipping down` };
const matsShowBare = { mats: "an old black grown-up's shirt worn open like a magician's coat over his orange dinosaur T-shirt, its long sleeves rolled up three times, blue shorts over striped leggings, one sock slipping down" };
const matsNight = { mats: `${hat}, blue-and-white striped pyjamas, barefoot` };
const ellaNight = { ella: "8-year-old girl, shoulder-length dark brown hair loose, freckles, round glasses with red frames, green pyjamas with white dots, barefoot" };
const room = "Cozy apartment living room in the afternoon, a sofa, plain walls, a wooden kitchen chair standing right beside a wooden shelf by the window, and on the shelf one single round fish tank with a tiny stone castle";
const roomEvening = "Apartment living room in the evening, dark except for one small warm lamp above a round fish tank with a tiny stone castle on a wooden shelf by the window, plain walls";
const sofaSide = "Cozy apartment living room in the afternoon seen toward the door, a sofa, a patterned rug, plain walls, an open living-room door";
const fishOnce = "There is only one fish tank and only one goldfish in the whole picture; the fish stays inside the water of its round tank";
const brunoCh = read("bruno");
const bruno: EpisodeSeed = {
  seriesId: "bruno-der-flunkerfisch", season: 1, episode: 9, bibleVersion: 2, publishAt,
  title: "Bruno wird still",
  summary: "Seit seinem Geburtstag übt Mats einen Zaubertrick, nur für Bruno. Doch Bruno findet ihn peinlich. Da sagt Mats vor dem Glas: „Unserem Bruno ist alles egal!“ Plötzlich ist Bruno wirklich alles egal. Die Flocken, seine Burg, sogar Kater Kaiser. Und vielleicht auch sein großes Geheimnis.",
  guests: [],
  cover: slot(`${b}/cover.webp`, `${room}. [kater-kaiser] sits on the shelf right beside the round tank and holds one front paw up above the open water. Inside the tank [bruno] floats at the very front with a single fish flake lying on his head like a tiny cap and yawns hugely, completely unimpressed. In the foreground [mats] has just flung a red playing card high across the room, his arm still stretched out, mouth open in a shout; the big cat's eyes follow the fluttering card. Only one boy and only one cat in the whole picture. Exactly these three figures, each once. ${fishOnce}`, ["kater-kaiser", "bruno", "mats"],
    { mats: [300, 20, 1000, 420], "kater-kaiser": [80, 520, 650, 820], bruno: [250, 720, 620, 980] }, undefined, matsShowBare),
  chapters: brunoCh.map((c, i) => ({ ...c, images: i === 0 ? [
    slot(`${b}/ch1.webp`, `${room}. [mats] stands in front of the shelf like a stage magician and bareheaded, proudly pulls a red playing card out of the one single big black top hat he holds upside down in one hand, while a second edge of the card still peeks out of his rolled-up sleeve. [ella] sits on the sofa and claps with a kind, slightly worried smile. In the tank on the shelf [bruno] watches with narrowed grumpy eyes. Only one boy and only one girl in the whole picture. Exactly these three figures, each once. ${fishOnce}`, ["mats", "ella", "bruno"],
      { ella: [330, 20, 1000, 330], mats: [250, 360, 1000, 680], bruno: [150, 700, 520, 970] }, place(c.text, /klatschte trotzdem/), matsShowBare),
    slot(`${b}/ch1-2.webp`, `Close view of a wooden shelf by the window with one round water-filled fish tank. Inside, [bruno] floats in front of his tiny stone castle with a bored, flat look like someone waiting for a bus, a single fish flake lying on top of his head like a tiny cap; more flakes lie on the castle towers like snow. [ella] stands beside the shelf holding a small tin of fish food, her head tilted, puzzled. Exactly these two figures, each once. ${fishOnce}`, ["bruno", "ella"],
      { ella: [250, 20, 1000, 420], bruno: [200, 450, 800, 960] }, place(c.text, /auf den Bus warten/)),
  ] : i === 1 ? [
    slot(`${b}/ch2.webp`, `${room}. [mats] leans very close to the round tank and whispers with one hand cupped at his mouth. In the tank [bruno] floats in front of his tiny stone castle and does not hide, utterly bored, a fish flake on his head. [ella] stands beside them and firmly closes a small red notebook with both hands, shaking her head. Only one boy and only one girl in the whole picture. Exactly these three figures, each once. ${fishOnce}`, ["mats", "bruno", "ella"],
      { ella: [300, 20, 1000, 330], mats: [280, 350, 1000, 640], bruno: [200, 660, 640, 970] }, place(c.text, /So will ich's nicht wissen/), matsShowBare),
    slot(`${b}/ch2-2.webp`, `${sofaSide}. [kater-kaiser] lands on the rug with a red playing card held in his mouth, chin raised high with royal pride, eyes half-closed. [frau-grimmbach] bends down to lift him up, her small black notebook in her other hand, lips pressed together in offended disbelief. Only one cat and only one woman in the whole picture. Exactly these two figures, each once`, ["kater-kaiser", "frau-grimmbach"],
      { "frau-grimmbach": [40, 80, 1000, 520], "kater-kaiser": [520, 480, 1000, 900] }, place(c.text, /die ganze Zeit fangen wollen/)),
  ] : [
    slot(`${b}/ch3.webp`, `${roomEvening}. It is bedtime: both children are dressed only in their long-sleeved pyjamas. [mats], dressed in blue-and-white striped pyjamas with long sleeves and long trousers, stands in front of the shelf wearing the big top hat, a dinosaur sock tucked under its brim at the back, and pulls a red playing card out of the hat while looking his sister straight in the eyes. [ella], dressed in green pyjamas with white dots, stands opposite him, mouth wide open in amazement. In the tank [bruno] has come halfway out from behind his tiny stone castle and watches with one approving eye. Only one boy and only one girl in the whole picture. Exactly these three figures, each once. ${fishOnce}`, ["mats", "ella", "bruno"],
      { ella: [300, 20, 1000, 330], mats: [250, 350, 1000, 660], bruno: [180, 690, 600, 970] }, place(c.text, /wann du sie reingesteckt hast/), { ...matsNight, ...ellaNight }),
    slot(`${b}/ch3-2.webp`, `${roomEvening}. [bruno] has swum right up to the front of his round tank and faces the two children through the glass, serious and dignified. [ella] in pyjamas kneels in front of the shelf with a small red notebook open on her knees and looks from the notebook to the fish, eyes wide. [mats] in pyjamas sits cross-legged beside her, his mouth open in astonishment, a red playing card slipping from his fingers; the big top hat lies on the floor beside him. Nobody looks at the viewer. Only one boy and only one girl in the whole picture. Exactly these three figures, each once. ${fishOnce}`, ["bruno", "ella", "mats"],
      { mats: [450, 20, 1000, 330], ella: [420, 330, 1000, 620], bruno: [150, 650, 600, 970] }, place(c.text, /Ich war der Große Brunello/), { mats: "blue-and-white striped pyjamas, barefoot", ...ellaNight }),
  ] })),
  collectible: { type: "flunker_card", title: "Flunker-Karte Nr. 9", imageUrl: `${b}/cover.webp`, fields: [
    { label: "Flunkerei", value: "„Unserem Bruno ist alles egal!“" },
    { label: "Wer flunkert", value: "Mats" },
    { label: "Was wörtlich passiert", value: "Bruno ist wirklich alles egal: die Extra-Flocken, seine Burg („Das ist ein Stein“) und sogar Kater Kaiser. Er gähnt ihn nur an." },
    { label: "Die Wahrheit", value: "Bruno ist nicht alles egal. Mats war sauer, weil Bruno seinen Kartentrick blöd fand, und wollte etwas Gemeines sagen." },
    { label: "Mutmoment", value: "Den Zauber früh beenden, obwohl Bruno sich noch nicht entschuldigt hat. Und danach warten können." },
  ] },
  teaser: "Nächsten Freitag: Es klingelt. Vor der Tür steht der Mann mit dem Fischhut. Er weiß, wer Bruno früher war. Und er weiß, wie Bruno es wieder werden könnte.",
  canonFactsAdded: [],
};

// ---------- Die Monster-Müllabfuhr: S1E9 „Jonas erste Solo-Schicht“ ----------
const m = "/library/series/die-monster-muellabfuhr/s1e9";
const schattenschreck = {
  id: "schattenschreck",
  name: "Der Schattenschreck",
  role: "Vergessene Schattenspielfiguren aus dem Schaufenster des alten Waschsalons; neuer Laternenanzünder der Monster-Pension",
  visualProfileEn: "a small friendly bundle of old shadow-theatre puppets, all completely flat like paper cut-outs, seen from the side in profile, cut from thin brown cardboard with windows of colored see-through paper, each one held up from below on its own thin wooden stick with no feet and no legs touching the ground: a little boat with a glowing red paper sail, a white goose in profile with an orange beak and one blue eye, a small tree with pointed twigs, a short picket fence, a round yellow sun and a full round pale moon; flat cut-out shapes, only the goose has an eye, the boat has no face",
  referenceUrl: `${m}/schattenschreck.webp`,
};
const sinaPlain = "a grown-up woman in her late thirties with adult proportions and height, curly black hair tied up, warm brown skin, a green cardigan over a white top, dark trousers";
const sina = { "mama-sina": `${sinaPlain}, and a tiny faded orange child's high-visibility vest knotted loosely around her shoulders like a scarf` };
const jonaNight = { jona: "7-year-old boy, short curly black hair, warm brown skin, an oversized orange high-visibility vest with reflective stripes worn over blue striped pyjamas, yellow rubber boots" };
const jonaPyjamas = { jona: "7-year-old boy, short curly black hair, warm brown skin, blue striped pyjamas, barefoot" };
const omaHome = { "oma-hilde": "a grandmother around 68, a tall grown-up woman with adult height, short spiky grey hair with one purple streak, a black leather jacket with patches over striped pyjamas, thick woolly socks" };
const kitchen = "Small cozy kitchen at night lit by a warm ceiling lamp, a wooden kitchen bench, a table, an old radio set on the windowsill, plain walls";
const library = "Children's section of a public library at night, low wooden bookshelves, picture books lying open all over the floor, a low reading stage with an armchair at the back, a big window to the street, plain walls without any letters or posters";
const libraryDark = `${library}; the room is dark except for soft warm yellow light falling in through the big window from two small truck lamps outside`;
const monsterCh = read("monster");
const monster: EpisodeSeed = {
  seriesId: "die-monster-muellabfuhr", season: 1, episode: 9, bibleVersion: 2, publishAt,
  title: "Jonas erste Solo-Schicht",
  summary: "Oma hat sich den Fuß verknackst. Heute Nacht fährt Mama Gertrud, Oma hilft nur per Funk, und Jona leitet den Einsatz. In der Stadtbücherei kriecht ein riesiger Schatten mit Krallen und Zähnen über die Wände. Mehr Licht macht alles schlimmer. Was hilft gegen einen Schattenschreck? Und was liegt in der Kiste, die er so gut bewacht?",
  guests: [schattenschreck],
  cover: slot(`${m}/cover.webp`, `${libraryDark}. The whole scene is seen from the side like a stage, and a white bedsheet hanging straight down from top to bottom in the very middle divides the picture into a left half and a right half. Left half: the big night window with warm yellow light, and between the window and the sheet [jona] in his orange vest kneels low and holds a small flat cardboard boat puppet on a stick close to the sheet, telling a story with a shaky but brave face. Right half, on the other side of the sheet: [mama-sina] sits cross-legged on a round reading rug facing the sheet as the only audience and watches the glowing sheet in wonder; on the sheet she sees the colorful shadow picture of a little boat with a bright red sail. On top of a bookshelf [flusi] holds the upper corner of the sheet with both stubby arms. Only one boy and only one woman in the whole picture. Exactly these three figures, each once`, ["jona", "mama-sina", "flusi"],
    { jona: [380, 40, 1000, 400], flusi: [0, 380, 220, 560], "mama-sina": [380, 620, 1000, 960] }, undefined, { ...jonaNight, ...sina }),
  chapters: monsterCh.map((c, i) => ({ ...c, images: i === 0 ? [
    slot(`${m}/ch1.webp`, `${kitchen}. [oma-hilde] sits on the kitchen bench with her right foot raised on a cushion on a chair, a clear plastic bag of frozen green peas lying on her ankle, and hands a small black walkie-talkie to [jona], who takes it with both hands, wide-eyed. [mama-sina] stands behind them, arms folded, one eyebrow raised. Exactly these three figures, each once`, ["oma-hilde", "jona", "mama-sina"],
      { "oma-hilde": [200, 20, 1000, 420], jona: [420, 420, 1000, 640], "mama-sina": [60, 660, 1000, 940] }, place(c.text, /Du rufst, ich hör zu/), { ...omaHome, ...jonaPyjamas, ...sina }),
    slot(`${m}/ch1-2.webp`, `${library}, lit only by one cold white flashlight beam. On the wall above the bookshelves rises one huge jagged black shadow with spikes like claws and a wide mouth full of pointed zigzag teeth, reaching up to the ceiling. [jona] in his orange vest stands frozen in front of it, counting on his fingers, with [flusi] trembling on his shoulder. [mama-sina] beside him holds the flashlight. Exactly these three figures, each once, and the one big shadow on the wall`, ["jona", "flusi", "mama-sina"],
      { "mama-sina": [120, 40, 1000, 330], jona: [400, 360, 1000, 620], flusi: [400, 470, 560, 600] }, place(c.text, /Riesengroß/), { ...jonaNight, ...sina }),
  ] : i === 1 ? [
    slot(`${m}/ch2.webp`, `${library}, now lit by harsh cold white ceiling tubes. On every wall there is a sharp spiky black shadow, five of them, and picture books tumble from the shelves. [jona] in his orange vest raises both hands and shouts with a frightened face. [mama-sina] stands by the light switch near the door with her hand already on it. Exactly these two figures, each once`, ["jona", "mama-sina"],
      { jona: [380, 60, 1000, 400], "mama-sina": [150, 640, 1000, 900] }, place(c.text, /Mein Fehler/), { ...jonaNight, ...sina }),
    slot(`${m}/ch2-2.webp`, `${libraryDark}. [jona] in his orange vest stands facing the big window and holds up a small flat brown cardboard boat puppet on a thin stick against the warm light coming in from outside; the light shines through its sail of red see-through paper from behind, so the sail glows bright red like a cherry candy. He stares at it in surprise. [mama-sina] crouches beside him and looks at the glowing sail too. Only one boy and only one woman in the whole picture. Exactly these two figures, each once`, ["jona", "mama-sina"],
      { "mama-sina": [180, 80, 1000, 460], jona: [420, 420, 1000, 820] }, place(c.text, /Ein kleines Boot, ganz deutlich/), { ...jonaNight, ...sina }),
  ] : [
    slot(`${m}/ch3.webp`, `${libraryDark}. An old flat open wooden box stands on the floor. In it lie [schattenschreck], flat on top of each other; only the white goose puppet stands upright at the edge of the box and pushes an old long iron key with a round enamel tag toward [jona] with its beak; the tag shows a small picture of a washing machine with a star in its round window. [jona] in his orange vest kneels in front of the box and reaches for the key in wonder, with [flusi] on his shoulder. [mama-sina] kneels beside him. Exactly these figures, each once`, ["schattenschreck", "jona", "flusi", "mama-sina"],
      { "mama-sina": [150, 20, 1000, 300], jona: [380, 300, 1000, 560], flusi: [380, 420, 540, 560], schattenschreck: [500, 600, 1000, 980] }, place(c.text, /schob ihn Jona hin/), { ...jonaNight, ...sina }),
    slot(`${m}/ch3-2.webp`, `${kitchen}. [oma-hilde] sits on the kitchen bench with her foot up on a cushion and very gently blows the dust off a flat white cardboard goose puppet on a stick, her cheeks puffed. [jona] in pyjamas sits at the table beside her with a thick ring binder open in front of him and a pencil in his hand, smiling. Exactly these two figures, each once`, ["oma-hilde", "jona"],
      { "oma-hilde": [150, 40, 1000, 520], jona: [380, 540, 1000, 940] }, place(c.text, /Papier kriegt Puste/), { ...omaHome, ...jonaPyjamas }),
  ] })),
  collectible: { type: "monster_profile", title: "Monster-Steckbrief Nr. 9", imageUrl: `${m}/schattenschreck.webp`, fields: [
    { label: "Name", value: "Der Schattenschreck" },
    { label: "Ursprung", value: "Vergessene Schattenspielfiguren aus dem Schaufenster vom alten Waschsalon" },
    { label: "Schwäche", value: "Warmes Licht von hinten: Dann sieht man, wer sie sind" },
    { label: "Fangtrick", value: "Ein Laken, Gertruds Standlicht und ein rotes Boot. Jona erzählt die Geschichte." },
    { label: "Job in der Pension", value: "Laternenanzünder: macht abends die Laterne an und spielt Schattentheater" },
  ] },
  teaser: "Nächste Woche: Jona schließt den alten Waschsalon auf. Drinnen brummt es tief. Und dort drinnen hat jemand sehr, sehr lange gewartet.",
  canonFactsAdded: [],
};

const factsPath = join(docs, "kanon.json");
const facts = existsSync(factsPath) ? (JSON.parse(readFileSync(factsPath, "utf8")) as Record<string, string[]>) : { bruno: [], monster: [] };
bruno.canonFactsAdded = facts.bruno;
monster.canonFactsAdded = facts.monster;
for (const episode of [bruno, monster]) {
  for (const chapter of episode.chapters) chapter.image = chapter.images![0];
  const path = join(root, `backend/story/library/seed/episodes/${episode.seriesId}.s1e9.json`);
  writeFileSync(path, JSON.stringify(episode, null, 2) + "\n");
  console.log(`${episode.title}: ${episode.chapters.map((c) => c.text.split(/\s+/).length).join(" + ")} Wörter; Bildpositionen ${episode.chapters.map((c) => `${c.images!.map((s) => s.afterParagraph).join("/")} von ${c.text.split(/\n\n/).length}`).join(", ")}`);
}

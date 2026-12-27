/**
 * Episodes 1 and 2 of both series came with one picture per chapter, all later ones with two. This adds the missing
 * twelve slots to the seed (texts stay untouched); draw them with
 *
 *   bun run scripts/library/prepare-second-pictures.ts
 *   bun --env-file=.env.local run scripts/library/generate-seed-images.ts --only scenes [--via openrouter]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { EpisodeSeed, ImageSlot } from '../../backend/story/library/types';

const SEED = join(import.meta.dir, '..', '..', 'backend', 'story', 'library', 'seed', 'episodes');
type Slot = Omit<ImageSlot, 'url'> & { afterParagraph: number };
const SLOTS: Record<string, Slot[]> = {
  'bruno-der-flunkerfisch.s1e1': [
    { afterParagraph: 22, characterIds: ['ella', 'mats', 'bruno'], boxes: { mats: [330, 20, 1000, 290], ella: [180, 270, 1000, 540], bruno: [260, 620, 620, 930] },
      sceneEn: "Small apartment living room at dusk, warm lamplight, a low shelf by the window with one round fish tank on it, a wicker laundry basket below. Inside the tank [bruno] swims an offended lap around a tiny stone castle, mouth open in the middle of a grumpy complaint, one fin on his hip. [mats] and [ella] stand pressed close together in side view in front of the shelf, noses almost touching the glass: Mats' mouth hangs wide open, Ella holds on to her red glasses with one hand, eyes round with surprise. Both look at the talking fish" },
    { afterParagraph: 23, characterIds: ['hugo', 'mats', 'ella'], boxes: { hugo: [100, 20, 800, 560], mats: [280, 580, 1000, 780], ella: [180, 780, 1000, 990] },
      sceneEn: "Living room seen from low down on the rug. A miniature toy-sized puppy, shaggy and brown with floppy ears, stands right beside Mats' blue sock, shorter than the sock itself, one tiny speck on the big rug, and barks bravely up at the sofa. On top of the little sofa [hugo], the huge shaggy dog as big as a pony, cowers in panic: mouth tightly closed, ears pressed flat, eyes wide with fear and fixed on the puppy, all paws pulled up under his body, his snout pushed behind one small cushion that hides only his nose. Beside the sofa [mats] grabs his own hair with both hands and stares down at the tiny puppy; [ella] next to him pushes up her glasses and lets out a deep sigh" },
    { afterParagraph: 30, characterIds: ['mats', 'bruno'], boxes: { mats: [120, 30, 1000, 480], bruno: [260, 500, 720, 880] },
      sceneEn: "Very close view of the shelf by the window in warm evening light. [mats] in profile on the left presses his nose flat against the outside of the round fish tank, eyes half closed, smiling happily. Inside the water [bruno] presses his fish mouth against exactly the same spot of the glass, his brows still grumpy, his eyes soft. A few last sparkles of glitter dust float in the lamplight of the cozy blurred living room behind them" },
  ],
  'bruno-der-flunkerfisch.s1e2': [
    { afterParagraph: 29, characterIds: ['ella', 'mats', 'mama-brandt'], boxes: { mats: [350, 20, 1000, 300], ella: [250, 330, 1000, 620], 'mama-brandt': [120, 660, 1000, 980] },
      sceneEn: "Small old ice-cream parlour on an autumn afternoon, golden light through the big window, plain bare cream-coloured walls, a round marble table. [ella] sits in the middle behind a glass bowl with three scoops of ice cream, one of them bright blue, sticks out her bright blue tongue and squints down at its tip, delighted. [mats] beside her points at the blue tongue and doubles over with laughter, a dab of ice cream on his nose. [mama-brandt] across the table lowers her cup and laughs along, looking at Ella" },
    { afterParagraph: 29, characterIds: ['ella', 'bruno'], outfits: { ella: 'light striped pajamas, barefoot, with her red glasses' }, boxes: { ella: [180, 60, 1000, 470], bruno: [240, 560, 620, 860] },
      sceneEn: "Dark living room at night, cool blue moonlight falls through the window onto a shelf with one round fish tank. Inside the tank [bruno] sleeps, floating slightly tilted beside a tiny stone castle, eyes open but empty, a few small bubbles rising from his mumbling mouth. [ella] has crept up on tiptoe, one hand on the shelf, bends her ear close to the glass and listens, eyebrows raised. On the floor under the shelf stands a closed shoe box with one thick book lying on top" },
    { afterParagraph: 21, characterIds: ['frau-grimmbach', 'kater-kaiser', 'mats', 'ella'], boxes: { mats: [330, 20, 1000, 240], ella: [230, 240, 1000, 450], 'frau-grimmbach': [40, 500, 1000, 780], 'kater-kaiser': [330, 700, 780, 980] },
      sceneEn: "Bright apartment hallway in the morning. [frau-grimmbach] marches towards the open front door on the right in side view, back very straight, chin up, and carries [kater-kaiser] in her arms. The fat tomcat scowls straight ahead with narrowed eyes and the corners of his mouth pulled down, deeply offended, his head held high; his long tail hangs down and a wooden clothespin with one small golden bell pinches its tip. On the left [mats] and [ella] watch them leave from the living room doorway: Mats presses both hands over his mouth to hold back his laughter, Ella peeks out beside him, relieved" },
  ],
  'die-monster-muellabfuhr.s1e1': [
    { afterParagraph: 27, characterIds: ['gertrud', 'jona', 'oma-hilde', 'flusi'], outfits: { jona: 'a much too big orange safety vest down to his knees over his blue hoodie, striped pajama trousers and yellow rubber boots' }, boxes: { jona: [380, 30, 1000, 250], gertrud: [120, 270, 920, 780], 'oma-hilde': [180, 790, 1000, 990], flusi: [100, 440, 330, 600] },
      sceneEn: "Depot yard at night under a big moon, a long row of sleeping grey garbage trucks far in the background. In the middle [gertrud], the small purple truck, looks down at the boy with her big round headlights like offended eyes, one of them just winking. [jona] stands in front of her in side view, shoulders pulled up, both hands folded, and looks up at her apologetically. [flusi] sits on Gertrud's roof and giggles. [oma-hilde] leans against the truck's side on the right, arms crossed, and grins at Jona" },
    { afterParagraph: 11, characterIds: ['oma-hilde', 'socken-schnueffler', 'jona', 'flusi'], boxes: { 'oma-hilde': [120, 20, 1000, 330], 'socken-schnueffler': [200, 360, 850, 680], jona: [400, 700, 1000, 920], flusi: [60, 820, 300, 990] },
      sceneEn: "Child's bedroom at night, moonlight, socks hanging from the lamp and the shelves like garlands. [oma-hilde] has leapt forward in the middle of the room, a round metal bin held out in both arms, and catches nothing but air. Right beside her [socken-schnueffler] bursts apart into a whirl of dozens of single colorful socks flying in all directions, only its long striped sock snout and its two button eyes still together in the middle of the whirl. [jona] ducks under the flying socks with his arms over his head and a sock on his hair. [flusi] clings to a high shelf and stares down, startled" },
    { afterParagraph: 19, characterIds: ['socken-schnueffler', 'jona', 'flusi', 'oma-hilde'], boxes: { 'socken-schnueffler': [240, 30, 900, 400], jona: [350, 420, 1000, 660], flusi: [620, 650, 900, 790], 'oma-hilde': [80, 780, 1000, 990] },
      sceneEn: "Cozy vaulted guest room for monsters at night, warm lamp, a wooden tub full of soap foam at the back. [socken-schnueffler] sits on top of a huge mountain of colorful socks, bends down and lays one single sock into [jona]'s open hands with its long striped snout. [jona] kneels in front of the mountain in side view and looks up at the creature, touched, one foot bare. [flusi] sits beside him and watches the sock. [oma-hilde] stands behind them, a thick folder under her arm, and smiles at the two" },
  ],
  'die-monster-muellabfuhr.s1e2': [
    { afterParagraph: 19, characterIds: ['jona', 'oma-hilde', 'flusi'], outfits: { jona: 'his orange safety vest down to his knees over striped pajamas, yellow rubber boots' }, boxes: { 'oma-hilde': [80, 30, 1000, 300], jona: [330, 330, 1000, 560], flusi: [700, 210, 960, 370] },
      sceneEn: "Fourth floor landing of an old apartment house at night, warm light falls out of an open apartment door on the right. In the doorway a tired father in a bathrobe leans on the frame and yawns with his mouth wide open, his glasses slipping to the tip of his nose. In front of him [jona] is caught by the yawn and yawns just as widely, one hand on its way to his mouth, eyes surprised at himself. [oma-hilde] behind him, a round metal bin under one arm, presses her lips tightly together and puffs up her cheeks so as not to yawn too. [flusi] sits at Jona's boots and rubs one eye" },
    { afterParagraph: 19, characterIds: ['jona', 'gaehnmonster', 'oma-hilde'], outfits: { jona: 'his orange safety vest down to his knees over striped pajamas, yellow rubber boots' }, boxes: { gaehnmonster: [20, 480, 400, 860], jona: [450, 300, 1000, 580], 'oma-hilde': [330, 20, 1000, 290] },
      sceneEn: "Dark child's bedroom at night seen from low on the floor, a flashlight lying on the rug throws warm light upwards. High up under the ceiling, on the flat top of a tall wardrobe, [gaehnmonster] lies like a big soft cushion and hangs its head over the edge to listen, heavy eyes just falling shut, nightcap dangling down. Below, in front of the closed wardrobe doors, [jona] kneels on the rug in side view and turns the little key of an old wooden music box with one small yellow moon on top. [oma-hilde] crouches behind Jona, one hand on his shoulder, and looks up at the drowsy monster, amazed" },
    { afterParagraph: 22, characterIds: ['gaehnmonster', 'socken-schnueffler', 'jona', 'oma-hilde'], outfits: { jona: 'his orange safety vest down to his knees over striped pajamas, yellow rubber boots' }, boxes: { gaehnmonster: [120, 60, 620, 380], 'socken-schnueffler': [380, 330, 920, 680], jona: [400, 740, 900, 860], 'oma-hilde': [250, 850, 900, 990] },
      sceneEn: "Cozy vaulted guest room for monsters at night, one warm lamp, a wooden tub with soap foam on the side. [socken-schnueffler] lies exhausted on a big mountain of colorful socks, button eyes half closed. [gaehnmonster] floats right beside it and gently pulls a soft blanket up to its long striped sock snout, looking at it tenderly. In the doorway far at the back [jona] and [oma-hilde] lean against each other and watch the two monsters, smiling" },
  ],
};

for (const [file, slots] of Object.entries(SLOTS)) {
  const path = join(SEED, `${file}.json`);
  const episode = JSON.parse(readFileSync(path, 'utf8')) as EpisodeSeed;
  const [slug, key] = file.split('.');
  episode.chapters.forEach((chapter, index) => {
    const first = chapter.images?.[0] && !/-2\.webp$/.test(chapter.images[0].url || '') ? chapter.images[0] : chapter.images?.find((image) => !/-2\.webp$/.test(image.url || '')) ?? chapter.image!;
    const second: ImageSlot = { url: `/library/series/${slug}/${key}/ch${index + 1}-2.webp`, ...slots[index] };
    chapter.images = [first, second].sort((a, b) => (a.afterParagraph ?? 0) - (b.afterParagraph ?? 0));
    chapter.image = chapter.images[0];
  });
  if (file === 'die-monster-muellabfuhr.s1e2' && !episode.guests.some((guest) => guest.id === 'socken-schnueffler')) {
    const later = JSON.parse(readFileSync(join(SEED, 'die-monster-muellabfuhr.s1e3.json'), 'utf8')) as EpisodeSeed;
    episode.guests.push(later.guests.find((guest) => guest.id === 'socken-schnueffler')!);
  }
  writeFileSync(path, `${JSON.stringify(episode, null, 2)}\n`);
  console.log(`${file}: ${episode.chapters.map((chapter) => chapter.images!.map((image) => image.afterParagraph).join('+')).join(' | ')}`);
}

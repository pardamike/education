# The cast

Every animal the game plans to include, who it is, and where its 3D model comes from. Every animal except the player gives one lesson (sixteen lessons in all; see [Lessons](#lessons)).

Each one tells the player three things about itself before its lesson: its name, how to say it, and what it eats.

## Status

- **In the game**: walking around the world today.
- **To build**: no free model matches the style, so it will be made from one we have (see [Where the models come from](#where-the-models-come-from)). Nothing is waiting at the moment: every animal on the list is in the game.

## Land dinosaurs

| Animal | Say it | Eats | Character and home | Lesson | Model | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Tyrannosaurus rex | tie-RAN-uh-SORE-us rex | meat | The player: a toddler T. rex | None (the player) | Quaternius T-Rex | In the game |
| Triceratops | try-SAIR-uh-tops | plants | Meadow | Find the letter | Quaternius Triceratops | In the game |
| Stegosaurus | STEG-uh-SORE-us | plants | Meadow, to the north | Find the number | Quaternius Stegosaurus | In the game |
| Apatosaurus | uh-PAT-uh-SORE-us | plants | By the pond. Too big to turn round, so it stands still | What comes next? | Quaternius Apatosaurus | In the game |
| Parasaurolophus | pair-uh-sore-OL-uh-fus | plants | Meadow, east side | Count the eggs | Quaternius Parasaurolophus | In the game |
| Velociraptor | veh-LOSS-ih-RAP-tor | meat | Meadow, west side. About the size of a turkey | Find the key | Quaternius Velociraptor | In the game |
| Brachiosaurus | BRAK-ee-uh-SORE-us | plants | The tallest animal in the meadow, at its west edge. Too big to turn round, so it stands still | Letter sounds | Apatosaurus, reshaped: body tipped back, longer front legs, neck held high | In the game |
| Giganotosaurus | jy-GAN-toe-SORE-us | meat | The biggest meat-eater. East side of the meadow | Bigger or smaller? | T-Rex, reshaped: longer head and arms, with a ridge of spines added down the neck and back | In the game |
| Allosaurus | AL-uh-SORE-us | meat | West side of the meadow, by the trees | First sounds | T-Rex, reshaped: slimmer, longer arms, with brow horns added | In the game |
| Spinosaurus | SPY-nuh-SORE-us | fish | Old and cranky. Lives in a rocky inlet on the beach | How many now? | T-Rex, reshaped: long snout, bigger arms, longer teeth, slimmed body, angry brows, with a sail added along the back | In the game |
| Dilophosaurus | dy-loaf-uh-SORE-us | meat | South side of the meadow | Type it | Velociraptor, with a bigger head and twin head crests added | In the game |
| Ankylosaurus | Ankelo-saw-rus | plants | Middle of the meadow | What comes next in the pattern? | Stegosaurus, stretched wide and low, its plates shrunk to flat armour, with studs, side spikes, head horns and a tail club added | In the game |
| Microraptor | MY-kroh-RAP-tor | meat | A flock of seven by the trees on the east side. Crow-sized, with four wings and blue-black feathers | ABC hunt | Velociraptor, tiny, with wing feathers and a tail fan added | In the game |

## Not dinosaurs (and the game says so)

| Animal | Say it | Eats | What it is | Character and home | Lesson | Model | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Quetzalcoatlus | KWET-zul-koh-AT-lus | meat | Flying reptile, as tall as a giraffe | Glides over the sea. When the player wades out and stops underneath, it comes down and hovers in front of him, flapping, to be met | Write your name | Converted from a public-domain pterosaur, with a longer neck | In the game |
| Pterodactyl | TAIR-uh-DAK-til | fish | Flying reptile. Its full name is Pterodactylus | Circles over the beach. When the player stops underneath, it comes down and hovers in front of him, flapping, to be met | What rhymes? | Converted from a public-domain pterosaur | In the game |
| Mosasaurus | MOH-zuh-SORE-us | fish | Sea reptile | A little scary: long jaws full of teeth. Patrols the east side of the deep water. When the player stops near it, it swims up and settles facing him, to be met | Two-letter sounds | Built in code (`src/renderer/src/world/SeaReptile.ts`) | In the game |
| Plesiosaurus | PLEE-zee-uh-SORE-us | fish | Sea reptile with a long neck and four flippers | Gentle and curious. Patrols the west side of the deep water. When the player stops near it, it swims up and settles facing him, to be met | Pop the bubble | Built in code, in the same file | In the game |

The game says the Giganotosaurus "jy-GAN-toe-SORE-us" (long i, as in "giant") because that is how the game's author says it. Published sources say it differently, with a hard G: [Wikipedia](https://en.wikipedia.org/wiki/Giganotosaurus) gives GIG-ə-NOH-tə-SOR-əs and the [Natural History Museum](https://www.nhm.ac.uk/discover/dino-directory/giganotosaurus.html) gives gig-an-OH-toe-SORE-us.

## Lessons

Sixteen lessons, one for each animal. Every lesson has exactly five levels, in each animal's `dino.json`, and game level N plays level N of every lesson. A visit is a round of three questions (the ABC hunt has one question for each hidden letter). Everything is spoken, because the player cannot read yet. A wrong answer is never punished: the animal asks again, and after two wrong answers the right one glows.

| Game | Teacher | What the player does | Levels 1 to 5 |
| --- | --- | --- | --- |
| Find the letter | Triceratops | Hears a letter and taps it among two others | S A T P; S A T P I N M D; S A T P I N M D G O C K E U R H; all 26 capitals; S A T P I N M D G O C K E U R H as small letters matched to a big capital |
| Find the number | Stegosaurus | Find a spoken number on two tiles, count spots arranged in rows of five, then find a different number on three tiles | 1–4, 1–6, 0–10, 11–15, then 11–20. Zero is always spoken when it is the target. |
| Count the eggs | Parasaurolophus | Count together, match a number to one of three nests, then count a larger nest to hatch a baby. The player can still tap for help. | 1–4, 2–6, 4–7, 6–10, then 9–14 eggs |
| What comes next? | Apatosaurus | Sees the letters before a letter on small cards, with an empty card for the next one, and finds that letter among two others | The next letter is B to E; B to H; I to P; Q to Z; B to Z (never A, which has nothing before it) |
| Find the key | Velociraptor | Hears a letter or number and presses it on the real keyboard, shown as a picture of one. A wrong key is named and asked again, and the right key glows after two | S A T P; S A T P I N M D; those and G O C K E U R H; all 26 letters; the digits 0 to 9 |
| Type it | Dilophosaurus | Types a whole word, or a number, letter by letter on the real keyboard. The word's picture is on a card, with a faint slot for each letter. A wrong key shakes and is asked again, and the right key glows after two | Four words (cat, dog, sun, hat); eight three-letter words such as cat and bug; eight more such as fox and bus; all sixteen words; the numbers 10 to 20 |
| How many now? | Spinosaurus | Watch fish arrive or be eaten and choose how many remain. Both operations appear in each round. Tap the remaining fish for counting help. | Up to 4, 5, then 6 fish. Level 4 adds within 8 and subtracts within 7. Level 5 adds within 10 and subtracts within 8. |
| First sounds | Allosaurus | Sees the picture of a word and hears it, then picks the letter it starts with among two others. C and K are never offered together. At the last two levels it sounds out a three-letter word instead: the letter sounds play one by one while each letter lights up, and he picks the picture of the word out of three | Words starting with s a t p; with s a t p n m d; with g o c k e u r h b f l; sounding out seven three-letter words; sounding out fourteen |
| ABC hunt | Microraptors | Follows the flock to a hiding place, where a big letter with googly eyes peeks out from behind a tree or rock, and clicks it. The flock hops with joy, then runs on to the next. The player cannot walk during the hunt; the cross on the letter strip ends it early. After about 8 seconds the letter steps out and glows | A to E; F to J; K to O; P to T; U to Z |
| Letter sounds | Brachiosaurus | Hears "What letter makes this sound?" and then a recorded letter sound, and picks the letter among two others. Each tile shows the capital and small letter together, like Ss. C and K are never offered together. The speaker button plays the sound again | S A T P; S A T P I N M D; G O C K E U R H; B F L J Q V W X Y Z; all 26 letters |
| Bigger or smaller? | Giganotosaurus | Alternate between finding larger and smaller pictures or groups with more and fewer objects. | Two very different sizes, two closer sizes, three sizes, groups up to 5 with clear differences, then groups up to 10 with closer counts |
| What comes next in the pattern? | Ankylosaurus | Complete a repeating row of plates. Each turn changes the length or pattern and the answer. | AB colors, AB shapes, AAB and ABB colors, a mix including ABC, then both colors and shapes in ABC, AABB and ABBC |
| What rhymes? | Pterodactyl | Sees and hears a word, hears each picture named in turn while it lights up, and taps the one that rhymes. After a right answer the two words are said together | Two pictures to pick from, with four easy rhyme families (cat, hat, bat; dog, frog, log; fox, box; moon, spoon); two pictures, with nine families; three pictures; three pictures, one of them starting with the same sound as the word; three pictures, with six new families such as goat, boat, coat and bear, pear, chair |
| Two-letter sounds | Mosasaurus | Choose a letter pair by sound and find different pictures whose spoken names start with that sound. | Focus on sh, ch and wh in turn. Level 4 mixes all three. Level 5 moves from pictures to letters and back, with competing sounds on every turn. |
| Pop the bubble | Plesiosaurus | Watches bubbles float up, each with a coloured shape inside, and pops the one that is asked for | Red, blue or yellow circles, 2 bubbles; six colours, 3 bubbles; orange circles, squares and triangles; six shapes (circle, square, triangle, star, heart, rectangle); colour and shape together, such as "the blue square" |
| Write your name | Quetzalcoatlus | Find the first letter, fill a gap and type the name once. One-letter names get a counting turn. Names without a supported letter use the spoken practice word DINO. | The next key glows immediately, after one error, then after two. The whole name becomes faint in level 4 and hidden in level 5. |

The pictures on cards (a cat, a dog, a bus, a ship, a whale) are pictures on a card, not things in the dinosaurs' world, so they may show anything. The same goes for the fish in How many now?

Each visit is a round of three questions. The number ranges follow the US Common Core kindergarten standards and the sound order follows the UK "Letters and Sounds" programme: [Common Core kindergarten maths](https://ospi.k12.wa.us/sites/default/files/2022-12/mathstandards_kindergarten.pdf), [Letters and Sounds](https://assets.publishing.service.gov.uk/media/5a7aa7b6e5274a34770e630c/Letters_and_Sounds_-_DFES-00281-2007.pdf).

Every animal gives a lesson, the swimmers and the fliers too: a swimmer swims up to him under water and settles facing him, and a flier comes down and hovers in front of him, and then the meeting is the same as on land.

## Levels, the scoreboard and winning

The game has 5 levels. In each level the player visits all sixteen animals and finishes each one's lesson, which at level N is level N of that lesson, so the first level is very easy and each one after it is a small step harder. Each finished question is saved at once, so leaving in the middle and coming back carries on at the next one.

Down the right edge of the screen is a scoreboard: a small picture of every animal, with a tick on each one whose lesson is finished at this level, and the level number beside a little volcano. Touching a picture says the animal's name. An animal that is finished says "You already finished my lesson!" and names the nearest animal that is not, whose picture then pulses on the scoreboard.

When the last animal is finished, the animal says "You visited everyone! Look at the volcano!", and a volcano erupts and its smoke writes the next level ("Level 2" and so on) while the animal says it aloud. Every animal is then unfinished again, at the new level.

Finishing level 5 wins the game. The volcanoes erupt in turn, sparks and falling leaves fill the air, the animals jump and the fliers circle overhead. Then a win screen stays up with two big buttons: play again (this player starts over at level 1) or change player. There is no free play after winning.

**The eggs.** Every dinosaur hatched from an egg, but for most kinds no eggs have been found. None are known for Parasaurolophus itself, as far as we could find, so the game borrows from Hypacrosaurus, a close relative (both are duck-bills of the hollow-crested group, the lambeosaurines) whose nests, eggs and hatchlings were found in 1987. Its eggs were roughly spherical, about 24 by 18.5 cm, so the eggs in the lesson are drawn nearly round. Their cream colour and speckles are a guess. The egg lesson went to the Parasaurolophus and not the Stegosaurus for this reason: we could find no confirmed Stegosaurus eggs at all.

Sources: [Wikipedia on Hypacrosaurus](https://en.wikipedia.org/wiki/Hypacrosaurus), [Wikipedia on Parasaurolophus](https://en.wikipedia.org/wiki/Parasaurolophus).

## Places

- **Meadow and forest**: in the game. The round meadow where the player starts, covered in ferns, with horsetails round the pond. See [Land plants](#land-plants).
- **Beach with a rocky inlet**: in the game, along the north side of the meadow. The Spinosaurus stands in a pool in the inlet.
- **The sea**: in the game. The T. rex wades down the beach, then the sea floor drops away to a deep underwater world where he swims along just above the bottom, blowing bubbles. The Mosasaurus and the Plesiosaurus live down there. See [Sea life](#sea-life) for what grows and swims around them.
- **Volcanoes**: in the game. They rise out of the sea all along the horizon, some smoking, some running with lava, some erupting.
- **The sky**: in the game. The two fliers circle over the beach and the sea, flapping and gliding. They never land: the model they are made from only has flying animations.

## Sea life

Everything in the underwater scenery lived in the seas of the dinosaurs' time, alongside the Mosasaurus in the Late Cretaceous. It is all built in code (`src/renderer/src/world/seabed.ts`).

| In the game | What it is |
| --- | --- |
| Seagrass meadows | The oldest known seagrass fossils are Late Cretaceous |
| Sea lilies | Crinoids: animals that look like flowers on stalks |
| Rudist reefs | Clams shaped like ice-cream cones, standing on their points. They built the reefs of this era |
| Platter clams | Inoceramid clams, which lay flat on the mud and grew up to two metres across |
| Coral heads | Stony corals |
| Sea urchins | Spiny, as now |
| Ammonites | Relatives of squid in shells, both coiled and straight (baculites). Empty shells lie on the sand too |
| Shoals of fish | Bony fish, the Mosasaurus's usual meal |

There is no kelp, on purpose. Kelp forests look right to us but the earliest secure kelp fossils are about 32 million years old, more than 30 million years after the last dinosaurs.

The Plesiosaurus is the one animal down here from a different time: it lived in the Early Jurassic, long before the Mosasaurus. Its long-necked relatives were still around in the Late Cretaceous, Elasmosaurus among them, so the shape belongs in this sea even though the name is older. The land cast mixes Jurassic and Cretaceous animals in the same way.

Animals from the same seas that would make good additions: the giant turtle Archelon, the big predatory fish Xiphactinus, and the toothed diving bird Hesperornis.

Sources: [Berkeley News on the age of kelp](https://news.berkeley.edu/2024/01/15/pacific-kelp-forests-are-far-older-than-we-thought/), [Utrecht University on Late Cretaceous seagrass](https://research-portal.uu.nl/en/publications/seagrass-stems-with-attached-roots-from-the-type-area-of-the-maas/), [Kansas Geological Survey on the Niobrara Chalk's inoceramids, crinoids and rudists](https://www.kgs.ku.edu/Publications/Bulletins/225/05_bios.html), [American Museum of Natural History on the Western Interior Seaway](https://www.amnh.org/research/paleontology/invertebrate-paleontology/western-interior-seaway), [Britannica on Cretaceous ammonites](https://www.britannica.com/science/Cretaceous-Period/Paleoclimate), Wikipedia on [Plesiosaurus](https://www.wikipedia.org/wiki/Plesiosaurus) and [Elasmosaurus](https://www.wikipedia.org/wiki/Elasmosaurus).

## Land plants

There is no grass, on purpose. Grasses were rare in the dinosaurs' time and did not form grasslands until long afterwards; ferns were the ground cover instead. So the meadow is mossy ground covered in ferns, with horsetails in the damp ground round the pond. The trees are conifers and cycads, the main trees of the era, with some broad-leaved ones. Flowering plants, small flowers and broad-leaved trees alike, only arrived in the Cretaceous. It is all built in code (`src/renderer/src/world/scenery.ts`).

Sources: [University of Maryland, GEOL 104, on Mesozoic ground cover](https://www.geol.umd.edu/~tholtz/G104/lectures/104angio.html), [Smithsonian Magazine on how the dinosaurs' world looked](https://www.smithsonianmag.com/science-nature/five-ways-the-world-of-the-dinosaurs-looked-different-from-ours-beyond-the-presence-of-the-terrible-lizards-180989521/), [Enchanted Learning on the plants dinosaurs ate](https://www.enchantedlearning.com/subjects/dinosaurs/plants/).

## Where the models come from

The first six animals come from one free, public-domain set by Quaternius (see [CREDITS.md](CREDITS.md)). They match each other, come with skeletons and animations, and can be committed to this public repo.

A search in November 2026 found no free set that matches them for the other ten. What exists is a scattering of one-off models in clashing styles, many of them unanimated, and many uploaded by people who do not appear to be the original authors. Store-bought packs cannot be used at all, because their licences forbid putting the files in a public repo.

So the rest are built from what we have, which also keeps the whole cast in one style:

- **Reshape**: start from the closest model in the set and change it when it loads: new colours, different proportions, a different stance, longer teeth or spikes, a slimmer or broader body, and extra parts made in code (a sail, horns, crests, armour, a tail club, feathers) pinned to its skeleton so they move with it. The animal keeps the walk and idle animations of the model it started from.
- **Convert**: the two fliers start from a public-domain animated pterosaur on OpenGameArt ([Low Spec Pterosaur](https://opengameart.org/content/low-spec-pterosaur)). It ships as a Blender file, so it was converted with Blender to the format the game loads, keeping its two flying animations and leaving out its texture. The game paints its body, wings, crest and beak itself (`src/renderer/src/world/Flier.ts`).
- **Build in code**: the Mosasaurus and the Plesiosaurus have nothing to start from. A swimming body is the simplest shape to build and animate in code: one smooth skin stretched over a row of cross-sections from tail to snout, bent by a chain of bones, with flippers growing out of its sides.

The Spinosaurus was the first one made this way, and its settings file (`content/dinos/spinosaurus/dino.json`) is the example to copy.

The honest limit of reshaping: a Giganotosaurus made from a T. rex will have the right size, colour and head shape, but keeps the T. rex's two-fingered hands. These are friendly cartoon versions, not museum models.

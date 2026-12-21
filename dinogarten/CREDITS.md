# Credits

## Dinosaur models

The dinosaur models and their animations are by [Quaternius](https://quaternius.com), released into the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Thank you!

| File | Model | Downloaded from |
| --- | --- | --- |
| `content/player/model.glb` | T-Rex | https://poly.pizza/m/UYtneO5FpF |
| `content/dinos/triceratops/model.glb` | Triceratops | https://poly.pizza/m/IGvrUqGrRM |
| `content/dinos/stegosaurus/model.glb` | Stegosaurus | https://poly.pizza/m/eFcNbOlpvl |
| `content/dinos/apatosaurus/model.glb` | Apatosaurus | https://poly.pizza/m/fvo0x8Zk3z |
| `content/dinos/parasaurolophus/model.glb` | Parasaurolophus | https://poly.pizza/m/KeeQrrouRK |
| `content/dinos/velociraptor/model.glb` | Velociraptor | https://poly.pizza/m/cnlGH2UcDd |
| `content/dinos/spinosaurus/model.glb` | T-Rex (the same file as the player; the game reshapes it) | https://poly.pizza/m/UYtneO5FpF |
| `content/dinos/giganotosaurus/model.glb` | T-Rex (the same file again) | https://poly.pizza/m/UYtneO5FpF |
| `content/dinos/allosaurus/model.glb` | T-Rex (the same file again) | https://poly.pizza/m/UYtneO5FpF |
| `content/dinos/dilophosaurus/model.glb` | Velociraptor (the same file as the Velociraptor's) | https://poly.pizza/m/cnlGH2UcDd |
| `content/dinos/brachiosaurus/model.glb` | Apatosaurus (the same file as the Apatosaurus's) | https://poly.pizza/m/fvo0x8Zk3z |
| `content/dinos/ankylosaurus/model.glb` | Stegosaurus (the same file as the Stegosaurus's) | https://poly.pizza/m/eFcNbOlpvl |
| `content/dinos/microraptor/model.glb` | Velociraptor (the same file as the Velociraptor's) | https://poly.pizza/m/cnlGH2UcDd |

The model files are used unchanged. Their colours, cartoon eyes, proportions, stance, rounded shapes, smooth shading and any extra horns, crests, sails and armour are applied by the game when it loads them.

That is the whole set. The animals still to come are built from these; the full planned cast is in [DINOSAURS.md](DINOSAURS.md).

## Flying reptiles

The Pterodactyl and the Quetzalcoatlus are both made from [Low Spec Pterosaur](https://opengameart.org/content/low-spec-pterosaur) by pistachio on OpenGameArt, released into the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Thank you!

That model ships as a Blender file. `content/dinos/pterodactyl/model.glb` and `content/dinos/quetzalcoatlus/model.glb` are the same conversion of it, made with Blender, keeping the model, its skeleton and its two flying animations and leaving out its texture. The game paints and reshapes it when it loads.

## Voices

The dinosaurs' voices are computer speech, made with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) by hexgrad, an open text-to-speech model released under the Apache 2.0 licence. Thank you! The tool that makes them is in `tools/voices`.

## Letter sounds

The sounds of the letters in the sounding-out levels of First sounds and in Letter sounds (`content/sounds/a.ogg` to `z.ogg`, and the pair sounds `sh.ogg`, `ch.ogg` and `wh.ogg`) are human recordings from the open-source game [Feed the Monster](https://github.com/curiouslearning/FeedTheMonsterJS) by Curious Learning. Its [README](https://github.com/curiouslearning/FeedTheMonsterJS/blob/0402066372c3968c1775cb66a91465890d98693e/README.md) says "including the audio and graphical content which is licensed under CC-BY". Thank you! They are the files in `lang/english/audios`, at commit `0402066372c3968c1775cb66a91465890d98693e` (Q is the `qu.mp3` recording; the pairs are `sh.mp3`, `ch.mp3` and `wh.mp3`). We changed them by converting them to mono Ogg Opus and adjusting their volume: one small change for every letter, and a further rise for the few that were recorded very quietly (f, s, z, h, c and t, and the pairs sh, ch and wh). The tool that does it is `tools/voices/sounds.mjs`.

## Word pictures

The pictures on the cards of the Type it, First sounds, Bigger or smaller?, Two-letter sounds and What rhymes? lessons are [Twemoji](https://github.com/jdecked/twemoji) graphics, maintained by Jason Sofonia and Justine De Caires (originally by Twitter), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Thank you! They are used unchanged, one file for each word, in `content/pictures/`. The fish in the How many now? lesson is one too, and so are the volcano and the other pictures that only some lessons use:

| Word | Twemoji file |
| --- | --- |
| `cat.svg` | `assets/svg/1f431.svg` |
| `dog.svg` | `assets/svg/1f436.svg` |
| `sun.svg` | `assets/svg/2600.svg` |
| `egg.svg` | `assets/svg/1f95a.svg` |
| `pig.svg` | `assets/svg/1f437.svg` |
| `hat.svg` | `assets/svg/1f3a9.svg` |
| `bug.svg` | `assets/svg/1f41b.svg` |
| `bed.svg` | `assets/svg/1f6cf.svg` |
| `fox.svg` | `assets/svg/1f98a.svg` |
| `hen.svg` | `assets/svg/1f414.svg` |
| `ant.svg` | `assets/svg/1f41c.svg` |
| `bat.svg` | `assets/svg/1f987.svg` |
| `cup.svg` | `assets/svg/1f964.svg` |
| `box.svg` | `assets/svg/1f4e6.svg` |
| `van.svg` | `assets/svg/1f690.svg` |
| `bus.svg` | `assets/svg/1f68c.svg` |
| `fish.svg` | `assets/svg/1f41f.svg` |
| `sock.svg` | `assets/svg/1f9e6.svg` |
| `apple.svg` | `assets/svg/1f34e.svg` |
| `tent.svg` | `assets/svg/26fa.svg` |
| `tiger.svg` | `assets/svg/1f42f.svg` |
| `pizza.svg` | `assets/svg/1f355.svg` |
| `nest.svg` | `assets/svg/1faba.svg` |
| `nose.svg` | `assets/svg/1f443.svg` |
| `moon.svg` | `assets/svg/1f319.svg` |
| `mouse.svg` | `assets/svg/1f42d.svg` |
| `duck.svg` | `assets/svg/1f986.svg` |
| `goat.svg` | `assets/svg/1f410.svg` |
| `octopus.svg` | `assets/svg/1f419.svg` |
| `cow.svg` | `assets/svg/1f404.svg` |
| `key.svg` | `assets/svg/1f511.svg` |
| `kite.svg` | `assets/svg/1fa81.svg` |
| `elephant.svg` | `assets/svg/1f418.svg` |
| `umbrella.svg` | `assets/svg/2602.svg` |
| `rabbit.svg` | `assets/svg/1f430.svg` |
| `lion.svg` | `assets/svg/1f981.svg` |
| `leaf.svg` | `assets/svg/1f343.svg` |
| `rock.svg` | `assets/svg/1faa8.svg` |
| `bone.svg` | `assets/svg/1f9b4.svg` |
| `shell.svg` | `assets/svg/1f41a.svg` |
| `volcano.svg` | `assets/svg/1f30b.svg` |
| `sheep.svg` | `assets/svg/1f411.svg` |
| `ship.svg` | `assets/svg/1f6a2.svg` |
| `shoe.svg` | `assets/svg/1f45f.svg` |
| `chair.svg` | `assets/svg/1fa91.svg` |
| `cheese.svg` | `assets/svg/1f9c0.svg` |
| `cherry.svg` | `assets/svg/1f352.svg` |
| `chick.svg` | `assets/svg/1f424.svg` |
| `whale.svg` | `assets/svg/1f433.svg` |
| `wheel.svg` | `assets/svg/1f6de.svg` |
| `frog.svg` | `assets/svg/1f438.svg` |
| `log.svg` | `assets/svg/1fab5.svg` |
| `spoon.svg` | `assets/svg/1f944.svg` |
| `bee.svg` | `assets/svg/1f41d.svg` |
| `tree.svg` | `assets/svg/1f333.svg` |
| `star.svg` | `assets/svg/2b50.svg` |
| `car.svg` | `assets/svg/1f697.svg` |
| `truck.svg` | `assets/svg/1f69a.svg` |
| `bell.svg` | `assets/svg/1f514.svg` |
| `rose.svg` | `assets/svg/1f339.svg` |
| `boat.svg` | `assets/svg/26f5.svg` |
| `coat.svg` | `assets/svg/1f9e5.svg` |
| `bear.svg` | `assets/svg/1f43b.svg` |
| `pear.svg` | `assets/svg/1f350.svg` |
| `house.svg` | `assets/svg/1f3e0.svg` |
| `snake.svg` | `assets/svg/1f40d.svg` |
| `cake.svg` | `assets/svg/1f382.svg` |
| `clock.svg` | `assets/svg/23f0.svg` |

## Sea reptiles

The Mosasaurus and the Plesiosaurus have no model files. Their bodies, heads, flippers and tails are built by the game's own code.

## Scenery

The trees, rocks, pond, beach, sea, sea life, mountains and volcanoes are generated by the game's own code.

## Website

The homepage and offline guide use original AI-generated illustrations based on Dinogarten’s characters. The activity images are screenshots from the game. The hatchling comes from the game’s player picker. The website serves Fredoka and Nunito locally under the SIL Open Font License, with license files in the site's fonts folder.

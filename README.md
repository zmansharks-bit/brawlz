# Brawlz · Arena of Nations

A real-time 1v1 stickman fighting game that runs in the browser. Ten heroes from ten countries meet in a Roman arena. Play a friend online with a room code, fight the CPU, or play a six-chapter story for every hero.

There is nothing to install and no build step: the game is one HTML page, one stylesheet and one script. Every fighter, weapon, flag and arena is drawn in code on a canvas, and the music is made in code with Web Audio. The fight and crowd sounds are short public domain recordings, with sounds made in code behind them. The repository holds no image files.

Play it: https://zmansharks-bit.github.io/brawlz/

## Modes

| Mode | What it is |
| --- | --- |
| **Play: Duel a Friend** | Pick a hero and create a room. Send your friend the 4-character room code or the invite link (`?room=CODE`). Best of 3: first to 2 rounds wins. Type a name and your friend sees it. The game remembers your record against each friend and shows it before every fight. **Random hero** gives you a surprise hero, revealed when the fight starts. |
| **Play: Party** | One link for the whole group. **King of the Hill:** the winner stays on, the loser goes to the back of the line. **Spectate:** the same two keep fighting and the rest watch. |
| **Play: Quick Play** | Fight the computer on Easy, Normal or Hard. Choose the opponent or leave it on Random. |
| **Story** | Six chapters for each hero, with scenes before and after every fight. The fifth chapter is the hero's rival and the sixth is the final. Progress is saved in the browser. |
| **Tutorial** | Opens three choices. Basics: seven short steps, then one round against an Easy opponent with half their health. Advanced: everything else every hero can do, from throws to combos, parries and executions. It remembers where you stopped. Heroes: only what the picked hero does differently: their trick, their special and their own way to fill the gauge. |
| **Play: Training Grounds** | A practice dummy that gets its health back after your combo. Make it stand, block, attack or fight back, fill the special gauge, and practise executions. `Space` resets the room, and the dummy can walk back to the middle by itself. Also under Heroes. |
| **Heroes** | The roster by faction, with each hero's playstyle, move list and tips. |

There are 21 maps: the colosseum, the harbour, the forum, an Egyptian outpost and a northern fort at different hours, and one each for Japan, Scotland, Norway, Greece, Switzerland, England, Canada, Spain and Mexico. Pick one before a CPU match or when you create a room, or leave it on Random.

Win a match with a throw close to the wall and the loser goes over it. After a loss, the win screen says what hurt you most.

Every hero has a second colour. Win that hero's story to unlock it.

On every visit a short intro trailer plays after the loading screen. Skip it with the Skip button, Esc, Enter or Space. It can be replayed from Options with "Watch intro".

## Controls

| Action | Keyboard |
| --- | --- |
| Move | `←` `→` |
| Dash | tap `←` or `→` twice |
| Jump (hold for twice the height) | `↑` |
| Crouch | `↓` |
| Light attack | `A` (press again to continue the chain) |
| Heavy attack | `S` |
| Step-in hit | toward + `A` |
| Step-back hit | away + `A` |
| Low poke | `↓` + `A` |
| Charge | toward + `S` |
| Hero trick (different for every hero) | away + `S` |
| Launcher | `↓` + `S` |
| Air attacks | `↑` then `A` or `S` |
| Air grab (Grapplers only) | `↑` then `D` |
| Grab | `D` |
| Feint (Shinobi and Matador only) | `D` during the wind-up of `S` |
| Combo | land `A`, then `S`, then dash at them and go on with `A` |
| More chains | mix `A` and `S`, different for every hero |
| Long grab (Highlander, Berserker, Reveler, Enforcer) | `D` while your chain glows red |
| Special (when the gauge is full) | `W` |
| Drink (Reveler, when the gauge is not full) | `W` |
| Block | hold the arrow that points away from your opponent |

On phones and tablets a touch pad appears: a floating stick on the left, Light, Heavy and Grab on the right, and Special on its own above them. Push the stick up to jump (hold it for a high jump) and flick it twice to one side to dash. Fights are played in landscape; on phones the menus also work upright.

## How fights work

- **Block** by holding away from your opponent. **Overhead** attacks must be blocked standing, **low** attacks crouching, and **high** attacks can be ducked.
- **Arrows change attacks.** Hold toward, away or down when you press `A` or `S`. After a block, `A` and `S` give the plain attack while you keep holding away; let go and press away again for the away move.
- **Hero tricks:** away + `S`.
  - Shinobi: flips over you and cuts from behind. Block the other way.
  - Medjay: cannot be hit while the air ripples, then cuts back in. Wait and block.
  - Highlander: takes one hit and answers with a bigger one. Grab him, or block.
  - Berserker: throws an axe on a cord, pulls you in and stuns you for one light. Duck, block or jump.
  - Matador: holds out a cape. Hit it and he cuts you, grab him and he cannot break free. It also catches shots, and their damage is added to his next cape cut.
  - Fool somebody three times, with a feint or the cape, and the Matador goes into a bull rage: six seconds of much faster attacks.
  - Enforcer, Reveler, David, Calavera and Centurion: a puck, an amphora, a stone from a sling, a dart, and archers in the crowd.
- **The Highlander's raised sword:** hold `S` and he keeps the claymore up behind his shoulder for as long as you hold it. He can walk both ways with it and cannot block. `A` is a quick kick that staggers, `D` is a run into a long throw, and letting go of `S` is a red swing. Down lowers the sword. Holding `S` after a heavy that touched does the same. Against it: hit him at once. If you are late, duck or jump the throw, block the kick, and dash or jump the red swing.
- **The Shinobi's straw double:** `W` without a full gauge leaves a straw dummy in his clothes, and he slips back behind it. It stands for 3.5 seconds, and he can set one every 7. Hit it, with a weapon or a shot from any distance, and he comes out of the smoke behind you and stabs you in the back for 15. `W` again while it stands takes him to it, and it bursts. Walk past it, or hit him while he sets it up.
- **The Shinobi's smoke bomb:** his special makes him invisible to the other player for 6 seconds, even while he swings. Only a small trail of sand at his feet gives him away. Two attacks that land do extra damage and end it. Or he can grab: two more shinobi stab you and leave their swords in, which costs a little more health for 6 seconds. Duck or jump the grab, because you cannot break free of it. Any hit ends the smoke at once.
- **The Reveler's party:** `W` without a full gauge is a drink from his jar. It takes half a second, any hit stops it, and the jar needs 3 to 4 seconds before the next one. Drinks and hits fill his wine bar. When it is full it is party time for 6 seconds: he glows, walks faster, hits a little harder and lunges further, light hits do not stop his heavies, and a dash at you rolls past and ends behind you. Hit him while he drinks. When he glows, keep away, and after a roll block the other way.
- **The Calavera's ghost:** his special calls a ghost with 20 health that fights in front of him for 7 seconds. While it is out, every `A` or `S` from range is a dart from him and a blow from the ghost. It copies the arrow you hold, too. You can jump over it, or dash through it once it has been out for a second, but anyone who gets too close to him is shoved back, every 2 seconds at most. Hit it until it is gone and he is on his own. A grab or a parry takes half its health. `W` again while it is out lights a fuse: the ghost stops striking and creeps toward you, and 3 seconds later it blows up for 25. A ring on the sand shows how far. Dash away, dash through it, block it for 8, or beat the ghost first and nothing happens.
- **Charge:** toward + `S`. If it is blocked, you still move first.
- **The Berserker's fury:** below 70, 45 and 22 percent health his swings come out faster and faster. From far off, away + `S` throws one of his axes: duck or block it. It stays in the sand until he walks over it, and with one axe his blows do a fifth less. Closer in, away + `S` is still the hook.
- **The Medjay's suns:** every swing that lands leaves a sun on you, up to three. They go out after seven seconds without a hit. With three, his dash at you goes right through and sets them off. He crouches first: block, parry or jump it, and he stands there for a moment. A heavy that lands and then the dash is a combo.
- **The Centurion's shield:** hold `W` without a full gauge and he walks behind a big shield. Every blow or shot it stops is an order, up to three, and they last seven seconds. `A` or `S` behind the shield is a shove, and each order adds a man with a spear: more reach, more damage, and three knock you down. Hitting back does not stop the spears. Block it and it is your turn. Do not feed the shield: grab him, hit him low, get behind him or use a red attack. His arm gets tired, and then he stands there open.
- **The Enforcer and the walls:** his shove (toward + `S`) and his Body Check send you sliding. If you hit a wall you bounce back to him, open for one light chain, once a combo. His puck comes back off the walls twice, and any swing of his that meets it on the way back sends it at you faster and harder, up to three times. Jump it, block it low from either side, or hit it away.
- **David in the air:** he can jump a second time up there and sling up to three stones before he lands. If his air `A` touches you, he hops off you.
- **Perfect parry:** tap away once, just before the hit. It stuns them just long enough for one light, not for a heavy or a grab.
- **Combos:** if a light lands, the heavy or launcher after it lands too, twice a combo. `A` with each arrow fits in once. After a heavy you can dash at them once and go on. In the air up to 4 hits connect. Later hits do less damage.
- **Chains:** every hero has four or five of their own, made of plain `A` and `S` presses. `A`, `A`, `A` works for everybody. Some start with a heavy; those only go on if the last blow touched, hit or block. The Moves screen lists them.
- **Feints:** only the Shinobi and the Matador have them. `D` during the wind-up of a heavy calls it off. Then `D` again grabs at once and `↓` + `A` goes low at once. A feinted low that lands can be followed with `A`.
- **The Matador's bull:** `W` without a full gauge and he whistles for a bull. It runs across the arena from behind him, does 10 damage and stuns. Jump it, dash through it or block it. Hit it and it runs away. Ten seconds between bulls.
- **The Berserker's Gull Catcher:** `W` without a full gauge throws an axe up at a slant. It only catches somebody in the air, and slams them down in front of him.
- **Two more answers to a jump:** the Highlander swings his sword up from the sand with `W` without a full gauge. The Centurion sends a spear up when he presses `A` behind his raised shield while they are in the air. Both knock a jumper away.
- **Double jump:** David and the Shinobi can jump again in the air, and hop off somebody they hit with an air `A`.
- **Air chain:** an air `A` that hits somebody off the ground keeps you both up there. `A`, `A`, and the third `A` knocks them away. `S` slams them down at any point. Grapplers can press `D` to ride them down and are back on their feet first. After a launcher, `A` leaps up after them. The last hit always ends the juggle.
- **Missed slams:** a heavy that comes down on the sand and hits nothing sticks there for a third of a second longer. Punish it.
- **Red attacks** cannot be blocked or parried. The attacker glows, then flashes red while a ring closes in: jump or dash, you have half a second. The Highlander, the Berserker, the Reveler and the Enforcer end their heavy chains with one. David ends `A`, `A`, `S` with one: he runs in, slides under your legs and slings a stone into your back. The Berserker's and the Reveler's roars and the Centurion's catapult are red too.
- **The long grab:** while one of the first four glows red at the end of a chain, `D` drops the swing and he runs in to grab from far away. Blocking and crouching do not help. Jump it, or press `D` early to break free. If he misses, hit him.
- **Markers:** one dark arrow is a light attack, two amber arrows a heavy.
- **Rings on the sand** show where the Centurion's arrows or catapult stone will land. Step out of an amber ring or block. Jump or dash out of a red one.
- **Grabs** beat a standing block. They are high, so crouching ducks them. Press `D` early to break free. After a grab, press `D` to strike or hold `←` / `→` to throw. Grapplers can also catch a jumping opponent: `D` in the air.
- **Launcher:** `↓` + `S` pops the opponent into the air. Keep pressing `A` to juggle: they float at first and fall faster with every hit. It is the only attack that launches, and it recovers slowly, so a launcher that misses or is blocked can be punished.
- **Special:** hits given, taken and blocked fill the gauge, faster the more hurt you are. Each class fills it quicker with its own kind of hit: Ranged with shots, Heavy Hitters with heavies, Grapplers with grabs, Skirmishers with follow-up hits, Brawlers by hitting back after a block. A full gauge unlocks the hero's special, which opens with a cut-in. Pressed right after `S` or toward + `S` lands, it connects.
- **Signature feat:** every hero has a feat of their own (for example, three hits with the crowd's arrows or catapult for the Centurion). Doing it three times fills the special gauge at once.
- **Execution:** win a round with a heavy attack and the loser is left open for a finisher with `D` or `↓` + `D`. Every hero has two of their own. The second one opens when you win chapter III of that hero's story; Training always has both.
- **Bare hands:** win a round with a grab and it becomes a finisher of its own, the same two for every hero. `D` or a throw forward is Nailed Down, a throw back is Laundry Day. Next to the wall a throw still sends them over it. To practise them, switch Executions on in Training.
- **Win screen:** when a match ends, the winner does their own victory move and you choose Rematch, Change hero or Main menu. Nothing restarts by itself.

## Heroes

| Hero | Country | Weapon | Faction | Style |
| --- | --- | --- | --- | --- |
| Highlander | Scotland | Claymore | Heavy Hitters | Bruiser |
| Enforcer | Canada | Hockey Stick | Heavy Hitters | Wall bully |
| Berserker | Norway | Twin Hand Axes | Grapplers | Fury |
| Reveler | Greece | Cestus (bound fists) | Grapplers | Drunk bar fighter |
| Centurion | Italy | Gladius | Brawlers | Tactician |
| David | Judea | Sling | Ranged | Slinger |
| Calavera | Mexico | Darts and Club | Ranged | Ghost caller |
| Shinobi | Japan | Twin Ninjato | Skirmishers | Tricks and rushdown |
| Medjay | Egypt | Khopesh | Skirmishers | Hit and run |
| Matador | Spain | Sword and Cape | Brawlers | Counter fighter |

Factions share a perk:

- **Heavy Hitters:** slow on their feet, the slowest attacks and the biggest hits. A hit does not stop the end of a big swing.
- **Grapplers:** faster, longer grabs that are harder to break, and throws and grab strikes that hurt more. The only ones who can grab in the air.
- **Ranged:** away + heavy reaches across the arena. David slings a stone, the Calavera throws a dart.
- **Skirmishers:** the quickest attacks, short reach, and dashes that recharge fast.
- **Brawlers:** well rounded. They fight up close and have one attack from far away: the Centurion's archers in the crowd, the Matador's bull. After they block a hit, their own next hit does more damage.

## Playing online

Matches are peer to peer over WebRTC, using [PeerJS](https://github.com/peers/peerjs) to connect the two browsers. The player who creates the room runs the fight and sends the state to the other player. The first to join is the opponent; up to eight more people can open the same link. They watch. In a King of the Hill party they also stand in line: after a match the winner stays on, the loser goes to the back of the line and the next one steps in. The next fight starts by itself after about twelve seconds. "Sit out" on the win screen is for anyone who only wants to watch. The room lives in the browser of the player who made it, also while they watch, so it closes when they leave.

The record against a friend is kept in each player's own browser. Every browser makes up one random number for itself, and the two players swap those numbers when they meet, so friends with the same name stay apart. A match counts once it is decided. If somebody leaves before that, it counts for nobody.

- There is no relay server, so a few mobile networks cannot connect to each other. Two computers on home internet, or two devices on the same Wi-Fi, work best.
- If the host puts the game in a background tab, the browser pauses it and the match stops until they return.
- The page needs an internet connection to load (PeerJS and the title font come from public CDNs). Quick Play, Story and the Tutorial need no connection once the page is open.

## Run it locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. To test an online match on one computer, open two tabs: create a room in one and join it from the other.

## Files

```
index.html     page structure, screens, loading of PeerJS and the title font
style.css      menus, hero roster, story screens, touch pad
script.js      heroes, moves, drawing, physics, hit detection, CPU, story, intro trailer, network, sound
skins.js       outfits and weapons that finished rounds unlock: drawing, counting, choosing
story/         animated story scenes: films.js plays them, then one file for each hero who has them
god.js         a hidden scene, drawn in 3D with WebGL
sfx/           recorded sound effects, and CREDITS.md with their sources
manifest.json  install-to-home-screen settings
LICENSE        Apache License 2.0
NOTICE         copyright and attribution notice of the original project, and third-party notices
```

## Credits and license

Brawlz is a modified fork of **Stick Brawl (스틱 브롤)** by **Hwangjae Lee (meetrick)**, Copyright 2025–2026, published under the [Apache License 2.0](LICENSE): https://github.com/meetrick/stick_brawl

The engine underneath Brawlz is that project's work: the canvas stickman drawing and posing, the physics and hit detection, the peer-to-peer netcode, the touch pad and the generated sound. The original copyright notice is kept in [`NOTICE`](NOTICE), and the license in [`LICENSE`](LICENSE). Brawlz is not affiliated with or endorsed by the original author.

Changes made in this fork (2026):

- Renamed to Brawlz and restyled as a Roman arena; all text in English.
- Ten heroes representing ten countries, grouped into five factions, including three new fighters: the Enforcer, the Matador and the Calavera.
- Duel mechanics: blocking heights, perfect parries, grabs with strikes and throws, punishes, a launcher and air juggles, signature feats, special cut-ins, executions, a win screen with a victory move for every hero, best of five, no stamina bar.
- A loading screen, an intro trailer, a main menu, a hero roster with move lists, CPU difficulty levels, a tutorial and a six-chapter story for every hero.
- A separate online room prefix, so Brawlz rooms never mix with rooms of the original game. Uploading scores to a global ranking is disabled.

Third-party:

- [PeerJS](https://github.com/peers/peerjs), MIT License, loaded from a CDN at runtime.
- [Barlow Condensed](https://fonts.google.com/specimen/Barlow+Condensed) by Jeremy Tribby, SIL Open Font License, loaded from Google Fonts at runtime.
- Sound effects in `sfx/`: CC0 and public domain recordings, listed in [`sfx/CREDITS.md`](sfx/CREDITS.md).

This fork is released under the same Apache License 2.0. If you reuse it, keep the license, the `NOTICE` file and the credit above.

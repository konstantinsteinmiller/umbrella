# Roadmap

## Backlog

- [ ] #1 I want to use the GamePush.com game distribution platform that works like Playgama to publish my games on as many web games platforms as possible as fast as possible, for that I need to setup another platform config and integrate the sdk in a similar way as
  Playgama Bridge SDK. Please find out all the necessary steps and configurations to allow publishing to GamePush.com. I have created an account and some of the brave browsers(debugging enabled) tabs are the logged-in user.
  Check <https://docs.gamepush.com/tutorials/publishing-the-game-on-platforms-guide/> and further official docs to find out all steps and pre-requirements needed to publish there.
  At the end, after the full umbrella release worked out, I want to create a claude user level skill (with all the learnings and templates for fast publish) and link it to the new-web-game-playbook, so other games can easily be released on GamePush.com too(no need to notify other claude sessions).

- [ ] #2 Do a full on sound pass to create extremely mind-blowingly good sounds for this game and a harmonic background music.
  The sound effects should fit perfectly to the umbrella and wind theme. Not 8-bit sounds.
  Use an expert sound designer from an AAA game studio as an opus 5.5 high effort subagent.

- [x] #3 add enemy sounds and delete the old ogg files

- [x] #4 Yesterday I had a playtester say they wished the umbrella would be the point of contact with the wind. Whenever they’d fall on the edge of the screen, they thought they’d catch a draft because the umbrella was in the current. I’m guessing the hit box isn’t tall enough? Add a triggerable platform that can be activated and deactivated by a pressable button trigger (can also have a timed activation option e.g. 5 seconds active). Add button triggers that can change the currents direction and/or strength of the current. Add a feature to allow players to create and share level designs via link string encoded level design so e.g. `https://umbrella.com/?level=dafd13fdf132ddafds123123dafd123` can deterministically recreate the players custom level design and this is a sharable link that opens the custom level and saves the level as a custom level in the custom level library. Players can create custom level using the level editor(without server access and without possiblity to overwrite campaign level, but able to load campaign levels). Improve the  Leveleditor UI, so it looks appealing and is easy to use for a real player, group button by purpose and functionality, create menus at the top of the app that group features and add shortcut keyboard combinations that make the working with the leveleditor easy (all shortcuts must show at the end of a button to make learning the shortcuts easier). The player created levels can be submitted/shared in a communityLevelsModal (reachable from the main game UI, contains the player levelEditor link/button jumpoff, community level editor automatically saved submitted levels as player creations to the server, max 5 level per week, state that somewhere before submission), after winning or loosing a community created level, players can rate levels 0-5 stars. Levels in the communityLevelsModal can be sorted by stars rating (default is best rated show first in the paginated list), by "newest" or by "most played", save all this to the server(platforms that dont allow external links and server connection like Poki and Youtube playables only offer the link shared levels and the community button is not shown and the manual routing is forbidden to the community level editor). Add the possibility to add checkpoint into a level, checkpoint respawn the player at the checkpoint if the checkpoint was touched and the player died. Player can refuse to revive at checkpoint for the perfect run but has to click a "restart" button on the screen for the first 3 seconds after a checkpoint revive.

- [x] #5 add ventilators as props, if player lands in them, he gets shreded. Add to level editor with a shortcut.
- [ ] #6 create art for the characters, the platform, checkpoint, ventilators(if it fits the theme and art style, otherwise im open for another reason that emits a wind current) the wind elements(no sharp borders like now we see the edges of a wind field), the enemies idle/lunge/move animations, chad and pweegs walk/idle/hover/fall-down/flattened/destroyed/etc. animations as spreadsheets of e.g. 16 256x256 frames using the art pipeline.
  The art style is cute, cozy, hand-drawn, stylized, cel-shaded.
  This art build is deployed separately and only turned on for the /umbrella/kite/ route and not for the normal revisions and /umbrella/ route of this github pages deployment. Its very important that the art style is kept very consistent, especially for the characters and enemies that have to have the same proportions and look across all animations. Use your own gemini profile to not interfere with the tree-smashers paints.
- [x] #7 Create 100 every more interesting level designs that are following the same design philosophy like Super Mario Brothers, which introduce one challenge and make it more complex or harder with level progression or in the next level and then introduce other enemies and teach how to beat them and then create more challenging situations to train the new skills, do a web-research on how their platformer design philosophy works and write it down into mario-platformer-philosophy.md, which will be used to design interesting, exciting and ever challenging levels that players want to play. This extra levels are not stored on the server and dont distribute to the normal gameplay but only deployed separately and only turned on for the /umbrella/kite/ route. Those 100 kite level are really treated seperate from the normal levels coming from the server, but the player can still edit them locally in the level editor(remote edits are not possible on /umbrella/kite/ route).
- [ ] #8 Painted art polish for the normal (non-kite) version: (a) the painted character animations must not twitch — frames are painted one by one, so use a reduced, consistent frame set (e.g. every other walk frame at half cadence) and cap fast flutter animations at ~10–12 fps instead of cycling all 16 frames at the vector cadence; (b) the finish-platform dance needs a steady, non-twitching loop (a few arms-up frames ping-ponged with a gentle hop and rock); (c) the goal platform must not carry a "Ziel"/"Target" label and needs a distinctive design that tells the player where to land at a glance — its own colours plus props (flag poles, bunting, a pulsing landing ring, bobbing chevrons); (d) looped wave animations (the checkpoint flag) must be seamless: ping-pong the cycle and dissolve between frames so no pose jumps.
  - [x] done for the kite version (/umbrella/kite/) with kite-themed props: flag kites on poles, kite bunting, gold landing ring and chevrons; the normal painted art is still to do
- [ ] #9 please recreate the unfolded umbrella kite art model/animation, it looks too big to me, keep it on the same size as the normal umbrella art, so it looks more realistic.
  The kite art is missing painted art for the spikes, the landing zone and the landing zone chevrons, also the angry walldorf in the kite version is too similar to the non-angry pushing one from level 48 and level 49, as they have the same color coding,but different behaviours.
  on level 71 the player can activate a button and walk off the platform to the activated platform, but the umbrella opens and closes very fast, seem the small gap triggers it. Also paint the gate art and the collectable stars/umbrellas/clouds art for the kite version.
  *Done (Revision 11):* the open kite is drawn at the umbrella's size; the angry Walldorf is tinted red-brown; the level 71 gap no longer flickers the umbrella; Prickbait no longer flickers left/right. *Still open:* painted art for the spikes, the landing zone and its chevrons, the gate and the collectibles (needs the Gemini art desk).
- [x] #10 Create another art style switchable to in the cheat mode dropdown or with ?art=clay which is the clay motion art style from the art-moodboard (concept 6. Rainy day post https://konstantinsteinmiller.github.io/umbrella/art-moodboards/).
  Use all the learnings from the creation of the lantern art style, so the all the animation work(consistent and fluid animations, consistent lighting and consistent coloring across animation sheets, so the walk -> idle switch has no hard transitions, same for the other animation switches), umbrella placement, enemy designs and everything related.
  *Done:* the clay build (?art=clay, /umbrella/clay/, /umbrella/<N>/clay/, the cheat-mode Art menu): 28 painted clay sheets (characters painted from one model figure, enemies, props, collectibles, warp pipe, doorstep finish, wind swooshes), the clay backdrop, clay wind and clay mine blast.
- [x] #11 add the poki build script options that sets a specific art style as the default for the game, overwriting the drawn art.
  so e.g. "deploy:poki:lantern" does build the game as lantern only art style and the art style is not changeable in the poki cheat mode.(cheat mode stays enabled in production as it only allows using the level editor and the game is not competitive).  and e.g. "deploy:poki:clay" should build it with the clay motion art style form #10.
  *Done:* `pnpm deploy:poki:lantern` / `pnpm deploy:poki:clay` (deploy.mjs `--art`); no art switch in Poki builds. The clay one is usable once #10's art is painted.
- [x] #12 Could you tweak the code so I can angle swing arcs under "Motion" dropdown? Similar to how you can change the angle of the path of "back and forth"?
  Actually, while you're at it. Could you code an ability in the Level Editor to place where in the radius an enemy will start their cycle for the "Circle" motion? So basicly a spawn phase(in degrees i guess with a easy to use pin that can be moved.)
  *Done:* swing has an "Arc angle (°)" (slider, number, or drag the orange rest dot); every repeating motion (back and forth, circle, swing, the repeating lunge) has a "Start (°)" for where in its cycle it starts (slider or number; on a circle also the blue pin). Old levels and share links play exactly as before.
- [x] #13 Revamp the lantern UI with very fancy AAA game studio UI/UX expert designer that make the UI playful, AAA standard with best-practices applied for UI animation states, fluid animations and transitions, thematically adjusted to the lantern and claymotion design based on selected art style.
  In the end I want a mind-blowingly fantastic UI/UX design that blows the game jam and real players off the stools.
  Add really fancy and mind-blowingly cool ornaments in the FModal content inset and the button inset (also dropdown insets). The ornaments must be very detailed and not look low-effort. Nothing in the revamped UI design should look or read as low-effort.
  use an Opus xHigh effort subagent for this task.
- [x] #14 The Poki package does not allow external references, so bake the current levels at build time into the poki game build and remove the fetching from the server at runtime in the poki build, this includes the poki lantern and poki claymotion build.
  *Done:* every Poki build (plain, lantern, clay) bakes the server's current campaign in at build time and makes no request of its own at runtime — only Poki's SDK and its ad partners; the share link carries no outside address there. The Poki release gates pass with no external host; a test guards the Poki env.
- [x] #15 Create a script "download:recordings" that is able to scan all video recording at https://app.poki.dev/hyperg8/games/a0e9e4d5-1f73-4b9b-bb6e-edd6905cd867/playtests, open each one, download the recording video and save the video with a name like "mobile-landscape_2-36_Umbrella-0-13-3_Oct-30.webm" (device with orientation / time played / version / date) to a https://www.dropbox.com/scl/fo/e1ag994gf9dtlqmddtml3/AIRviWij4UXO0-6EFmGEYGk?rlkey=o7ybiqq514ctwk1p0f7x9yvie&st=7lho8p76&dl=0, where you can create folders and sort the downloaded recordings by played at date. *Done:* `pnpm download:recordings` runs headless: it borrows the Poki session from the deploy profile, lists every recording (archived too) through the P4D API, fetches the public .webm files into Dropbox/X-Else/Poki recordings/<date>/ and keeps an index so reruns only fetch new ones.
- [x] #16 Add sideways spikes(allowing to rotate spikes freely with a rotation helper in the level editor with a number input and with 90deg helpers, that should avoid having 4+ items for each spike orientation in the blocks list in the level editor).
  *Done:* spikes take any angle (degrees, clockwise from up); the editor's Points row is now four 90° helper buttons (↑ → ↓ ←) plus a number box, so the block list still has just the two spike tools; selection box and resize follow the turned strip, and the hit test uses the turned strip. Older levels (up/down) play and draw as before.
  · Add an autoscrolling camera toggle to the level editor.
  · Refine the camera during horizontal and vertical scrolling.
  · Single tap to skip the intro cutscene.
  · Make sure the top bar denoting levels matches the language chosen!
- [ ] #17 
- [ ] #18
- [ ] #19
- [ ] #20
- [ ] #21
- [ ] #22
- [ ] #23
- [ ] #24
- [ ] #25
- [ ] #26
- [ ] #27
- [ ] #28
- [ ] #29
- [ ] #30 calculate chance of merge golf success on poki and cg and youtube playables. 
- [ ] #3
- [ ] #3
- [ ] #3
- [ ] #3
- [ ] #3
- [ ] #3
- [ ] #3
- [ ] #Jam-1 I would like to build some Levels for a game jam build for this jam https://itch.io/jam/harvest#:~:text=MSI%20Stealth%20A16%20AI%2B%20A3HWIG%2D073US%2016%22%20QHD%20Gaming%20Laptop and the jams theme is "bounce back". I think the walldorf is the perfect enemy/obstacle to design perfect levels for this jam theme. Please design 5 levels that help introduce the core game mechanics of opening and closing the umbrella and getting updraft from long wind exposition and bouncing as a means to go over obstacles and others exciting gameplay. All this 5 levels must be of mind-blowing quality and guide the player perfectly to bring excitement and being easy enough for first-time players, so that the judges are impressed and rate the game extraordinarily high in all aspects, fun, progression and visual appeal. All the levels you create via the level editor and save only under "My Levels" as "Kon Level-1...5" so they dont interfere with the level designers work, I will put them in the game jam build (itch.io) later myself. Use all element from the level editor you think are good for the design of the 5 levels that will blow the minds of the judges, chose the length of the levels yourself or do a web-search to this top before starting building the level.
  there are 5 levels already, but I dont feel like its the optimal level setup yet to really win over the judges, iterate 5 loop over it with 1 sonnet playtester subagent testing the fun and controls clearance to reach a 9/10 on both parts and suggest the most optimal optimizations to get to the 9/10 as fast as possible.
  those levels are only visible and prepended to the campaign levels on the dragon-kite skin.

- [ ] #Analytics-1 please add a full gameplay events recording for Pokis playtests e.g.    
  Player Fit test, so we can gather large scale data on when the player   
  quits the game, how often in total per session and  how often on each   
  level is the player dying. how many golden umbrellas they connect in %  
  per level, how many medailions they collect in % per level. how often   
  they die from enemies per level, how often they die from falling        
  below the worlds edge per level, how much time they spend per level,    
  how long they need for the first input since spawn in seconds per       
  level, highest level reached per player session, at witch point in the  
  game, level and position the player quits the game session (before      
  tab or game viewport teardown hooked). all this events should fire      
  during the Player fit test to get Big Data analysis to be able to       
  optimize levels and gameplay behaviour. I want to use this data         
  colleciton with the next and following Poki builts

- [x] #Play-1 The game needs a full level consistency check with headed browser, use 3 Sonnet subagents (low effort). 
  I need 1 to play on desktop, one mobile portrait and one on mobile landscape.
  The Playtesters are not blind and know how to control the player well. If an platforming area cannot be overcome by the agent, he skips that area and goes ahead to the next level using the right arrow at the top.
  The goal of this playtests is to find out if the game is fun. Where are really frustrating game parts, where would the playtester quit the game (which levels and which spots)?
  Collect all findings in a structured browser report and add the findings here in 
  the roadmap.md as new bullet points to fix later as #play-1-1...XXX.
  In the end I want the subagents to find all issues in the game that would deminish its polished value to a gaming audience.
  Also I want to understand why Poki players quit after 30-50 seconds into the game (sometimes after finishing level 4 or level 5), only very few play for more than 2:30 (the highest recorded playtime was 7 minutes out of ~70 playtests)
  *Done (2026-10-31):* three Sonnet playtesters (desktop, phone portrait, phone landscape) on the lantern build; report: https://claude.ai/artifact/KSHjhVQStm3i67V35E9vUj . Why players leave at 30-50 s: 20-30 s pass before the first real input (loader, tap, an intro that needs a second tap, chapter banner); levels 1-3 are near-automatic; levels 4-5 are a wall (none of the three solved level 5); deaths show no cause and cost ~10 s each; nothing teaches the controls or the goal. Findings to fix (#play-1-4 and #play-1-5 dropped: the testers' screenshot gaps and scripted held keys made them miss the win chime and dance and carry keys into the next level; not game bugs):
  - [x] #play-1-3 [major] (level 1) Nothing teaches the controls or the goal. A wordless control coach on level 1–2: a pulsing hand/glyph on the stick and the umbrella button where they are needed, kept until the player has used each a few times (the playbook's 'glyphs earned away by use').
    *Done:* on levels 1-2 the touch stick and umbrella button pulse (the knob nudges left and right) until each has been used 3 times; the count is saved, so it never returns. Desktop already shows the key hints on the first three levels.
  - [x] #play-1-6 [major] (level 3, 4, 27) Wind lifts Pweeg above the top edge, under the top bar. Let the camera follow upward when Pweeg leaves the view; cap how high a column can carry him on one-screen levels.
    *Done:* a current can no longer carry Pweeg above y=56 (under the top bar): he stops at that ceiling and the lift is spent there; the camera needs no change since he can't leave the view.
  - [x] #play-1-7 [major] (level 5, 17, 27) The umbrella button and the stick cover the action. Reserve a band at the bottom for the controls in landscape (lift the camera's bottom edge above them), or move/shrink the controls when they cover the finish; extend the see-through rule to the finish and to Pweeg during play.
    *Done:* landscape touch play keeps a band at the bottom for the stick and the umbrella button (at most a fifth of the height): the level is fitted above it, and on short landscape phones the controls are a little smaller. A control turns see-through whenever it covers Pweeg or the finish, during play too, not only before the first press.
  - [ ] #play-1-9 [major] (level all) Walking is slow and drifts after release. Faster walk and much less ground/air drift on release (tuning: friction, air control), a clear open/closed cue on the button.
  - [ ] #play-1-12 [minor] (level all) Pweeg blends in; A thin dark outline or soft shadow on Pweeg.
  - [x] #play-1-14 [minor] (level start) Mixed languages on one screen. Route the top bar's level label through the same locale (check the umbrella.level key in every locale).
    *Done:* checked: `umbrella.level` exists (translated) in all 21 locales and the HUD label is routed through `t()`; no hardcoded English left in the player HUD, so no code change was needed. Re-test on a non-English locale if the mix shows again.
  - [ ] #play-1-16 [minor] (level 6, 13, 15) Some props do not say what they do. Telegraph motion (a short wind-up or track line) and make solid props read as solid.
  - [x] #play-1-18 [polish] (level grid) Level grid overlaps the HUD; scrollbar nearly invisible. Push the dialog below the HUD bar, show a visible scroll cue.
    *Done:* the level dialog starts below the HUD bar, and its scrollbar is a thick light thumb on a visible track.
  - [x] #play-1-19 [polish] (level all) Buttons keep a focus ring after a click. Show the focus ring only for keyboard focus (:focus-visible).
    *Done:* a click no longer leaves a focus ring on buttons; the ring shows for keyboard focus only (:focus-visible).
  - [x] #play-1-20 [minor] (level start) Black screen for several seconds on first load. Check on the production build: the static splash in index.html should show at once; investigate any second loader.
    *Done:* the static splash in index.html now shows the pulsing 'umbrella' wordmark at once instead of an empty dark screen.
  - [x] #play-1-21 [polish] (level all) Stick small for thumbs; knob gives no feedback. Larger hit area than the drawing, knob follows the thumb.
    *Done:* the stick is bigger (176x84, knob 66) and its touchable area reaches ~24 px past the drawing (the umbrella button 14 px); the knob follows the thumb across the pad's own width, the pad brightens while held, the knob gets a ring and the pushed direction's arrow lights up.

- [x] #Cover-1 The game needs better ULTRA-HIGH-CTR(20%+) cover images painted with
  Gemini for all the platforms (800x800, 1920x1080, 1080x1920(only jpg), 800x1200(only webp), 1360x850(only with logo, only jpg), 800x450(only with logo, only webp), 400x225(only with logo, only jpg),
  512x512(only with logo, only jpg), 628x628(only with logo, only jpg), 512x384(only with logo, only jpg), 512x340(only with logo, only jpg) in jpg, and webp, once without a logo, once with a logo somewhere that is not in the top left corner as CG banners are placed in top left corner up to the middle of the image horizontally).
  Create 4 different new cover image scenarios (like the current non-painted ones), paint them once in Gemini and compare them with the old cover images(not painted) for the CTR value. Go with the best results that would potentially and based on web-search evidence yield the best CTR results on web game platforms and Steam.
  *Done:* four scenes painted per style (glide, danger, duo, finish); "danger" won for both (two big expressive faces nose to nose, high contrast, calm top left, reads as a thumbnail; no source backs 20%+ CTR, Steam treats ~7% as excellent, so A/B it in soft release). Square and portrait masters repainted from it; every size cut into src/assets/promotion/{lantern,clay}/ (scripts/art/umbrella-covers.mjs + umbrella-covers-cut.py).
  Do each of these for the clay art and each of these for the lantern art style.
  All covers go to /src/assets/promotion/
- [x] #Cover-2 please create also a 630x500.jpg cover image and save the umbrella logo as a seperate umbrella_logo.jpg in C:\Users\konst\Documents\__p\umbrella\src\assets\promotion\lantern
  *Done:* cover-630x500.jpg (the square master, logo bottom right) and umbrella_logo.jpg (the lantern wordmark on the night-sky indigo, 1205x351) in src/assets/promotion/lantern/.


- [x] #Store-1 Create Screenshots that will be used for the Store entries. ~7-8 Screenshots that show the most variety of the game. All Screenshots should be usable for the store submissions and live in /src/assets/promotion/stores/
  compress all screenshots and save each as .jpg and .webp file. Do each of these for the clay art and each of these for the lantern art style.
  *Done:* 8 screenshots per art style (1920x1080, .jpg and .webp) in src/assets/promotion/stores/, with a README naming what each shows.
  

- [x] #Logo-1 Update this games logo everywhere and save it to the public/images/logo folder, so the logos can be used to put on the final cover images.
  Create a fitting logo based on the 
  *Done:* painted UMBRELLA wordmarks per art style (washi paper with a wagasa for lantern, plasticine with a striped clay umbrella for clay), keyed to public/images/logo/logo-{lantern,clay}.png/.webp and placed on every "-logo" cover; the app icon is unchanged.

- [x] #Category-1 If you to rate which Poki player categories would create the highest average playtime on this game. Write the suggestions below this bullet point when done.
  here is the real list of Poki catergories, remember them for the future: <div><div class="sc-imJjTh bAaKSC">.io Games</div><div class="sc-imJjTh bAaKSC">2 Player Games</div><div class="sc-imJjTh bAaKSC">3D Games</div><div class="sc-imJjTh bAaKSC">Action Games</div><div class="sc-imJjTh bAaKSC">Adventure Games</div><div class="sc-imJjTh bAaKSC">Airplane Games</div><div class="sc-imJjTh bAaKSC">Animal Games</div><div class="sc-imJjTh bAaKSC">Ball Games</div><div class="sc-imJjTh bAaKSC">Basketball Games</div><div class="sc-imJjTh bAaKSC">Bike Games</div><div class="sc-imJjTh bAaKSC">Block Games</div><div class="sc-imJjTh bAaKSC">Board Games</div><div class="sc-imJjTh bAaKSC">Brain Games</div><div class="sc-imJjTh bAaKSC">Brainrot Games</div><div class="sc-imJjTh bAaKSC">Car Games</div><div class="sc-imJjTh bAaKSC">Cat Games</div><div class="sc-imJjTh bAaKSC">Christmas Games</div><div class="sc-imJjTh bAaKSC">Classic Games</div><div class="sc-imJjTh bAaKSC">Clicker Games</div><div class="sc-imJjTh bAaKSC">Co-op Games</div><div class="sc-imJjTh bAaKSC">Color Games</div><div class="sc-imJjTh bAaKSC">Cooking Games</div><div class="sc-imJjTh bAaKSC">Cool Games</div><div class="sc-imJjTh bAaKSC">Cozy Games</div><div class="sc-imJjTh bAaKSC">Crafting Games</div><div class="sc-imJjTh bAaKSC">Crazy Games</div><div class="sc-imJjTh bAaKSC">Dinosaur Games</div><div class="sc-imJjTh bAaKSC">Drawing Games</div><div class="sc-imJjTh bAaKSC">Dress Up Games</div><div class="sc-imJjTh bAaKSC">Drifting Games</div><div class="sc-imJjTh bAaKSC">Driving Games</div><div class="sc-imJjTh bAaKSC">Educational Games</div><div class="sc-imJjTh bAaKSC">Escape Games</div><div class="sc-imJjTh bAaKSC">Fashion Games</div><div class="sc-imJjTh bAaKSC">First Person Shooter Games</div><div class="sc-imJjTh bAaKSC">Food Games</div><div class="sc-imJjTh bAaKSC">Funny Games</div><div class="sc-imJjTh bAaKSC">Games for Boys</div><div class="sc-imJjTh bAaKSC">Games for Girls</div><div class="sc-imJjTh bAaKSC">GTA Games</div><div class="sc-imJjTh bAaKSC">Gun Games</div><div class="sc-imJjTh bAaKSC">Hair Games</div><div class="sc-imJjTh bAaKSC">Halloween Games</div><div class="sc-imJjTh bAaKSC">Hidden Object Games</div><div class="sc-imJjTh bAaKSC">Idle Games</div><div class="sc-imJjTh bAaKSC">Intelligence Games</div><div class="sc-imJjTh bAaKSC">Logic Games</div><div class="sc-imJjTh bAaKSC">Make Up Games</div><div class="sc-imJjTh bAaKSC">Makeover Games</div><div class="sc-imJjTh bAaKSC">Management Games</div><div class="sc-imJjTh bAaKSC">Matching Games</div><div class="sc-imJjTh bAaKSC">Math Games</div><div class="sc-imJjTh bAaKSC">Maze Games</div><div class="sc-imJjTh bAaKSC">Merge Games</div><div class="sc-imJjTh bAaKSC">Minecraft Games</div><div class="sc-imJjTh bAaKSC">Monster Games</div><div class="sc-imJjTh bAaKSC">Monster Truck Games</div><div class="sc-imJjTh bAaKSC">Mouse Games</div><div class="sc-imJjTh bAaKSC">Multiplayer Games</div><div class="sc-imJjTh bAaKSC">Ninja Games</div><div class="sc-imJjTh bAaKSC">Obby Games</div><div class="sc-imJjTh bAaKSC">Parkour Games</div><div class="sc-imJjTh bAaKSC">Physics Games</div><div class="sc-imJjTh bAaKSC">Platform Games</div><div class="sc-imJjTh bAaKSC">Point and Click Games</div><div class="sc-imJjTh bAaKSC">Police Games</div><div class="sc-imJjTh bAaKSC">Puzzle Games</div><div class="sc-imJjTh bAaKSC">Racing Games</div><div class="sc-imJjTh bAaKSC">Ragdoll Games</div><div class="sc-imJjTh bAaKSC">Restaurant Games</div><div class="sc-imJjTh bAaKSC">Retro Games</div><div class="sc-imJjTh bAaKSC">Roblox Games</div><div class="sc-imJjTh bAaKSC">Robot Games</div><div class="sc-imJjTh bAaKSC">Running Games</div><div class="sc-imJjTh bAaKSC">Scary Games</div><div class="sc-imJjTh bAaKSC">Shooting Games</div><div class="sc-imJjTh bAaKSC">Simulation Games</div><div class="sc-imJjTh bAaKSC">Skill Games</div><div class="sc-imJjTh bAaKSC">Snake Games</div><div class="sc-imJjTh bAaKSC">Sniper Games</div><div class="sc-imJjTh bAaKSC">Soccer Games</div><div class="sc-imJjTh bAaKSC">Solitaire Games</div><div class="sc-imJjTh bAaKSC">Sports Games</div><div class="sc-imJjTh bAaKSC">Stickman Games</div><div class="sc-imJjTh bAaKSC">Strategy Games</div><div class="sc-imJjTh bAaKSC">Survival Games</div><div class="sc-imJjTh bAaKSC">Tank Games</div><div class="sc-imJjTh bAaKSC">Tower Defense Games</div><div class="sc-imJjTh bAaKSC">Truck Games</div><div class="sc-imJjTh bAaKSC">Tycoon Games</div><div class="sc-imJjTh bAaKSC">Typing Games</div><div class="sc-imJjTh bAaKSC">War Games</div><div class="sc-imJjTh bAaKSC">Watermelon Games</div><div class="sc-imJjTh bAaKSC">Winter Games</div><div class="sc-imJjTh bAaKSC">Zombie Games</div></div>.
  *Done (2026-10-30):* ranked by what a player does in the first 15 s (step off, tap to open the umbrella, ride a wind current, drift onto a platform), i.e. by which category page's players would recognise that as "what I clicked". Exact Poki labels:
  1. **Platform Games** — LEAD. The first 15 s are a platformer: ledges, a goal platform, hazards to avoid. Platform players expect short levels, a fail state and instant retries, which is exactly the loop, so they replay a failed level instead of bouncing.
  2. **Skill Games** — a strong second. One-button timing, 30+ short levels, time stars to beat: the "one more try" crowd that plays longest per session.
  3. **Physics Games** — the wind currents, gliding, momentum and the inside-out umbrella are physics play; a good third label.
  4. **Funny Games** — only with a thumbnail that shows it (the "danger" cover: Pweeg panicking nose to nose with the grinning mine) and the splats in the first minute. Loose intent, cheap traffic.
  5. **Cozy Games** — tempting for the lantern/clay art and the cozy music, but RISKY: Cozy players leave games with a fail state and a timer, and Umbrella has both from level 1. Only as an A/B, never as the lead.
  Avoid: **Puzzle / Logic / Brain Games** (they promise turn-based thinking; this is real-time), **Obby / Parkour Games** (they promise 3D running and jumping), **Adventure Games** (they promise a world and a story), **Airplane Games** (flying, but not this), **Halloween Games** (the lanterns are a festival, not Halloween).
  A/B when the playtest form allows (one change at a time, compare % of players past 90 s and median playtime): A = Platform lead + Skill + Physics; B = Skill lead + Platform + Physics. Record the results in the poki-categories skill's per-game log.

- [ ] #Perf-1 The game seems to have performance issues(at least after the changes to have the Poki recording show the visible game).
  A poki playtest showed one user from Bangladesh had 4-6 fps on such a super simple game, that should really not be possible.
  Is it due to some baking? (can we make the baking less often to reduce the the cpu strain? Or move the gameplay to the canvas for the Poki build`?)
  *Progress (2026-10-30):* reproduced at 4.7 fps (lantern Poki build, emulated weak phone: software raster, 4x CPU, DPR 2); the plain drawn build ran 17.8 under the same conditions, so the painted art was the cost, not the recording. Fixed the biggest costs (paper wind strips cached, clay arrow grid as a pattern, hand lookups spread out, recorder stage at 12 fps): 4.7 -> 8.7 fps, with the recorder 3.4 -> 7.5; GPU-on 39 -> 54 fps, p95 frame 50 -> 18 ms. A sky buffer was measured and rejected (no gain). Still open: the sky's stretched full-screen layers; a low render tier would need dropping below the screen's pixel ratio, which the sharpness rule forbids, so that is a decision for the owner.


## v0.7.0 — from the mini design doc (checked 2026-10-23)

Checked against *Umbrella mini design doc v0.7.0* (Google Doc). Reference images saved in
[docs/design/reference/](docs/design/reference/); the doc's level images are obsolete (the designer reworked the levels
in the editor) and are not tracked.

Already in the game: core loop (open/close, float, currents, land on Finish); WASD/arrow
walking on the ground and in the air; Space toggles; auto-open when stepping off a platform;
open = floats, closed = gravity; arrow-marked currents that push to their edge and bob there;
dropping through a current with the umbrella closed (light resistance); Super Stream (slow
build-up, splats into walls/ceilings); braking snap; current turn time; water-like mid-air turn;
ground momentum carry-over; low-friction air drift; terminal velocity; breaking the umbrella by
reopening at terminal velocity; fluttering to reset speed; splat on landing at terminal
velocity; out-of-bounds below the screen with the fading whistle; fall poses (upright /
sideways / upside-down) on the placeholder block; win dance on the Finish; instant reset
(plus checkpoints); Walldorf blocking, charging, harmless mode and fixed paths; Prickbait
(the mine) as a hostile enemy; level editor, server sync, reorder and walk deceleration.

Missing, in the order to tackle them:

- [x] #0.7.0
  - [x] #0.7.0-1 **Pweeg, the player character** — replace the white block with Pweeg as drawn in
    [pweeg.png](docs/design/reference/pweeg.png): a round head with two dot eyes on top of two arms drawn as
    loops that meet in front (no torso), ink outline style. Keep the hitbox size from Tuning;
    facing shows through the eyes. Standing, walking (loops swing), win dance and splat poses.
    Draw in the canvas renderer (vector, DPR-sharp), not a bitmap, so the fall poses can bend.
  - [x] #0.7.0-2 **Pweeg's fall states** — [pweeg-fall-states.png](docs/design/reference/pweeg-fall-states.png):
    *safe fall, slow* = upright with both arms raised and bent outward; *getting faster* = tipped
    sideways, arms trailing up behind; *terminal velocity ("say bye-bye")* = upside-down, legs
    (two long loops) up, big goggle eyes. Same thresholds as now (`fallPoseSideways`,
    `breakFraction`), eased between poses.
  - [x] #0.7.0-3 **The umbrella** — [umbrella.png](docs/design/reference/umbrella.png): scalloped canopy with
    ribs, **white** panels and one **red** (hatched) panel, a ball finial on top, a curved
    J-handle. Open (tilted in the direction of travel when drifting), furled (slim, red/white
    wrap) and broken (inside-out) states. The wind hitbox already matches the drawn canopy
    (60 × 40 px) — keep `umbrellaBox` in sync with the art.
  - [x] #0.7.0-4 **Walldorf look** — [walldorf.png](docs/design/reference/walldorf.png): a tall rounded
    pillar with two stacked eyes on its facing side (side profile). When it **can charge** it
    **looks angry** (slanted brows over the eyes, as in the right-hand drawing); a calm one has
    plain eyes. Charging Walldorfs face their charge direction.
  - [x] #0.7.0-5 **Walldorf is a bouncy bumper** — the doc makes Walldorfs *non-hostile* and
    *bouncy like a pinball bumper*: touching one knocks Pweeg backwards (impulse away from its
    surface) instead of killing; a **charge** hits much harder (can knock Pweeg out of bounds or
    into hazards). Today a Walldorf either kills on touch or is a solid "harmless" block.
    Needs the designer's call before changing existing levels: keep "hostile" as an option for
    current levels, or convert all? Add tuning knobs (bounce speed, charge bounce speed).
  - [x] #0.7.0-6 **Walldorf "bump" sound** — a rubbery bump on every touch / bounce
    (and a bigger one for a charge hit), through the existing sound kit and mute path.
  - [x] #0.7.0-7 **Walldorf follows the player** — a new motion kind *follow*: the Walldorf
    slowly tracks Pweeg (speed setting, optional axis lock, optional leash area) — the doc's
    Level 25 Walldorf. In the editor as a motion option with its speed.
  - [x] #0.7.0-8 **Prickbait look (the mine)** — [prickbait.png](docs/design/reference/prickbait.png): a round
    body with 5–6 cone spikes around it, angry slanted brows and two eyes looking at Pweeg; rename
    "Mine" to "Prickbait" in the editor (all locales) while the level data keeps `kind: 'mine'`.
  - [x] #0.7.0-9 **Chad** — the intro's cool character (`src/umbrella/chad.ts`: flip arc, landing, idle, float): Pweeg's shape plus sunglasses, front-flip
    and float animations, same umbrella. See [intro.md](intro.md) §2.
  - [x] #0.7.0-10 **Intro cutscene runner** — [intro.md](intro.md): a timeline that plays on Level 1's set
    (start platform drawn as a two-tier cloud, Level 1's updraft), Chad's flip + float (simulated
    with the real engine), Pweeg's walk / climb-down / look at the player, then Level 1 begins
    from that pose. Skippable (press twice / Esc), shown once (`umb_intro_seen`), replay from the
    pause menu. Depends on #0.7.0-1, -3, -9.
  - [x] #0.7.0-11 **Intro polish** — clouds for start platforms (decide: intro only or every
    level), the doc's wavy wind squiggles (decide: intro only or everywhere), a short "cool"
    sting on Chad's landing, the Skip label in all locales. allow to replay the intro from the pause menu.
  - [x] #0.7.0-12 **Out of bounds after falling too long** — the doc: "falling for too long in
    the play field" also counts as out of bounds (whistle + reset), not only leaving the screen.
    Add a max free-fall time (tuning knob, off by default for open-umbrella floats).

## v0.9.0 — from the mini design doc (checked 2026-10-23)

Checked against *Umbrella mini design doc v0.9.0* (Google Doc). Level images are ignored: the level
designer builds the levels in the level editor (v0.9.0 revised Levels 1–20 and added three new
designs). Everything else in the doc — core loop, controls, umbrella states, floating, mid-air feel
(turn 0.75 s, braking snap 0.1 s, wind turn 0.5 s are inside the doc's ranges), terminal velocity and
the break, fall states, win dance, out-of-bounds whistle, checkpoints, the air-current-only umbrella
hitbox, pause, language dropdown, Reorder renaming, community editor — already matches the game.
Differences left, in the order to tackle them:

- [x] #0.9.0-1 **Cutscene waits for the player** — doc §F, frame 2: Pweeg "will stop and look at the
  player *until they take control*; Level 1 can begin." Today the intro fades into Level 1 by itself
  0.5 s after he turns to the camera. Hold the final pose (looking at the player) until a key / tap /
  stick move, then hand over to Level 1 (keep Skip as is). Now that the intro is cutscene data, the
  hold is a segment with no end plus a "wait for input" flag on the cutscene.
  *Done:* the cutscene's `waitAt` stops its clock on the final pose until the first key / tap / stick move.
- [x] #0.9.0-2 **Walldorf is non-hostile and bouncy by default** — doc §E keywords: *Non-Hostile,
  Bouncy*. The engine default for a Walldorf with no setting is still *deadly* (`contactOf`), and a new
  Walldorf placed in the editor starts that way. Make a newly placed Walldorf bouncy; for the existing
  levels the designer decides whether unset ones convert (they are edited in the editor anyway).
- [x] #0.9.0-3 **Follow is tied to a fixed path** — doc §E: following is "toggled on if the Walldorf
  is set to a fixed path", slow, and it tries to obstruct the player's route. The editor offers follow
  as a free-standing motion (freely / left-right / up-down / along a path). Decide with the designer:
  keep the extra modes, or limit follow to a Walldorf that has a fixed path (the path becomes its
  patrol and follow only slides it along that path).
  **Decided: keep the extra modes** — Level 25 and the designer's levels use free following, and the
  doc's path-bound version is already one of the modes ("along a path"); nothing changed.
- [x] #0.9.0-4 **Splat threshold: terminal velocity vs 80 %** — doc §D: *Terminal Impact* = landing at
  terminal velocity. Today a landing at 80 % of terminal (`splatFraction` 0.8) already splats while the
  umbrella only breaks at 95 %. Designer's call: raise `splatFraction` to 1 (doc) or keep 0.8 as the
  tuned feel and update the doc.

## v0.10.0 — from the mini design doc (checked 2026-10-26)

Checked against *Umbrella mini design doc v0.10.0* (Google Doc). Level images are ignored: the level
designer builds the levels in the level editor. v0.10.0's own changelog line — cutscene editor, tweaked
game variables, sounds reverted to v0.7.0 — is already in the game (cutscene editor, Revision 9 sounds back to
Revision 7 with the Walldorf and Prickbait sounds kept); everything else in the doc matches the 0.9.0 check.
Differences left, in the order to tackle them:

- [x] #0.10.0-1 **Walldorf charge trigger is a rectangle in front, not a circle** — doc §E: detection works
  "like a Thwomp": a *rectangular* zone in front of the Walldorf that can be lengthened or shortened and
  reaches slightly outside its bounds. Today a triggered lunge fires on a circular radius around the lunge
  start (`DEFAULT_TRIGGER_RADIUS` 300, `m.radius`) and only while the player is airborne. Add a rectangular
  zone (length along the charge direction, width, a small margin past the Walldorf's own box), show and edit
  it in the level editor, and keep the circle for existing levels (or convert them with the designer).
  *Done:* a triggered lunge takes `reach` (length past its front edge) and `zoneWidth` (default its height + 2 × 20 px);
  new triggers are rectangular, old circular ones keep working and the editor has a "Make the zone a rectangle" button.
- [x] #0.10.0-2 **Charge detection zone visible in the editor** — the doc's "like the circular radius" wording
  is vague, so settle it with the designer: draw the zone as an overlay on the selected Walldorf (and in the
  playground) so lengthening or shortening it is visible while editing.
  *Done:* the editor draws the rectangle (or circle) and its Zone length / Zone width sliders change it live; the playground has no overlay.
- [x] #0.10.0-4 **Cutscene editor vs the doc's two frames** — doc §F: frame 1 Chad front-flips in with
  sunglasses, pauses, floats across the channel; frame 2 Pweeg walks to the cloud's edge, climbs down
  carefully, steps into the start, stops and looks at the player. Confirm the editor's default timeline
  yields exactly these beats (including the pause before the float) and that the designer's saved cutscene
  is the one shipped.
  *Done:* verified by `tests/umbrella/walldorfZone.test.ts` (Chad flip → land → idle pause → float; Pweeg walk → edge → climb → walk → look, waits for input).

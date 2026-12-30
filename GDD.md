# Umbrella (mini design doc)
**Genre**: Arcade
**Platform**: Desktop
**Perspective**: 2D, fixed screen
**Gameplay Length**: 10s-30s per level


## A. Core Gameplay Loop
Open/Close Umbrella
Float/Pass through Jet Streams
Land on the “Finish” platform to win
## B. Movement & Controls
Walk: Use WASD or Arrow Keys to move left or right on the ground and in the air
Open/Close Umbrella: Space Bar
The Umbrella automatically opens up when the player steps off a platform.
In Mid-Air: The player may close and reopen the Umbrella themselves.
C. Core Mechanics: Umbrella and Physics
Quick Guide: Float Speed, Mid-Air Turn, Wind Currents, Fall Speed and Terminal Velocity
1. Umbrella State
   States: Open (float/catch air) and Closed (free fall).
   Default Behavior: Opening the umbrella heavily slows downward acceleration and allows floating. Closing the umbrella immediately initiates standard gravity/falling.
2. Wind Currents
   There are two types of wind currents: directional wind currents and no wind currents.
   Visual Indicator: Marked by directional arrows (up, down, left or right)
   Open Umbrella Interaction: When inside a wind current with an open umbrella, the player is pushed in the direction of the air stream until reaching the current's boundary. If the boundary is reached, the player will gently bob up and down at the top edge.
   Closed Umbrella Interaction: Closing the umbrella while inside a stream allows the player to drop through it freely.


## Floating
The Feel: If falling, opening the umbrella will catch your fall and slow your descent.
Design Parameters:
Float Speed: Capped at a gentle descending speed.
Braking Snap: Opening the umbrella mid-fall clamps down to float speed within 0.1 to 0.2 seconds (I think?) for a snappy, responsive catch.
Air Current Interaction: Pushes the character in the direction of the wind, changing their vertical/horizontal direction in about 0.5 - 0.7 seconds (?).
Mid-Air Feel (Left & Right Movement)
The Feel: Think of turning around in water physics!
Design Parameters:
Acceleration Delay: Should take anywhere between 0.5 - 0.8 secs (?) to turn the other way and reach top horizontal speed in the air.
Momentum Carryover: Ground speed momentum carries over to air speed.
Low Friction Air: Low air resistance should drift the character slightly forward when you let go of the movement keys before coming to a stop.
3. Fall Speed & Break Mechanic
   Terminal Velocity: Falling continuously without opening the umbrella builds up the player’s downward speed, eventually reaching a max speed called: Terminal Velocity.
   Fall Speed should be determined in a range between a minimum of 0 spd for safe speed and a maximum of “x” spd for terminal velocity.
   Umbrella Break Condition: Reopening the umbrella at terminal velocity causes the umbrella to break.
   Mitigation: Players must periodically flutter (open/close) the umbrella during long falls to reset their speed and keep velocity in a safe range.
   Failure States:
   Ground Impact: If the player reaches terminal velocity and hits a platform, the character will slam into the ground with a cartoony "splat".
   Out-of-Bounds: Falling for too long in the play field, or falling past the bottom of the screen triggers a Looney Tunes-style whistling fall sound effect. (note: off-screen audio is crossfaded to 0db in “x” seconds by the game engine).
   D. Success & Failure States
   Success Condition
   Win Trigger: Player landing on the "Finish" platform. The character dances.
   Failure Conditions
   Out-of-Bounds: Player falls off-screen.
   Terminal Impact: Player lands on any surface at terminal velocity.
   Prototype Behavior
   Instant Level Reset: On failure trigger, immediately reload/reset the current level at the player's initial starting spawn point (no delay or game-over menu for prototype).



## E. Levels
Arrows indicate the direction of the wind. Level 10 - 12 are zoomed out because of the distance between the Start and Finish platforms. Mechanics remain the same.
Level 1 & 2: src/assets/art/levels_1-2.png
Level 3 & 4: src/assets/art/levels_3-4.png
Level 5 & 6 & 7 & 8: src/assets/art/levels_5-8.png
Level 9 & 10 & 11 & 12:src/assets/art/levels_9-12.png



Prototype To-Do List:
Scene Creation
Create a white block as the character
Create two white rectangular blocks as the Start platform and Finish platform.
Give the character collision detection and gravity
Give the Start and Finish platform collision detection
Code left and right movement into the character via WASD and the arrow keys.
Insert an integer for gravity and then administer a fall test using Level 10’s layout. If you like the way he picks up speed, write down the decimal and send it with the prototype in our Discord. Remember Level 10 is zoomed out.
Terminal Velocity
Once we narrow a number that feels right, we’ll administer a second test in Level 11.
Level 11 will test the feeling of the character’s terminal velocity. Play with it and then send the decimal number with the prototype in the Discord.
Once we narrow what feels right, then we’ll add the Umbrella mechanic.
Umbrella
Add the Umbrella mechanic and test it within Level 10’s layout.
Code the Umbrella to open when the character is not standing on a platform
(note: this should trigger the Umbrella to open automatically once the player steps off a platform)
Code the ability to open and close the Umbrella through the command of the Space Bar.
Perform a standing test and press the Space Bar multiple times to open and close the umbrella and determine if the code is working properly.
The Float Test
Code the Umbrella to heavily slow the downward fall of the character. Then test the speed of moving the player laterally in the air. Find what feels like the right speed of descent and the Umbrella’s mid-air turning speed, and send the decimals and their respective names (e.g. Umbrella Fall: 3.6, Turning Speed Acceleration: 0.2) with the prototype in the Discord.
After we’ve narrowed what feels right, we will administer a test in Level 10. If it feels good to walk off the platform, float, fall, catch yourself while falling, and float down to the Finish platform, then we’ll move onto adding the next mechanic: Wind Currents.
Wind Currents
Create Level 1.
Add upstream wind currents.
Administer a test in Level 1, getting from the Start to the Finish. Send the numbers and this version of the prototype in Discord.
Then add Level 2. Test an upward slope of an air current and how it feels. This may make us tweak the mid-air acceleration turning speed. Send the prototype in Discord.
Then add Level 3. Test how it feels when the character drops through the air current and onto the Finish platform. 

<!-- current revision: 26 -->
## Revision 1
Hey bro, here's some improvements I wanted to tinker with:

**Ground Speed**
· I think he's moving quickly, perhaps we reduce his ground top speed a bit and slow his rate of acceleration a bit too.
**Gravity**
· Slow down the rate of acceleration Gravity has on him a little bit. He reaches top speed a bit fast. I want the player to have a little more time in correcting their falling speed.
**Umbrella **
· Increase the clamp or the rate of acceleration time by a few milliseconds when opening the Umbrella, so it eases him into his max floating speed a little more.
· Make him bob up and down at the top of an air current like how holding jump in Minecraft, while on water, makes you bob up and down. I wonder if the transition between air current speed and the player's top vertical speed needs a slightly longer rate of deceleration.
**Mid-Air Turning**
· Slow his rate of acceleration when he turns direction in mid-air so it feels a tiny tiny bit more floaty. I don't want to lose his responsiveness, but enough where you can feel the floatiness of being in the "air".

**TL;DR:** I want him to feel a little more like a weighted feather. Responsive, yet a little floaty.

Umbrella (mini design doc)
Genre: Arcade
Platform: Desktop
Perspective: 2D, fixed-screen, side-scroller
Gameplay Length: 10s-30s per level


### A. Core Gameplay Loop
Open/Close Umbrella
Float/Pass through Jet Streams
Land on the “Finish” platform to win

### B. Movement & Controls
Walk: Use WASD or Arrow Keys to move left or right on the ground and in the air
Open/Close Umbrella: Space Bar
The Umbrella automatically opens up when the player steps off a platform.
In Mid-Air: The player may close and reopen the Umbrella themselves.

### C. Core Mechanics: Umbrella and Physics
Quick Guide: Float Speed, Mid-Air Turn, Wind Currents, Fall Speed and Terminal Velocity
1. Umbrella State
   States: Open (float/catch air) and Closed (free fall).
   Default Behavior: Opening the umbrella heavily slows downward acceleration and allows floating. Closing the umbrella immediately initiates standard gravity/falling.
2. Wind Currents
   There are two types of wind currents: directional wind currents and no wind currents.
   Visual Indicator: Marked by directional arrows (up, down, left or right) or none at all.
   Open Umbrella Interaction: When inside a wind current with an open umbrella, the player is pushed in the direction of the air stream until they reach the current's boundary. If the boundary is reached, the player will gently bob up and down at the edge.
   Closed Umbrella Interaction: Closing the umbrella while inside a stream allows the player to drop through it with some minor air resistance from the upward stream.
   Super Stream: A supercharged air current. Careful with these, they’ll blow you into a wall and you’ll splat. The rate of the player’s acceleration within the SuperStream should be slow enough for the player to close their umbrella before being whisked into a ceiling.
   Floating
   The Feel: If falling, opening the umbrella will catch your fall and slow your descent.
   Design Parameters:
   Float Speed: Capped at a gentle descending speed.
   Braking Snap: Opening the umbrella mid-fall clamps the float speed within 0.1 to 0.2 seconds (I think?) for a snappy, responsive catch.
   Air Current Interaction: Pushes the character in the direction of the wind, changing their vertical/horizontal direction in about 0.5 - 0.7 seconds (?).
   Mid-Air Feel (Left & Right Movement)
   The Feel: Think of turning around in water physics!
   Design Parameters:
   Mid-Air Turn: Should take anywhere between 0.5 - 0.8 secs (?) to turn the opposite direction.
   Momentum Carryover: Ground speed momentum carries over to air speed.
   Low Friction Air: When the player lets go of the movement keys, the float should gently slide them forward before coming to a stop.
3. Fall Speed & Break Mechanic
   Terminal Velocity: Falling continuously without opening the umbrella builds up the player’s downward speed, eventually reaching a max speed called: Terminal Velocity.
   Fall Speed should be determined in a range between 0 spd and “x” spd for terminal velocity.
   Umbrella Break Condition: Reopening the umbrella at terminal velocity breaks the umbrella.
   Mitigation: Players must periodically flutter (open/close) the umbrella during long falls to reset their speed and keep velocity in a safe range.
   Failure States:
   Ground Impact: If the player reaches terminal velocity and hits a platform, the character will slam into the ground with a cartoony "splat".
   Out-of-Bounds: Falling for too long in the play field, or falling past the bottom of the screen triggers a Looney Tunes-style whistling fall sound effect. (note: off-screen audio is crossfaded to 0db in “x” seconds by the game engine).


Fall States: In a free fall, he will turn upside-down as a visual indicator of his fall speed.
Safe Fall: Upright
Close to Danger Fall: Sideways (Umbrella will save you)
Terminal Velocity: Upside-Down (Umbrella breaks)
"C:\Users\konst\Documents\__p\umbrella\src\assets\art\fall-image.png"

### D. Success & Failure States
Success Condition
Win Trigger: Player landing on the "Finish" platform. The character dances.
Failure Conditions
Out-of-Bounds: Player falls off-screen.
Terminal Impact: Player lands on any surface at terminal velocity.
Prototype Behavior
Instant Level Reset: On failure trigger, immediately reload/reset the current level at the player's initial starting spawn point (no delay or game-over menu for prototype).
"C:\Users\konst\Documents\__p\umbrella\src\assets\art\success-failure-states.png"

### E. Levels:
"C:\Users\konst\Documents\__p\umbrella\src\assets\art\levels_1-4.png"

"C:\Users\konst\Documents\__p\umbrella\src\assets\art\levels_1-4.png"
"C:\Users\konst\Documents\__p\umbrella\src\assets\art\levels_5-6.png"
"C:\Users\konst\Documents\__p\umbrella\src\assets\art\levels_7-10.png"
"C:\Users\konst\Documents\__p\umbrella\src\assets\art\levels_11-12.png"
"C:\Users\konst\Documents\__p\umbrella\src\assets\art\levels_13-16.png"
"C:\Users\konst\Documents\__p\umbrella\src\assets\art\levels_17-18.png"
"C:\Users\konst\Documents\__p\umbrella\src\assets\art\levels_19-22.png"
"C:\Users\konst\Documents\__p\umbrella\src\assets\art\levels_23-24.png"

Prototype To-Do List:
Scene Creation
Create a white block as the character
Create two white rectangular blocks as the Start platform and Finish platform.
Give the character collision detection and gravity
Give the Start and Finish platform collision detection
Code left and right movement into the character via WASD and the arrow keys.
Fall Speed and Terminal Velocity
Administer a fall test using Level 10’s layout (remember Level 10 is zoomed out). If you like the way he accelerates while falling, write down the decimal and send it with the prototype in our Discord. We’ll go back and forth to determine the best acceleration number and top speed.
Then, Level 11 will test how it feels to enter terminal velocity. Just a visual test.
Once we narrow what feels right, then we’ll add the Umbrella mechanic.
Umbrella
Add the Umbrella mechanic and test it within Level 10’s layout.
Code the Umbrella to open when the character is not standing on a platform.
(note: this should trigger the Umbrella to open automatically once the player steps off a platform)
Code the ability to open and close the Umbrella through the command of the Space Bar.
Perform a standing test and press the Space Bar multiple times to open and close the umbrella and determine if the code is working properly.
The Float Test
Code the Umbrella to heavily slow the downward fall of the character. Then test the speed of moving the player laterally in the air. Find what feels like the right speed of descent and the Umbrella’s mid-air turning speed, and send the decimals for both values (e.g. Umbrella Fall: 3.6, Turning Speed Acceleration: 0.2) with the prototype in the Discord.
Then, test if it feels good to walk off the platform, float, fall, catch yourself while falling, and float down to the Finish platform, then we’ll move onto adding the next mechanic: Wind Currents.
Wind Currents
Create Level 1.
Add upstream wind currents.
Administer a test in Level 1, getting from the Start to the Finish. Send the numbers and this version of the prototype in Discord.
Then add Level 2. Test an upward slope of an air current and how it feels. This may make us tweak the mid-air acceleration turning speed. Send the prototype in Discord.
Then add Level 3. Test how it feels when the character drops through the air current and onto the Finish platform.



## Revision 2
## Revision 3
**Tuning**
· Import the level designer's tuned constants (umbrella-tuning-2026-10-21T00-57-37.json) as the new defaults.
· Hide the lil-gui on start; typing "cmonc" shows it.
· On level 4 and 5 the player is pushed to the sides when trying to land on the finish platform.

**Levels**
· Make the Walldorfs in Level 13 - 14 not dangerous to touch.
· Have the angry Walldorf in Level 15 charge straight on, not diagonally.
· Level 22's air current should be a Super Stream.
· The wind currents in Level 13 - 15: level them with the Start and Finish platform and bring them in closer to both platforms.

**Level Editor**
· A level editor like Spin&Mow's, with the Umbrella game elements. Typing "cmonc" also shows a semi-big "OPEN EDITOR" button in the bottom left, leading to the /editor page for building and playtesting levels, which can export levels as .json files for importing.
· In dev mode, campaign overrides saved in the editor are written into the repo (data/campaign-overrides.json).
## Revision 4
**Multi-screen levels**
· Levels can be bigger than one screen: the camera scrolls with the player's movement, clamped to the world edges (level 27 is the first scrolling level, three screens wide).
· The level editor supports scrolling levels: world size and screen size, the screen grid and start screen, zoom and pan.

**Mobile view**
· A "Toggle Mobile view" button in the editor shows and playtests the level on a portrait and a landscape phone at the same time.
· Mobile controls: a left/right joystick bottom-left and an open/close umbrella button bottom-right.

**Walldorf (lunging pillar) toggles**
· Lunge speed customization.
· Proximity trigger: attacks when the player is in the air and nearby (like a Thwomp).
· Trigger radius, to change the size of the trigger zone.
· Non-hostile: his lunge attack doesn't hurt the player.

## Revision 5
**Levels bucket (shared level editing)**
· Level edits are stored online: the designer edits on the website, and every Save, Delete, Overwrite and Revert uploads at once (editor password, Sync button).
· The newest edit of each level wins, wherever it was made; the game on the website plays the latest campaign levels right away.
· Every new build pulls the latest levels first, so a revision ships them.
· Works offline: edits stay in the browser and upload once the server is reachable again.
· Export library: one file with every saved level and every changed campaign level, as a manual backup.

## Revision 6
**Campaign order**
· Reorder (level editor): drag the campaign levels into any order — e.g. level 11 at level 10's place and level 10 after it.
· Saved custom levels can be dragged into the campaign as levels of their own, and taken out again.
· The order syncs like level edits (newest wins) and every build ships it.
**Tuning**
· The designer's tuning of 22 Oct is the new default (float speed, Super Stream resistance, wall splat, mid-air turning and drag; level 3, 7 and 8 currents).
· New feel slider: walk speed deceleration — how quickly the player stops on the ground.

## Revision 7
**Umbrella and wind**
· The open umbrella has its own hitbox for air currents: a draft that reaches only the canopy now catches it (playtester feedback).
**New level pieces**
· Checkpoints: touch the flag, and a fall brings you back there. For a perfect run, a "Restart from the beginning" button stays up for 3 seconds after each checkpoint revive.
· Buttons on 6 coloured channels: toggle (on / off) or timed (e.g. 5 seconds on). They switch platforms on or off and change a current's direction and/or strength.
**Players make levels**
· Level editor for players: menus (File, Edit, View, Level, Help), tools grouped by purpose, every keyboard shortcut shown on its button. Players save locally and can open campaign levels as their own copy; campaign tools stay with the designer.
· Share links: one link rebuilds a level exactly, opens it and saves it to the player's levels ("My levels" in the level selection).
· Community levels: browse best rated, newest or most played; submit up to 5 levels per week; rate 0–5 stars after winning or failing a level.
· Poki and YouTube Playables: share links only — no community and no editor.
· Designer: rename campaign levels in the Reorder dialog by mechanic or theme.
**Settings**
· Pause menu in the game (⏸ or Esc): Resume, Restart, Settings → General → Language. The level editor has the same language dropdown in its top bar.

## Revision 8
**Characters as in the design doc**
· Pweeg: round head, dot eyes, hands (one carries the furled umbrella), short legs; free fall with arms up and the feet curled up, sideways when faster, upside-down with goggle eyes at terminal velocity.
· The umbrella: white with one red panel, scalloped rim, ball tip, J-handle; leans into the drift.
· Walldorf: two stacked eyes, angry brows when it can charge; its colour tells what touching it does — red deadly, grey-blue solid, amber bouncy.
· Prickbait (the mine): spiky round body, angry brows, eyes that follow Pweeg.
**Walldorf behaviour (level editor)**
· On touch: deadly, solid block, or bouncy bumper (knocks Pweeg back, much harder while it charges), with a bump sound.
· Follows the player: freely, left/right only, up/down only, or along a path where it slides to block his way.
**Rules**
· Falling too long (6 s free fall with the umbrella closed or broken) counts as out of bounds.
**Intro**
· Before Level 1: cool Chad front-flips in and floats across the current; Pweeg walks in, climbs down and looks at the player, and Level 1 starts from there. Once for new players, skippable, "Watch intro" in the pause menu.
**Community**
· Every community level shows a preview image; grid layout (default) or list.

## Revision 9
**Level editor**
· Level dropdown in the top bar (campaign and saved levels), Reorder button for the designer, Shift+← / Shift+→ for the previous / next campaign level.
· Test mode: ‹ › buttons and a horizontal swipe step through the levels without leaving the test.
· Cutscene mode (designer): the intro is data you can scrub, play and edit — segments, poses, placement by dragging, sound cues, fades; saved on the server too.
**Props and enemies**
· Ventilator: whirring blades, landing in one shreds the player (editor tool, key W).
· A Walldorf placed in the editor is a bouncy bumper from the start; a charging or fast-moving Walldorf no longer kills through a solid block or passes through Pweeg.
**Rules**
· A landing splats only at terminal velocity; the umbrella still breaks when reopened near it.
**Intro**
· Pweeg stops on the last pose, looking at the player, until the first key, tap or stick move; then Level 1 begins.
**Sound**
· New sound pass: cloth and rib sounds for the umbrella, a score that reacts to currents and speed, enemy sounds for Walldorf and Prickbait (warning before a charge, fuse-like ticking, bump and slam).

## Revision 10
**Enemies**
· A triggered Walldorf (Thwomp) watches a rectangle in front of it, as in design doc v0.10.0: its length and width are sliders in the level editor, the zone is drawn on the canvas, and older circular triggers can be converted.
**Level editor**
· Reorder dialog: a delete button on every campaign level, with a confirmation prompt; deleting takes effect on Save order.
**Sound**
· Sounds are back to their Revision 7 state; the Walldorf and Prickbait sounds stay.
**Design doc**
· Checked against v0.10.0 (cutscene editor, tuned variables, reverted sounds); the tuned values still need the designer's export.
## Revision 11
**Gates and challenge levels**
· Gates (editor tool G) are green warp pipes: open the umbrella inside one and a hyper current carries Pweeg up through a cutscene into a challenge level; winning it carries him back out at the gate.
· A level that a gate leads to is a challenge: the campaign skips it, and the level selector unlocks it once reached.
**Collectibles**
· Stars, golden umbrellas or golden clouds (editor tool T), chosen per item; the best count per level is kept, shown on the level tile, and counted live in a gold badge in the top right.
**Level editor**
· Reorder dialog: a delete button per level with a confirmation, also for saved levels; deleted levels stay gone.
· Player start: a "start with the umbrella open" toggle; an open umbrella on a platform catches currents.
· Walldorf charge zone is a rectangle in front of it (Thwomp), with length and width.
**Community**
· Submitting a level with the name and author of one of your own asks to overwrite it, in a styled confirmation card; plays and ratings stay.
**Sound**
· Mine fields are quieter: one alert voice, a thinner fuse ticking when several mines are close.

## Revision 12
**Chapters**
· The campaign is split into chapters; Chapter 1 holds every current level. In the editor's Reorder dialog chapters are rows above their levels: rename, subtitle, move, delete, add, and pick the chapter a new player starts with. Saved on the server with the campaign order.
· Chapter card: "Chapter N" and its subtitle with a chapter sound for 3 s on a chapter's first level; the start chapter's card plays right after the intro.
· Game Jam chapter: campaign and saved levels put together for the jam; only the itch.io build plays it (as the whole game), and the editor can test it on any build.
**Portal ads**
· An interstitial when Pweeg dies, never in the first 240 s of play and at least 121 s apart, before the respawn. 20 taps in a row on the level label request a rewarded ad; typing "cmunc" an interstitial (tester shortcuts).
· Ads and the menus silence the music and sounds; the click-to-play screen and the intro are not gameplay for the portals.
**Art**
· ?art=lantern opens the "Paper Moon" lantern-festival look (the normal game, painted); its art is being painted piece by piece, starting with the night sky, the ledges, the finish pad and the parasol.

## Revision 13
**Art styles**
· Lantern currents are folded washi paper strips: blue for a regular current, golden with bold arrows for a Super Stream.
· The finish is a festival dais (lantern); enemies and props follow the concept art; mines blow up on touch.
**Phones**
· Held upright, the level fills the screen's height and the camera looks ahead the way Pweeg moves.
**Level editor**
· Swing arcs can be angled, and every repeating motion has a start position.
**Poki**
· Poki builds can be made in one art style (lantern) and run fully offline with the campaign baked in.

## Revision 14

## Revision 15
**Players**
· No "Chapter N" is shown in the game: the level selector and the chapter card show only a name or subtitle the designer gave.
· Touch controls: a bigger stick with a touch area past its drawing and feedback while held; never fully opaque (0.85) and see-through when Pweeg or any level object is behind them; on levels 1-2 they pulse until used 3 times each.
· Currents cannot lift Pweeg above the top bar; a restart resets his drawn pose; the level grid sits below the HUD; no focus ring after a click; the first load shows the wordmark at once.
**Level editor**
· The Game Jam chapter is now the Playtest Build: the levels one playtest round ships. Spikes point any way (angle box + 90 degree helpers).
**Poki**
· `pnpm poki:deploy-quick-playtest` builds, uploads and QAs a Poki version that plays only the Playtest Build chapter (--playtest-chapter; --skip-qa-testing skips the Inspector).

## Revision 16
**Players**
· A phone or tablet held upright shows a "turn your phone sideways" card (drawn / lantern looks) until it is turned; the game is frozen behind it.
· The pre-game intro cutscene is off (feature flag VITE_APP_INTRO_ENABLED=false in .env; true brings it back).
· Landscape levels are framed on their main items (start, finish, platforms, hazards...) so both ends are in view from the first frame, with little empty space at the sides and none below the out-of-bounds line.
**Level editor**
· Standalone arrows (the hint board's black arrow: any number, any angle, any size) and, for the designer, picture boards with drag-and-drop images stored on the levels bucket with the level; picture boards hang from two ropes above the screen's top edge and sway a little in the wind.

## Revision 18
**Level editor**
· History for every edited level (designer, Level > History): one version per day (the latest edit of the day) and the last 50 saves, kept on the levels server and in the browser; loading one opens it in the editor, nothing is replaced until it is saved.

## Revision 19
**Level editor**
· Picture boards can be turned (rotation handle and number box).
· Platforms: One-way (pass up through, only stops a fall from above) and Drop-through (open the umbrella on it to sink through).
· Sound effects (designer): upload .ogg files to replace a game event's sound (umbrella open / close, landing, finish, hit, collectibles, cloud melting...) on a level.
· Removable clouds can be turned; the camouflaged one fades out as one layer without particles, and with "Returns after (s)" comes back once the player has left it.

## Revision 21
**Players**
· Picking up a collectible (golden umbrella, star, golden cloud) or the medallion plays a recorded coin sound.
· The loading screen draws in the game's display font from the first frame.
**Builds**
· `pnpm build:poki-jam-playtest`: the Poki playtest build in the drawn look, playing only the jam / Playtest Build chapter.
**Level editor**
· Player Warp (the former room trigger, blue in the editor) with its exit: touching it, or a button switching on its channel, moves the player to the exit, with or without a black fade, umbrella open if he arrives in the air; it can be made visible in the game.
· Common Coin tool: a click places one coin, a drag fills a box with a grid; one click selects the grid, a double-click opens it to pick single coins.
· Palette groups Warps (Bonus Room, Player Warp) and Collectibles (Common Coin, Umbrella Coin, Medallion); the old hint boards are under Level → Old elements; the Timer is now the Timed trigger.
· Level option Auto Open umbrella (on by default).
**Players**
· Common coins and a wallet counter (0–999,999, saved) top left.
· A trigger more than half covered by something solid does not work (cheat mode logs "Trigger Obscured").
· One camera for every level: one screen fitted on any device, following the player smoothly (Screen transitions, Fixed Screen and Vertical Camera keep theirs).
· No more deaths when wedged between the corners of sloped platforms.

## Revision 22
**Level design**
· Timed Doors that are turned no longer drift when opened by a button.
· Screen transitions cut to the next room with no slide; the camera is bound to the player's room.
· A player squeezed between platforms closing in on each other dies.
· Room triggers: a Bonus Room gate set to "Room trigger" moves the player to a second start (the gate it leads to, standing or falling) behind a black fade.
**Tools**
· `pnpm download:recordings` also writes a PDF analytics dashboard per game version.

## Revision 23
**Interface**
· Fullscreen button in the top bar of the browser game (enter / exit), so it plays like an app; hidden in the native app, an installed web app and where the browser or portal refuses fullscreen.

## Revision 26
**Players**
· Up boost: holding Up / W in the air with the umbrella open adds +5 to the upward speed (capped at +5): a float down slows, a rise in an updraft gets faster; letting go returns to normal.
· Walking onto the finish wins as landing on it does (Level 4: stepping off the cloud column onto the finish beside it).
· A Timed Door's cutscene plays every time its button opens the door, not only the first time.
· Walking into a ledge a little higher than the feet steps up onto it.
· Ladder warps: climbing past a ladder's warp point fades out and brings the player out of the linked ladder's warp point, climbing by himself until he is clear of it; warp points are marked in the game (turning green arcs with the way to climb in).
· Keys follow the player and fly into the nearest locked door to open it; treasure chests stream their gold into the coin counter when the player is near and pay the rest plus a bonus at a touch.
· Parallax layers behind and in front of the level.
**Level editor**
· Platforms can be made Slippery: no resting or running on their slopes.
· Screens tall / Height grow and shrink the level at the top, not the bottom.
· Ladder warps: one warp point per ladder (top, middle or foot), set with the dots beside the ladder or the Inspector, linked to another ladder; the set dot again removes it.
· Treasures group: Key, Locked door, Treasure chest (gold and bonus per chest).
· Periodic wind gusts on any current (Inspector): it blows for a set time, then is calm for a set time, over and over, with a delay for the first gust; its arrows fade in just before each gust (for Levels 7 and 8).
· Parallax layers (Level panel): BG3, BG2, BG1 behind the level and FG1 in front, one repeating image each with speed, axis, drift, height, offset, opacity.

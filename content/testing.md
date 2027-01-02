# Cartogrim tester guide

## Welcome

Thanks for testing. Cartogrim is for painting battle maps and dropping them straight into Roll20, with the grid, walls, doors and lights already set up. It runs in your browser, which is new, and as a desktop app for Mac and Windows, now in version {{version}}. The [change log](/changelog/) lists what each version added.

The main question this test answers: **can you make a map you'd actually run a session on, and does it land in Roll20 correctly?** Plan on 45–60 minutes. Rough edges are expected, and every one you report helps.

## In your browser

[Log in](/login/) with Google or Discord. This is the newest part, so please start here, and do a few things on purpose that you'd rather not do with a real map:

- [ ] **Get in.** How long does it take from the login page to your first map? Did anything make you stop and think?
- [ ] **Trust it.** Paint for a while without saving, then close the window. Open Cartogrim again: is everything there?
- [ ] **Change computers.** Log in somewhere else, in another browser if you can, and open the same map. Does it look the same, with your own pictures and your art packs?
- [ ] **Lose the connection.** Turn off your Wi-Fi, keep painting, close the window and turn it on again. Does My maps offer your work?
- [ ] **Open a map twice.** Change it in both windows. Do you understand what Cartogrim asks, and is either work lost?
- [ ] **Bring your maps along.** Press **Open a file…** in My maps and choose a project from the desktop app. Then choose **Download a copy** in the menu on a project and open that in the desktop app.
- [ ] **Look at your profile.** Press the round button at the very bottom left while a map is open. Change your name, and add a second way to log in if you have one. Is your map still as it was? Did you find everything about your account there?
- [ ] **Start from a finished map** in My maps. Was it clear that you can change everything in it?
- [ ] **Delete and bring back** a project. Then look at [your account](/account/): is it clear what is kept about you?

Tell us which browser you used: Chrome, Edge, Firefox or Safari.

## Installing the desktop app

The app isn't signed by Apple or Microsoft yet, so your computer will warn you the first time you open it. That's expected for a test build; the steps below get past it once, and after that it opens normally. Once installed it is still called **Map Maker**, the old name of Cartogrim.

**Mac** (macOS 11 or later, Apple silicon or Intel):

1. Open the `.dmg` you downloaded.
2. Drag **Map Maker** into **Applications**.
3. Double-click it. When macOS says it can't check the app, close the message.
4. Right-click (or Control-click) **Map Maker** in Applications, choose **Open**, then **Open** again.
5. No **Open** button? Go to **System Settings → Privacy & Security**, scroll down, and press **Open Anyway**.
6. If macOS says the app "is damaged", open **Terminal** and run `xattr -cr "/Applications/Map Maker.app"`, then open it again.

**Windows** (10 or 11):

1. Run the setup `.exe` you downloaded.
2. If you see "Windows protected your PC", click **More info**, then **Run anyway**.

If you can't get it open at all, stop there and report it: that's a useful finding too.

**Updates:** From 0.2.2 on, Cartogrim tells you when a new version is ready. Press **Update and restart**; if your map has unsaved changes, it asks whether to save first.

## What to try

Work through these in order, ticking each one off. Note anything confusing, slow, ugly or broken as you go, even small things. Tool keys are in brackets; on Windows, use Ctrl wherever this says Cmd. Press `?` in the app to see every shortcut, and change any you don't like.

- [ ] **Start from a finished map.** Press **New project**, name it, and pick one of the twelve finished maps. Look around: scroll to zoom; Space-drag or middle-drag to pan.
- [ ] **Start a blank map.** New map (Cmd+N), **Blank**, about 20 × 15 squares. Both maps are in the same project: switch between them with the map's name at the top.
- [ ] **Paint the ground** (B). Pick a texture on the left and try Pencil, Rectangle and Fill, then the Soft brush. Put two textures side by side and look at the border between them.
- [ ] **Build a house** (O). Drag a box to make a room, then draw a second one touching it. Pick a roof on the right. Add a door and a window with the Walls tool (W): pick Door or Window on the right, then point at a wall and click where it shows. Hide the **Roofs** layer to see inside.
- [ ] **Change a finished room.** With Select (V), double-click its floor and give it another floor or kind of wall on the right. Then drag one of its walls to make it larger. Did the doors, the floor and the roof come out right?
- [ ] **Furnish it** (Select, V). Drag a piece from the library onto the map, or click it and then click the map. Search for something by another word, such as "fire" or "sleep": did it find what you meant? Turn (R), resize (`]` and `[`) and mirror (F) it before you place it, and try the same on a few that are already there. Pick several and change their angle or size together. Delete one. For trees, rocks, crates and barrels, try their other versions in the panel on the right.
- [ ] **Copy the whole house.** With Select, drag a box around it, copy (Cmd+C) and paste (Cmd+V), then click where it should go. Did the floor, the furniture and the roof come along?
- [ ] **Set down a ready-made room.** In the library, open the **Saved** tab, click the Tavern bar and click the map. Try others, and turn one (R) before you set it down. Which room did you look for and not find?
- [ ] **Save a room of your own.** Double-click the floor of a room you furnished and press **Save to Library…** on the right. Then open another map, or another project, and set it down there. Is everything in it, in the right place?
- [ ] **Download the new art pack.** You don't have to update for it if you have 0.14.0 or newer. At the bottom of the library, press **Art packs…**, then **Download** beside Wolfwinter (10 MB). Its pieces get a button of their own above the library, its textures are with the others, its five rooms are in the **Saved** tab, and its two finished maps are under New map. Build a piece of winter with it, on snow and on bare ground. Does every piece stand out from the snow? Which one did you miss?
- [ ] **Walk through the ship.** Start a new map from **The Ice-Held Ship** and go from the ice over the plank onto the deck, through the hatch into the hold, and on to the throne of ice. Page Up and Page Down change the floor. A secret door, the notes and two dangers are only for you: does your players' picture give any of them away? Would you run it as it is? What would you change first?
- [ ] **Use three packs together.** Download Haunted Valley (13 MB) and Swallowed Temples (10 MB) too, and put pieces of all three on one map. Then press **Remove** beside one of them: is the map still whole? Does Cartogrim still start as quickly?
- [ ] **Share a map made with a pack.** Send a project that uses a pack to a friend who has this version but not the pack. Does the map still look right?
- [ ] **Move and turn it.** Box a house and drag it somewhere else, then turn it (R, or Shift+R the other way) and mirror it (F). Is anything left behind, or in the wrong place?
- [ ] **Make the map larger.** Choose **Edit → Map size…**, add ten squares on one side, and keep building there. Then try making it smaller and undo that.
- [ ] **Dig a cave** (O, then **Cave** on the right). Drag to dig, Alt-drag to fill rock back in, and join the cave to a room with a door or an opening.
- [ ] **Scatter a forest** (T). Paint an area with Forest, click it, and change the density or Reshuffle. Alt-drag a clearing through it.
- [ ] **Draw a road or river** (P). Click a few points and press Enter. Drag a point to reshape it. Check that trees keep off it.
- [ ] **Add lights** (L). Pick Torch, Candle, Campfire or Moonlight on the right, then click the map. Put a few close together: can you still see the floor? Then go back to Select and move one by its dot.
- [ ] **Undo and redo.** Cmd+Z and Cmd+Shift+Z through a few steps, and Cmd+Z once while you're still drawing a wall or a road.
- [ ] **Look closely.** Is the map sharp on your screen, and smooth when you move and zoom it? Does your computer stay cool and quiet when you leave Cartogrim open? If it's slow, turn off **Sharp map** in Settings and tell us.
- [ ] **Open Settings** (Cmd+,). Change something, and give one shortcut a key you like better. Was there a setting you looked for and didn't find?
- [ ] **Ask for help.** Open the **Help** menu and try all three. Does each page open in your browser, and does the report page know your version and system?
- [ ] **Save and reopen.** Save (Cmd+S), quit the app, start it again and open the project. Is everything still there, your settings too? Then change something and close the window: does it offer to save?
- [ ] **Hide something.** Put a secret door in a wall (W, then **Secret door**), and a trap on the floor. Pick the trap and press **Only for the GM**. Copy the room to another map: are both still secret there?
- [ ] **Name your map.** Take the Text tool (N) and write a name on the map. Try the five kinds of letters, another size and an angle. Then choose **Note**, click three rooms and write what is in each. Are the letters easy to read? Did you miss a kind of letter?
- [ ] **Move it all.** Box a house with a name and notes, then drag, turn and copy it. Did they come along? Which numbers did the copies get?
- [ ] **Go upstairs.** Start a project from **The Crossing Inn** and go through its three floors with Page Up and Page Down. Then build a house of your own and choose **Edit → Floor above**. Are the walls and windows where you expected them? Furnish it, and add a cellar.
- [ ] **Join the floors.** Set down stairs, and press **Put stairs there** on the right. Then **Go there**. Do both ends fit? Try a trapdoor too.
- [ ] **Move the inn.** In The Crossing Inn, draw a box around the house on the ground floor and drag it, then turn it (R). Look at the other two floors: did they come along, and do the stairs still match? Undo from the cellar. Then export all floors to Roll20 and check them there.
- [ ] **Set down a house.** Start a blank map, open the **Saved** tab and set down The Crossing Inn. Are its upper floor and its cellar there? Would you use it next to a street of your own?
- [ ] **Send a room.** Save a house to the Library, choose **Save as file…** in the menu on its picture, and send it to another tester, best from Windows to a Mac or back. They press **Add from file…** in the Saved tab. Is it whole, with its floors and your own art?
- [ ] **Move a forest.** Scatter some trees, go back to Select and drag them. Is it still the same forest? Copy it with a house beside it.
- [ ] **Export all floors.** Export the house with three floors, or the ship, into one folder, then once more into the same folder. Does it ask before it replaces the files? Tell us whether you're on Windows or a Mac.
- [ ] **Export for Roll20** (Cmd+E). With secrets on the map, does the window say what it hides, and do you get two files? Export a `.uvtt` file at 70 pixels per square, then try 140 or 175 and compare. Next section: putting it into Roll20.
- [ ] **Make a real one.** Build a map you'd actually use next session, at whatever size you like. This is the test that matters most.

## Putting it into Roll20

We can only learn from you how the upload goes in a real game, so your results here matter most. A free Roll20 account is fine; tell us which account type you used.

1. On roll20.net, create a new game or open an empty test game, and launch it.
2. Open the **Page Menu** (the page toolbar at the top) and look for an option to upload a **Universal VTT** (UVTT) file. Choose the `.uvtt` you exported.
3. Can't find that option, or the upload is refused? Take a screenshot and note any error. Then export again as **Image only**, upload the picture to the map layer, and set the page size to the number of squares the app shows.

Once the map is in, check:

1. **Grid:** do the map's squares line up with Roll20's grid, all the way to the far corner?
2. **Walls:** on the Dynamic Lighting layer, are there wall lines sitting on the walls in the picture, and around caves, buildings and pillars?
3. **Doors:** is each door a door you can open and close?
4. **Windows:** did windows come in as windows, or as doors or walls?
5. **Lights:** drop a token with vision into a room. Does it light up where you put lights?
6. **Look:** does the map look as sharp and the same colour as in the app?
7. **Secrets:** open the page as a player. Can you find a trace of the secret door or the trap? Then, as GM, lay the picture that ends in "(GM only)" on the GM Info Overlay layer: does it fit the map? Delete the piece of wall at the secret door on the Dynamic Lighting layer: is the way open then, and was the piece easy to pick?
8. **Notes:** press **Copy notes** in Cartogrim, make a handout in Roll20 and paste them into its **GM Notes**. Are the numbers and titles still headings? Look as a player: can you find any note? Then try to drag one of the headings from the handout onto its number on the map. Tell us whether that works, and whether you're on Windows or a Mac.
9. **Floors:** make a page for each of the three floors and upload its file there. Copy a token that stands on the stairs, open the other page and paste it. Is it on the same square there?

Screenshots of anything that looks off help a lot.

## Reporting a problem

**Where to send it:** choose **Help → Report something…** in the app or use [the report page](/report/), or post in the Cartogrim testing channel on the Discord server you were invited from. Project files and recordings can only go through Discord.

One message per problem is easiest to track. Include:

- **What you did**, step by step, and what you expected to happen.
- **What happened instead**, with a screenshot or a short screen recording.
- **Your computer:** Mac or Windows, and the version (for example macOS 14 or Windows 11). In the browser, also which one.
- **The project file:** attach the `.mapproject` file if the problem is in a map. It holds everything needed to see the problem, including any of your own art it uses.
- **For Roll20 problems:** the exported `.uvtt` or image, and your Roll20 account type.

Ideas and wishes are welcome too: what you missed, what felt slow, and what you'd need before using this for real games.

If the app closes unexpectedly, start it again: it keeps a recovery copy, saved every minute unless you change that in Settings, and offers to restore your work.

## Known limits in this build

No need to report these:

- **Security warnings on first launch.** The app isn't signed yet (see Installing).
- **Builds before 0.2.2 don't update themselves.** If you have an older build, download the newest one once from [the website](/download/); after that, updates come inside the app. Old `.battlemap` files still open.
- **Your own art:** add a folder of it with **Add art folder…** on the left; you'll need its pixels per square, usually 256 or 300. If the size is wrong, add the folder again with another number.
- **The desktop app's saved rooms live on one computer.** In the browser they are in your account. Updates keep them, but uninstalling Cartogrim can remove them. Keep the ones you care about with **Save as file…**. A project holds its own copy of every room on its maps.
- **Notes are plain text.** No bold words, links or pictures in them yet, and in Roll20 they are a copy: change one in Cartogrim, and you copy them again.
- **A token doesn't climb by itself.** In Roll20 each floor is a page, and you copy the token from one to the other.
- **Older versions can't show newer pieces.** Update before you open a map that someone shares with you. A map with pieces from an art pack that is saved in 0.9.0 or older loses their pictures; installing the pack brings them back. To download Swallowed Temples or Wolfwinter you need 0.14.0; a project made with them opens in 0.13.0 too. Before you swap saved rooms, both of you need 0.15.0: an older version shows a house with several floors as newer, and leaves woods out of a room.
- **Maps go up to 100 × 100 squares.**
- **Free Roll20 accounts take uploads up to 20 MB.** The export window warns you and offers WebP or 70 pixels per square when a file would be bigger.
- **Diagonal one-square lines** of a ground texture show as a chain of blobs, because squares that touch only at a corner don't join. Paint diagonal roads and rivers with the Paths tool instead.
- **No phones or tablets without a mouse.** Android is planned for later.
- **Folders of your own art** have to be chosen again at each visit in the browser. The pictures that your maps use stay in your account.

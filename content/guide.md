# Guide

With Cartogrim you paint battle maps and send them to Roll20 with the grid, walls, doors and lights already set up. It runs in your browser, and as a desktop app for Windows and Mac.

## In your browser

[Log in](/login/) with Google or Discord, and you're in. There is nothing to install. You need a computer with a mouse or a touchpad: it doesn't open on a phone.

- **Your maps save themselves**, about ten seconds after a change. The top of the window says **Saved** when everything is in your account. Log in on another computer and they are there.
- **My maps** is where you start. Open the menu on a project to rename, duplicate, download or delete it. What you delete waits 30 days under **Recently deleted**. Or start from a **finished map**: one click, and it's yours to change.
- **Your profile** is the round button at the very bottom left, on My maps and in the editor. It shows whose account is open. Press it to change your name, add a second way to log in, or log out, without leaving your map.
- **No connection?** Keep painting in the open window. Your work stays on that computer and goes online when the connection is back. If you closed the window meanwhile, My maps offers to go on with it.
- **A project from the desktop app:** press **Open a file…** in My maps. The other way round, choose **Download a copy** in the menu on a project and open the file in the desktop app.
- **The same map in two windows:** the second one to save asks you first, and can keep your work as a copy. Nothing is written over.

Log out on a computer that isn't yours: it takes your maps off that computer.

## Install the desktop app

[Download it](/download/) for Windows or Mac. We haven't paid for Microsoft's and Apple's certificates yet, so your computer warns you the first time. After that it opens normally. Once installed it is still called **Map Maker**, the old name of Cartogrim.

**Windows** (10 or 11): run the setup file. If you see "Windows protected your PC", press **More info**, then **Run anyway**.

**Mac** (macOS 11 or later): open the downloaded file and drag **Map Maker** into **Applications**. Open it once and close the message. Then go to **System Settings → Privacy & Security**, scroll down and press **Open Anyway**. If macOS says the app "is damaged", open **Terminal**, run `xattr -cr "/Applications/Map Maker.app"` and open it again.

## Your first map

1. Press **New project**, name it, and pick one of the finished maps. Scroll to zoom, and hold Space and drag to move around.
2. Double-click the floor of a room. On the right you can give it another floor or other walls. Drag one of its walls to make it larger.
3. Drag pieces from the Library on the left onto the map. **R** turns a piece and **F** mirrors it.
4. Pick the light tool (**L**), choose a torch or a candle on the right, and click where it should burn.
5. For a map of your own, choose **Blank** instead, and drag out rooms with the Rooms tool (**O**).

Press **?** in the app to see every shortcut. **Help → How to use Cartogrim** brings you back to this page.

## Into Roll20

1. In Cartogrim press **Export for Roll20** (Ctrl+E, or Cmd+E on a Mac), choose **Roll20 map file (.uvtt)** and save it.
2. In your Roll20 game, open the **Page Menu** and upload that file as a **Universal VTT** file. The walls, doors, windows and lights come with it.
3. No such option on your account? Export as **Image only**, upload the picture to the map layer, and set the page to the size the app shows.

## Secrets

Draw secret doors and traps on the map itself. Your players' map leaves them out.

1. **A secret door:** with the Walls tool (**W**), pick **Secret door** on the right and click a wall. It shows a violet frame and an **S**, for you alone.
2. **A trap, or anything only you should see:** pick it and press **Only for the GM** on the right.
3. Export the **Roll20 map file**. The window lists what it hides from players. Leave **Also save the GM's picture** on, and you get two files.

Then, in Roll20:

1. Upload the map file as always. Secret doors are solid wall there. When your players find one, go to the Dynamic Lighting layer and delete that piece of wall.
2. Choose the **GM Info Overlay** layer, drop the picture that ends in "(GM only)" on the page, and size it to fill the page. Only you see it.

Would you rather open secret doors with a click? Choose **Roll20 door** in the export window. Then right-click each one in Roll20 and turn on **Secret** before your players come to the page: until you do, they can see it.

Send a map with secrets only to people who may know them: the project file holds them all.

## Names and notes

Press **N** for the Text tool.

1. **A name everyone sees:** choose **Name** on the right, click the map and type. Pick the letters, size, colour and angle on the right.
2. **A note only you see:** choose **Note** and click a room. A number appears there. Write its title and text on the right.
3. Click a name or a note to change it, and drag it to move it.

To have your notes at hand in Roll20:

1. Press **Copy notes** under the list of notes, or in the window that comes after an export.
2. In Roll20 make a new handout, and paste them into its **GM Notes**. Only you see what is there.

Your players' map leaves the notes out: number, title and text. But a project that you give to someone has them in it. In versions before 0.12.0 names and notes don't show, and they stay behind when you move a house.

## Upstairs and cellars

A house can have as many floors as you need. Each is a map of its own, exactly over the one beneath.

1. **Add one:** choose **Edit → Floor above** or **Floor below**. An upper floor starts with the outer walls and windows of the house. A cellar starts as solid rock: draw rooms and caves in it.
2. **Go up and down:** click a floor in the list in the corner of the map, or press **Page Up** and **Page Down**.
3. **Join them with stairs:** set down stairs or a trapdoor, and press **Put stairs there** on the right. The other end is now on the next floor, in the right place.

Around an upper floor you see the floor beneath, a little darker, and so do your players. Would you rather paint there? Choose **Own ground** on the right.

**Move the whole house:** draw a box around it with Select. On the right, **All its floors** says which floors go along when you drag, turn, copy or save it. Untick it to move only the floor you're looking at.

Then, in Roll20:

1. Press **Export for Roll20**, leave **Which floors** on all of them, and choose a folder. You get a file for each floor.
2. Make a page for each floor and upload its file there.
3. When someone takes the stairs, copy their token, open the other page and paste it. The squares lie the same on every page.

## Rooms to keep and to send

1. **Keep it:** pick a room, a house or a group and press **Save to Library…** on the right. It's in the Library's **Saved** tab, for every map you make. A house keeps all its floors.
2. **Send it:** open the menu on its picture and choose **Save as file…**. The file has everything in it, also your own art.
3. **Add one you were sent:** press **Add from file…** at the bottom of the Saved tab.

A room that you send holds its secrets and notes too, so send it to other GMs, not to your players.

## Art packs

At the bottom of the Library press **Art packs…**, then **Download** beside a pack. Its pieces, maps and rooms are there when it's done, also without the internet. [See the art packs](/art-packs/)

A pack's maps are under **New project** and **New map**. Some have several floors, like The Drowned Sun in Swallowed Temples and The Ice-Held Ship in Wolfwinter: all of them are in your project at once, and each goes [to its own page in Roll20](#upstairs-and-cellars).

## Updates

Cartogrim tells you when a new version is ready. Press **Update and restart**. In the browser you always have the newest version; when one comes out while you paint, press **Reload**. Your maps, settings and saved rooms stay. The [change log](/changelog/) lists what each version adds.

## When something goes wrong

If the desktop app closes unexpectedly, start it again: it keeps a recovery copy while you work and offers to restore it.

Choose **Help → Report something…** in the app, or go to [the report page](/report/), and tell us what you did and what happened, with a screenshot if you have one. Ideas and wishes are welcome there too.

Want to help test? The [testers' checklist](/guide/testing/) goes through the whole app.

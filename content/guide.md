# Guide

Map Maker is a desktop app for painting battle maps and sending them to Roll20 with the grid, walls, doors and lights already set up.

## Install it

[Download it](/download/) for Windows or Mac. We haven't paid for Microsoft's and Apple's certificates yet, so your computer warns you the first time. After that it opens normally.

**Windows** (10 or 11): run the setup file. If you see "Windows protected your PC", press **More info**, then **Run anyway**.

**Mac** (macOS 11 or later): open the downloaded file and drag **Map Maker** into **Applications**. Open it once and close the message. Then go to **System Settings → Privacy & Security**, scroll down and press **Open Anyway**. If macOS says the app "is damaged", open **Terminal**, run `xattr -cr "/Applications/Map Maker.app"` and open it again.

## Your first map

1. Press **New project**, name it, and pick one of the finished maps. Scroll to zoom, and hold Space and drag to move around.
2. Double-click the floor of a room. On the right you can give it another floor or other walls. Drag one of its walls to make it larger.
3. Drag pieces from the Library on the left onto the map. **R** turns a piece and **F** mirrors it.
4. Pick the light tool (**L**), choose a torch or a candle on the right, and click where it should burn.
5. For a map of your own, choose **Blank** instead, and drag out rooms with the Rooms tool (**O**).

Press **?** in the app to see every shortcut. **Help → How to use Map Maker** brings you back to this page.

## Into Roll20

1. In Map Maker press **Export for Roll20** (Ctrl+E, or Cmd+E on a Mac), choose **Roll20 map file (.uvtt)** and save it.
2. In your Roll20 game, open the **Page Menu** and upload that file as a **Universal VTT** file. The walls, doors, windows and lights come with it.
3. No such option on your account? Export as **Image only**, upload the picture to the map layer, and set the page to the size the app shows.

## Art packs

At the bottom of the Library press **Art packs…**, then **Download** beside a pack. Its pieces, maps and rooms are there when it's done, also without the internet. [See the art packs](/art-packs/)

## Updates

Map Maker tells you when a new version is ready. Press **Update and restart**. Your maps, settings and saved rooms stay. The [change log](/changelog/) lists what each version adds.

## When something goes wrong

If the app closes unexpectedly, start it again: it keeps a recovery copy while you work and offers to restore it.

Choose **Help → Report something…** in the app, or go to [the report page](/report/), and tell us what you did and what happened, with a screenshot if you have one. Ideas and wishes are welcome there too.

Want to help test? The [testers' checklist](/guide/testing/) goes through the whole app.

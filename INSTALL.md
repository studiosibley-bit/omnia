# Installing Omnia

Omnia is free. It keeps everything on your own computer — your work is never sent anywhere.

**Download it here:** https://github.com/studiosibley-bit/omnia/releases/latest — the files
are under **Assets** at the bottom.

Because Omnia isn't paid for with Apple or Microsoft, your computer will warn you the first
time you open it. That's expected. The steps below get past it once; after that Omnia opens
like any other app.

## Mac

1. Download the file ending in **.dmg**.
2. Open it, and drag **Omnia** into **Applications**.
3. Open **Terminal** (press **⌘ Space**, type `Terminal`, press Return). Copy this line, paste
   it in, and press Return:

   ```
   xattr -dr com.apple.quarantine /Applications/Omnia.app
   ```

   Nothing appears when it works. This tells your Mac you meant to download Omnia.

4. Close Terminal, and open Omnia from **Applications**.

You only do this once. Updates install by themselves and don't need it again.

**Why?** Apple charges developers $99 a year to approve apps. Without that, the Mac says
Omnia "is damaged" or "can't be opened" and only offers to delete it. Omnia isn't damaged —
that's just what the Mac says about apps it hasn't approved. (Right-click → Open no longer
gets around it on newer Macs.)

## Windows

1. Download the file ending in **-setup.exe**.
2. Open it. If a blue box says **Windows protected your PC**, click **More info**, then
   **Run anyway**.
3. Follow the installer. Omnia appears in the Start menu.

## Bringing your work across

Work made in the browser version doesn't move into the app by itself. In the browser version,
click **Back up** on the Spaces page and save the file. Then in Omnia, click **Import** on the
Spaces page and choose that file.

## Keeping it safe

Use **Back up** now and then, and keep the file on a USB stick or a cloud drive. Omnia reminds
you after a week of changes.

## Updates

Omnia checks for a new version each time it opens. When one is ready, a message offers
**Update and restart** — your work is kept. You can also check any time in **Settings →
Updates**.

## Privacy

Omnia collects nothing. See [PRIVACY.md](PRIVACY.md).

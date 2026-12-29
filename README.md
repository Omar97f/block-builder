# Block Builder

A small block building game for Android (7.0 and newer).

**Controls:** tap to place, hold to break, drag to look, left stick to move. JUMP, FLY, and a menu for a new world.

## Build the APK on GitHub
1. Create a new repository.
2. Upload everything in this folder (keep the folder structure).
3. Check that `.github/workflows/build.yml` is there. It is a hidden folder, and uploads sometimes skip it.
   If it is missing: Add file > Create new file, name it `.github/workflows/build.yml`, paste the contents.
4. Open the **Actions** tab > **Build APK** (press *Run workflow* if nothing is running).
5. When it turns green, open the run and download **BlockBuilder-apk** under *Artifacts*.
6. Unzip it, open `app-debug.apk` on your phone, and allow installing from this source.

`app/debug.keystore` is a test signing key. Make a private one before publishing the app.

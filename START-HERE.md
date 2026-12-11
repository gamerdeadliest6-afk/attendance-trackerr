# Attendance Tracker
## Start on your Windows laptop

1. Right-click the downloaded ZIP and select **Extract All**. Open the extracted folder and then open **site**. You should see `index.html`, `app.js`, `style.css` and the other app files.
2. Click the address bar of that File Explorer window, type `cmd` and press Enter. It opens a Command Prompt in the correct folder.
3. With your installed Python 3.12, run the command below. Keep that window open while testing.

   ```bat
   py -3.12 -m http.server 8000 --bind 127.0.0.1
   ```

   If Windows cannot find the `py` launcher, run `python -m http.server 8000 --bind 127.0.0.1`. If port 8000 is busy, use 8001 in both the command and the address.

4. Open **http://localhost:8000/** in Chrome or Edge. The app opens directly to Today. Opening the HTML by double-clicking it uses a file URL, which browsers cannot use to register a service worker.
5. Open **Settings**. Select your lab and tutorial batches. For each subject, go to **Subjects → subject name → Starting counts → Edit**. If your portal shows 24 out of 30, enter **30 held** and **24 attended**. If you know only the combined total, put it in **Combined count (type unknown)**. If you know the breakdown, fill the type rows. Enter each class once.
6. Test a Thursday. With P1 selected you should see the four-period Electrical Machines lab and the Mathematics lecture. Mark the lab Present and the total rises by four. Change it to Cancelled and those four disappear. Use Undo mark to return to unmarked. Choose any past date using the date field on Today.
7. Open Settings and wait for **Ready offline**. Close the tab, stop the local server with **Ctrl+C**, then reopen the same address in the same browser profile. The app, privacy policy, settings and marking should still work. Restart the server when testing a new version. Keep local test data separate from your phone data, or move it with Export JSON and Import JSON.

## What goes where

| Path | Purpose |
| --- | --- |
| `site/index.html` | Application entry point and navigation shell |
| `site/style.css` | Phone and desktop layouts, subject colours and themes |
| `site/app.js` | Timetable, calculations, storage, screens and controls |
| `site/manifest.json` | Installation details, icons, screenshots and shortcuts |
| `site/sw.js` | Offline installation and cached application files |
| `site/privacy-policy.html` | Public privacy policy |
| `site/icons/` | 192 px, 512 px and maskable 512 px PNG icons |
| `site/screenshots/` | Install previews with illustrative attendance records |
| `site/.nojekyll` | Makes GitHub Pages serve special directories such as `.well-known` |
| `PLAY-STORE.md` | Listing text, screenshot suggestions and creative sizes |

## Publish for free on GitHub Pages

**Simplest address for your first TWA:** use a GitHub user site such as `https://YOURNAME.github.io/`. This lets the app and Android verification file live in one repository. Replace YOURNAME with your actual GitHub username.

1. Sign in to GitHub. Click **+ → New repository**. If you do not already have a user site, name the new public repository exactly **YOURNAME.github.io**. Add a README so the `main` branch exists, then create the repository. If you already use this site, choose the project-site option below to preserve your homepage.
2. Open the repository and choose **Add file → Upload files**. Drag the **contents** of the extracted `site` folder, including `icons` and `screenshots`, into the upload area. The repository root should show `index.html` next to `sw.js`. Commit to `main`.
3. Verify that the repository also contains a file named exactly `.nojekyll`. If the upload missed it, use **Add file → Create new file**, type `.nojekyll` as the name, add one blank line and commit. The file has no extension.
4. In **Settings → Pages → Build and deployment**, select **Deploy from a branch**, choose **main** and **/ (root)**, and save. Wait for the Pages deployment to finish. Open the HTTPS address shown by Pages.
5. Open the live app, mark a test class and check **Settings → Ready offline**. Open `manifest.json`, `icons/icon-512.png`, `screenshots/phone.png` and `privacy-policy.html` beneath that address. Each should load directly. In desktop Chrome, **F12 → Application → Manifest** shows the resolved start URL, scope and icons. Under **Service Workers**, confirm the worker is activated.
6. In `privacy-policy.html`, add your actual public developer name and contact email under **Privacy enquiries** before submitting the app. Use the same developer identity and email in Play Console. After editing an app file, increase the cache version in `sw.js`, commit both changes and let Pages redeploy.

**Project-site option.** Use a public repository such as `attendance-tracker` and deploy its root the same way. Your app address becomes `https://YOURNAME.github.io/attendance-tracker/`. The supplied relative URLs support this layout. Android still reads the verification file at `https://YOURNAME.github.io/.well-known/assetlinks.json`. Publish that file and `.nojekyll` from the separate **YOURNAME.github.io** user-site repository at the origin root. If you already manage that root, merge the new statement with any existing ones. A custom domain you control can also host both the app and the root verification file.

[GitHub Pages setup](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)

## Install and test on your Android phone

1. In **Chrome** on the phone, open the live HTTPS Pages address. Use the same normal browser profile throughout.
2. Go to **Settings** inside Attendance Tracker and wait for **Ready offline**. Chrome’s first online visit downloads all the files required for a cold launch.
3. Open Chrome’s **⋮** menu and choose **Add to Home screen → Install**, or **Install app** if shown. Select Install when Chrome offers a choice between installation and a shortcut.
4. Close the browser tab and the app. Turn on airplane mode and turn Wi-Fi off. Tap the new app icon. Check that the register opens, mark a class, close the app and reopen it. The mark should survive. Turn connectivity back on afterwards.
5. If Chrome offers only a shortcut, check the live manifest and active service worker in desktop Chrome. Check that all icon URLs open. Update Chrome and retry from the live HTTPS start URL.

**First launch from Google Play.** A Trusted Web Activity opens the website in a supporting Android browser. A newly downloaded Play wrapper on a device that has never cached this origin requires internet once. The Play download alone does not deliver the website’s files into Chrome’s cache. After that first online setup, the tracker can cold-start offline while its site data is retained. Clearing browser storage or changing browser providers can require another online visit. Guaranteed offline use on a completely fresh device requires an Android package with bundled web assets and a local launch path, which is a different packaging approach.

## Package the app with PWABuilder

1. Open PWABuilder, paste your **live HTTPS app address**, including the trailing slash, and select **Start**. Use the live site address here because PWABuilder cannot scan your laptop’s localhost. Review the manifest, icons, screenshots, HTTPS and service-worker results. Fix any reported errors and rescan. Some PWABuilder suggestions describe optional device features. The published URL determines its actual report.
2. Select **Package for Stores → Android / Google Play** and open the package options. Choose the **Trusted Web Activity** package where prompted. Set the app name to **Attendance Tracker**. Pick your own permanent, unique lowercase package ID, such as `io.github.yourname.attendancetracker`, replacing `yourname`. Write the exact ID down. It must match Play and the verification JSON.
3. Keep the detected host and launch path. With a project site the host is `YOURNAME.github.io` and the launch path is `/attendance-tracker/`. Start with version name `1.0.0` and version code `1`. Generate the signed package using a new signing key for a new app, or your existing upload key for an update. Choose a current target Android API accepted by your Play Console.
4. Download and extract the generated Android ZIP. Find the **.aab** (Play upload), the **.apk** if supplied (local installation), the generated association JSON and signing material. Keep the keystore, alias and passwords in a secure private backup for updates. Publish only the public asset association file. The website ZIP and the Android ZIP serve different purposes.

[PWABuilder](https://www.pwabuilder.com/) · [Trusted Web Activities](https://developer.chrome.com/docs/android/trusted-web-activity/)

## Link Android to your website

Android verifies the exact website origin, Android package ID and certificate used to sign the installed build. Local APKs and Play-installed builds can have different certificates.

1. For a locally signed APK, start with the SHA-256 signing certificate fingerprint in PWABuilder’s generated `assetlinks.json`. To obtain the Play fingerprint, create the app in Play Console and start its first release as described below. Enable Play App Signing. Open the app’s **App integrity / App signing** page and find **App signing key certificate → SHA-256 certificate fingerprint**. Some accounts show that page after the first signed AAB has been uploaded to a draft release.
2. In the repository that serves the **root of the origin**, use **Add file → Create new file**. Type `.well-known/assetlinks.json` as the filename. For a new association, use the following JSON. Replace the package ID and both sample strings. Use the actual colon-separated SHA-256 fingerprints, each containing 32 pairs of hexadecimal digits. If both certs are identical, keep one entry. If you only distribute through Play, you can use the Play app signing fingerprint alone.
   
   ```json
   [
     {
       "relation": ["delegate_permission/common.handle_all_urls"],
       "target": {
         "namespace": "android_app",
         "package_name": "io.github.yourname.attendancetracker",
         "sha256_cert_fingerprints": [
           "REPLACE_WITH_PLAY_APP_SIGNING_SHA256",
           "REPLACE_WITH_LOCAL_APK_SIGNING_SHA256"
         ]
       }
     }
   ]
   ```

3. Commit and wait for Pages. Open `https://YOURNAME.github.io/.well-known/assetlinks.json` directly. For a custom domain, use the exact host opened by the TWA. In Windows Command Prompt, run:

   ```bat
   curl.exe -i https://YOURNAME.github.io/.well-known/assetlinks.json
   ```

   Look for a direct **200** response, a JSON content type and your actual JSON array. A redirected URL, HTML page or 404 breaks verification. Check the root repository, spelling, case and `.nojekyll` if it fails.
4. Install through the Play closed-test link and open the app online. A successfully verified TWA normally opens without a browser address bar. If a locally installed APK works and the Play build shows a toolbar, compare the **Play app signing** fingerprint with the published JSON. The upload-key fingerprint alone only covers builds actually signed with that key. Allow time for Pages and Android verification caches to update and relaunch online.

[Digital Asset Links statement format](https://developers.google.com/digital-asset-links/v1/statements) · [Android app signing](https://developer.android.com/studio/publish/app-signing)

## Upload the AAB to Google Play closed testing

1. Sign in to Google Play Console, complete the developer account setup and required identity/device verification, then choose **Create app**. Enter **Attendance Tracker**, choose the default language, select **App** and **Free**, and complete the declarations using your own details.
2. Under **Store presence → Main store listing**, paste the copy from `PLAY-STORE.md`. Upload the 512 px icon, a 1024 × 500 feature graphic, and the required phone screenshots. Add a developer support email. Under **App content**, provide your public HTTPS privacy-policy URL (including the project path if applicable).
3. Complete the dashboard tasks, including app access, ads, audience, content rating, Data safety and any declarations currently required for your account. This implementation has no login, ads, analytics SDK or attendance upload. Answer for the final Android package and your actual hosting practices. Check Play’s definitions while completing Data safety.
4. Open **Testing → Closed testing**, create or select a track, and choose the countries or regions where your testers are located. In **Testers**, add a list of testers’ Google-account email addresses or an eligible Google Group. Save the changes.
5. In that track, create a release, set up **Play App Signing** when prompted, upload the PWABuilder **.aab**, and enter release notes such as “Initial closed test of offline attendance marking, subject totals and JSON backup.” Resolve validation errors and review warnings. For a replacement AAB, use the same package ID and upload key, and increase the version code.
6. Copy the Play app signing certificate fingerprint and complete the root verification file above. Review the release, choose **Start rollout to closed testing** or **Send for review** as the Console directs, and check **Publishing overview** for changes awaiting submission or publication. Wait until the track is available to testers.
7. Copy the opt-in link from the track’s **Testers** tab and share it with your invited testers. Each tester opens it with their invited Google account, joins the test and installs from Google Play. If a sideloaded build signed with a different key blocks installation, export the register before uninstalling the sideloaded build.
8. Have testers check first online setup, airplane-mode relaunch, marking, batch filtering, backup/restore and the address bar. For personal developer accounts created after 13 November 2023, Google generally requires at least 12 opted-in testers for 14 consecutive days before you can apply for production access. Follow the live requirements on your dashboard. Closed testing itself can start before that period is completed.

[Play Console](https://play.google.com/console/) · [Set up a closed test](https://support.google.com/googleplay/android-developer/answer/9845334) · [Personal account testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465)

## How the register counts classes

- **Unmarked** waits for your decision. **Cancelled** stays visible in history. Both add zero to attended and held. Present adds to both counts. Absent adds only to held.
- The overall percentage is total attended divided by total held across enabled subjects, including starting counts. It is weighted by classes held.
- A four-period lab contributes four attendance units by default. Under **One per lab**, it contributes one. Changing this recalculates dated lab marks. Starting counts stay in the units you entered, so adjust them if the college used a different lab convention.
- The target accepts 0.01–100% with two decimal places. Advice uses integer arithmetic at the threshold. The displayed percentage rounds to one decimal. At 100%, any recorded absence makes an exact recovery to 100% impossible in a finite number of classes.
- Green means at least one additional absence keeps you at or above the target. Yellow means one additional absence would drop you below it. Red means you are already below. An empty register shows a neutral dash.
- Skip and recovery counts are attendance units. If you can skip two units, missing one four-period lab would exceed your allowance in period-counting mode.
- Group selection filters the daily register. Marks already earned stay in your totals if your batch changes. Turning off ECA-II hides that subject and excludes it from totals, while preserving its records for later.
- A saved mark retains its original subject, batch, date and period range. For dates without a saved mark, the register uses the current weekly timetable. A removed class with a saved mark remains available in subject history.
- In separate mode, lectures, tutorials and labs have their own totals. If you entered a combined starting count without its class type, it appears under **Unassigned**. Move those counts into the correct type rows once you know the breakdown.
- The app starts with P1/T1, ECA-II off, a 75% target, combined subjects and phone theme. It follows the written timetable, including Friday III–IV C Programming for P1. The preview screenshots contain sample marks. New registers start empty.
- Data is specific to the device, browser profile, origin and app folder. **Settings → Export JSON** makes a portable backup. **Import JSON** validates it and asks before replacing the current register.

| Attended | Held | At a 75% target |
| ---: | ---: | --- |
| 24 | 30 | 80%, can skip 2 |
| 20 | 30 | 66.7%, attend the next 10 |
| 3 | 4 | 75%, can skip 0 |
| 0 | 0 | — |


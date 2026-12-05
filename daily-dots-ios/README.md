# Daily Dots for iPhone (App Store version)

This folder turns the Daily Dots web app (`../habit-app`) into a real iOS app with
[Capacitor](https://capacitorjs.com). It is built in the cloud by
[Codemagic](https://codemagic.io), so **you never need a Mac or Xcode**.

The native app adds things the web version cannot do:

- Real reminder notifications that the app schedules itself (no Calendar workaround)
- Haptic taps when you check off a habit and when you hit a milestone
- The iPhone share sheet for friend invites

Everything else (Today, Add Habit, Calendar, Friends, freeze days, celebrations) is the
same code as the web app.

---

## Step 1: Join the Apple Developer Program ($99/year)

1. On your iPhone, open <https://developer.apple.com/programs/enroll/> in Safari.
2. Sign in with your Apple ID and enroll as an **Individual**.
   You must be 18 or older. If you are under 18, a parent or guardian enrolls
   and adds you to their team.
3. Wait for Apple's approval email (usually 1–2 days).

## Step 2: Create the app in App Store Connect

1. Open <https://appstoreconnect.apple.com> and sign in.
2. Go to **Apps**, tap **+**, then **New App**.
3. Fill in:
   - Platform: **iOS**
   - Name: **Daily Dots** (if it's taken, try **Daily Dots: Habit Tracker**)
   - Primary language: **English (U.S.)**
   - Bundle ID: choose **io.github.micahsalinas1796collab.dailydots**.
     If it isn't in the list, register it first at
     <https://developer.apple.com/account/resources/identifiers/list>
     (tap **+**, **App IDs**, **App**, type `Daily Dots` as the description and the
     bundle ID above as **Explicit**, then **Register**).
   - SKU: `dailydots1`
4. Tap **Create**.

## Step 3: Make an App Store Connect API key

Codemagic uses this key to sign and upload the app for you.

1. In App Store Connect go to **Users and Access**, then the **Integrations** tab,
   then **App Store Connect API**.
2. Tap **Generate API Key** (the first time, you'll be asked to request access; accept it).
3. Name: `Codemagic`. Access: **App Manager**. Tap **Generate**.
4. Write down the **Issuer ID** and **Key ID**, then **Download API Key** (a `.p8` file).
   You can only download it once, so keep it somewhere safe, like iCloud Drive.

## Step 4: Connect Codemagic

1. Sign up at <https://codemagic.io/signup> with your **GitHub** account.
2. Tap **Add application**, choose GitHub, pick **dog-day-care**, and project type
   **Other** (it reads `codemagic.yaml` from the repo).
3. Go to **Team settings**, then **Team integrations**, then **Developer Portal**, then **Connect**.
   - API key name: **Daily Dots** (must be exactly this, it matches `codemagic.yaml`)
   - Paste the Issuer ID and Key ID and upload the `.p8` file. Save.
4. Go to **Team settings**, then **codemagic.yaml settings**, then **Code signing identities**:
   - **iOS certificates** tab: **Generate certificate**, type **Apple Distribution**,
     pick the **Daily Dots** key, give it a name, and save. (Save the password it shows you.)
   - **iOS provisioning profiles** tab: **Fetch profiles**, choose the **App Store** profile
     for `io.github.micahsalinas1796collab.dailydots`, and **Download selected**.
     If none exists, create one at
     <https://developer.apple.com/account/resources/profiles/list>
     (**+**, **App Store Connect**, pick the Daily Dots App ID and your certificate), then fetch again.

## Step 5: Build it

1. In Codemagic, open the app and tap **Start new build**.
2. Branch: **claude/focus-app-timed-breaks-xlnzu4** (or `main` once it's merged).
   Workflow: **Daily Dots iOS**.
3. Wait about 10–15 minutes. When it's green, the build is uploaded to TestFlight.

## Step 6: Test it on your iPhone

1. Install **TestFlight** from the App Store.
2. In App Store Connect open **Daily Dots**, then **TestFlight**, then **Internal Testing**, add yourself.
3. Open the invite in TestFlight and install Daily Dots. Try everything,
   especially a reminder a few minutes in the future.

## Step 7: Submit to the App Store

In App Store Connect, open **Daily Dots** and fill in the **1.0 Prepare for Submission** page.
Everything you need to paste is in [`app-store/listing.md`](app-store/listing.md), and the
screenshots are in [`app-store/screenshots`](app-store/screenshots) (1320 × 2868, the size
Apple asks for under **iPhone 6.9" Display**).

Then pick the build from TestFlight, tap **Add for Review**, and **Submit**.
Review usually takes 1–3 days. If Apple asks for changes, bring the message back here.

---

## Making changes later

1. Edit the web app in `../habit-app/index.html` (both the website and the iOS app use it).
2. In `ios/App/App.xcodeproj/project.pbxproj`, raise `MARKETING_VERSION` (for example `1.0` to `1.1`)
   when you ship a new App Store version. Build numbers go up on their own.
3. Start a new build in Codemagic.

## For developers

```bash
npm ci
npm run sync   # copy ../habit-app into www/ and update the iOS project
```

- Bundle ID: `io.github.micahsalinas1796collab.dailydots`
- Capacitor 8 with Swift Package Manager (no CocoaPods), iOS 15+, iPhone only, portrait.
- Build pipeline: `../codemagic.yaml`.

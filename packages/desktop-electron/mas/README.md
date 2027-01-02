# Mac App Store build

Mac App Store builds run inside the App Sandbox, which needs the entitlements
in this folder plus an app-group entitlement that electron-builder derives
from the provisioning profile at signing time. Without the app group Electron
aborts on launch (`bootstrap_check_in ... MachPortRendezvousServer:
Permission denied`).

- `yarn workspace desktop-electron build:mas` produces the App Store-signed
  `.pkg` in `dist/`. It needs the "Apple Distribution" and "Mac Installer
  Distribution" certificates in the keychain and the Mac App Store
  provisioning profile for `com.actualbudget.actual` saved here as
  `embedded.provisionprofile`. App Store-signed builds only launch when
  installed from TestFlight or the App Store.
- `yarn workspace desktop-electron build:mas-dev` produces the same sandboxed
  app signed with the "Apple Development" certificate so it launches
  locally. It needs a macOS App Development provisioning profile that lists
  this Mac, saved here as `development.provisionprofile`.

Both profiles are git-ignored; download them from
developer.apple.com/account/resources/profiles.

## Store listing

The listing text in `fastlane/metadata` and the screenshots in
`fastlane/screenshots` replace the ones on the Mac App Store each time a stable
release is published. They run through the Mac App Store job in
`.github/workflows/publish-stores.yml`, before the build is submitted for review.

Only the files that exist are uploaded, so anything else keeps its App Store
Connect value. The app name, subtitle, privacy URL and categories are shared with
the iOS app and deliberately left out. The copyright year is set in
`fastlane/Deliverfile` from the date of the release.

The upload removes any App Review attachment that was added in App Store Connect.
To use one, commit the file and set `app_review_attachment_file` in the
Deliverfile.

Screenshots must be 1280x800, 1440x900, 2560x1600 or 2880x1800, and appear in
file name order.

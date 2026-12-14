# Dinogarten installers

## Build a test copy

From **Actions → Installers → Run workflow**, select a trusted revision of `main`. Leave both signing boxes unchecked until the relevant accounts are ready. Both platforms build in parallel on temporary GitHub-hosted machines. Download the individual files under **Artifacts** after the tests pass. This workflow never creates a release or deploys the site.

The Mac job normally runs on Apple silicon. Select the Intel option to test on an Intel Mac or when the Apple silicon queue is busy. Both produce a universal installer.

| Download | Setup | Cleanup |
| --- | --- | --- |
| `Dinogarten-mac.pkg` | macOS 13 or later, Intel or Apple silicon. Installer copies the app to Applications. It may ask for administrator approval. Open Dinogarten from Applications. | After **Close**, choose **Move to Trash** if Installer offers it. |
| `Dinogarten-windows.exe` | Windows x64. Setup installs for the current user and adds a Start menu entry. Opening the game and creating a desktop shortcut are optional on the last screen. | After setup closes, the user can move the downloaded EXE to the Recycle Bin. |

The installers do not search Downloads or delete the user's files. The default Mac app has an ad hoc signature and the package is unsigned. The default Windows EXE is unsigned. Computers may warn about or block these builds, particularly after a browser download.

For a local build, run `pnpm install --frozen-lockfile` and `pnpm dist` in `dinogarten/` on the target OS. Output goes to `release/`. Check the command result before using a file from that directory. A previous build may still be there.

## Mac signing after enrollment

1. Join the [Apple Developer Program](https://developer.apple.com/programs/whats-included/). Create **Developer ID Application** and **Developer ID Installer** certificates for the same team. Follow [Apple's Developer ID guide](https://developer.apple.com/help/account/certificates/create-developer-id-certificates/). The app and its installer use different certificates.
2. For GitHub Actions, export each identity with its private key as a password-protected PKCS#12 file. Under **Settings → Secrets and variables → Actions** add the values below. Keep private keys, certificate exports and passwords out of source control, issues, screenshots and build artifacts.
3. Select **Sign and notarize the Mac package** on the next Installers run. The build signs with hardened runtime, submits the app and package to Apple, staples the tickets and checks the signatures and Gatekeeper assessments. It fails if verification fails.

| GitHub setting | Value |
| --- | --- |
| Variable `APPLE_TEAM_ID` | Ten-character team ID |
| Secret `CSC_LINK` | Base64 contents of the Developer ID Application .p12 file |
| Secret `CSC_KEY_PASSWORD` | Its export password |
| Secret `CSC_INSTALLER_LINK` | Base64 contents of the Developer ID Installer .p12 file |
| Secret `CSC_INSTALLER_KEY_PASSWORD` | Its export password |
| Secret `APPLE_ID` | Apple Account email authorized for the team |
| Secret `APPLE_APP_SPECIFIC_PASSWORD` | [App-specific password](https://support.apple.com/en-us/102654) for notarization |

For local signing on a Mac with both identities already in Keychain, store a profile using `xcrun notarytool store-credentials`. Set `APPLE_TEAM_ID` and `APPLE_KEYCHAIN_PROFILE` to the matching team and profile. Run `pnpm run dist:mac:signed` in `dinogarten/`. See [Apple's notarization guide](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution).

## Windows signing options

Hosting a traditional Windows EXE on your own site or GitHub Releases carries no Microsoft registration fee. [Microsoft's comparison](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options) covers signatures, distribution and pricing. A timestamped signature identifies the publisher and protects the file's integrity. [SmartScreen can still warn on a new build](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation), and managed PCs may enforce stricter requirements.

* **Direct EXE with Azure Artifact Signing** is the optional path implemented here. The [Basic plan](https://azure.microsoft.com/en-us/products/artifact-signing/) lists US$9.99 per month for 5,000 signatures. It requires a [paid Azure subscription](https://learn.microsoft.com/en-us/azure/artifact-signing/faq) and identity validation. Public Trust for individuals is currently limited to the US and Canada. Verify the certificate identity you want families to see before enrolling.
* **SignPath Foundation** offers free signing for accepted open-source projects. Its [eligibility rules](https://signpath.org/terms) require an existing release in the format to be signed, and the foundation becomes the publisher. It would require a separate integration.
* **Microsoft Store** signs Store-distributed MSIX packages for free. This would require separate packaging and submission. Submitting an EXE through the Store still requires the publisher to sign it.

### Enable Azure for direct downloads

1. Follow the [Artifact Signing quickstart](https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart) to create an account, validate the publisher and create a **Public Trust** certificate profile. Copy the regional endpoint, account, profile and exact certificate common name.
2. Create a Microsoft Entra application with a [federated GitHub credential](https://learn.microsoft.com/en-us/azure/developer/github/connect-from-azure-openid-connect). Limit the subject to `repo:pardamike/education:ref:refs/heads/main` and use audience `api://AzureADTokenExchange`. Grant the service principal the [Artifact Signing Certificate Profile Signer](https://learn.microsoft.com/en-us/azure/artifact-signing/tutorial-assign-roles) role on that profile. GitHub requests a short-lived token through Azure Login. No Azure client secret is needed.
3. In **Settings → Secrets and variables → Actions → Variables**, add `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`, `AZURE_SIGNING_ENDPOINT`, `AZURE_SIGNING_ACCOUNT`, `AZURE_SIGNING_PROFILE`, and `AZURE_SIGNING_PUBLISHER` (the common name).
4. Select **Sign Windows binaries** on the Installers run. The [electron-builder v26 integration](https://www.electron.build/v26/docs/features/code-signing/code-signing-win/) signs the application, uninstaller and setup executable. The build validates the publisher, signature and timestamp on the EXE and packaged application. The Windows install test checks the installed app and uninstaller signatures too.

For a local signed build, sign into the correct Azure tenant with the Azure CLI on Windows. Set the four `AZURE_SIGNING_*` variables and run `pnpm run dist:windows:signed` in `dinogarten/`. A signing failure stops the signed build. Signing options are independent, so one platform can stay in test mode while the other is signed.

## Release checks

* The hosted jobs install the package, launch the packaged game, create a test player named Rex, reinstall the same build and reopen that save. The Mac job verifies both CPU architectures. If the hosted Mac lacks WebGL 2, the job warns and checks the installed save API across both launches. In that case, verify the game on a Mac with graphics before release.
* Windows checks current-user registration, shortcuts and uninstall with save retention. When the runner provides an interactive desktop, the wizard test selects both finish options, checks the desktop shortcut and confirms the game window opens. Review both screenshots. A skipped or failed desktop check needs manual review.
* Before sharing a public build, download it in a browser on a clean Mac and Windows PC. Check the actual publisher prompts, install with the defaults, start a game, test updating an earlier version, then verify the saved player. Hosted runners test the packages directly and do not reproduce browser download warnings.
* Publish only after reviewing the desired signing status. Keep the exact filenames above on the same GitHub release and state the publisher or unsigned status for each platform. The site uses GitHub's latest-release download URLs. Verify both links after publishing. Pushing to `main` alone does not create those downloads.

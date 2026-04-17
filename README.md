# Quick Account Switcher

Quick Account Switcher is a SillyTavern third-party extension that adds a fast account switch entry to the chat-side hamburger menu, so you can jump between enabled accounts without opening the settings panel first.

## Features

- Adds **Switch Account** to the chat-side hamburger menu
- Shows the current account separately from switchable accounts
- Switches directly through SillyTavern's built-in user login API
- Prompts for protected-account passwords only when needed
- Optionally remembers protected-account passwords in `sessionStorage` until the current tab closes
- Lets you clear saved tab passwords from inside the switcher popup

## Install

Use SillyTavern's built-in extension installer with your repository URL:

`https://github.com/EUM27/QuickAccountSwitcher`

You can also install it manually by copying this repository into:

- Per-user install: `data/<your-user>/extensions/Extension-QuickAccountSwitcher`
- Global install: `public/scripts/extensions/third-party/Extension-QuickAccountSwitcher`

After installing, reload SillyTavern and enable **Quick Account Switcher** from the Extensions panel if needed.

## Publish

To publish this extension as its own GitHub repository, make this folder the repository root. The installer expects these files at the top level:

- `manifest.json`
- `index.js`
- `style.css`

Before release, update `manifest.json` if you want the public metadata to show your own author name or repository URL.

## Usage

1. Open the hamburger menu next to the chat area.
2. Click **Switch Account**.
3. Pick another enabled account.
4. If the target account is password-protected, enter the password and optionally keep it for the current tab only.

## Notes

- This extension requires SillyTavern user accounts to be enabled.
- Saved passwords are stored only in the browser tab's `sessionStorage`, not in SillyTavern server storage.
- Tested against SillyTavern `1.17.0`.

## License

This repository currently includes an `AGPL-3.0` license file for safe redistribution alongside SillyTavern-derived work.

# Free Android / Termux helper

## What this gives us
An Android phone can be a low-cost, manually started helper for repository inspection and local validation. It is not a dependable 24/7 server: Android may stop background processes, Termux may lose network access, and battery optimization can suspend it. GitHub-hosted Actions remains the more reliable free CI runner within the account's available quota.

This setup does **not** create an autonomous coding agent. It runs repository checks locally; an AI coding agent would additionally need a separately authorized model/runtime credential and persistent orchestration service.

## Install Termux
Install Termux from its official F-Droid listing or official GitHub releases. Do not install unofficial repackaged APKs. Install the Termux:API add-on only if you need its optional device commands; it is not required for the basic checks.

## Initial setup
Open Termux and run:

```sh
pkg update -y && pkg upgrade -y
pkg install -y git nodejs-lts openssh tmux
node --version
npm --version
```

Clone the repository using your own GitHub authentication method. Prefer a fine-grained, short-lived token restricted to this repository, stored in Termux's private home only. Never paste tokens, wallet private keys, seed phrases, API secrets or banking credentials into chat, shell history, source files or logs.

```sh
mkdir -p ~/work
cd ~/work
git clone https://github.com/whenwerisee-spec/unified7.git
cd unified7
git status --short --branch
```

For a private repository, configure GitHub SSH authentication or another secure Git credential method yourself. Do not put a token directly in the clone URL.

## Run safe local checks
```sh
cd ~/work/unified7
npm ci
npm run lint
npm test
npm run build
```

These commands install dependencies and run the project's existing validation scripts. They do not deploy, modify production data, sign transactions or move money.

## Optional keep-awake session
If Termux:API is installed and the device is plugged into power, you may run:

```sh
termux-wake-lock
tmux new -s unified7
```

Run checks inside the tmux session. Detach with Ctrl+B then D; reattach with `tmux attach -t unified7`. Release the wake lock with `termux-wake-unlock` when finished. A wake lock is not a guarantee against Android, OEM power management, reboot, network loss or app termination. Do not leave the phone hot or unattended while charging.

## Important limits
- Do not run a GitHub self-hosted Actions runner on a personal phone with broad repository permissions as the first step. Self-hosted runners execute repository workflow code and can expose files and credentials.
- Do not store production environment files, signing keys, wallet seeds or banking secrets on the phone.
- Do not run database migrations, reset scripts, deployment commands or financial transaction commands from this helper.
- The phone is a helper workstation, not durable production infrastructure. Keep authoritative application data on properly backed-up storage.

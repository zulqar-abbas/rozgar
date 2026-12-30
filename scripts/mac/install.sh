#!/bin/bash
# Lets a Mac help the refresh: every Sunday and Wednesday at 9 in the evening, before the runs on GitHub, it looks at the sites
# that block GitHub's servers. A Mac that sleeps at that time does it when it wakes up.
#   scripts/mac/install.sh            set it up
#   scripts/mac/install.sh now        run it once now
#   scripts/mac/install.sh status     show the last lines it wrote
#   scripts/mac/install.sh uninstall  remove everything this script made
set -euo pipefail

NAME="rozgar.refresh-help"
HOME_DIR="$HOME/Library/Application Support/$NAME"
TIMER="$HOME/Library/LaunchAgents/$NAME.plist"
LOG="$HOME_DIR/.refresh/help.log"

stop() { launchctl bootout "gui/$UID/$NAME" 2>/dev/null || true; }

case "${1:-install}" in
  now) launchctl kickstart "gui/$UID/$NAME"; echo "Started. See: scripts/mac/install.sh status" ;;
  status) tail -n 20 "$LOG" ;;
  uninstall) stop; rm -f "$TIMER"; rm -rf "$HOME_DIR"; echo "Removed." ;;
  install)
    cd "$(dirname "$0")/../.."
    major=$(node -p 'process.versions.node.split(".")[0]')
    if [ "$major" -lt 22 ]; then echo "Node 22 or newer is needed, this is $(node -v)"; exit 1; fi
    url=$(git remote get-url origin) name=$(git config user.name) email=$(git config user.email)
    stop
    rm -rf "$HOME_DIR"
    git clone --quiet --branch main "$url" "$HOME_DIR"
    git -C "$HOME_DIR" config user.name "$name"
    git -C "$HOME_DIR" config user.email "$email"
    if [ ! -f "$HOME_DIR/scripts/mac/help.sh" ]; then echo "The main branch does not have this script yet. Merge it first."; rm -rf "$HOME_DIR"; exit 1; fi
    git -C "$HOME_DIR" push --quiet --dry-run origin HEAD:refs/heads/refresh-help || { echo "This Mac may not push to $url"; rm -rf "$HOME_DIR"; exit 1; }
    mkdir -p "$HOME_DIR/.refresh" "$(dirname "$TIMER")"
    touch "$HOME_DIR/.refresh/second-computer"
    path="$(dirname "$(command -v node)"):/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"
    cat > "$TIMER" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$NAME</string>
  <key>ProgramArguments</key><array><string>/usr/bin/caffeinate</string><string>-i</string><string>/bin/bash</string><string>$HOME_DIR/scripts/mac/help.sh</string></array>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>$path</string></dict>
  <key>StartCalendarInterval</key><array>
    <dict><key>Weekday</key><integer>0</integer><key>Hour</key><integer>21</integer><key>Minute</key><integer>0</integer></dict>
    <dict><key>Weekday</key><integer>3</integer><key>Hour</key><integer>21</integer><key>Minute</key><integer>0</integer></dict>
  </array>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict></plist>
PLIST
    plutil -lint -s "$TIMER"
    launchctl bootstrap "gui/$UID" "$TIMER"
    echo "Ready. It runs on Sunday and Wednesday at 9 in the evening. To try it now: scripts/mac/install.sh now" ;;
  *) echo "Use: install.sh [install | now | status | uninstall]"; exit 1 ;;
esac

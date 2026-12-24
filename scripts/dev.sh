#!/usr/bin/env bash
set -euo pipefail

export PORTLESS_STATE_DIR="${PORTLESS_STATE_DIR:-$HOME/.portless}"
export PORTLESS_PORT="${PORTLESS_PORT:-443}"
export PORTLESS_HTTPS="${PORTLESS_HTTPS:-1}"

# Print the error from listening on a port, or nothing when the port is free.
listen_error() {
  bun -e '
    try {
      Bun.listen({
        hostname: "::",
        port: Number(process.argv[1]),
        socket: { data() {} },
      }).stop();
    } catch (error) {
      console.log(error.code);
    }
  ' "$1"
}

portless_answers() {
  [[ "$(curl -sk --max-time 1 -o /dev/null -w '%header{x-portless}' "$1")" == "1" ]]
}

# Tailscale Serve and other macOS network extensions can hold port 443 without
# listening on localhost, and waiting on sudo cannot free it. Browsers leave port
# 80 out of an http:// address, so use that next. Port 1355 has to be typed, so
# use it only when both are taken. Keep a port where Portless already answers.
if [[ "$PORTLESS_PORT" == "443" && "$(listen_error 443)" == "EADDRINUSE" ]] &&
  ! portless_answers https://127.0.0.1; then
  export PORTLESS_HTTPS=0
  if [[ -z "$(listen_error 80)" ]] || portless_answers http://127.0.0.1; then
    export PORTLESS_PORT=80
    fallback_url="http://<name>.localhost"
  else
    export PORTLESS_PORT=1355
    fallback_url="http://<name>.localhost:1355"
  fi
  echo "Port 443 is held by another program (often Tailscale Serve)."
  echo "Using $fallback_url instead; the exact URL is below."
fi

scripts/ensure-portless-proxy.sh

repo_root="$(git rev-parse --show-toplevel)"
git_dir="$(git rev-parse --absolute-git-dir)"
git_common_dir="$(git rev-parse --path-format=absolute --git-common-dir)"

app_name="wcygan"
branch_name="$(git symbolic-ref --quiet --short HEAD || true)"

if [[ "$git_dir" != "$git_common_dir" && -z "$branch_name" ]]; then
  worktree_hash="$(printf '%s' "$repo_root" | cksum | awk '{ print $1 }')"
  app_name="wcygan-${worktree_hash}"

  # Detached worktrees have no branch name for Portless to use. Give them a
  # stable checkout-specific name while normal worktrees use branch prefixes.
  exec bun --bun run portless --name "$app_name" bun run dev-vite
fi

# Portless keeps the base hostname on main and prefixes linked worktrees with
# their branch name (for example, codex/foo -> foo.wcygan.localhost).
exec bun --bun run portless run --name "$app_name" bun run dev-vite

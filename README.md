# Browser Terminal Emulator

<a href="https://www.aihonestybadge.com" target="_blank" rel="noopener"><img src="https://www.aihonestybadge.com/badges/ai-generated-small.svg" alt="AI Generated" height="20"></a>

> This content has been generated with the assistance of AI. We kindly ask that anyone who feels uncomfortable with AI or its users to please refrain from engaging. Thank you for your understanding.

A browser-based, non-root POSIX/Bash terminal emulator powered by `xterm.js` and `mayflower/wasmsh` (`wasmsh-browser`) compiled to WebAssembly, served as static files by Nginx in Docker. Everything executes client-side inside an isolated, unprivileged in-memory virtual filesystem in your browser tab, so the server only delivers static assets.

## Structure

- `public/index.html` loads `xterm.js` and the fit addon from jsDelivr, alongside the ES module entrypoint.
- `public/app.js` initialises the WebAssembly POSIX shell, prepares `/home/user`, manages line editing and command history, and wires standard input/output/error streams to `xterm.js`.
- `public/styles.css` makes the terminal fill the viewport.
- `public/favicon.svg` is the site icon.
- `Dockerfile` uses a multi-stage build (`rust:1-bookworm` with `wasm-pack`, followed by `nginx:alpine`) to compile `wasmsh-browser` to `wasm32-unknown-unknown` under `/vendor/wasmsh/` and serve the static site with health checks and read-only file permissions.
- `docker-compose.yml` runs the container with read-only root filesystem hardening, `no-new-privileges`, `tmpfs` mounts, and JSON log rotation.
- `nginx.conf` configures gzip compression, `.wasm` caching headers, security headers (including `'wasm-unsafe-eval'` in the Content-Security-Policy), `/health` checks, and SPA fallback routing.
- `.env.example` provides optional environment variables such as `HOST_PORT`.

## Shell capabilities

- **Unprivileged user-space sandbox:** Runs as a non-root user inside an in-memory virtual filesystem rooted at `/home/user` with core utilities (`ls`, `cd`, `pwd`, `cat`, `mkdir`, `rm`, `cp`, `mv`, `touch`, `grep`, `wc`, `head`, `tail`, `sort`, `uniq`, `echo`, `printf`, `export`, `help`, `clear`, and more).
- **POSIX/Bash syntax:** Supports pipelines (`|`), output redirection (`>`, `>>`), logical operators (`&&`, `||`), environment variables, loops, and subshells.
- **Keyboard shortcuts:**
  - `Up` / `Down` arrows: step through session command history
  - `Left` / `Right` arrows, `Home` / `End`, `Ctrl+A` / `Ctrl+E`: move the cursor within the current line
  - `Ctrl+W`: delete the word before the cursor
  - `Ctrl+U`: clear from the start of the line to the cursor
  - `Ctrl+C`: cancel the current line
  - `Ctrl+L`: clear the terminal screen

## Run locally

```bash
docker compose up -d --build
```

Open `http://localhost:8080` in your browser, or verify the health endpoint at `http://localhost:8080/health`.

## Customise port

Copy `.env.example` to `.env` and change `HOST_PORT` if port `8080` is already in use:

```bash
cp .env.example .env
```

## Stop locally

```bash
docker compose down
```

## Customise content

Edit the files inside `public/`, then rebuild the image:

```bash
docker compose up -d --build
```

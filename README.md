# Browser Terminal Emulator

<a href="https://www.aihonestybadge.com" target="_blank" rel="noopener"><img src="https://www.aihonestybadge.com/badges/ai-generated-small.svg" alt="AI Generated" height="20"></a>

> This content has been generated with the assistance of AI. We kindly ask that anyone who feels uncomfortable with AI or its users to please refrain from engaging. Thank you for your understanding.

A browser-based terminal emulator, served as static files by Nginx in Docker. Everything runs in the browser, so the server only sends files.

## Structure

- `public/index.html` loads xterm.js and the fit addon from jsDelivr, and the page layout.
- `public/app.js` contains the terminal logic and the list of commands.
- `public/styles.css` makes the terminal fill the screen.
- `public/favicon.svg` is the site icon.
- `Dockerfile` builds the Nginx Alpine image with health checks and safe file permissions.
- `docker-compose.yml` runs the container with read-only root filesystem hardening and log rotation.
- `nginx.conf` configures gzip, security headers (including a Content-Security-Policy that allows jsDelivr), asset caching, `/health` checks, and SPA fallback routing.
- `.env.example` provides optional environment variables such as `HOST_PORT`.

## Commands

- `help` lists the commands.
- `echo <text>` prints the text.
- `date` prints the current date and time.
- `history` lists the commands you have run in this session.
- `clear` clears the screen.

Use the up and down arrows to step through history. Press Ctrl+C to cancel the current line and Ctrl+L to clear the screen.

To add a command, open `public/app.js` and add a line to the `commands` object.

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

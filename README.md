# StreamWall

[![Stars](https://img.shields.io/github/stars/RedKaiser505/StreamWall?style=flat-square)](https://github.com/RedKaiser505/StreamWall/stargazers) [![License](https://img.shields.io/github/license/RedKaiser505/StreamWall?style=flat-square)](./LICENSE) [![Last Commit](https://img.shields.io/github/last-commit/RedKaiser505/StreamWall?style=flat-square)](https://github.com/RedKaiser505/StreamWall/commits/main)

A fast, modern video streaming web application built with TypeScript, React 19, Vite, Tailwind CSS v4, and `hls.js`. StreamWall gives developers a clean foundation for watching and managing HTTP Live Streaming (HLS) feeds in the browser.

## Screenshot

![StreamWall full-page application screenshot](screenshot.png)

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Quick Start](#quick-start)
- [Available Scripts](#available-scripts)
- [Configuration](#configuration)
- [Project Structure](#project-structure)
- [Contributing](#contributing)
- [License](#license)

## Features

- **HLS Video Playback:** Powered by `hls.js` for reliable adaptive bitrate streaming directly in modern browsers.
- **Modern React 19 UI:** Responsive interface styled with Tailwind CSS v4 and crisp `lucide-react` icons.
- **Fast Local Development:** Configured with Vite 8 and TypeScript for instant hot module replacement and strict type checking.
- **Server & AI Ready:** Includes `express`, `dotenv`, and `@google/genai` dependencies for extending the app with backend routes and Gemini-powered features.
- **Bun Compatible:** Ships with `bun.lock` for fast dependency installation alongside standard Node.js tooling.

## Tech Stack

- **Language:** TypeScript
- **Frontend:** React 19, Vite 8, Tailwind CSS v4, Lucide React
- **Streaming:** `hls.js`
- **Backend / Utilities:** Express 4, `dotenv`, `@google/genai`
- **Tooling:** TypeScript (`tsc`), `tsx`, `esbuild`

## Quick Start

Clone the repository and install dependencies:

```bash
git clone https://github.com/RedKaiser505/StreamWall.git
cd StreamWall
```

Install packages using Bun (recommended since `bun.lock` is included) or npm:

```bash
bun install
# or
npm install
```

Copy the environment variable template and update any required values:

```bash
cp .env.example .env
```

Start the development server on port `3000`:

```bash
bun run dev
# or
npm run dev
```

Open `http://localhost:3000` in your browser.

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts the Vite dev server on `0.0.0.0:3000` |
| `npm run build` | Builds the production bundle with Vite |
| `npm run preview` | Previews the production build locally |
| `npm run lint` | Runs TypeScript type checking (`tsc --noEmit`) |
| `npm run clean` | Removes `dist` and `server.js` |

## Configuration

Environment variables are documented in `.env.example`. Copy it to `.env` before running the application locally. Keep `.env` out of version control (already listed in `.gitignore`).

## Project Structure

```text
StreamWall/
├── public/          # Static assets
├── src/             # Application source code
├── .env.example     # Environment variable template
├── bun.lock         # Bun lockfile
├── index.html       # Entry HTML file
├── metadata.json    # Project metadata
├── package.json     # Dependencies and scripts
├── tsconfig.json    # TypeScript configuration
└── vite.config.ts   # Vite build configuration
```

## Contributing

Contributions are welcome. Please open an issue first to discuss proposed changes, or submit a pull request against the `main` branch. Before opening a PR, run `npm run lint` and `npm run build` to verify there are no TypeScript or build errors.

## License

This project is licensed under the MIT License. See [LICENSE](./LICENSE) for details.

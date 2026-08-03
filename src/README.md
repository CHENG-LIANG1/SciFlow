# Frontend

The browser application lives entirely under `src/`:

- `components/`: reusable visual components
- `features/`: document and favorite feature surfaces
- `config/`: product configuration and presets
- `lib/`: storage, validation, and pure helpers
- `styles/`: ordered CSS layers
- `types/`: shared TypeScript domain types
- `App.tsx`: application state orchestration

Run it from the repository root with `npm run dev`. During local development, Vite proxies `/api` to the FastAPI server on port `8000`.

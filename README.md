# SIP3M Frontend (React + TypeScript + Vite)

Frontend Sistem Informasi Penelitian & Pengabdian Masyarakat (LPPM).

## Menjalankan Aplikasi

### Prasyarat

- Node.js 20+ dan npm
- Backend SIP3M berjalan (lokal atau staging/produksi)

### Langkah Setup

1. Clone repository:

   ```bash
   git clone <url-repository> sip3m-fe
   cd sip3m-fe
   ```

2. Install dependency:

   ```bash
   npm install
   ```

3. Salin `.env.example` menjadi `.env`:

   ```bash
   # Linux / macOS
   cp .env.example .env

   # Windows CMD / PowerShell
   copy .env.example .env
   ```

4. Isi konfigurasi di `.env` sesuai environment masing-masing. Variabel yang saat ini digunakan:

   | Variabel | Wajib | Keterangan |
   | --- | --- | --- |
   | `VITE_API_BASE_URL` | Ya | Base URL REST API backend, tanpa trailing slash. Contoh lokal: `http://localhost:3000/api`. |

   > **Penting:** hanya variabel berawalan `VITE_` yang diekspos ke browser. Jangan pernah menaruh password, API key, JWT secret, atau credential basis data di `.env` frontend. File `.env` sudah dikecualikan di `.gitignore` — jangan di-commit.

5. Jalankan aplikasi dalam mode development:

   ```bash
   npm run dev
   ```

6. Perintah lain:

   ```bash
   npm run build      # type-check + build produksi ke dist/
   npm run preview    # jalankan hasil build secara lokal
   npm run lint       # ESLint
   npm run test:e2e   # test E2E Playwright (npm run dev harus bisa dijalankan)
   ```

---

## Template Vite (referensi)

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) (or [oxc](https://oxc.rs) when used in [rolldown-vite](https://vite.dev/guide/rolldown)) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler is enabled on this template. See [this documentation](https://react.dev/learn/react-compiler) for more information.

Note: This will impact Vite dev & build performances.

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

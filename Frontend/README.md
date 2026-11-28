# Pharma Map frontend (Stage 4)

Needs Node.js 20.19+ or 22.12+.

    npm install
    npm run dev      # open the address it prints (usually http://localhost:5173)
    npm run build    # production files go to dist/

## Folder map
    src/main.js        starts the app
    src/router.js      address -> page
    src/pages/         one file per screen
    src/components/    reusable pieces
    src/api/           client.js (real or mock), mock.js (fake backend)
    src/utils/html.js  escapes data before it reaches the page
    docs/API_CONTRACT.md   agree this with the backend partner

Demo sign-in (mocks only): stock@demo.test / demo1234

## Use the real backend
Create `Frontend/.env.local`, then restart `npm run dev`:

    VITE_USE_MOCKS=false
    VITE_API_URL=http://localhost:4000/api/v1

Demo logins for the real backend are listed in `../Backend/README.md`.
Who can see what: `src/utils/permissions.js`.

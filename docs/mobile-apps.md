# Mobile Apps

There are two mobile codebases in this repository.

## `apps/mobile` — starter shell

Minimal Expo starter (SDK ~54, React Native 0.81): `App.js`, `app.json`, `package.json`. Intended as the clean base for the production mobile app.

```bash
cd apps/mobile
npm install
npx expo start
```

## `apps/mobile-demo` — interactive demo

The full SMART AYAWASO demonstration (Expo SDK 58, RN 0.88, React 19.3) — a single-file app (`App.js`, ~500 lines) implementing all seven modules with a horizontal scrollable menu:

- **Overview** — home dashboard with municipal stats (Admin-only figures for non-admin demo roles)
- **Revenue360** — revenue dashboard, payer accounts, offline "Pay revenue" demo with simulated receipts
- **AyawasoFix** — issue reporting requiring photo (camera/gallery), GPS and description
- **AyawasoClean** — sanitation module
- **AyawasoBiz** — business module
- **AyawasoConnect** — citizen connection module
- **Field Officers** — officer assignments, notifications, "Assign tasks" sheet (Admin only)

### Demo role switcher

The header "DEMO · role" chip opens a sheet to switch between Citizen, Business owner, Field Officer and Admin. Non-admin roles are redirected away from Admin-only oversight areas.

### Run it

```bash
cd apps/mobile-demo
npm install
npx expo start          # scan QR with Expo Go
npx expo start --tunnel # if LAN scanning fails
npx expo start --web    # browser preview (react-native-web included)
```

### Demo limitations

All data is sample/in-memory and resets on restart. No real payments, GPS is simulated with a labelled fallback, and nothing connects to ACMA systems.

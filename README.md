# MadGunCo Wanted Board

Simple digital wanted-item form. Customer posts a request → you get an email → customer is told to call or come by.

## Deploy to Render
1. Push this folder to GitHub
2. New **Web Service** on Render
3. Build command: `npm install`
4. Start command: `npm start`
5. Add the environment variables from `.env.example`

## Orchid link
```
https://YOUR-RENDER-URL/?customer=CUSTOMER_NUMBER
```

No database in this version (email only) so it deploys cleanly with no native modules.

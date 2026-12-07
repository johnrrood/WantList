# MadGunCo Wanted Board

Simple digital wanted-item request form for Madisonville Gun Company.

## What it does
- Customer opens a link like: `https://your-app.onrender.com/?customer=12345`
- Fills in what they’re looking for
- Store receives an email
- Customer sees a “call or come by” confirmation
- Requests are also stored in a local SQLite database

## Deploy to Render
1. Push this folder to a GitHub repo
2. Create a new **Web Service** on Render
3. Connect the repo
4. Build command: `npm install`
5. Start command: `npm start`
6. Add environment variables from `.env.example`
7. (Optional) Add a persistent disk for `requests.db` if you want history across restarts

## Orchid integration
Create a button or link in your Orchid widget that points to:
```
https://YOUR-RENDER-URL/?customer=CUSTOMER_NUMBER_HERE
```
Your existing widget can inject the customer number.

## Admin
View recent requests (JSON):
```
https://YOUR-RENDER-URL/admin?password=YOUR_ADMIN_PASSWORD
```

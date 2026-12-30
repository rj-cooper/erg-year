# Erg Year

Your year on the erg (1 January to 31 December) from the Concept2 logbook, on one page.

The browser calls the Concept2 API directly and does all the working out. Results are held in memory only. The access token sits in `sessionStorage` until the tab closes. The one piece of server code, `api/token`, swaps the sign-in code for a token because Concept2 requires the client secret for that; it stores and logs nothing. The content security policy in `public/staticwebapp.config.json` stops the page contacting anything except this site and `log.concept2.com`.

## Run it

    npm install
    npm run dev                       # sample data and personal tokens
    npm run build && npm run preview  # production headers and sign-in
    npm test && npm run typecheck

Sign-in needs `.env` (see `.env.example`), and the redirect address must be registered with Concept2.

## Put it live

1. Register an application at https://log.concept2.com/developers/keys with the site's address, trailing slash included, as the redirect.
2. Create an Azure Static Web App. Set `PUBLIC_C2_CLIENT_ID`, `C2_CLIENT_SECRET` and `C2_REDIRECT_URI` as application settings.
3. In GitHub, add the variable `PUBLIC_C2_CLIENT_ID` and the secret `AZURE_STATIC_WEB_APPS_API_TOKEN`.

## Counting rules

- A result belongs to the day it finished, and its hour is when it began. Results logged at exactly midnight have no time and are left out of the clock.
- Bests are unbroken RowErg pieces of exactly the named distance or time. Interval sessions never count, because Concept2 records their time without the rest.
- Distance is work metres, as logged. BikeErg metres count in full.
- A year still in progress is compared with the same dates in the year before.

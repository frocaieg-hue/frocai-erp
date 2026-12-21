# Froçaí ERP: put it on your own website

You will end up with **https://app.frocai.com** opening straight into the app. No Claude screen. It installs on the phone like a normal app, full screen, with the Ç icon.

Plan for about 45 minutes the first time. You need: your GitHub account, access to wherever frocai.com's DNS is managed, a Google account (for Firebase), and later a Claude API key.

Everything below is free except the Claude API key, which is pay-per-use (a few cents per sheet photo).

---

## Step 1. Create the Firebase project (the database and sign-in)

1. Go to https://console.firebase.google.com and click **Create a project**. Name it `frocai-erp`. Turn Google Analytics **off**.
2. In the left menu open **Build > Firestore Database > Create database**.
   - Edition: Standard. Location: **eur3 (Europe)** or **europe-west1** (closest with low delay to Egypt).
   - Choose **Start in production mode**, then Create.
3. Open the **Rules** tab, delete everything there, paste the full content of `firestore.rules` (in this folder), and press **Publish**.
4. In the left menu open **Build > Authentication > Get started**. Under **Sign-in method** turn on **Email/Password** (leave "Email link" off) and Save.
5. Still in Authentication, open **Users > Add user**. Enter **your own email and a strong password**. This will be the Owner login.

## Step 2. Connect the site to your Firebase project

1. In Firebase click the gear icon > **Project settings**. Under **Your apps** click the web icon `</>`, name it `ERP`, leave Hosting off, and click Register.
2. You will see a block of settings (`apiKey`, `authDomain`, `projectId`, `appId`, `messagingSenderId`).
3. Open `config.js` in this folder and replace each `PASTE_...` value with the matching value. Keep the quotation marks.
   These values are not secrets. The database rules in step 1 decide who can see anything.

## Step 3. Put the site on GitHub

1. On GitHub click **New repository**. Name it `frocai-erp`. Set it to **Private** if your plan allows Pages on private repos, otherwise Public is fine (the code holds no passwords and no data; no recipes are in the code).
2. Click **uploading an existing file** and drag in **everything inside the `site` folder** (index.html, config.js, hosted.js, sw.js, manifest.webmanifest, the PNG icons, CNAME, and the `worker` and rules files). Commit.
3. Go to **Settings > Pages**. Under Source choose **Deploy from a branch**, branch `main`, folder `/ (root)`, and Save.
4. Wait about one minute. The page shows your address, for example `https://yourname.github.io/frocai-erp/`.

## Step 4. Point app.frocai.com at it

1. In the DNS settings for frocai.com add one record:
   - Type **CNAME**, Name **app**, Value **yourname.github.io** (your GitHub user name, without the repository name).
2. Back in GitHub **Settings > Pages**, under Custom domain type `app.frocai.com` and Save. Tick **Enforce HTTPS** when it becomes available (it can take up to an hour).
   The `CNAME` file in the site folder already says `app.frocai.com`. If you prefer another name, edit that file and use the same name everywhere.
3. In Firebase go to **Authentication > Settings > Authorized domains > Add domain** and add `app.frocai.com` (and `yourname.github.io` if you want that address to work too).

Open https://app.frocai.com. You should see the Froçaí sign-in.

## Step 5. Turn on sheet-photo reading (optional, can be done later)

Claude reads the photos in the team chat through a small free Cloudflare Worker, so your Claude key never sits in the page.

1. Create a free account at https://dash.cloudflare.com, then **Workers & Pages > Create > Create Worker**. Name it `frocai-claude` and Deploy, then **Edit code**.
2. Delete the sample code and paste in the content of `worker/claude-proxy.js`. Deploy.
3. Worker **Settings > Variables and Secrets**, add:
   - `ANTHROPIC_API_KEY` (type **Secret**): a key from https://console.anthropic.com > API keys. Add a spending limit there.
   - `FIREBASE_PROJECT`: your project id, for example `frocai-erp`
   - `ALLOWED_ORIGINS`: `https://app.frocai.com` (add `,https://yourname.github.io` if you use that too)
4. Copy the Worker address (it looks like `https://frocai-claude.yourname.workers.dev`) into `config.js` as `claudeProxy`, and upload the changed `config.js` to GitHub.

## Step 6. First sign-in and moving your data

1. Open https://app.frocai.com and sign in with the Owner email and password from step 1. The first time, it asks for your name and makes you the Owner.
2. **Move the data.** In the Claude version of the ERP open **Users > Backup and move data > Export all data**. A file `Frocai-ERP-backup-....json` downloads. In the new site open **Users > Backup and move data > Import a backup**, choose the file, and press **Import now**.
3. Open **Users > New user** and add each coworker with their email and a temporary password. They can change it from the menu. Anyone who forgets can use **Forgot password**.
4. Photos and attachments added in the Claude version stay there. Everything else moves over. Passwords are not copied; each person gets a new login.

## Step 7. Install it on the phone

- **iPhone (Safari):** open the address, tap Share, **Add to Home Screen**. It opens full screen with the Ç icon and the animated start.
- **Android (Chrome):** open the address, menu, **Install app**.

Then in the app menu you can turn on Face ID unlock and choose light or dark.

---

## Good to know

- **Who sees what.** Sign-in is real now. Only people with an active user record can read anything. Recipes, expenses, supplier payments, invoices and the audit trail are readable only by the Owner and the Operations Manager, enforced by the database and not only hidden on screen. Item costs and stock values are hidden for the Operations Team on screen but are readable by them if they are technical enough to query the database.
- **Approvals** are rules in the app. They protect against mistakes, not against someone determined with developer tools.
- **Files.** Attachments are kept inside the database and limited to about 700 KB each. Photos are shrunk automatically; for large PDFs use a smaller scan.
- **Google Drive sales import** works only inside Claude. In this site it is switched off. Use the sales entry screens, or ask for a CSV import to be added.
- **Backups.** Use Export all data weekly. In Firebase you can also schedule backups under Firestore.
- **Costs.** One shop fits well inside Firebase's free allowance. If the stock ledger grows to tens of thousands of lines and usage passes the free limit, Firebase will tell you before charging anything.
- **Updates.** To change the app later, replace `index.html` on GitHub. Open sessions refresh the next time the app opens.
- **Security tip.** In Google Cloud Console > APIs & Services > Credentials, restrict the Firebase browser key to the website `app.frocai.com/*`.

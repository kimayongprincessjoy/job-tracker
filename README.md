# Job application tracker

A small app for tracking job applications: what to submit, what closes soon, and what happened after you applied. It is one HTML file with nothing to install.

## Open it

1. Click **Code**, then **Download ZIP**, and unzip it.
2. Double-click `index.html`. It opens in your browser.

### Put it online with GitHub Pages (optional)

In this repository, go to **Settings**, then **Pages**. Under **Branch**, choose `main` and click **Save**. After a minute or two the page shows the app's address. Anyone with the address can open the app, but each person sees only what they saved in their own browser.

### On a cellphone

Open the app's web address, then add it to the home screen: in Safari, tap **Share**, then **Add to Home Screen**; in Chrome, open the menu and tap **Add to Home screen**. On an iPhone, do this before typing anything if you have not set up the shared list below: the home screen app keeps its own list, and Safari can clear a site's data after a week without a visit.

## Use it

- **Add from a post** fills in applications from a link, a screenshot or pasted text. Check the closing date before you add them. Screenshots and text are read on your own device. Links need the online setup below, and sites that ask for a sign-in, such as Facebook, cannot be opened.
- **Type it in** adds a position by hand.
- **Mark as submitted** records today's date and moves the position to Submitted.
- **Latest update** records an exam, an interview or a result.
- **Edit** changes anything, including the date submitted. You can delete a position there too.

## Where your data is

Without the setup below, applications are saved in the browser you use, and each device has its own list. With it, they are saved in an online database and every device with your passcode shows the same list. Nothing you type is stored in this repository.

Either way, use **Download backup** at the bottom of the app now and then. **Restore backup** adds that file to the list, and replaces a position that is already there. Don't upload a backup file here if the repository is public.

## One list on every device (Vercel)

1. In your Vercel project, open **Storage** and add **Upstash for Redis** on the free plan. Connect it to this project.
2. In **Settings**, then **Environment Variables**, add `APP_PASSCODE` with a passcode of at least 8 characters. A few unrelated words work well.
3. In **Deployments**, open the menu on the newest one and choose **Redeploy**.
4. Open the app on each device and enter the passcode. What was typed on that device before joins the shared list.

Upstash deletes free databases that go unused for about a month, so `vercel.json` makes the app visit the database every week.

# AWE careers form: setup

There are three pieces:

- **site/** is the form. You deploy it to Vercel.
- **apps-script/Code.gs** goes inside the Google Sheet. It catches each submission, writes the row, saves the resume to Drive and emails the recruiter.
- **The Google Sheet** "AWE Job Applicants" and the Drive folder "AWE Applicant Resumes" are already in your Drive.

Setup takes about 15 minutes.

## 1. Connect the sheet (Apps Script)

1. Open the **AWE Job Applicants** sheet. Go to **Extensions > Apps Script**.
2. Delete what's in `Code.gs` and paste in the contents of `apps-script/Code.gs`.
3. Change `RECRUITER_EMAIL` near the top to the recruiter's email. Put your own address in `CC_EMAIL` while you test, if you like.
4. Click **Project Settings** (cog icon), tick **Show "appsscript.json" manifest file**, go back to the editor, and replace that file's contents with `apps-script/appsscript.json`. This sets the time zone to Perth.
5. Save. In the function dropdown at the top, pick **testSetup** and click **Run**. Google will ask for permissions. Click through (Advanced > Go to project if it warns you; it's your own script).
6. Check that a test row appeared in the sheet and that the email arrived. Then delete the test row.
7. Click **Deploy > New deployment**. Pick type **Web app**. Set:
   - Execute as: **Me**
   - Who has access: **Anyone**
8. Click **Deploy** and copy the **Web app URL** (it ends in `/exec`).

If you change the script later, use **Deploy > Manage deployments > Edit > New version**. That keeps the same URL.

## 2. Deploy the form (Vercel)

1. Open `site/config.js` and paste the Web app URL in place of `PASTE_APPS_SCRIPT_WEB_APP_URL_HERE`.
2. Add the AWE white knockout logo as `site/assets/awe-logo-white.png`. Until it's there, the page shows "AWE GROUP" in text.
3. Push the `site` folder to a new GitHub repo (or drag it into Vercel) and deploy. No build settings are needed. It's a static site.
4. Your link will be something like `awe-careers.vercel.app`.

The page is set to `noindex` so Google won't list the temporary domain. Remove the `robots` meta tag and the `X-Robots-Tag` header in `vercel.json` once it moves to AWE's own domain.

## 3. Share the links

Add `?src=` to the end of the link so the sheet records where each applicant came from:

| Where you share it | Link |
|---|---|
| Messenger auto-reply | `https://YOUR-LINK.vercel.app/?src=messenger` |
| Facebook posts and ads | `https://YOUR-LINK.vercel.app/?src=facebook` |
| Instagram bio or stories | `https://YOUR-LINK.vercel.app/?src=instagram` |
| LinkedIn | `https://YOUR-LINK.vercel.app/?src=linkedin` |
| AWE website | `https://YOUR-LINK.vercel.app/?src=website` |

## 4. Share the sheet with the recruiter

Share **AWE Job Applicants** and the **AWE Applicant Resumes** folder with the recruiter as an Editor. He gets an email for every application with the resume attached, and he can reply to it to reach the applicant directly.

## How the sheet works

**Applicants tab**

- Form submissions land automatically with Source = Form and Contacted = No.
- Add Messenger enquiries by hand with Source = Messenger. The Received date and Source are what the comparison needs. Fill in the rest of the details where you have them.
- When the recruiter sets Contacted to Yes, the Date contacted fills in by itself.
- Outcome tracks how far they got: Shortlisted, Interviewed, Hired, Not suitable or No response.
- Right to work: the form only accepts people who answer Yes, so every form row shows Yes. For Messenger enquiries, fill it in if you know.
- Use the filter arrows in the header row to show only Contacted = No.

**Summary tab** compares Form and Messenger side by side: enquiries, contacted, waiting, resumes supplied, shortlisted and hired. The bottom table shows which link form applicants came through.

## Before it goes live

- **Privacy note:** the "How we handle your information" text says AWE keeps details for up to 12 months and doesn't share them outside AWE. Check that matches what AWE actually does, and link to AWE's privacy policy if they have one.
- **Tickets:** the list is a starting point for a WA mining and fabrication business. Edit it in `site/index.html` to match what AWE actually hires for.
- **Spam:** there's a hidden field and a minimum time on page, which stops most bots. If spam gets through, tell me and I'll add Cloudflare Turnstile.
- **Limits:** a free Google account can send 100 emails a day through Apps Script. A Google Workspace account gets 1,500.

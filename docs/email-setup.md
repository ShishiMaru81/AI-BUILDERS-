# Optional email verification API using Gmail

The verification API can send codes through a Gmail account using SMTP. Web signup and sign-in use a password and accept either an email address or a Bangladesh mobile number. Configure a sender only for clients using the verification API. See [Google App Password requirements](https://support.google.com/accounts/answer/185833) and [Gmail sending limits](https://support.google.com/mail/answer/22839).

## Private sender setup

1. Sign into the Gmail account you want to send from.
2. Enable Google 2-Step Verification if needed. Open [App Passwords](https://myaccount.google.com/apppasswords) and create one called **AgroSphere AI**. Some managed or specially protected accounts do not offer App Passwords.
3. From the repository root in your own PowerShell terminal, run:

```powershell
.\.venv\Scripts\python.exe scripts/configure_email.py --configure --sender YOUR_ADDRESS@gmail.com
.\.venv\Scripts\python.exe scripts/configure_email.py --check
```

Enter the 16-letter App Password into the hidden prompt. Do not enter your normal Google password or put the App Password into chat. The script writes the ignored root `.env`, preserves the existing private identity encryption key, selects SMTP email and disables SMS. `--init --sender ...` only prepares settings; it does not enter or validate an App Password. Creating the password in Google alone does not configure the project.

The `--check` command logs into Gmail SMTP to confirm sender access. Request a code through the API to check delivery to the mailbox. Restart the API after configuration. Service environment variables take precedence over the root `.env`.

## Verification API

From an API client, send `contact` and `purpose` (`signup` or `login`) to `POST /api/v1/auth/otp/start`. Send the returned `verification_id`, the received `code`, and the same contact and purpose to `POST /api/v1/auth/otp/verify`. Verified signup also requires a `profile` with the same fields as `POST /api/v1/auth/signup`. Password-only signup records the contact as unverified.

## Storage and limits

Migration `0007` adds `email_verifications` to the shared database. Each challenge has a random ID, a keyed SHA-256 digest, contact/purpose binding, 10-minute expiry, five-attempt limit and consumed state. Raw codes are never returned by the API or stored in the database. A successful code check is consumed in the same transaction that creates the account/session; concurrent checks cannot reuse it. Resending invalidates earlier codes for that contact/purpose after successful SMTP submission. Submission failures do not create a usable challenge. Expired challenges older than a day are removed during later successful starts.

Email-only verification uses `AUTH_EMAIL_PROVIDER=smtp` and `ENABLE_SMS_VERIFICATION=0`. For Vercel, enable hosted accounts and configure `SIGNUP_DATA_KEY` on the API project. SMTP acceptance confirms handoff to the sender's mail server. Check the recipient's inbox and spam folder when testing delivery.

Back up the database, private media and `SIGNUP_DATA_KEY` together. Changing the encryption key makes prior signup identity data unreadable and invalidates outstanding email-code digests. Changing only the Gmail App Password does not rotate that key. Keep all SMTP values on the backend; never use `NEXT_PUBLIC_*` for credentials.

Other SMTP services can use `SMTP_HOST`, `SMTP_PORT`, `SMTP_TLS_MODE` (`ssl` or `starttls`), `SMTP_USERNAME`, `SMTP_PASSWORD`, and `SMTP_FROM`. This Gmail helper intentionally configures `smtp.gmail.com:465` with certificate-verified TLS.

## Test the verification API on your workstation

For a local demo with SQLite, set `HOSTING_TIER=local`, `DATA_MODE=DEMO`, `AUTH_EMAIL_PROVIDER=local_inbox` and `ENABLE_SMS_VERIFICATION=0` in the API process. Keep your private `SIGNUP_DATA_KEY`. Start Uvicorn with `--host 127.0.0.1 --no-proxy-headers`. From a local API client, request a signup challenge for an address ending in `.test`, such as `farmer@example.test`. Open `/api/v1/auth/demo-inbox?challenge=<verification_id>` on the local API to retrieve the code. Submit it using the verification API with sample profile information.

The inbox keeps test messages in API memory. A message becomes unavailable when its code is used, expires after ten minutes, or the API restarts. Keep this mode on a single local API process. Use Gmail or another configured sender for a shared site and real email addresses.

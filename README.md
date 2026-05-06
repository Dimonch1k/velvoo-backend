# Velvoo Marketplace Project

## Environment Setup

This project uses a `.env` file for configuration.
Copy the following template into a new file named **`.env`** in the root of the project and replace the placeholder values with your own:

```env
# Database connection
DATABASE_URL=postgresql://user:password@localhost:port/db-name?schema=public

# Server configuration
PORT=4200
CLIENT_URL=http://localhost:3000
SERVER_URL=http://localhost:4200

NODE_ENV=development
ACCESS_ORIGINS=["http://localhost:3000"]

# JWT / Authentication settings
ACCESS_TOKEN_SECRET=your_access_token
ACCESS_TOKEN_EXPIRATION_TIME=7d
ACCESS_TOKEN_NAME=access_token

REFRESH_TOKEN_SECRET=your_refresh_token
REFRESH_TOKEN_EXPIRATION=604800
REFRESH_TOKEN_EXPIRATION_TIME=7d
REFRESH_TOKEN_NAME=refresh_token

RESEND_API_KEY=your_resend_api_key
RESEND_FROM_EMAIL=velvoo.shop@resend.dev

GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_CALLBACK_URL=http://localhost:4200/api/v1/auth/google/callback
FRONTEND_URL=http://localhost:3000

AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
AWS_REGION=your_region
AWS_S3_BUCKET=your_bucket_name
```

---

## Where to Put Your Data

- **Database connection**
  - Replace `user`, `password`, `port`, and `db-name` in `DATABASE_URL` with your actual PostgreSQL username, password, port (e.g. 5432), and database name.

- **JWT / Authentication secrets**
  - Generate random secrets for `ACCESS_TOKEN_SECRET` and `REFRESH_TOKEN_SECRET` using:

    ```bash
    openssl rand -hex 24
    ```

  - Copy each generated string into the corresponding field in your `.env`.

- **Email settings**
  - `RESEND_API_KEY` → the API key for sending transactional emails via Resend.
  - `RESEND_FROM_EMAIL` → the email address that will send messages.

---

## After Filling `.env`

Once you’ve filled in all variables and created an app password for sending emails, run these commands **in order**:

```bash
npm install
npx prisma generate
npx prisma db push
```

To start the development server:

```bash
npm run start:dev
```

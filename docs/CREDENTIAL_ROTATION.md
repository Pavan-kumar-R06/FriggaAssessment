# Rotate exposed UrbanRide credentials

The previous `.env.example` contained credential-looking values. Replacing that file does not invalidate values already used or preserved in Git history. Rotate the database, JWT, and administrator credentials even if the repository is private.

## 1. Rotate the MongoDB credential

1. In MongoDB Atlas, create a new database user with only the permissions UrbanRide needs and a unique password.
2. Update `MONGO_URI` in the API Vercel project's Production and Preview environments with the new user/password. URL-encode special characters in the connection string.
3. Redeploy the API and confirm `/api/status` reports `"status":"connected"`.
4. Remove or disable the previous Atlas database user after the new deployment is confirmed.

## 2. Rotate the JWT signing secret

1. Generate a new random secret of at least 32 characters. Keep it in a password manager or secret manager; do not put it in source control.
2. Replace `JWT_SECRET` in the API Vercel project's environments and redeploy the API.
3. The new secret invalidates existing login tokens. Sign in again on each client after deployment.

## 3. Replace the administrator credentials

The current startup bootstrap creates an administrator when `ADMIN_EMAIL` does not already exist; it does not change the password of an existing account.

1. Choose a new administrator email and a unique password of at least 12 characters.
2. In MongoDB Atlas Data Explorer, find the old administrator document and change its `role` to `user` (or disable/delete it if retention requirements allow). This removes its administrator privileges.
3. Set `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and optionally `ADMIN_NAME` in the API Vercel project's environments. Use a new email that is not already registered.
4. Redeploy the API. On its next database connection, the bootstrap creates the new administrator.
5. Confirm the new account can sign into **Admin Portal**, and confirm the old account no longer has admin access.

since already deployed,the admin creadentials
Admin email : pavankumar060905@gmail.com
admin password : PavaN@06989458

Update local `.env` values separately. Keep `.env` out of Git; `.gitignore` already excludes it.

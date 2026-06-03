# SSO and account security

**Article ID:** KB-007
**Category:** Security

## Single sign-on (SSO)
SSO is available on the Business and Enterprise plans. We support SAML 2.0 and OIDC with
providers like Okta, Google Workspace, and Azure AD.

To enable it: **Settings → Security → SSO**, upload your IdP metadata, then test with a
single account before enforcing org-wide. Once SSO is **enforced**, members sign in only
through your identity provider and can't use a password (see KB-001).

## Two-factor authentication (2FA)
Members can enable 2FA under **Settings → Profile → Security** using an authenticator app
(TOTP). Admins can require 2FA for all non-SSO members under **Settings → Security**.

Save your backup codes when enabling 2FA. If you lose your device and your codes, an account
admin can reset 2FA for you after verifying your identity.

## Sessions
Sessions expire after **30 days** of inactivity. You can sign out all sessions under
**Settings → Profile → Security → Sign out everywhere** — useful if a device is lost.

## Reporting a security issue
Email `security@docintel.example` with details. Do not post vulnerabilities in public
support channels.

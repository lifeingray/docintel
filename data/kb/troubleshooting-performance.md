# Troubleshooting performance and outages

**Article ID:** KB-008
**Category:** Technical

## App is slow or won't load
1. Check our status page at `status.docintel.example` for known incidents.
2. Hard-refresh (Cmd/Ctrl+Shift+R) to clear a stale cached build.
3. Try an incognito window to rule out a browser extension.
4. Confirm you're on a supported browser: the latest two versions of Chrome, Firefox, Safari,
   or Edge.

## Sync or data not updating
Data syncs in near real time. If a change isn't appearing:
- Confirm the change saved (look for the **Saved** indicator).
- Check that you're viewing the right workspace — the workspace switcher is top-left.
- Sign out and back in to refresh your session token.

## Uploads failing
- Max upload size is **100 MB** per file. Larger files must be split.
- Supported types: PDF, PNG, JPG, CSV, DOCX. Other types are rejected with a clear error.
- A failing upload at exactly the size limit is usually a slow connection timing out; retry
  on a stronger network.

## Reporting a bug
Include: what you did, what you expected, what happened, your browser/OS, and a screenshot or
the request ID from **Settings → Developer → Request log**. This dramatically speeds up
diagnosis.

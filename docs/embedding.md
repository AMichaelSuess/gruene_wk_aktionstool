# Iframe embedding

Individual signup forms can be embedded directly in the chapter's website.

**URL scheme:** `https://<app-domain>/embed/actions/<actionId>`

The action ID is shown with every action in the internal area.

## Embed code

```html
<iframe
  id="grn-aktion"
  src="https://<app-domain>/embed/actions/<actionId>"
  width="100%"
  height="600"
  style="border:0;"
></iframe>
<script>
  window.addEventListener('message', (e) => {
    if (e.origin !== 'https://<app-domain>') return;
    if (e.data?.type === 'grn-actions-resize') {
      document.getElementById('grn-aktion').style.height = e.data.height + 'px';
    }
  });
</script>
```

The script adjusts the height of the iframe to the form content, e.g. after submitting or when error messages appear.

## Configuration

The allowed domain is set at build time (declared as `ARG` in the `Dockerfile`):

```env
ALLOWED_EMBED_DOMAIN=https://www.gruene-mitte.de
```

Without this variable, the app may only embed itself (`frame-ancestors 'self'`). With the variable set, the CSP header is `frame-ancestors 'self' https://www.gruene-mitte.de`; the browser blocks all other domains.

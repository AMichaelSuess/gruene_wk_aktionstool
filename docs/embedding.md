# Iframe embedding

Individual signup forms can be embedded directly in the chapter's website.

**URL scheme:** `https://<app-domain>/embed/actions/<actionId>`

This address shows the form in the default language of the chapter ("Kreisverbände" → "Verwalten" → "Standardsprache"), whatever language the visitor prefers. `/de/embed/actions/<actionId>` and `/en/embed/actions/<actionId>` always show it in German or English.

The action ID is shown with every action in the internal area. Codes embedded before December 2026 contain an older kind of ID and keep working: the app redirects them.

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

A platform admin enters the allowed websites under "Kreisverbände" → "Verwalten" → "Anmeldeformular auf anderen Websites", one per line (`https://www.gruene-mitte.de`, or `https://*.gruene-mitte.de` for all subdomains). A change applies at once. On the first start, the list is imported from `ALLOWED_EMBED_DOMAIN`.

Without an entry, the app may only embed itself (`frame-ancestors 'self'`). With one, the CSP header of `/embed/…` is `frame-ancestors 'self' https://www.gruene-mitte.de`; the browser blocks all other websites. `src/proxy.ts` sets the header. All other pages can never be embedded.

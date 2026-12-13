# Flowers for you

A 3D ASCII bouquet that grows, spirals open and slowly turns. Plain static files, with no build step and nothing to install:

```
index.html   page
style.css    styles (light, dark and auto themes)
app.js       3D text renderer, flowers and controls
favicon.svg
```

Run it locally with `python3 -m http.server 8000`, then open http://localhost:8000.

## Share links

The "Copy link" button makes a URL that reopens the exact bouquet:

```
https://flowers.example.com/?bouquet=classic&stems=9&seed=123456
```

`bouquet` can be one of `classic`, `peony`, `tulip`, `alstro`, `sunset`, `midnight`, `blush`, `wild` or `breath`.

## Hosting on a subdomain

Any static host works. Upload these four files as the site root, then point a subdomain at the host:

- **Vercel:** run `npx vercel --prod` in this folder. In the project's Domains settings, add `flowers.yourdomain.com`, then add the CNAME record it shows you at your DNS provider (usually `cname.vercel-dns.com`).
- **Netlify:** drag the folder onto app.netlify.com/drop. Under Domain settings, add the custom domain, then a CNAME to `<site>.netlify.app`.
- **Cloudflare Pages:** create a project with direct upload. Under Custom domains, add the subdomain (the record is created for you if your DNS is on Cloudflare).
- **Your own server:** copy the files into a folder that the subdomain's virtual host serves.

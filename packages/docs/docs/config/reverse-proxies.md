---
title: Using a Reverse Proxy
---

# Using a Reverse Proxy

If you want to expose Actual to the internet, you should hide it behind a reverse proxy with SSL enabled.
There are a series of tools that can be used for this purpose. This configuration page is dynamic, so that new tools and their configuration can be added continuously.

In our examples, the Actual Server should be published under the domain **budget.example.org**.

:::note
The **basic configurations** provided here are only suggestions for implementing a reverse proxy configuration. Additional security mechanisms should then be activated/implemented for the tool selected in each case.
:::

## Login Pages in Front of Actual

Some reverse proxy setups show a login page before anything behind them can be reached. This is often called _forward auth_, and is offered by tools such as [Authentik](https://goauthentik.io/), [Authelia](https://www.authelia.com/) and Cloudflare Access.

This works when you open Actual in a web browser, because the browser shows the login page and remembers that you signed in.

### In the Mobile Apps

The mobile apps can sign in to the login page too:

1. Enter your server's address on the **Connect to a server** screen and select **Connect**. The app shows a screen telling you that your server is behind a login page.
2. Select **Sign in**. Your login page opens inside the app.
3. Sign in as you would in a browser. The login page closes by itself once the app can reach your server.

When the sign-in runs out, the login page opens again the next time the app needs your server.

If you also use [OpenID](oauth-auth.md) to sign in to Actual itself, that sign-in opens in your web browser. The browser does not share the app's sign-in, so it may show you the login page once more. The same goes for the page your bank sends you back to when you link an account. If your login page does not let you carry on to where you were going, let `/openid` and the address of your bank sync provider (`/enablebanking` or `/gocardless`) skip it, as described below.

:::note
A few setups do not work this way:

- A login page that uses a self-signed certificate.
- Sign-in services that refuse to run inside an app, which some "sign in with ..." buttons do.

Use one of the alternatives below for these.
:::

### Alternatives

A login page also blocks anything else that talks to the server directly, such as the [API](../api/index.md). If that affects you, or the mobile apps cannot sign in to your login page, there are two other ways to set things up:

- **Let Actual handle the sign-in.** Remove the login page from in front of Actual, and set up your sign-in tool as an [OpenID provider](oauth-auth.md) for Actual instead. The apps then open your web browser to sign in. If you are already signed in there, you are logged in right away.
- **Keep the login page for the website only.** Configure your reverse proxy or sign-in tool so that the addresses the apps use skip the login page. These are all addresses that start with one of the following:
  - `/sync`
  - `/account`
  - `/api-keys`
  - `/admin`
  - `/openid`
  - `/secret`
  - `/info`
  - `/mode`
  - `/gocardless`, `/simplefin`, `/pluggyai`, `/akahu` and `/enablebanking` (only needed for bank sync)
  - `/cors-proxy` (only needed if you enabled it)

  Actual still checks your password or OpenID sign-in before it gives access to your budget on these addresses. A few of them answer without a sign-in, just as they do on a server with no login page in front of it. One example is the page your bank sends you back to after you approve a bank sync connection. None of these give access to your budget.

  How to skip the login page depends on the tool. In Authentik, for example, it is the _Unauthenticated Paths_ setting of the proxy provider.

:::caution
Whichever way you choose, do the following first, while the login page still protects the whole server:

- Set your server password in Actual, and do so before you turn on OpenID. On a new server, the first person to open it chooses the password, and without the login page that could be anyone who can reach the server. A server that was started with OpenID already turned on has no password to set, so the next step is what protects it.
- If OpenID is turned on or you plan to turn it on, sign in to Actual with OpenID once yourself. The first person to do so [becomes the server owner](oauth-auth.md#after-setup).

Without the login page, your server password is what protects Actual. Anyone who knows it can still sign in with it after you set up OpenID, so choose a strong one. The exception is a server where OpenID is the only allowed way to sign in ([`ACTUAL_OPENID_ENFORCE`](oauth-auth.md#environment-variables)), which does not accept the password.

If your reverse proxy signs you in to Actual by adding the password to each request ([HTTP header authentication](../advanced/http-header-auth.md)), make sure it does not add the password to requests that skip the login page. Otherwise anyone who can reach the server is signed in without a password.
:::

## CADDY

Below is an example `Caddyfile` that you can use to configure Caddy and Actual Server using Docker. Caddy is an easy reverse proxy to use since it automatically obtains and renews SSL certificates for you.

```yaml title="docker-compose.yml"
services:
  caddy:
    image: caddy:alpine
    container_name: caddy
    restart: unless-stopped
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - ./caddy/data:/data
      - ./caddy/config:/config
    ports:
      - '80:80'
      - '443:443'

  actual-server:
    image: actualbudget/actual-server:latest
    container_name: actual_server
    restart: unless-stopped
    volumes:
      - ./actual-data:/data
```

Caddyfile:

```
budget.example.org {
    encode gzip zstd
    reverse_proxy actual_server:5006
}
```

## Traefik

Our example shows a working configuration for Traefik and Actual Server using Docker - as documented in [Install Actual/Docker](../install/docker.md)

```yaml title="docker-compose.yml"
services:
  traefik:
    image: traefik:latest
    restart: unless-stopped
    ports:
      - '80:80'
      - '443:443'
    volumes:
      - './traefik.yaml:/etc/traefik/traefik.yaml'
      - './traefik/data:/data'
      - '/var/run/docker.sock:/var/run/docker.sock'

  actual-server:
    image: actualbudget/actual-server:latest
    restart: unless-stopped
    labels:
      - 'traefik.enable=true'
      - 'traefik.http.routers.actual-server.rule=Host(`budget.example.org`)'
      - 'traefik.http.routers.actual-server.entrypoints=websecure'
      - 'traefik.http.services.actual-server.loadbalancer.server.port=5006'
    volumes:
      - ./actual-data:/data
```

```yaml title="traefik.yaml"
entryPoints:
  web:
    address: ':80'
    http:
      redirections:
        entryPoint:
          to: websecure
          scheme: https
          permanent: true
  websecure:
    address: ':443'
    http:
      tls:
        certResolver: le

providers:
  docker: {}

certificatesResolvers:
  letsencrypt:
    acme:
      email: you@example.com
      storage: /data/letsencrypt.json
      httpChallenge:
        entryPoint: web
```

Please refer to the [official documentation](https://doc.traefik.io/traefik/user-guides/docker-compose/basic-example/) for further details.

## NGINX

### Note on Cross-Origin Isolation & Header Collisions

:::note
Current versions of Actual no longer need these headers unless a browser is still using the previous browser storage engine (see [Browser Storage](../troubleshooting/browser-storage.md)). Keeping them is harmless; the advice below matters for that case and for older versions.
:::

Actual Budget requires a "Secure Context" and specific headers (`COOP/COEP`) to enable `SharedArrayBuffer` for its underlying SQLite engine. While the application attempts to set these headers automatically, implementing a manual Nginx configuration as suggested above can lead to **duplicate headers** (e.g., `require-corp, require-corp`).

Modern browsers will invalidate security policies if headers are duplicated, resulting in a `SharedArrayBufferMissing` fatal error.

To resolve the "additional security mechanisms" mentioned in the note above, use the `proxy_hide_header` directive to ensure Nginx acts as the single source of truth:

```nginx
location / {
    proxy_pass http://actual_server:5006;

    # Prevents header duplication between Upstream and Proxy
    proxy_hide_header Cross-Origin-Embedder-Policy;
    proxy_hide_header Cross-Origin-Opener-Policy;

    # Explicitly set mandatory security headers
    add_header Cross-Origin-Embedder-Policy "require-corp" always;
    add_header Cross-Origin-Opener-Policy "same-origin" always;
    add_header Origin-Agent-Cluster "?1" always;

    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
}
```

The SSL certificate is issued by Let's Encrypt. The [Certbot](https://certbot.eff.org/instructions) tool provides options for automatic updating upon expiration.
At the very least you will need to adapt `server_name` and the `ssl_certificate/ssl_certificate_key` paths to match your setup.
Please refer to their [official documentation](https://nginx.org/en/docs/) for further details.

```nginx title="NGINX Example Config"
server {
  listen 443 ssl;
  listen [::]:443 ssl;
  server_name budget.*;

  include /config/nginx/ssl.conf;
  client_max_body_size 0;

  # With SSL via Let's Encrypt
  ssl_certificate /etc/letsencrypt/live/example.com/fullchain.pem; # managed by Certbot
  ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem; # managed by Certbot
  include /etc/letsencrypt/options-ssl-nginx.conf; # managed by Certbot
  ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem; # managed by Certbot

  location / {
    include /config/nginx/proxy.conf;
    include /config/nginx/resolver.conf;

    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header Host $host;

    set $upstream_app actual-server;
    set $upstream_port 5006;
    set $upstream_proto http;
    proxy_pass $upstream_proto://$upstream_app:$upstream_port;
  }
}
```

## Apache httpd

Apache HTTP server can serve as a reverse proxy using [VirtualHosts](https://httpd.apache.org/docs/2.4/vhosts/examples.html). This snippet would be added to the bottom of httpd.conf or in a new site.conf in the sites-available folder. Certbot is supported on httpd but is not used in this example

```
<VirtualHost *:443>
  ServerName budget.example.com
  SSLProxyCheckPeerName off
	SSLProxyVerify none
  SSLEngine on
  SSLProxyEngine on
  SSLCertificateFile /etc/letsencrypt/live/example.com/fullchain.pem
  SSLCertificateKeyFile /etc/letsencrypt/live/example.com/privkey.pem

  ProxyPreserveHost On
  RequestHeader set X-Forwarded-Proto "https"
  RequestHeader set X-Forwarded-Port "443"

  # IP in the following lines can be a remote host, or a container IP
  ProxyPass / http://127.0.0.1:5006/
  ProxyPassReverse / http://127.0.0.1:5006/
</VirtualHost>
```

## Ngrok

[Ngrok](https://ngrok.com/) offers a reverse proxy and a static domain for [free](https://ngrok.com/docs/pricing-limits/free-plan-limits/). You'll need to create an account with them and follow the instructions on their [dashboard](https://dashboard.ngrok.com/) getting started section. The instructions will guide you through configuring ngrok.

Creating a free Ngrok domain is very simple: just navigate to the Domains section of the site. For more information, check out the [custom domain docs](https://ngrok.com/docs/guides/other-guides/how-to-set-up-a-custom-domain/).

Once that's all done, you can expose Actual to the internet with your custom domain and free SSL with a simple command:

```
ngrok http --url=your-custom-domain.ngrok-free.app 5006
```

If running Actual on your PC, you may find it helpful to run this command when your computer starts up. There are many ways to do this. The below is not a complete list:

- On Windows, you can use the [Task Scheduler](https://www.technipages.com/scheduled-task-windows/)
  - Create a _Basic Task_, give it a name then set the trigger to _At system startup_
  - Under _Action_, select the program as ngrok.exe, and add arguments `http --url=your-custom-domain.ngrok-free.app 5006`.
  - Once complete, you can choose to run this silently in the background by navigating to _properties_, selecting _Run whether user is logged on or not_, and ticking the _Hidden_ box.

- On Linux, you can use [systemd](https://systemd.io/)
  - Navigate to the directory: `/etc/systemd/system/` and create a service file `expose-actual-server.service`
  - Add the following content (and change to suit your needs):

    ```
    [Unit]
    Description=Run my Bash script at startup
    After=network.target

    [Service]
    ExecStart=ngrok http --url=<your-custom-domain>.ngrok-free.app 5006
    Restart=always
    User=<your user>

    [Install]
    WantedBy=multi-user.target
    ```

  - Enable the service with `sudo systemctl enable expose-actual-server.service`

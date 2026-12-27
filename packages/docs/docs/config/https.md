---
title: Activating HTTPS
---

You'll need to enable HTTPS on your server in order to safely use all of Actual's features. **You don't need to follow these steps** if you run the server on your own computer and only access it through `localhost`, or if you're using a cloud provider that handles HTTPS for you.

## 1. Acquire a certificate to use on your server

There are two methods to do this and both refer to not exposing Actual on the internet. If access from the internet is desired, refer to [Using a Reverse Proxy](./reverse-proxies.md).

### Use a self-signed certificate

Use a self-signed certificate. This is the easiest way to get HTTPS working, but it will cause your browser to display a warning that the certificate is invalid. Additionally, if anyone gets access to this certificate, they can intercept most secure traffic on your computer.

- The desktop app asks you to confirm a self-signed certificate the first time it connects. See [Trusting a Self-Signed Certificate](../install/desktop-app.md#trusting-a-self-signed-certificate).
- The iOS and Android apps ask the same question. See [Configuring the Mobile Apps](#configuring-the-mobile-apps).
- A command line tool like [mkcert](https://github.com/FiloSottile/mkcert) can automate this process.
- Alternately, you can manually generate the certificates. Install OpenSSL for your operating system, then run `openssl req -x509 -nodes -days 365 -newkey rsa:2048 -keyout selfhost.key -out selfhost.crt` in a terminal to generate the certificate and private key. You'll need to enter a two-letter country code to get the `.crt` file to be generated, but you can leave the rest of the fields blank (just hit enter at each prompt). Move the `selfhost.key` and `selfhost.crt` files to a location accessible to the Actual server.
- When using a self-signed certificate, you may need to update the health check test command in your docker-compose.yml file to ensure it trusts the certificate. Add the `NODE_EXTRA_CA_CERTS=/data/selfhost.crt` environment variable to the health check command:

  ```yaml
  test:
    [
      'CMD-SHELL',
      'NODE_EXTRA_CA_CERTS=/data/selfhost.crt node src/scripts/health-check.js',
    ]
  ```

### Obtain a certificate without exposing to the internet

Use a service like [Tailscale](https://tailscale.com/kb/1153/enabling-https/) or [Caddy](https://caddyserver.com/docs/automatic-https#dns-challenge) that allows you to create a valid HTTPS certificate without having to expose your server to the wider internet.

## 2. Configure Actual to use the certificate

Once you have the certificate, you'll need to configure Actual to use it. There are two methods to do this:

### Configuring with `config.json`

Create a `config.json` file in the same folder where you run the Actual Sync Server. If you are [building from source](../install/build-from-source.md) this will be in `packages/sync-server/`. Put the paths to the `.key` and `.crt` files in the config file. Note: if you're using Docker or a similar container environment, make sure the paths are accessible to the container.

If using a Docker container, this folder is `/data` within the container. If you mounted a volume for the container, the folder on the host where `/data` is mounted is where you can place the `config.json` file.

`config.json`:

```json
{
  "https": {
    "key": "/data/selfhost.key",
    "cert": "/data/selfhost.crt"
  }
}
```

If using MacOS/\*nix based systems
in terminal paste the following. This will create the `config.json` in the current directory

```zsh
cat <<"EOF" | tee config.json
{
  "https": {
    "key": "/data/selfhost.key",
    "cert": "/data/selfhost.crt"
  }
}
EOF
```

### Configuring with environment variables

If you can't easily create new files, you can also configure HTTPS using environment variables. Set the `ACTUAL_HTTPS_KEY` and `ACTUAL_HTTPS_CERT` environment variables to the contents of the `.key` and `.crt` files, respectively. If you're unable to include newlines in the environment variable values, you can replace any newlines with `\n` and Actual will automatically convert them back to newlines.

### Configuring the Desktop App

To configure the desktop app, follow these steps on the _Where's the server?_ screen.

1. Enter your server URL and click OK.
2. If you see an error message asking you to select your certificate, choose the appropriate certificate and try again.

**Note:** If you have generated your certificate using [mkcert](https://github.com/FiloSottile/mkcert), specify the root CA certificate - not the certificate your server is pointing to. To do this:

1. Run the command `mkcert -CAROOT` to find the directory of the root certificate.
2. Navigate to that directory to locate the `rootCA.pem` certificate
3. Specify the `rootCA.pem` certificate in the desktop app.

### Configuring the Mobile Apps

The iOS and Android apps do not recognize a certificate that your device does not already trust. There are two ways to connect, depending on how your server gets its certificate.

#### Trusting a Single Certificate

Use this method when your server has one self-signed certificate that stays the same for a long time, such as one made with the `openssl` command above.

1. In the app, tap **Connect to a sync server**, enter the address of your server, and tap **Connect**. A **Certificate not trusted** message appears with the SHA-256 fingerprint of the certificate the server presented.
2. Look up the fingerprint of your server's certificate. On the machine that holds the certificate file, run the command below, replacing `selfhost.crt` with the name of your certificate file:

   ```bash
   openssl x509 -in selfhost.crt -noout -fingerprint -sha256
   ```

3. Compare the result with the fingerprint that the app shows.
4. If the two match, tap **Trust this certificate**.

:::warning
Only trust the certificate when the fingerprints match. A different fingerprint can mean that someone is intercepting the connection to your server.
:::

The app remembers the certificate for that server address and port, so it only asks once.

If the server later presents a different certificate that your device does not trust, the app stops connecting to it. The message does not appear on its own. To see it again:

1. If a budget is open, open **Settings** and tap **Switch file**.
2. At the bottom of the screen, tap **Change** next to the address of your server. The **Connect to a server** screen opens.
3. Tap **Connect**, and compare the new fingerprint before you trust it.

The app only checks the fingerprint of certificates that your device does not trust. A certificate that your device already trusts is accepted without a message.

A server on the device itself, reached through `localhost` or `127.0.0.1`, is the exception: the app accepts any certificate from it without a message, because that connection never leaves the device.

#### Installing Your Certificate Authority on the Device

Some setups replace the server's certificate regularly. Examples are [mkcert](https://github.com/FiloSottile/mkcert), a private certificate authority, and Caddy with `tls internal`, which replaces its certificate often. Trusting a single certificate does not last with these, because the app asks again after every replacement.

Install the root certificate of your certificate authority on the device instead. The device then trusts every certificate that authority issues, and the app connects without asking.

First, find the root certificate file:

- **mkcert:** run `mkcert -CAROOT` and use the `rootCA.pem` file in that directory.
- **Caddy:** use the `pki/authorities/local/root.crt` file in Caddy's data directory. On most Linux installations, this is `/var/lib/caddy/.local/share/caddy/pki/authorities/local/root.crt`. In the official Docker image, it is `/data/caddy/pki/authorities/local/root.crt`.

This file is only the public certificate. Never copy the private key (`rootCA-key.pem` or `root.key`) off your server.

**On iOS:**

1. Send the root certificate file to your device, for example with AirDrop or by saving it to the Files app, and open it. A **Profile Downloaded** message appears.
2. Open **Settings**, tap **General**, and then tap **VPN & Device Management**. Tap the downloaded profile and tap **Install**.
3. Go back to **General**, tap **About**, and then tap **Certificate Trust Settings**. Turn on the switch next to your certificate.
4. Open Actual and connect to your server.

**On Android:**

1. Copy the root certificate file to your device.
2. Open **Settings** and search for **CA certificate**. On most devices, this is under **Security**, **Encryption & credentials**, **Install a certificate**.
3. Choose **CA certificate**, confirm the warning, and select the file.
4. Open Actual and connect to your server.

:::caution
A device trusts every certificate that an installed certificate authority issues, for any website. Only install a root certificate that you created yourself, and keep its private key safe.
:::

## 3. Test HTTPS

Once you have acquired a certificate and configured Actual to use it, attempt to access your instance ensuring you are using `https`. It is recommended to also either re-enter the URL to your server or make a new tab/window instead of refreshing the page where you saw the error.

---
title: 'Desktop App'
---

The simplest way to get started with Actual is by [downloading the desktop app](../../../download). This app bundles Actual's full budgeting capabilities into a streamlined application that's perfect for users looking for a smooth, hassle-free experience.

## Who should use the desktop app?

If you prefer not to worry about setting up or configuring a server, the desktop app is designed for you. By combining both the client and server into one package, it eliminates the technical overhead and lets you dive straight into budgeting with Actual.

**Benefits include:**

- **All-In-One Package:** No additional configuration needed — everything you need is built right in.
- **User-Friendly:** Ideal for non-technical users who want to focus on managing their budget rather than managing servers.
- **Local Control:** Run the server on your own machine, giving you immediate access to features like Bank Sync and more.

## Using the Desktop App with Your Own Server

If you already run your own server, you can connect the desktop app to it. In the server selection area at the bottom of the welcome screen, click **Set up sync**, choose **Use an external server**, enter the address of your server, and click **Connect**.

If the desktop app is already connected to an external server, the link reads **Change** instead of **Set up sync**. Click it to go straight to the connection form, enter the address of your server, and click **Connect**.

The desktop app does not need to be on the same version as your server. Devices running different versions of Actual can sync the same budget, so you can use the desktop app on your computer and the web client everywhere else.

If another device makes a change with a newer version of Actual than the one installed on your computer, the desktop app keeps syncing.

New features that rely on the server, such as a newly added bank sync provider, only work once your server has been updated to a version that includes them.

### Trusting a Self-Signed Certificate

If your server uses a [self-signed certificate](../config/https.md#use-a-self-signed-certificate), the desktop app does not recognize it. When you click **Connect**, a **Certificate not trusted** message appears with the SHA-256 fingerprint of the certificate the server presented:

<img width="550" alt="The Connect to a server screen showing the Certificate not trusted message, the SHA-256 fingerprint of the certificate and the Trust this certificate button" src="/img/install/desktop-app-trust-certificate@2x.webp" />
<br />

To connect to the server:

1. Look up the fingerprint of your server's certificate. On the machine that holds the certificate file, run the command below, replacing `selfhost.crt` with the name of your certificate file:

   ```bash
   openssl x509 -in selfhost.crt -noout -fingerprint -sha256
   ```

2. Compare the result with the fingerprint that the desktop app shows.
3. If the two match, click **Trust this certificate**.

:::warning
Only trust the certificate when the fingerprints match. A different fingerprint can mean that someone is intercepting the connection to your server.
:::

The desktop app remembers the certificate for that server address and port, so it only asks once. If the server presents a different certificate that the desktop app does not recognize, the message appears again.

If you issue certificates from your own certificate authority, click **select it here** below the message and choose the certificate file of that authority instead. The desktop app then trusts every certificate that authority issued.

## Setting up the desktop app local server

Setting up the desktop app local server is straightforward. Follow these steps:

In the server selection area at the bottom of the welcome screen, click **Set up sync** as shown below:

<img width="424" alt="The bottom of the welcome screen with the Set up sync link highlighted" src="/img/install/desktop-app-set-up-sync@2x.webp" />
<br />

The server runs on `localhost` by default and mostly uses the default [server configuration](../config/index.md). You can modify the port if necessary.

Click **Start** to run the server.

![](/img/install/configure-server.webp)
<br />

Upon starting the server, you'll be prompted to create a password (if you haven't already). Sign in to complete the configuration.

## Exposing your local server to the internet

To access your local server from mobile devices or other networks, you'll need to expose it to the internet. This requires setting up a [Reverse Proxy](../config/reverse-proxies.md) to securely tunnel your local server connection.

For a practical walkthrough, check out the [Ngrok guide](../config/reverse-proxies.md#ngrok). If you plan to use your mobile device regularly while the desktop app is running, consider configuring the reverse proxy to launch automatically with your computer.

When using a mobile device with Actual, installing the Web client as a Progressive Web App(PWA) is recommended so that it works when offline.

## Trying the Nightly Builds

If you want to preview upcoming features before they reach an official release, [nightly builds of the desktop app](../contributing/preview-builds.md#nightly-desktop-builds) are also available.

# Installing Actual

The Actual Budget project is made up of two parts: the client and the server. A server is not required for Actual to function but it is strongly recommended as it provides increased functionality. Below is a table of features of Actual and if those features work with just a client or if a server is needed.

| Feature                                                   | Without Server | Needs Server |
| :-------------------------------------------------------- | :------------: | :----------: |
| Import transactions from files                            |       X        |              |
| All budgeting features (budgets, reports, schedules, etc) |       X        |              |
| Import or Export budget files                             |       X        |              |
| Use Actual on a mobile device                             |                |    X[^1]     |
| Use Actual in a web browser                               |                |    X[^1]     |
| Sync budget between devices                               |                |      X       |
| Use bank syncing (GoCardless or SimpleFIN)                |                |      X       |
| Use the Actual API                                        |                |      X       |

The standard way of using Actual is to set up a personal server and use a web browser for the application. For quick testing or getting to know Actual before setting up a server, the [demo](https://demo.actualbudget.org) or a [desktop application](https://github.com/actualbudget/actual/releases) are a good place to start.

## Using Actual locally in the browser

If you are okay with not having sync, auto-save, or backups then the easiest and fastest way to get started is by using the Actual [web app](https://app.actualbudget.org). This solution requires less setup but more maintenance.

All data is saved to your local browser. The Actual web app never has access to any of your personal data. It is recommended that you save your data (from the [settings](../backup-restore/backup.md) menu) after every session. If your browser memory is cleared, your data will be lost, so a backup is crucial.

Using a new device or browser requires you to [restore](../backup-restore/restore.md) the saved file for each new device or browser. Remember that these new devices and browsers will not sync without a server set up, so anything you modify on one browser will not appear on others.

:::caution

This solution is not recommended for long-term use due to the maintenance required and the high probability of data loss. It's intended as a quick start. If you'd like to continue using Actual long-term, please use one of the server options [below](#running-a-server).

:::

## Server-Optional Client Options

Desktop applications are available for Windows, Mac, and Linux. These can be [downloaded from GitHub](https://github.com/actualbudget/actual/releases). The desktop apps have the following benefits:

- Can connect to a server (this gives them the ability to use the server-based features)
- Automated backups
- Offline use is ready out of the box

If you want to preview upcoming features before they reach an official release, [nightly builds of the desktop app](../contributing/preview-builds.md#nightly-desktop-builds) are also available.

## Server-Based Client Options

The server provides a web-based version of Actual. This web app can be used in a browser as a standard web page to view and edit your budget. The web page can also be installed on your device. For mobile devices, an installed web page will work offline.

## Running a Server

While running a server can be a complicated endeavor, we've tried to make it fairly easy to set up and hands-off to maintain. Choose one of the following options to get started:

- If you're not comfortable with the command line and are willing to pay a small amount of money to have your version of Actual hosted on the cloud for you, we recommend [PikaPods](./pikapods.md).[^2]
- If you're willing to run a few commands in the terminal:
  - You can run the server with a simple command using the [Server CLI](./cli-tool.md)
  - [Fly.io](./fly.md) also offers cloud hosting for a similar amount of money.
  - If you want to use Docker, we have instructions for [using our provided Docker containers](./docker.md).
  - You could [build Actual from source](./build-from-source.md) on macOS, Windows, or Linux if you don't want to use a tool like Docker. (This method is the best option if you want to contribute to Actual's development!)

Once you've set up your server, you can [configure it](../config/index.md) to change a few of the ways it works.

If you're coming from the original, managed Actual subscription service, you may want to [migrate your data](../migration/index.md).

## Additional Installation Options

In addition to our officially supported options listed above, some community members have written guides for using other platforms or tools:

:::caution

Content contained on external links is not managed or maintained by the Actual Budget team, if you run into issues with instructions on a third party site, please contact the author in the first instance or ask in discord where a member of the community may be able to help.

:::

- [Cottage](https://cottage.host/catalog/actual-budget) - managed hosting of the official Docker image, with nightly backups and updates installed for you.
- [Google Cloud always free tier](https://github.com/eatonc/actual-gcp)
- [Google Cloud Run (serverless)](https://github.com/daniefdz/actual-run)
- [Home Assistant](https://github.com/sztupy/hassio-actualbudget/blob/main/README.md)
- [Hostim](https://hostim.dev/docs/templates/actual) - one-click managed Docker hosting with a persistent volume and free SSL.
- [InstaPods](https://instapods.com/apps/actual-budget/) - one-click managed hosting of the Actual server, with persistent storage and free SSL.
- [MASH](https://github.com/mother-of-all-self-hosting/mash-playbook/blob/main/components/actual/README.md) - Ansible playbook that deploys Actual (and 250+ other self-hosted services) as Docker containers.
- [Nife](https://launch.nife.io/marketplace/Actual%20Budget?autodeploy=true) - one-click deploy from Nife's OpenHub catalog, free to start.
- [NodeRings](https://noderings.com/deploy/actual) - one-click deployment of Actual on a VPS from a choice of providers.
- [Pethost](https://pethost.dev/templates/actual-budget/) - one-click template on managed Docker hosting, with a persistent volume and nightly backups.
- [podway](https://podway.io/start?app=actual-budget) - managed hosting with an AI admin you steer from your Claude plan.
- [Proxmox VE Helper-Scripts](https://community-scripts.github.io/ProxmoxVE/scripts?id=actualbudget)
- [Selfhost.dev](https://selfhost.dev/deploy/actual-budget/) - one-click deployment of the Actual server on a dedicated cloud server, with the server password set at deploy, persistent storage, HTTPS and full root access.
- [Simafri](https://www.simafri.com/en/guides/self-host-actual-budget/) - guide to install Actual on a managed VPS, with system updates, monitoring and encrypted nightly backups handled by Simafri.
- [Syncloud](https://syncloud.org/en/actual-budget)
- Synology NAS
  - [Marius Bogdan Lixandru's guide](https://mariushosting.com/how-to-install-actual-on-your-synology-nas/)
  - [Adam Millerchip's guide](https://adamu.jp/blog/actual_budget_nas)
- [UnRAID SSL Setup](https://discord.com/channels/937901803608096828/1158941114603155477) - this guide is found at our Discord
- [Weeny.Cloud](https://weeny.cloud/deploy/actual-budget) - one-click deployment of the Actual sync server on a private VM with root access. See the [setup guide](https://weeny.cloud/recipes/actual-budget).
- [ZopDay](https://zop.dev/zopday/app/deploy?image=actualbudget/actual-server:latest&port=5006&name=actual&utm_source=github&utm_medium=one_click&utm_content=actual) - one-click deploy of the official Docker image to managed ZopCloud, or into your own AWS or GCP account.
- Arch Linux AUR packages:
  - [actual-bin](https://aur.archlinux.org/packages/actual-bin) - Desktop App, based on GitHub AppImage release but run with a system-wide electron install (v30) instead of the bundled version.
  - [actual-server](https://aur.archlinux.org/packages/actual-server) - Server and Web Client, based on `@actual-app/sync-server` NPM package, provides a systemd unit file to run the server.

[^1]: You technically don't need a server instance for this. You need to run either a web-based client or a server, but a server is the same effort.

[^2]: A portion of the cost to host on PikaPods is donated to the Actual Budget Project. With that said, PikaPods is a very simple, and cost-effective way to host your server.

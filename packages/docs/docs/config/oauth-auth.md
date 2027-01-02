# Authenticating with an OpenID Provider

## Setup

:::info
This feature requires use of [Actual Server](./index.md)
:::

If you require a more robust authentication method than a server password, it is recommended to use an OpenID provider. Most OpenID providers support multi-factor authentication, enhancing your application's security. Additionally, if you need support for multiple users, you must enable this feature.

To enable this feature, you can use a [configuration file](./index.md) `config.json` on the Actual server, or use the UI.

### Configuration Using a Configuration File

If your OpenID provider supports discovery, use the following configuration example:

```json title="config.json"
"openId": {
        "discoveryURL": "URL for the OpenID Provider",
        "client_id": "client_id given by the provider",
        "client_secret": "client_secret given by the provider",
        "server_hostname": "your Actual Server URL (so the provider redirects you to this)",
        "authMethod": "openid" // or "oauth2"
    }
```

If your OpenID provider does not supports discovery, you have to configure each endpoint manually:

```json title="config.json"
"openId": {
        "issuer": {
            "name": "Friendly name for the issuer",
            "authorization_endpoint": "Provider's authorize endpoint",
            "token_endpoint": "Provider's access token endpoint",
            "userinfo_endpoint": "Provider's user info endpoint"
        },
        "client_id": "client_id given by the provider",
        "client_secret": "client_secret given by the provider",
        "server_hostname": "your Actual Server URL (so the provider redirects you to this)",
        "authMethod": "openid" // or "oauth2"
    }
```

:::tip
To use GitHub as an identity provider can only be achieved with configuration files using `"authMethod": "oauth2"`.
:::

### Configuration Using Environment Variables

If your OpenID provider supports discovery, use the following variables:

- `ACTUAL_OPENID_DISCOVERY_URL`: URL for the OpenID Provider
- `ACTUAL_OPENID_CLIENT_ID`: client_id given by the provider
- `ACTUAL_OPENID_CLIENT_SECRET`: client_secret given by the provider
- `ACTUAL_OPENID_SERVER_HOSTNAME`: Your Actual Server URL (so the provider redirects you to this)
- `ACTUAL_OPENID_ID_TOKEN_SIGNED_RESPONSE_ALG` (optional): Algorithm your provider signs ID tokens with, for example `ES256`. Only needed when the provider advertises several algorithms, or none, but signs with one that is not RS256

If your OpenId provider does not supports discovery, use the following variables:

- `ACTUAL_OPENID_AUTHORIZATION_ENDPOINT`: Provider's authorize endpoint
- `ACTUAL_OPENID_TOKEN_ENDPOINT`: Provider's access token endpoint
- `ACTUAL_OPENID_USERINFO_ENDPOINT`: Provider's user info endpoint
- `ACTUAL_OPENID_CLIENT_ID`: client_id given by the provider
- `ACTUAL_OPENID_CLIENT_SECRET`: client_secret given by the provider
- `ACTUAL_OPENID_SERVER_HOSTNAME`: Your Actual Server URL (so the provider redirects you to this)
- `ACTUAL_OPENID_ID_TOKEN_SIGNED_RESPONSE_ALG` (optional): Algorithm your provider signs ID tokens with, for example `HS256`. Without discovery, only the shared-secret algorithms (`HS256`, `HS384`, `HS512`) can be verified, so set this to the one your provider uses. Asymmetric algorithms such as `RS256` or `ES256` need discovery, because the provider's public keys are found through it

:::tip
To keep the client secret out of your environment, set `ACTUAL_OPENID_CLIENT_SECRET_FILE` to the path of a file containing it instead. See [Configuring the Server](index.md).
:::

### Configuring OpenID Using the UI

Navigate into any Budget file, then in the Settings, click on _Start using OpenID_

<img width="662" alt="The Authentication method row in the Security settings with the Start using OpenID button" src="/img/settings/settings-authentication@2x.webp" />

Once you click _Start using OpenID_ a modal will be presented.

##### Instructions

Fill all the required field for the selected provider.

<img width="512" alt="The Enable OpenID dialog with Google Accounts selected and the client ID and secret filled in" src="/img/config/oauth-auth-modal@2x.webp" />

Some providers does not require all fields to be filled out.

As an example, the provider _passwordless.id_ does not need `client_secret`.

When all settings are correctly filled out, click the 'OK' button, and you will be redirected to the login page.

:::warning
There are some basic configuration checks when clicking 'OK', but if you somehow type the wrong information and the data is saved, when you login for the first time using OpenID, you will have a chance to review the settings.
:::

:::tip
When configuring your OpenID provider, be sure to register the following **redirect URI** with the provider: `https://<actual.myserver.com>/openid/callback`
:::

#### Tested Providers

- Auth0
- Authentik
- GitHub
- Google Accounts
- Keycloak
- Microsoft Entra
- Passwordless.id
- Pocket ID
- Rauthy (set both the token and ID token algorithms to `RS256`; the default does not work)

:::tip
Each provider has different requirements. For example, for Auth0, the URL will be generated by default, but you have to change it with your own details:

<img width="520" alt="The Enable OpenID dialog with Auth0 selected and its provider URL highlighted" src="/img/config/oauth-auth-provider-requirement@2x.webp" />
:::

#### After Setup

When setup is done, you will be redirected to the _login_ page:

<img width="498" alt="The login page with the Sign in with OpenID button" src="/img/config/oauth-auth-first-login@2x.webp" />

:::warning
The first user to log in with OpenID/OAuth2 will be granted admin permissions and become the server owner. The server owner cannot be changed from the UI once set.
:::

### Environment Variables

#### `ACTUAL_OPENID_DISCOVERY_URL`

- **Purpose:** If your OpenID provider supports discovery, this is the URL where discovery metadata can be found.
  **Example Value:** `https://<openid-provider.com>/.well-known/openid-configuration`

#### `ACTUAL_OPENID_CLIENT_ID`

- **Purpose:** The client ID issued by your OpenID provider.
  **Example Value:** `my-actual-app`

#### `ACTUAL_OPENID_CLIENT_SECRET`

- **Purpose:** The client secret issued by your OpenID provider.
  **Example Value:** `super-secret-value`

#### `ACTUAL_OPENID_SERVER_HOSTNAME`

- **Purpose:** The public URL of your Actual Server, which the provider redirects to after authentication.
  **Example Value:** `https://<actual.myserver.com>`

  If you set up OpenID from the UI, the URL you used at the time is saved with the settings. This variable takes precedence over the saved URL, so you can use it to change the URL later, for example after moving from `http://localhost:5006` to your own domain. It must start with `https://` or `http://`.

#### `ACTUAL_OPENID_ID_TOKEN_SIGNED_RESPONSE_ALG`

- **Purpose:** Optional. The algorithm your provider signs ID tokens with. When neither this variable nor a saved value is set, Actual reads the algorithm from the provider's discovery document and keeps RS256 whenever the provider lists it. Set it when the provider lists several algorithms, or does not list any (Actual then assumes RS256), but signs with one that is not RS256. A provider configured without discovery also defaults to RS256, but only the shared-secret algorithms (`HS256`, `HS384`, `HS512`) can be verified there; asymmetric ones need discovery. The value is saved with the other settings when OpenID is enabled from a configuration that contains it. Set only as an environment variable, it applies while the server runs but is not saved when you enable OpenID from the UI. This variable takes precedence over the saved value, and a change to it applies after a restart. Without discovery there is no automatic selection, so keep a shared-secret algorithm set. With discovery, to return to automatic selection, remove this variable (and the `id_token_signed_response_alg` setting, if you use a configuration file) and restart the server with the complete provider configuration set there (discovery URL, client ID, client secret, server hostname, and the authentication method if you use `oauth2`, which otherwise is saved as `openid`): the settings are saved again without it. Check the server log for `OpenID configured!`: if setup fails, the saved value stays. A provider set up only from the UI needs those added first, because the server does not merge them with the saved settings. Do not disable OpenID to reset it, because that deletes users and their access to budgets.
  **Example Value:** `ES256`

#### `ACTUAL_OPENID_AUTHORIZATION_ENDPOINT`

- **Purpose:** Provider's authorization endpoint (for providers that don't support discovery).
  **Example Value:** `https://<openid-provider.com>/oauth2/authorize`

#### `ACTUAL_OPENID_TOKEN_ENDPOINT`

- **Purpose:** Provider's token endpoint (for providers that don't support discovery).
  **Example Value:** `https://<openid-provider.com>/oauth2/token`

#### `ACTUAL_OPENID_USERINFO_ENDPOINT`

- **Purpose:** Provider's user-info endpoint (for providers that don't support discovery).
  **Example Value:** `https://<openid-provider.com>/oauth2/userinfo`

#### `ACTUAL_OPENID_AUTH_METHOD`

- **Purpose:** Tells the server whether it should use the OpenID (OIDC) or a more general OAuth2 flow.
  **Possible Values:**
  - `openid` (default)
  - `oauth2`

:::tip
Use `oauth2` for providers like GitHub that don't fully support OpenID discovery.
:::

#### `ACTUAL_OPENID_ENFORCE`

- **Purpose:** Forces OpenID/OAuth2 authentication as the only allowed login method when set to `true`.
  **Example Value:** `true` or `false` (default is `false`)

When this is `false`, the server password keeps working as a login method after OpenID is enabled. When it is `true` and OpenID is enabled, logging in with the server password is refused, including from scripts that use the [API](../api/index.md), which then need an API key.

In any case, the first OpenID login on a server that has a password will always prompt for it.

#### `ACTUAL_TOKEN_EXPIRATION`

- **Purpose:** Controls how access tokens expire.
  **Possible Values:**
  - `"never"` (tokens never expire - **current default**)
  - `"openid-provider"` (tokens follow the expiration time from the OpenID provider)
  - A numeric value in seconds (e.g., `3600` for 1 hour)

#### `ACTUAL_USER_CREATION_MODE`

- **Purpose:** In `manual` (default) users must be created manually with matching usernames in Actual before they are able to authenticate with OpenID/OAuth2. When set to `login`, users authenticating with OpenID/OAuth2 for the first time will be created in Actual automatically.

  **Possible Values:** `manual` or `login` (default is `manual`)

:::tip
Configuring the OpenID provider from options supports discovery; otherwise, use [file configuration](./oauth-auth.md#configuration-using-a-configuration-file)
:::

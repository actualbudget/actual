// @ts-strict-ignore
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';

import { Button, ButtonWithLoading } from '@actual-app/components/button';
import { BigInput } from '@actual-app/components/input';
import { Label } from '@actual-app/components/label';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import * as Platform from '@actual-app/core/shared/platform';
import { css } from '@emotion/css';

import { Link } from '#components/common/Link';
import { useServerURL, useSetServerURL } from '#components/ServerContext';
import { useGlobalPref } from '#hooks/useGlobalPref';
import { useNavigate } from '#hooks/useNavigate';
import { saveGlobalPrefs } from '#prefs/prefsSlice';
import { useDispatch, useSelector } from '#redux';
import { loggedIn, signOut } from '#users/usersSlice';
import {
  canReloadFromServer,
  isAppOrigin,
  reloadFromServer,
} from '#util/reloadFromServer';
import {
  getRejectedServerCertificate,
  trustServerCertificate,
} from '#util/serverCertificate';
import {
  isServerBehindLoginPage,
  signInToServerLoginPage,
} from '#util/serverLoginPage';
import { normalizeServerUrl } from '#util/serverUrl';

import { ManagerBackButton } from './ManagerBackButton';
import { ServerCertificatePrompt } from './ServerCertificatePrompt';
import { ServerLoginPagePrompt } from './ServerLoginPagePrompt';
import { Title } from './subscribe/common';

export function ElectronServerConfig({
  onDoNotUseServer,
  onSetServerConfigView,
}: {
  onDoNotUseServer: () => void;
  onSetServerConfigView: (view: 'internal' | 'external') => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const setServerUrl = useSetServerURL();
  const currentUrl = useServerURL();
  const dispatch = useDispatch();

  const [syncServerConfig, setSyncServerConfig] =
    useGlobalPref('syncServerConfig');

  const [electronServerPort, setElectronServerPort] = useState(
    syncServerConfig?.port || 5007,
  );
  const [configError, setConfigError] = useState<string | null>(null);

  const canShowExternalServerConfig = !syncServerConfig?.port && !currentUrl;
  const hasInternalServerConfig = syncServerConfig?.port;
  // Already on this device only with no server set up, there is nothing to
  // stop using: the back button leads out
  const userData = useSelector(state => state.user.data);
  const canStopUsingServer = Boolean(hasInternalServerConfig) || !userData;

  const [startingSyncServer, setStartingSyncServer] = useState(false);

  const onConfigureSyncServer = async () => {
    if (startingSyncServer) {
      return; // Prevent multiple clicks
    }

    if (
      isNaN(electronServerPort) ||
      electronServerPort <= 0 ||
      electronServerPort > 65535
    ) {
      setConfigError(t('Ports must be within range 1 - 65535'));
      return;
    }

    try {
      setConfigError(null);
      setStartingSyncServer(true);
      // Ensure config is saved before starting the server
      await dispatch(
        saveGlobalPrefs({
          prefs: {
            syncServerConfig: {
              ...syncServerConfig,
              port: electronServerPort,
              autoStart: true,
            },
          },
        }),
      ).unwrap();

      await window.globalThis.Actual.stopSyncServer();
      await window.globalThis.Actual.startSyncServer();
      setStartingSyncServer(false);
      void initElectronSyncServerRunningStatus();
      await setServerUrl(`http://localhost:${electronServerPort}`);
      void navigate('/');
    } catch (error) {
      setStartingSyncServer(false);
      setConfigError(t('Failed to configure sync server'));
      console.error('Failed to configure sync server:', error);
    }
  };

  const [electronSyncServerRunning, setElectronSyncServerRunning] =
    useState(false);

  const initElectronSyncServerRunningStatus = async () => {
    setElectronSyncServerRunning(
      await window.globalThis.Actual.isSyncServerRunning(),
    );
  };

  useEffect(() => {
    void initElectronSyncServerRunningStatus();
  }, []);

  async function dontUseSyncServer() {
    setSyncServerConfig(null);

    if (electronSyncServerRunning) {
      await window.globalThis.Actual.stopSyncServer();
    }

    onDoNotUseServer();
  }

  return (
    <>
      <Title text={t('Configure your server')} />
      <View
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 20,
        }}
      >
        <Text
          style={{
            fontSize: 16,
            color: theme.pageText,
            lineHeight: 1.5,
          }}
        >
          <Trans>
            Set up your server below to enable seamless data synchronization
            across your devices, bank sync and more...
          </Trans>
        </Text>
        <Text
          style={{
            fontSize: 16,
            color: theme.pageText,
            lineHeight: 1.5,
          }}
        >
          <Trans>
            Need to expose your server to the internet? Follow our step-by-step{' '}
            <Link
              variant="external"
              to="https://actualbudget.org/docs/install/desktop-app"
            >
              guide
            </Link>{' '}
            for more information.
          </Trans>
        </Text>

        {configError && (
          <Text style={{ color: theme.errorText, marginTop: 10 }}>
            {configError}
          </Text>
        )}

        <View
          style={{
            display: 'flex',
            flexDirection: 'row',
            gap: 10,
          }}
        >
          <View style={{ flexDirection: 'column', gap: 5, flex: 1 }}>
            <Label title={t('Domain')} style={{ textAlign: 'left' }} />
            <BigInput
              value="localhost"
              disabled
              type="text"
              className={css({
                '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': {
                  WebkitAppearance: 'none',
                  margin: 0,
                },
              })}
            />
          </View>

          <View style={{ flexDirection: 'column', gap: 5 }}>
            <Label
              title={t('Port')}
              style={{ textAlign: 'left', width: '7ch' }}
            />
            <BigInput
              name="port"
              value={String(electronServerPort)}
              aria-label={t('Port')}
              type="number"
              className={css({
                '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': {
                  WebkitAppearance: 'none',
                  margin: 0,
                },
                width: '7ch',
                textAlign: 'center',
              })}
              autoFocus
              maxLength={5}
              onChange={event =>
                setElectronServerPort(Number(event.target.value))
              }
            />
          </View>

          <View
            style={{
              flexDirection: 'column',
              gap: 5,
              justifyContent: 'end',
            }}
          >
            <Label title={t('')} style={{ textAlign: 'left', width: '7ch' }} />
            {!electronSyncServerRunning ? (
              <ButtonWithLoading
                variant="primary"
                style={{ padding: 10, width: '8ch' }}
                onPress={onConfigureSyncServer}
                isLoading={startingSyncServer}
              >
                <Trans>Start</Trans>
              </ButtonWithLoading>
            ) : (
              <ButtonWithLoading
                variant="primary"
                style={{ padding: 10, width: '8ch' }}
                onPress={onConfigureSyncServer}
                isLoading={startingSyncServer}
              >
                <Trans>Save</Trans>
              </ButtonWithLoading>
            )}
          </View>
        </View>
      </View>

      <View
        style={{
          flexDirection: 'row',
          marginTop: 20,
          gap: 15,
          flexFlow: 'row wrap',
          justifyContent: 'center',
        }}
      >
        {hasInternalServerConfig && (
          <Button
            variant="bare"
            style={{ color: theme.pageTextLight, margin: 5 }}
            onPress={() => navigate(-1)}
          >
            <Trans>Cancel</Trans>
          </Button>
        )}
        {canStopUsingServer && (
          <Button
            variant="bare"
            style={{ color: theme.pageTextLight, margin: 5 }}
            onPress={dontUseSyncServer}
          >
            <Trans>Don't use a server</Trans>
          </Button>
        )}
        {canShowExternalServerConfig && (
          <Button
            variant="bare"
            style={{ color: theme.pageTextLight, margin: 5 }}
            onPress={() => onSetServerConfigView('external')}
          >
            <Trans>Use an external server</Trans>
          </Button>
        )}
      </View>
    </>
  );
}

function canDetectLoginPage(serverUrl: string) {
  if (Platform.isNativeMobileApp) {
    return true;
  }
  // The desktop app's requests are not made by a browser, so they fail for
  // other reasons.
  return (
    !Platform.isElectron &&
    !globalThis.crossOriginIsolated &&
    !isAppOrigin(serverUrl)
  );
}

export function ConfigServer() {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const userData = useSelector(state => state.user.data);
  const currentUrl = useServerURL();
  const setServerUrl = useSetServerURL();
  const [url, setUrl] = useState(currentUrl);
  const [prevCurrentUrl, setPrevCurrentUrl] = useState(currentUrl);
  if (currentUrl !== prevCurrentUrl) {
    setPrevCurrentUrl(currentUrl);
    setUrl(currentUrl);
  }
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Set when the app itself refused the server's certificate, so the user can
  // choose to trust it.
  const [untrustedCertificate, setUntrustedCertificate] = useState<{
    url: string;
    fingerprint: string;
  } | null>(null);

  // Set in the mobile apps when a login page sits in front of the server the
  // user is connecting to, which they are then asked to sign in to.
  const [loginPageUrl, setLoginPageUrl] = useState<string | null>(null);
  // Going back from the sign-in screen, or leaving this one, moves this on, so
  // that a sign-in still finishing by then does not connect after all.
  const signInAttempt = useRef(0);
  useEffect(() => {
    const attempt = signInAttempt;
    return () => {
      attempt.current++;
    };
  }, []);
  const [isSigningIn, setIsSigningIn] = useState(false);

  const restartElectronServer = useCallback(() => {
    globalThis.window.Actual.restartElectronServer();
    setError(null);
  }, []);

  const [_serverSelfSignedCert, setServerSelfSignedCert] = useGlobalPref(
    'serverSelfSignedCert',
    restartElectronServer,
  );

  function getErrorMessage(error: string) {
    switch (error) {
      case 'network-failure':
        return t(
          'Connection failed. If you use a self-signed certificate or were recently offline, try reloading from the server. Otherwise ensure you have HTTPS set up properly.',
        );
      case 'behind-login-page':
        return t(
          'Something answered at this address, but Actual could not read the reply. This usually means a login page (such as Authentik, Authelia or Cloudflare Access) protects the server, and Actual cannot sign in through it.',
        );
      default:
        return t(
          'Server does not look like an Actual server. Is it set up correctly?',
        );
    }
  }

  function onSubmit() {
    return connect();
  }

  async function connect({ isBehindLoginPage = false } = {}) {
    if (url === null || loading) {
      return;
    }

    // iOS capitalises the first letter of the field, so a typed scheme may be
    // `Https://`; normalize it instead of prefixing a second scheme.
    const httpUrl = normalizeServerUrl(url);
    if (!httpUrl) {
      return;
    }

    setError(null);
    setUntrustedCertificate(null);
    setLoading(true);

    let { error } = await setServerUrl(httpUrl, { isBehindLoginPage });
    setUrl(httpUrl);

    if (error) {
      if (error === 'network-failure') {
        const fingerprint = await getRejectedServerCertificate(httpUrl);
        if (fingerprint) {
          setUntrustedCertificate({ url: httpUrl, fingerprint });
        } else if (
          canDetectLoginPage(httpUrl) &&
          (await isServerBehindLoginPage(httpUrl))
        ) {
          if (Platform.isNativeMobileApp) {
            // The mobile apps can get past it: the user signs in first.
            setLoading(false);
            setLoginPageUrl(httpUrl);
            return;
          }
          error = 'behind-login-page';
        }
      }
      setLoading(false);
      setError(error);
    } else {
      setLoading(false);
      await dispatch(signOut());
      void navigate('/');
    }
  }

  function onSameDomain() {
    setUrl(window.location.origin);
  }

  async function onSelectSelfSignedCertificate() {
    const selfSignedCertificateLocation = await window.Actual.openFileDialog({
      properties: ['openFile'],
      filters: [
        {
          name: 'Self Signed Certificate',
          extensions: ['crt', 'pem'],
        },
      ],
    });

    if (selfSignedCertificateLocation) {
      setServerSelfSignedCert(selfSignedCertificateLocation[0]);
    }
  }

  async function onTrustCertificate() {
    if (!untrustedCertificate) {
      return;
    }
    try {
      await trustServerCertificate(
        untrustedCertificate.url,
        untrustedCertificate.fingerprint,
      );
    } catch {
      // The connection is tried again either way, and reports what is wrong.
    }
    await onSubmit();
  }

  async function onSignInToLoginPage() {
    if (!loginPageUrl || isSigningIn) {
      return;
    }
    setIsSigningIn(true);
    const attempt = ++signInAttempt.current;
    try {
      if (
        (await signInToServerLoginPage(loginPageUrl)) &&
        attempt === signInAttempt.current
      ) {
        setLoginPageUrl(null);
        // From here on the app's requests to this server go the way the
        // sign-in did, which is the only way past the login page.
        await connect({ isBehindLoginPage: true });
      }
    } finally {
      setIsSigningIn(false);
    }
  }

  async function onSkip() {
    await setServerUrl(null);
    await dispatch(loggedIn());
    void navigate('/');
  }

  const [syncServerConfig] = useGlobalPref('syncServerConfig');

  const hasExternalServerConfig = !syncServerConfig?.port && !!currentUrl;

  const [serverConfigView, onSetServerConfigView] = useState<
    'internal' | 'external'
  >(() => {
    if (Platform.isElectron && !hasExternalServerConfig) {
      return 'internal';
    }

    return 'external';
  });

  return (
    <View
      style={{
        // Anchor the Back button to the manager, below the preview banner.
        position: 'static',
        width: '100%',
        maxWidth: 500,
        marginTop: -30,
        '@media (max-width: 359px)': {
          // Keep the form below the Back button when the keyboard opens.
          marginTop: 'calc(30px + env(safe-area-inset-top))',
          overflowY: 'auto',
          '& > *': { flexShrink: 0 },
        },
      }}
    >
      {(loginPageUrl || userData || currentUrl) && (
        <ManagerBackButton
          onPress={() => {
            if (loginPageUrl) {
              signInAttempt.current++;
              setLoginPageUrl(null);
            } else if (location.key !== 'default') {
              void navigate(-1);
            } else {
              void navigate('/');
            }
          }}
        />
      )}
      {serverConfigView === 'internal' && (
        <ElectronServerConfig
          onDoNotUseServer={onSkip}
          onSetServerConfigView={onSetServerConfigView}
        />
      )}
      {serverConfigView === 'external' && loginPageUrl && (
        <ServerLoginPagePrompt
          isLoading={isSigningIn}
          onSignIn={onSignInToLoginPage}
        />
      )}
      {serverConfigView === 'external' && !loginPageUrl && (
        <>
          <Title text={t('Connect to a server')} />
          {!untrustedCertificate && (
            <Text
              style={{
                fontSize: 16,
                color: theme.tableRowHeaderText,
                lineHeight: 1.5,
              }}
            >
              {currentUrl ? (
                <Trans>
                  Existing sessions will be logged out and you will log in to
                  this server. We will validate that Actual is running at this
                  URL.
                </Trans>
              ) : (
                <Trans>
                  A sync server keeps your budget up to date across all your
                  devices and unlocks features like bank syncing. It is
                  completely optional: Actual works great on just this device
                  too.
                </Trans>
              )}
            </Text>
          )}
          {!currentUrl &&
            !Platform.isNativeMobileApp &&
            !untrustedCertificate && (
              <Text
                style={{
                  fontSize: 16,
                  color: theme.pageTextLight,
                  lineHeight: 1.5,
                  marginTop: 10,
                }}
              >
                <Trans>
                  If you already run a server, enter its URL below. Otherwise
                  you can{' '}
                  <Link
                    variant="external"
                    to="https://actualbudget.org/docs/install/"
                    linkColor="purple"
                  >
                    learn how to set one up
                  </Link>{' '}
                  and connect it whenever you are ready.
                </Trans>
              </Text>
            )}
          {error && (
            <>
              {!untrustedCertificate && (
                <Text
                  size="large"
                  style={{
                    marginTop: 20,
                    color: theme.errorText,
                    borderRadius: 4,
                  }}
                >
                  {getErrorMessage(error)}
                </Text>
              )}
              {error === 'behind-login-page' && (
                <Text style={{ marginTop: 10, fontSize: 15 }}>
                  <Link
                    variant="external"
                    to="https://actualbudget.org/docs/config/reverse-proxies#login-pages-in-front-of-actual"
                    linkColor="purple"
                  >
                    <Trans>Learn how to set this up</Trans>
                  </Link>
                </Text>
              )}
              {error === 'network-failure' &&
                isAppOrigin(url) &&
                canReloadFromServer() && (
                  <Button
                    onPress={reloadFromServer}
                    style={{ marginTop: 20, alignSelf: 'flex-start' }}
                  >
                    <Trans>Reload from server</Trans>
                  </Button>
                )}
              {untrustedCertificate && (
                <ServerCertificatePrompt
                  url={untrustedCertificate.url}
                  fingerprint={untrustedCertificate.fingerprint}
                  isLoading={loading}
                  onTrust={onTrustCertificate}
                />
              )}
              {Platform.isElectron && (
                <View
                  style={{
                    display: 'flex',
                    flexDirection: 'row',
                    marginTop: 20,
                  }}
                >
                  <Text
                    size="large"
                    style={{
                      color: theme.errorText,
                      borderRadius: 4,
                    }}
                  >
                    <Trans>
                      If the server is using a self-signed certificate{' '}
                      <Link
                        variant="text"
                        style={{ fontSize: 15 }}
                        onClick={onSelectSelfSignedCertificate}
                      >
                        select it here
                      </Link>
                      .
                    </Trans>
                  </Text>
                </View>
              )}
            </>
          )}
          <View
            style={{
              flexDirection: 'row',
              gap: 10,
              marginTop: 30,
              '@media (max-width: 359px)': { flexDirection: 'column' },
            }}
          >
            <BigInput
              autoFocus
              type="url"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder={t('https://example.com')}
              value={url || ''}
              onChangeValue={setUrl}
              style={{ flexGrow: 1, flexShrink: 1, minWidth: 0 }}
              onEnter={onSubmit}
            />
            <ButtonWithLoading
              variant="primary"
              isLoading={loading}
              style={{ fontSize: 15 }}
              onPress={onSubmit}
            >
              <Trans>Connect</Trans>
            </ButtonWithLoading>
          </View>
          <View
            style={{
              alignItems: 'center',
              gap: 15,
              marginTop: 30,
            }}
          >
            {currentUrl ? (
              <Button
                variant="bare"
                style={{ color: theme.pageTextLink }}
                onPress={onSkip}
              >
                <Trans>Stop using a server</Trans>
              </Button>
            ) : (
              <>
                {!Platform.isElectron && !Platform.isNativeMobileApp && (
                  <Button
                    variant="bare"
                    style={{ color: theme.pageTextLink }}
                    onPress={onSameDomain}
                  >
                    <Trans>Use the current domain</Trans>
                  </Button>
                )}
                {!userData && (
                  <Button
                    variant="bare"
                    style={{ color: theme.pageTextLink }}
                    onPress={onSkip}
                  >
                    <Trans>Don't use a server</Trans>
                  </Button>
                )}
              </>
            )}
          </View>
        </>
      )}
    </View>
  );
}

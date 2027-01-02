import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router';

import { theme } from '@actual-app/components/theme';
import { send } from '@actual-app/core/platform/client/connection';
import * as Platform from '@actual-app/core/shared/platform';
import type { Handlers } from '@actual-app/core/types/handlers';

import {
  useSetLoginMethods,
  useSetMultiuserEnabled,
  useSetServerURL,
} from '#components/ServerContext';
import { useNavigate } from '#hooks/useNavigate';
import { useDispatch } from '#redux';
import { loggedIn } from '#users/usersSlice';

// There are two URLs that dance with each other: `/login` and
// `/bootstrap`. Both of these URLs check the state of the the server
// and make sure the user is looking at the right page. For example,
// it doesn't make sense to show the login page if the server doesn't
// have any accounts yet. It also doesn't make sense to show the
// bootstrap page if the server already has been set up with a
// password. Both pages will redirect to the other depending on state;
// they will also potentially redirect to other pages which do *not*
// do any checks.
export function useBootstrapped(redirect = true) {
  const [checked, setChecked] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  const setServerURL = useSetServerURL();
  const setMultiuserEnabled = useSetMultiuserEnabled();
  const setLoginMethods = useSetLoginMethods();

  useEffect(() => {
    let isCancelled = false;

    async function run() {
      const ensure = (url: string) => {
        if (location.pathname !== url) {
          if (redirect) {
            void navigate(url);
          }
        } else {
          setChecked(true);
        }
      };

      // No server is used: the budget lives on this device only, and the
      // start page is shown
      const startOnThisDeviceOnly = async () => {
        await setServerURL(null, { validate: false });
        if (isCancelled) {
          return;
        }
        await dispatch(loggedIn());
        if (isCancelled) {
          return;
        }
        void navigate('/');
      };

      const url = await send('get-server-url');
      const bootstrapped = await send('get-did-bootstrap');
      if (isCancelled) {
        return;
      }
      if (url == null && !bootstrapped) {
        // A server hasn't been specified yet
        if (Platform.isElectron || Platform.isNativeMobileApp) {
          // The desktop and mobile apps are never served by a sync server,
          // so there is no origin to ask. Asked anyway, `app://actual` or
          // the mobile app's own `https://localhost` cannot be reached,
          // which reads as a server that is briefly down
          await startOnThisDeviceOnly();
          return;
        }

        const serverURL = window.location.origin;
        const result: Awaited<
          ReturnType<Handlers['subscribe-needs-bootstrap']>
        > = await send('subscribe-needs-bootstrap', {
          url: serverURL,
        });
        if (isCancelled) {
          return;
        }

        if ('error' in result || !result.hasServer) {
          console.log('error' in result && result.error);

          const isTransientFailure =
            'error' in result && result.error === 'network-failure';
          if (isTransientFailure) {
            void navigate('/config-server');
            return;
          }

          await startOnThisDeviceOnly();
          return;
        }

        await setServerURL(serverURL, { validate: false });
        if (isCancelled) {
          return;
        }

        setMultiuserEnabled(Boolean(result.multiuser));
        setLoginMethods(result.availableLoginMethods ?? []);

        if (result.bootstrapped) {
          ensure(`/login`);
        } else {
          ensure('/bootstrap');
        }
      } else {
        const result: Awaited<
          ReturnType<Handlers['subscribe-needs-bootstrap']>
        > = await send('subscribe-needs-bootstrap');
        if (isCancelled) {
          return;
        }

        if ('error' in result) {
          void navigate('/error', { state: { error: result.error } });
        } else if (result.bootstrapped) {
          ensure(`/login`);

          if ('hasServer' in result && result.hasServer) {
            setMultiuserEnabled(Boolean(result.multiuser));
            setLoginMethods(result.availableLoginMethods ?? []);
          }
        } else {
          ensure('/bootstrap');
        }
      }
    }
    void run();

    return () => {
      isCancelled = true;
    };
  }, [
    dispatch,
    location,
    navigate,
    redirect,
    setLoginMethods,
    setMultiuserEnabled,
    setServerURL,
  ]);

  return { checked };
}

type TitleProps = {
  text: string;
};
export function Title({ text }: TitleProps) {
  return (
    <h1
      style={{
        fontSize: 40,
        fontWeight: 700,
        color: theme.pageTextPositive,
        marginBottom: 20,
      }}
    >
      {text}
    </h1>
  );
}

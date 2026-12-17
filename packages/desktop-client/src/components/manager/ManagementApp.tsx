import React, { useEffect, useState } from 'react';
import { Trans } from 'react-i18next';
import { Navigate, Route, Routes, useLocation } from 'react-router';

import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { tokens } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';

import { setAppState } from '#app/appSlice';
import { ProtectedRoute } from '#auth/ProtectedRoute';
import { Permissions } from '#auth/types';
import { loadAllFiles, loadBudgets } from '#budgetfiles/budgetfilesSlice';
import {
  BackToFileListButton,
  UserDirectoryPage,
} from '#components/admin/UserDirectory/UserDirectoryPage';
import { AppBackground } from '#components/AppBackground';
import { LoggedInUser } from '#components/LoggedInUser';
import { Notifications } from '#components/Notifications';
import {
  useMultiuserEnabled,
  useServerVersion,
} from '#components/ServerContext';
import { useMetaThemeColor } from '#hooks/useMetaThemeColor';
import { useDispatch, useSelector } from '#redux';
import { getUserData } from '#users/usersSlice';

import { BudgetFileSelection } from './BudgetFileSelection';
import { ConfigServer } from './ConfigServer';
import { CreateBudget } from './CreateBudget';
import type { NewBudgetDraft } from './CreateBudget';
import { ServerURL } from './ServerURL';
import { Bootstrap } from './subscribe/Bootstrap';
import { ChangePassword } from './subscribe/ChangePassword';
import { Error } from './subscribe/Error';
import { Login } from './subscribe/Login';
import { OpenIdCallback } from './subscribe/OpenIdCallback';
import { WelcomeScreen } from './WelcomeScreen';

// How long the server gets to say who is signed in before it is taken to be
// out of reach, in milliseconds
const USER_LOOKUP_WAIT = 10_000;
// How long the server gets to give its part of the list of files before the
// manager is shown without it, in milliseconds
const FILE_LIST_WAIT = 5_000;

function Version() {
  const version = useServerVersion();

  return (
    <Text
      style={{
        color: theme.pageTextSubdued,
        ':hover': { color: theme.pageText },
        margin: 15,
        marginLeft: 17,
        [`@media (min-width: ${tokens.breakpoint_small})`]: {
          position: 'absolute',
          bottom: 0,
          right: 0,
          marginLeft: 15,
          marginRight: 17,
          zIndex: 5001,
        },
      }}
    >
      <Trans>
        App: v{{ appVersion: window.Actual.ACTUAL_VERSION }} | Server:{' '}
        {{ serverVersion: version }}
      </Trans>
    </Text>
  );
}

export function ManagementApp() {
  useMetaThemeColor(theme.mobileConfigServerViewTheme);

  const files = useSelector(state => state.budgetfiles.allFiles);
  const isLoading = useSelector(state => state.app.loadingText !== null);
  const userData = useSelector(state => state.user.data);
  const multiuserEnabled = useMultiuserEnabled();

  const managerHasInitialized = useSelector(
    state => state.app.managerHasInitialized,
  );

  const dispatch = useDispatch();

  // What the new budget page holds, kept here while the page is taken down
  // and may come back: under the loading text of a budget that then cannot
  // be made, and on the way to the server configuration and back. Anywhere
  // else it has been left behind, with the password it may hold
  const [newBudgetDraft, setNewBudgetDraft] = useState<NewBudgetDraft | null>(
    null,
  );
  const { pathname } = useLocation();
  const isNewBudgetDraftKept =
    pathname === '/new-budget' || pathname === '/config-server';
  if (!isNewBudgetDraftKept && newBudgetDraft != null) {
    setNewBudgetDraft(null);
  }

  // runs on mount only
  useEffect(() => {
    async function fetchData() {
      // What `loggedIn` does, with the list of files waited for. The pages
      // below are picked by whether there is a user and a list of files, so
      // shown before the list is in, a page opened by its address (or
      // reloaded) is taken for one of a signed-out user and replaced by the
      // start page. A server that takes the request and never answers it
      // is given up on, and shown as offline, like one that is not there
      const user = await dispatch(getUserData({ timeout: USER_LOOKUP_WAIT }))
        .unwrap()
        .catch(() => null);

      if (user?.offline) {
        // The server has just failed to answer: its part of the list is
        // not waited for at all. What is on this device is listed, and the
        // server's part joins it if it comes
        await dispatch(loadBudgets());
        void dispatch(loadAllFiles());
      } else {
        // Not waited for without end: a server that never gives its part of
        // the list would keep every page away, the one to change the server
        // on among them
        let timeoutId: ReturnType<typeof setTimeout> | undefined;
        const hasFileList = await Promise.race([
          dispatch(loadAllFiles()).then(() => true),
          new Promise<boolean>(resolve => {
            timeoutId = setTimeout(() => resolve(false), FILE_LIST_WAIT);
          }),
        ]);
        clearTimeout(timeoutId);
        if (!hasFileList) {
          // What is on this device is listed meanwhile. The server's part
          // joins it when it comes
          await dispatch(loadBudgets());
        }
      }
      dispatch(setAppState({ managerHasInitialized: true }));
    }

    void fetchData();
  }, [dispatch]);

  return (
    <View style={{ height: '100%', color: theme.pageText }}>
      <AppBackground />
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 40,
          WebkitAppRegion: 'drag',
        }}
      />
      <Notifications
        style={{ bottom: 'calc(40px + env(safe-area-inset-bottom))' }}
      />

      {managerHasInitialized && !isLoading && (
        <View
          style={{
            alignItems: 'center',
            bottom: 0,
            justifyContent: 'center',
            left: 0,
            padding: 20,
            position: 'absolute',
            right: 0,
            top: 0,
          }}
        >
          {userData && files ? (
            <>
              <Routes>
                <Route path="/config-server" element={<ConfigServer />} />

                <Route path="/change-password" element={<ChangePassword />} />
                <Route
                  path="/new-budget"
                  element={
                    <CreateBudget
                      draft={newBudgetDraft}
                      onDraftChange={setNewBudgetDraft}
                    />
                  }
                />
                {files && files.length > 0 ? (
                  <Route path="/" element={<BudgetFileSelection />} />
                ) : (
                  <Route path="/" element={<WelcomeScreen />} />
                )}

                {multiuserEnabled && (
                  <Route
                    path="/user-directory"
                    element={
                      <ProtectedRoute
                        permission={Permissions.ADMINISTRATOR}
                        element={
                          <UserDirectoryPage
                            bottomContent={<BackToFileListButton />}
                          />
                        }
                      />
                    }
                  />
                )}
                {/* Redirect all other pages to this route */}
                <Route path="/*" element={<Navigate to="/" />} />
              </Routes>

              <View
                style={{
                  position: 'absolute',
                  // Clear of the status area in the mobile apps (zero
                  // elsewhere).
                  top: 'env(safe-area-inset-top)',
                  right: 'env(safe-area-inset-right)',
                  padding: '6px 10px',
                  zIndex: 4000,
                }}
              >
                <Routes>
                  <Route path="/config-server" element={null} />
                  <Route
                    path="/*"
                    element={
                      <LoggedInUser
                        hideIfNoServer
                        style={{ padding: '4px 7px' }}
                      />
                    }
                  />
                </Routes>
              </View>
            </>
          ) : (
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/openid-cb" element={<OpenIdCallback />} />
              <Route path="/error" element={<Error />} />
              <Route path="/config-server" element={<ConfigServer />} />
              <Route path="/bootstrap" element={<Bootstrap />} />
              {multiuserEnabled && (
                <Route
                  path="/userdirectory"
                  element={
                    <ProtectedRoute
                      permission={Permissions.ADMINISTRATOR}
                      element={<UserDirectoryPage />}
                    />
                  }
                />
              )}

              {/* Redirect all other pages to this route */}
              <Route path="/*" element={<Navigate to="/bootstrap" replace />} />
            </Routes>
          )}
        </View>
      )}

      {managerHasInitialized && !isLoading && (
        <Routes>
          <Route path="/config-server" element={null} />
          <Route path="/*" element={<ServerURL />} />
        </Routes>
      )}
      <Version />
    </View>
  );
}

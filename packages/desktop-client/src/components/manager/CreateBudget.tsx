import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Form } from 'react-aria-components';
import { Trans, useTranslation } from 'react-i18next';

import { Button, ButtonWithLoading } from '@actual-app/components/button';
import { FormError } from '@actual-app/components/form-error';
import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { InitialFocus } from '@actual-app/components/initial-focus';
import { Input } from '@actual-app/components/input';
import { styles } from '@actual-app/components/styles';
import { theme } from '@actual-app/components/theme';
import { spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';
import { send } from '@actual-app/core/platform/client/connection';
import type { BudgetType } from '@actual-app/core/server/prefs';
import { css } from '@emotion/css';

import { createBudget } from '#budgetfiles/budgetfilesSlice';
import { MobileBackButton } from '#components/mobile/MobileBackButton';
import { useMultiuserEnabled } from '#components/ServerContext';
import { useNavigate } from '#hooks/useNavigate';
import { useSyncServerStatus } from '#hooks/useSyncServerStatus';
import { useDispatch } from '#redux';
import { getUserData } from '#users/usersSlice';
import { detectBudgetFormats } from '#util/budgetFormats';

import { BudgetTypeChoice } from './createBudget/BudgetTypeChoice';
import { FormattingOptions } from './createBudget/FormattingOptions';
import { SyncAndSecurityOptions } from './createBudget/SyncAndSecurityOptions';
import type { BudgetServerOptions } from './createBudget/SyncAndSecurityOptions';

// How long the server gets to answer when it is asked whether it is there,
// in milliseconds. A server that takes a connection and then says nothing
// would otherwise keep the page waiting for minutes
const SERVER_CHECK_TIMEOUT = 10_000;

/**
 * Where a new budget is set up before it exists: its name, its type, how it
 * writes numbers and dates, and what the sync server does with it. Every
 * field starts on a value that can be kept, so creating takes one press.
 */
export function CreateBudget() {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { isNarrowWidth } = useResponsive();
  const serverStatus = useSyncServerStatus();
  const isMultiuserEnabled = useMultiuserEnabled();

  const [budgetName, setBudgetName] = useState('');
  const [hasSuggestedName, setHasSuggestedName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [budgetType, setBudgetType] = useState<BudgetType>('envelope');

  // How the device's region writes them, where that can be told
  const [detectedFormats] = useState(() =>
    detectBudgetFormats(navigator.language),
  );
  const [numberFormat, setNumberFormat] = useState<string>(
    detectedFormats.numberFormat,
  );
  const [isFractionHidden, setIsFractionHidden] = useState(false);
  const [dateFormat, setDateFormat] = useState<string>(
    detectedFormats.dateFormat,
  );
  const [firstDayOfWeekIdx, setFirstDayOfWeekIdx] = useState(
    detectedFormats.firstDayOfWeekIdx,
  );

  const [serverOptions, setServerOptions] = useState<BudgetServerOptions>({
    isSyncEnabled: true,
    isEncryptionEnabled: false,
    encryptionPassword: '',
    userIdsWithAccess: [],
  });
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [encryptionServerError, setEncryptionServerError] = useState<
    string | null
  >(null);
  const [isFormattingExpanded, setIsFormattingExpanded] = useState(false);
  const [isSyncSectionExpanded, setIsSyncSectionExpanded] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  // Set as a press is taken, before anything is awaited: the state above
  // only follows once the name has been checked
  const isSubmittingRef = useRef(false);
  // Whether the name has been typed in, which a suggested name then leaves
  // alone
  const hasEditedNameRef = useRef(false);
  // The name as the field holds it now. What comes back after a wait, the
  // answer to a check of a name or a budget about to be made under one, only
  // stands while this is still that name
  const currentNameRef = useRef('');
  // Whether the page is still there: a budget that waits on the check of its
  // name is not made once the user has left
  const isMountedRef = useRef(false);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const defaultBudgetName = t('My Finances');
  useEffect(() => {
    let isCancelled = false;

    async function suggestName() {
      // A name no other budget on this device has
      const uniqueName = await send('unique-budget-name', {
        name: defaultBudgetName,
      }).catch(() => defaultBudgetName);
      // Come too late for a name the user has started on, it is dropped:
      // putting it in focuses the field anew with all of its text selected,
      // for the next key to replace
      if (isCancelled || hasEditedNameRef.current) {
        return;
      }
      currentNameRef.current = uniqueName;
      // Anything said of the name so far was said of an empty one
      setNameError(null);
      setBudgetName(uniqueName);
      setHasSuggestedName(true);
    }

    void suggestName();
    return () => {
      isCancelled = true;
    };
  }, [defaultBudgetName]);

  async function validateName(name: string) {
    // Said of the name only while it is still the name in the field
    function showNameError(error: string | null) {
      if (currentNameRef.current.trim() === name) {
        setNameError(error);
      }
    }

    try {
      const { valid, message } = await send('validate-budget-name', { name });
      showNameError(
        valid ? null : (message ?? t('Unknown error with budget name')),
      );
      return valid;
    } catch {
      // A name that could not be checked is not taken to be a good one
      showNameError(t('Unknown error with budget name'));
      return false;
    }
  }

  function onNameChange(name: string) {
    hasEditedNameRef.current = true;
    currentNameRef.current = name;
    // What was said of the name before was said of another name
    setNameError(null);
    setBudgetName(name);
  }

  // Everything the budget is made from besides its name, as the page shows
  // it. A budget that waits on the check of its name is only made if this is
  // still what it was when the budget was asked for
  const hasServer = serverStatus !== 'no-server';
  const choices = JSON.stringify([
    budgetType,
    numberFormat,
    isFractionHidden,
    dateFormat,
    firstDayOfWeekIdx,
    serverOptions,
    // Whether there is a server and what it can do, which the budget is
    // made from. Whether it can be reached this moment is not: the same
    // budget is asked for either way
    hasServer,
    isMultiuserEnabled,
  ]);
  const currentChoicesRef = useRef(choices);
  // As the change reaches the page, and not a moment after: the answer to
  // the check of the name can come in between
  useLayoutEffect(() => {
    currentChoicesRef.current = choices;
  }, [choices]);

  // What is asked of the server stands while it cannot be reached. It is
  // applied if the upload goes through after all, and the user is told
  // where it does not. Encryption is the exception: see `onCreate`
  const wantsServerCopy = hasServer && serverOptions.isSyncEnabled;
  const wantsEncryption = wantsServerCopy && serverOptions.isEncryptionEnabled;

  // Asked of the server itself: what the page last heard from it may be
  // a while old, in either direction. A server that has not answered in
  // time is out of reach as well
  async function isServerReachable() {
    const user = await dispatch(getUserData({ timeout: SERVER_CHECK_TIMEOUT }))
      .unwrap()
      .catch(() => null);
    return user != null && !user.offline;
  }

  async function onCreate() {
    // A second press while the first is still under way would make a second
    // budget
    if (isSubmittingRef.current) {
      return;
    }
    isSubmittingRef.current = true;
    // Shown from the press on, while the name is checked as well
    setIsCreating(true);

    // Not gone ahead with: the page is as it was before the press
    function stopSubmitting() {
      isSubmittingRef.current = false;
      setIsCreating(false);
    }

    try {
      const name = currentNameRef.current.trim();
      const isNameValid = await validateName(name);
      // An encrypted budget is not made while the server cannot take it.
      // Made anyway, it would stay on this device without its encryption,
      // and be uploaded like that later with all that was entered since.
      // The server is asked each time, whatever the page last heard of it
      const isEncryptionOutOfReach =
        wantsEncryption && !(await isServerReachable());
      // Left, or given another name or other choices, while the name was
      // being checked: no budget is made behind the user's back, nor one
      // that differs from what the page shows by now
      if (
        !isMountedRef.current ||
        currentNameRef.current.trim() !== name ||
        currentChoicesRef.current !== choices
      ) {
        stopSubmitting();
        return;
      }

      setEncryptionServerError(
        isEncryptionOutOfReach
          ? t(
              'The server cannot be reached, so the budget cannot be encrypted right now. Try again once the server is back, or untick encryption to create the budget without it.',
            )
          : null,
      );
      // An encrypted budget without its password would reach the server
      // unencrypted. Not asked for on top of a server that is out of reach
      const isPasswordMissing =
        !isEncryptionOutOfReach &&
        wantsEncryption &&
        serverOptions.encryptionPassword === '';
      setPasswordError(
        isPasswordMissing
          ? t('Enter a password to encrypt the budget with.')
          : null,
      );
      if (isEncryptionOutOfReach || isPasswordMissing) {
        // What stands in the way is not left out of sight
        setIsSyncSectionExpanded(true);
      }

      if (!isNameValid || isEncryptionOutOfReach || isPasswordMissing) {
        stopSubmitting();
        return;
      }

      await dispatch(
        createBudget({
          budgetName: name,
          syncedPrefs: {
            budgetType,
            numberFormat,
            hideFraction: String(isFractionHidden),
            dateFormat,
            firstDayOfWeekIdx,
          },
          isLocalOnly: hasServer && !serverOptions.isSyncEnabled,
          getEncryptionPassword: wantsEncryption
            ? () => serverOptions.encryptionPassword
            : undefined,
          userIdsWithAccess:
            wantsServerCopy && isMultiuserEnabled
              ? serverOptions.userIdsWithAccess
              : [],
        }),
      ).unwrap();
    } catch {
      // The store has told the user why, in a notification
      stopSubmitting();
    }
  }

  const controlSize = isNarrowWidth ? 'extra-large' : 'large';
  // On a phone the two buttons share the row in halves. Neither gets
  // narrower than its label, which a half of a small screen can be: the
  // other button gives up the room, and where the two labels do not fit side
  // by side at all (a longer translation), each button takes a row. Only a
  // label too long for a row of its own is broken over two lines
  const footerButtonStyle = isNarrowWidth
    ? { flex: 1, minWidth: 'fit-content' }
    : undefined;

  const nameInput = (
    <Input
      id="new-budget-name"
      name="name"
      size={controlSize}
      value={budgetName}
      maxLength={100}
      autoComplete="off"
      aria-invalid={nameError ? 'true' : undefined}
      aria-describedby={nameError ? 'new-budget-name-error' : undefined}
      onChangeValue={onNameChange}
      onUpdate={name => void validateName(name.trim())}
    />
  );

  return (
    <>
      {isNarrowWidth && (
        <MobileBackButton
          onPress={() => navigate('/')}
          style={{
            // Placed in the manager's own area, not pinned to the window:
            // a preview build shows a banner above the app, which a button
            // pinned to the window would sit on top of
            position: 'absolute',
            top: 'calc(10px + env(safe-area-inset-top))',
            left: 'calc(10px + env(safe-area-inset-left))',
            margin: 0,
            zIndex: 4000,
          }}
        />
      )}
      <View
        style={{
          // The page scrolls as a whole, which puts its scrollbar at the edge
          // of the window and not beside the fields. It stops short of the
          // window's drag area above and of the server bar below, which the
          // fields would otherwise scroll under
          position: 'absolute',
          top: 'calc(40px + env(safe-area-inset-top))',
          bottom: 'calc(45px + env(safe-area-inset-bottom))',
          left: 0,
          right: 0,
          overflowY: 'auto',
          // The fields stay centred, and stay put, as the scrollbar comes and
          // goes with the last section
          scrollbarGutter: 'stable both-edges',
          alignItems: 'center',
          padding: `${spacing.lg}px 20px`,
        }}
      >
        <Form
          onSubmit={event => {
            event.preventDefault();
            void onCreate();
          }}
          className={css({
            display: 'flex',
            flexDirection: 'column',
            flexShrink: 0,
            width: '100%',
            maxWidth: 580,
            // In the middle of a window with room to spare
            margin: 'auto 0',
            // One surface for the whole form, which keeps its text off the
            // page's patterned background. Its sections are rows of it, each
            // under its own heading, a hairline between them
            color: theme.settingsCardText,
            backgroundColor: theme.settingsCardBackground,
            border: `1px solid ${theme.settingsCardBorder}`,
            borderRadius: 6,
            '&& > * + *': {
              borderTop: `1px solid ${theme.settingsCardBorder}`,
            },
          })}
        >
          <View style={{ flexShrink: 0, gap: spacing.lg, padding: spacing.lg }}>
            <h1 style={{ ...styles.veryLargeText, margin: 0 }}>
              <Trans>New budget</Trans>
            </h1>

            <View style={{ flexShrink: 0, gap: spacing.sm }}>
              <label
                htmlFor="new-budget-name"
                style={{ ...styles.mediumText, fontWeight: 600 }}
              >
                <Trans>Name</Trans>
              </label>
              {isNarrowWidth ? (
                nameInput
              ) : (
                // Focused again once the suggested name is in, to select it
                <InitialFocus key={String(hasSuggestedName)}>
                  {nameInput}
                </InitialFocus>
              )}
              {nameError && (
                <View id="new-budget-name-error">
                  <FormError style={{ color: theme.errorText }}>
                    {nameError}
                  </FormError>
                </View>
              )}
            </View>
          </View>

          <BudgetTypeChoice
            budgetType={budgetType}
            onBudgetTypeChange={setBudgetType}
          />

          <FormattingOptions
            numberFormat={numberFormat}
            isFractionHidden={isFractionHidden}
            dateFormat={dateFormat}
            firstDayOfWeekIdx={firstDayOfWeekIdx}
            onNumberFormatChange={setNumberFormat}
            onIsFractionHiddenChange={setIsFractionHidden}
            onDateFormatChange={setDateFormat}
            onFirstDayOfWeekIdxChange={setFirstDayOfWeekIdx}
            isExpanded={isFormattingExpanded}
            onIsExpandedChange={setIsFormattingExpanded}
          />

          <SyncAndSecurityOptions
            options={serverOptions}
            onOptionsChange={options => {
              setServerOptions(options);
              setPasswordError(null);
              setEncryptionServerError(null);
            }}
            passwordError={passwordError}
            encryptionServerError={encryptionServerError}
            isExpanded={isSyncSectionExpanded}
            onIsExpandedChange={setIsSyncSectionExpanded}
          />

          <View
            style={{
              flexShrink: 0,
              flexDirection: 'row',
              // Stacked, the button that creates the budget comes first
              flexWrap: 'wrap-reverse',
              justifyContent: 'flex-end',
              gap: spacing.sm,
              padding: `${spacing.md}px ${spacing.lg}px`,
            }}
          >
            <Button
              size={controlSize}
              style={footerButtonStyle}
              onPress={() => navigate('/')}
            >
              <Trans>Cancel</Trans>
            </Button>
            <ButtonWithLoading
              type="submit"
              variant="primary"
              size={controlSize}
              isLoading={isCreating}
              style={footerButtonStyle}
            >
              <Trans>Create budget</Trans>
            </ButtonWithLoading>
          </View>
        </Form>
      </View>
    </>
  );
}

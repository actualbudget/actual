import React from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { ButtonWithLoading } from '@actual-app/components/button';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';

import { Link } from '#components/common/Link';

import { Title } from './subscribe/common';

type ServerLoginPagePromptProps = {
  isLoading: boolean;
  onSignIn: () => void;
};

// Shown by the mobile apps when a login page (forward auth) sits in front of
// the server being connected to, so the user can sign in to it and carry on.
export function ServerLoginPagePrompt({
  isLoading,
  onSignIn,
}: ServerLoginPagePromptProps) {
  const { t } = useTranslation();

  return (
    <>
      <Title text={t('Sign in to your server')} />
      <Text
        style={{
          fontSize: 16,
          color: theme.tableRowHeaderText,
          lineHeight: 1.5,
        }}
      >
        <Trans>
          Your server is behind a login page. Sign in to it first, and Actual
          will connect right after.
        </Trans>
      </Text>
      <Text
        style={{
          fontSize: 16,
          color: theme.pageTextLight,
          lineHeight: 1.5,
          marginTop: 10,
        }}
      >
        <Trans>
          The login page opens here in the app and closes by itself once you are
          signed in.{' '}
          <Link
            variant="external"
            to="https://actualbudget.org/docs/config/reverse-proxies#login-pages-in-front-of-actual"
            linkColor="purple"
          >
            Learn more
          </Link>
        </Trans>
      </Text>
      <ButtonWithLoading
        variant="primary"
        isLoading={isLoading}
        style={{ fontSize: 15, marginTop: 30, padding: 10 }}
        onPress={onSignIn}
      >
        <Trans>Sign in</Trans>
      </ButtonWithLoading>
    </>
  );
}

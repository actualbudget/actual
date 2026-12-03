import React from 'react';
import { Trans } from 'react-i18next';

import { ButtonWithLoading } from '@actual-app/components/button';
import { SvgExclamationOutline } from '@actual-app/components/icons/v1';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { radius, spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';
import type { TransObjectLiteral } from '@actual-app/core/types/util';

const BYTES_PER_ROW = 8;

type ServerCertificatePromptProps = {
  url: string;
  fingerprint: string;
  isLoading: boolean;
  onTrust: () => void;
};

// Shown by the mobile and desktop apps when they refused the server's
// certificate, so the user can check its fingerprint and choose to trust it.
export function ServerCertificatePrompt({
  url,
  fingerprint,
  isLoading,
  onTrust,
}: ServerCertificatePromptProps) {
  const host = new URL(url).host;

  return (
    <View
      style={{
        marginTop: spacing.xl,
        padding: spacing.lg,
        gap: spacing.md,
        backgroundColor: theme.tableBackground,
        border: `1px solid ${theme.tableBorder}`,
        borderRadius: radius.sm,
        fontSize: 15,
        lineHeight: 1.5,
        color: theme.pageText,
      }}
    >
      <View
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
      >
        <SvgExclamationOutline
          width={18}
          height={18}
          style={{ flexShrink: 0, color: theme.warningText }}
        />
        <Text style={{ fontSize: 17, fontWeight: 600 }}>
          <Trans>Certificate not trusted</Trans>
        </Text>
      </View>

      <Text>
        <Trans>
          This device does not recognize the certificate of{' '}
          <Text style={{ fontWeight: 600, wordBreak: 'break-all' }}>
            {{ host } as TransObjectLiteral}
          </Text>
          . That is expected for a self-signed certificate.
        </Trans>
      </Text>

      <View style={{ gap: spacing.xs }}>
        <Text style={{ fontSize: 13, color: theme.pageTextLight }}>
          <Trans>SHA-256 fingerprint</Trans>
        </Text>
        <Text
          style={{
            padding: spacing.md,
            backgroundColor: theme.tableRowHeaderBackground,
            borderRadius: radius.sm,
            fontFamily: 'monospace',
            fontSize: 14,
            lineHeight: 1.6,
            whiteSpace: 'pre',
            overflowX: 'auto',
            userSelect: 'text',
          }}
        >
          {splitIntoRows(fingerprint)}
        </Text>
      </View>

      <Text>
        <Trans>
          Only continue if it matches the fingerprint of your server&apos;s
          certificate. Otherwise someone may be intercepting the connection.
        </Trans>
      </Text>

      <ButtonWithLoading
        isLoading={isLoading}
        onPress={onTrust}
        style={{ fontSize: 15, padding: spacing.sm }}
      >
        <Trans>Trust this certificate</Trans>
      </ButtonWithLoading>
    </View>
  );
}

// "AA:BB:…" as lines of a few bytes each, which are easier to compare by eye
// than one long wrapped string.
function splitIntoRows(fingerprint: string) {
  const bytes = fingerprint.split(':');
  const rows: string[] = [];
  for (let i = 0; i < bytes.length; i += BYTES_PER_ROW) {
    rows.push(bytes.slice(i, i + BYTES_PER_ROW).join(':'));
  }
  return rows.join('\n');
}

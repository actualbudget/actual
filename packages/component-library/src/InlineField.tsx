import type { ReactNode } from 'react';

import { css } from '@emotion/css';

import type { CSSProperties } from './styles';

type InlineFieldProps = {
  label: ReactNode;
  labelWidth?: number;
  children?: ReactNode;
  width: number | string;
  style?: CSSProperties;
  /**
   * The id of the control the label names. Set it when the children hold more
   * than one control, such as a button next to an input.
   */
  htmlFor?: string;
};

export function InlineField({
  label,
  labelWidth,
  children,
  width,
  style,
  htmlFor,
}: InlineFieldProps) {
  // A wrapping label would name its first control, so with `htmlFor` only the
  // text is the label
  const Container = htmlFor ? 'div' : 'label';

  return (
    <Container
      className={css([
        {
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          margin: '7px 0',
          width,
        },
        style,
      ])}
    >
      <div
        style={{
          width: labelWidth || 75,
          textAlign: 'right',
          paddingRight: 10,
        }}
      >
        {htmlFor ? <label htmlFor={htmlFor}>{label}</label> : label}:
      </div>
      {children}
    </Container>
  );
}

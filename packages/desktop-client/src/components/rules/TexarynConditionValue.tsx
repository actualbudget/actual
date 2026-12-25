import { createContext, Fragment, use, useContext } from 'react';
import { useTranslation } from 'react-i18next';

import { Input } from '@actual-app/components/input';
import { styles } from '@actual-app/components/styles';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { css } from '@emotion/css';
import type { UINode } from '@texaryn/core';
import {
  createDefaultRegistry,
  FormProvider,
  FormRoot,
  NodeRenderer,
  useFieldBinding,
  useForm,
  useRendererContext,
} from '@texaryn/react';
import { createJsonSchemaAdapter } from '@texaryn/schema-json';

import { AmountInputWithMobileCalculator } from '#components/util/AmountInputWithMobileCalculator';
import { normalizeAmountRange } from '#components/util/betweenRange';
import type { AmountRange } from '#components/util/betweenRange';

const adapters = Promise.all([
  createJsonSchemaAdapter({
    type: 'object',
    properties: { value: { type: 'string' } },
  }),
  createJsonSchemaAdapter({
    type: 'object',
    properties: { value: { type: 'integer' } },
  }),
  createJsonSchemaAdapter({
    type: 'object',
    properties: { num1: { type: 'integer' }, num2: { type: 'integer' } },
  }),
]).then(([merchant, amount, range]) => ({ merchant, amount, range }));

const CommitCondition = createContext<(() => void) | null>(null);

function ConditionField({ node }: { node: UINode }) {
  if (node.type !== 'field') return null;
  return <BoundConditionField node={node} />;
}

function BoundConditionField({
  node,
}: {
  node: Extract<UINode, { type: 'field' }>;
}) {
  const { t } = useTranslation();
  const field = useFieldBinding(node);
  const commit = useContext(CommitCondition);

  function update(value: number | string) {
    field.setValue(value);
    commit?.();
  }

  const isMerchant = node.fieldType === 'string';
  const label = isMerchant
    ? t('imported payee')
    : field.node.dataPointer === '/num1'
      ? t('From')
      : field.node.dataPointer === '/num2'
        ? t('To')
        : t('amount');

  return (
    <Fragment>
      <label {...field.labelProps} className={css(styles.visuallyHidden)}>
        {label}
      </label>
      {isMerchant ? (
        <Input
          id={field.domInputProps.id}
          name={field.domInputProps.name}
          value={typeof field.value === 'string' ? field.value : ''}
          placeholder={t('nothing')}
          onChangeValue={update}
        />
      ) : (
        <AmountInputWithMobileCalculator
          id={field.domInputProps.id}
          value={typeof field.value === 'number' ? field.value : 0}
          onUpdate={update}
          style={{ color: theme.formInputText }}
        />
      )}
    </Fragment>
  );
}

function ConditionLayout({ node }: { node: UINode }) {
  const { document, registry } = useRendererContext();
  const { t } = useTranslation();
  if (node.type !== 'container') return null;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {node.children.map((id, index) => (
        <Fragment key={id}>
          {index > 0 && <View style={{ margin: '0 5px' }}>{t('and')}</View>}
          <NodeRenderer
            node={document.nodes[id]}
            document={document}
            registry={registry}
          />
        </Fragment>
      ))}
    </View>
  );
}

const registry = createDefaultRegistry();
registry.register(
  { test: node => node.type === 'field', rank: 10 },
  ConditionField,
);
registry.register(
  { test: node => node.type === 'container', rank: 10 },
  ConditionLayout,
);

type Props = {
  kind: 'merchant' | 'amount' | 'range';
  value: unknown;
  onChange: (value: string | number | AmountRange) => void;
};

function conditionData(kind: Props['kind'], value: unknown) {
  if (kind === 'range') {
    return normalizeAmountRange(value);
  }
  if (kind === 'merchant') {
    return { value: typeof value === 'string' ? value : '' };
  }
  return { value: typeof value === 'number' ? value : 0 };
}

export function TexarynConditionValue({ kind, value, onChange }: Props) {
  const adapter = use(adapters)[kind];
  const { runtime } = useForm(adapter, {
    initialData: conditionData(kind, value),
  });

  function commit() {
    const data = runtime.data.getSnapshot();
    if (kind === 'range') {
      onChange(normalizeAmountRange(data));
    } else if (data && typeof data === 'object' && 'value' in data) {
      if (typeof data.value === 'string' || typeof data.value === 'number') {
        onChange(data.value);
      }
    }
  }

  return (
    <CommitCondition.Provider value={commit}>
      <FormProvider value={runtime}>
        <FormRoot registry={registry} />
      </FormProvider>
    </CommitCondition.Provider>
  );
}
